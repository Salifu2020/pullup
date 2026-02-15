-- Fix any recipient DM rows that still have placeholder text in message column
-- (e.g. "Message" without emoji, or rows missed by 041)

UPDATE public.notifications r
SET message = s.message,
    data = COALESCE(r.data, '{}'::jsonb) || jsonb_build_object(
      'preview',
      CASE
        WHEN s.message LIKE '__VOICE__|%' THEN '🎤 Voice message'
        WHEN s.message LIKE '__IMG__|%' THEN '📷 Photo'
        ELSE '💬 Message'
      END
    )
FROM public.notifications s
WHERE r.type = 'direct_message'
  AND r.data->>'original_id' IS NOT NULL
  AND s.id = (r.data->>'original_id')::UUID
  AND r.message IN ('🎤 Voice message', '📷 Photo', '💬 Message', 'Message');
