# Messaging Setup (Option 6: Notifications Table)

Messaging uses the existing `notifications` table that PostgREST already sees, bypassing the schema cache issue.

## Setup

1. Run migration `036_notifications_direct_message_type.sql` in your Supabase SQL Editor:
   - Adds `direct_message` type to the notifications table
   - Creates a trigger that auto-inserts the recipient's copy when the sender inserts theirs

2. No Edge Function or CLI needed. The app uses `supabase.from('notifications')` directly.

## How It Works

- Each message creates 2 notification rows: one for sender (inserted by client), one for recipient (inserted by trigger)
- Conversations are identified by `conversation_key` = `{userA}_{userB}` (canonical order)
- Data is stored in the `data` JSONB column: `{ conversation_key, sender_id, recipient_id }`
