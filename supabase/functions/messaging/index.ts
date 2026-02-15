// Supabase Edge Function for messaging - bypasses PostgREST via direct Postgres connection
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Pool } from 'https://deno.land/x/postgres@v0.17.0/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const dbUrl = Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      return new Response(
        JSON.stringify({ error: 'SUPABASE_DB_URL not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    const pool = new Pool(dbUrl, 1, true);
    const client = await pool.connect();

    try {
      switch (action) {
        case 'get_or_create_conversation': {
          const friendId = body.friendId;
          if (!friendId) {
            return jsonResponse({ error: 'friendId required' }, 400);
          }
          const [userA, userB] = user.id < friendId ? [user.id, friendId] : [friendId, user.id];
          const existing = await client.queryObject(
            `SELECT * FROM public.conversations WHERE user_a = $1 AND user_b = $2`,
            userA, userB
          );
          if (existing.rows.length > 0) {
            return jsonResponse(existing.rows[0]);
          }
          const insert = await client.queryObject(
            `INSERT INTO public.conversations (user_a, user_b) VALUES ($1, $2) RETURNING *`,
            userA, userB
          );
          return jsonResponse(insert.rows[0]);
        }

        case 'get_conversations': {
          const convs = await client.queryObject(
            `SELECT * FROM public.conversations WHERE user_a = $1 OR user_b = $1 ORDER BY last_message_at DESC`,
            user.id
          );
          const enriched = await Promise.all(
            (convs.rows as any[]).map(async (c) => {
              const otherId = c.user_a === user.id ? c.user_b : c.user_a;
              const [userRow, lastMsg, unread] = await Promise.all([
                client.queryObject(`SELECT id, name, email, avatar_url, skill_level FROM public.users WHERE id = $1`, otherId),
                client.queryObject(`SELECT * FROM public.direct_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 1`, c.id),
                client.queryObject(
                  `SELECT COUNT(*)::int as c FROM public.direct_messages WHERE conversation_id = $1 AND sender_id != $2 AND read_at IS NULL`,
                  c.id, user.id
                ),
              ]);
              return {
                ...c,
                other_user: (userRow.rows as any[])[0] ?? null,
                last_message: (lastMsg.rows as any[])[0] ?? null,
                unread_count: (unread.rows as any[])[0]?.c ?? 0,
              };
            })
          );
          return jsonResponse(enriched);
        }

        case 'get_messages': {
          const { conversationId, limit = 50, before } = body;
          if (!conversationId) return jsonResponse({ error: 'conversationId required' }, 400);
          const convCheck = await client.queryObject(
            `SELECT 1 FROM public.conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)`,
            conversationId, user.id
          );
          if (convCheck.rows.length === 0) {
            return jsonResponse({ error: 'Conversation not found or access denied' }, 403);
          }
          let q: string;
          let msgs: { rows: any[] };
          if (before) {
            q = `SELECT dm.*, json_build_object('id', u.id, 'name', u.name, 'avatar_url', u.avatar_url) as sender
              FROM public.direct_messages dm JOIN public.users u ON u.id = dm.sender_id
              WHERE dm.conversation_id = $1 AND dm.created_at < $2 ORDER BY dm.created_at DESC LIMIT $3`;
            msgs = await client.queryObject(q, conversationId, before, limit);
          } else {
            q = `SELECT dm.*, json_build_object('id', u.id, 'name', u.name, 'avatar_url', u.avatar_url) as sender
              FROM public.direct_messages dm JOIN public.users u ON u.id = dm.sender_id
              WHERE dm.conversation_id = $1 ORDER BY dm.created_at DESC LIMIT $2`;
            msgs = await client.queryObject(q, conversationId, limit);
          }
          const rows = (msgs.rows as any[]).reverse();
          return jsonResponse(rows);
        }

        case 'send_message': {
          const { conversationId, content } = body;
          if (!conversationId || content == null) {
            return jsonResponse({ error: 'conversationId and content required' }, 400);
          }
          const convCheck = await client.queryObject(
            `SELECT 1 FROM public.conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)`,
            conversationId, user.id
          );
          if (convCheck.rows.length === 0) {
            return jsonResponse({ error: 'Conversation not found or access denied' }, 403);
          }
          const insert = await client.queryObject(
            `INSERT INTO public.direct_messages (conversation_id, sender_id, content) VALUES ($1, $2, $3) RETURNING *`,
            conversationId, user.id, String(content).trim()
          );
          await client.queryObject(
            `UPDATE public.conversations SET last_message_at = NOW() WHERE id = $1`,
            conversationId
          );
          const row = (insert.rows as any[])[0];
          const senderRow = await client.queryObject(
            `SELECT id, name, avatar_url FROM public.users WHERE id = $1`,
            user.id
          );
          row.sender = (senderRow.rows as any[])[0] ?? null;
          return jsonResponse(row);
        }

        case 'mark_messages_read': {
          const { conversationId } = body;
          if (!conversationId) return jsonResponse({ error: 'conversationId required' }, 400);
          const convCheck = await client.queryObject(
            `SELECT 1 FROM public.conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)`,
            conversationId, user.id
          );
          if (convCheck.rows.length === 0) return jsonResponse({ error: 'Conversation not found' }, 403);
          await client.queryObject(
            `UPDATE public.direct_messages SET read_at = NOW() WHERE conversation_id = $1 AND sender_id != $2 AND read_at IS NULL`,
            conversationId, user.id
          );
          return jsonResponse({ ok: true });
        }

        case 'delete_message': {
          const { messageId } = body;
          if (!messageId) return jsonResponse({ error: 'messageId required' }, 400);
          await client.queryObject(`DELETE FROM public.direct_messages WHERE id = $1 AND sender_id = $2`, messageId, user.id);
          return jsonResponse({ ok: true });
        }

        case 'delete_conversation': {
          const { conversationId } = body;
          if (!conversationId) return jsonResponse({ error: 'conversationId required' }, 400);
          await client.queryObject(
            `DELETE FROM public.conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)`,
            conversationId, user.id
          );
          return jsonResponse({ ok: true });
        }

        case 'get_total_unread': {
          const unread = await client.queryObject(
            `SELECT COUNT(*)::int as c FROM public.direct_messages dm
             JOIN public.conversations c ON c.id = dm.conversation_id
             WHERE (c.user_a = $1 OR c.user_b = $1) AND dm.sender_id != $1 AND dm.read_at IS NULL`,
            user.id
          );
          return jsonResponse((unread.rows as any[])[0]?.c ?? 0);
        }

        default:
          return jsonResponse({ error: `Unknown action: ${action}` }, 400);
      }
    } finally {
      client.release();
      await pool.end();
    }
  } catch (err) {
    console.error('Messaging Edge Function error:', err);
    return new Response(
      JSON.stringify({ error: err?.message ?? String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data, (_k, v) => (typeof v === 'bigint' ? Number(v) : v)), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
