-- Checks for appointments 90 minutes away, every 5 minutes. Run once, after
-- scripts/supabase_visit_reminders.sql. Safe to run again.
select cron.schedule(
  'vf-visit-reminders',
  '*/5 * * * *',
  $$select net.http_get(url := 'https://natethegreat.vercel.app/api/visit-reminders', timeout_milliseconds := 30000)$$
);
