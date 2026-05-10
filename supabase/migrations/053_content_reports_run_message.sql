-- Extend content_reports.target_type for run chat messages and generic in-app notification reports

ALTER TABLE public.content_reports DROP CONSTRAINT IF EXISTS content_reports_target_type_check;

ALTER TABLE public.content_reports ADD CONSTRAINT content_reports_target_type_check CHECK (target_type IN (
  'user', 'run', 'run_comment', 'facility', 'direct_message', 'other',
  'run_message', 'in_app_notification'
));
