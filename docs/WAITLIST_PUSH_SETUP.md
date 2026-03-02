# Waitlist Push Notifications Setup

When a spot opens on a full run, users on the waitlist are auto-joined and receive an in-app notification. This setup enables **push notifications** so they get notified on their device.

## Prerequisites

1. **pg_net extension** – Enable in Supabase Dashboard: Database → Extensions → pg_net
2. **Device tokens** – Users must have granted notification permission and have `device_tokens` rows
3. **Expo push credentials** – Configure FCM (Android) and APNs (iOS) in EAS

## Deployment Steps

### 1. Run the migration

```bash
npx supabase db push
```

Or run `049_waitlist_push_notifications.sql` in the SQL Editor.

### 2. Deploy the Edge Function

```bash
npx supabase functions deploy send-waitlist-push --no-verify-jwt
```

`--no-verify-jwt` is required because the trigger calls the function without an auth header.

### 3. Configure the webhook URL

In Supabase Dashboard → SQL Editor, run:

```sql
INSERT INTO public.push_webhook_config (key, value)
VALUES ('supabase_base_url', 'https://xgxguiqvvmcbbcfjnito.supabase.co')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
```

## How It Works

1. A participant leaves a full run
2. The `auto_join_from_waitlist` trigger promotes the first waitlist user and inserts a `participant_joined` notification with `data.auto_filled = true`
3. The `trg_notify_waitlist_push` trigger calls the `send-waitlist-push` Edge Function
4. The Edge Function fetches the user's device tokens and sends to Expo Push API

## Troubleshooting

- **No push received**: Ensure the user has notification permission and a registered device token (`device_tokens` table)
- **Trigger not firing**: Check that `push_webhook_config` has the correct `supabase_base_url`
- **Edge Function errors**: View logs in Supabase Dashboard → Edge Functions → send-waitlist-push → Logs
