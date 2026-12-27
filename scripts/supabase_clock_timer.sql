-- Reminds anyone still on the clock at 6:00 PM. Run once, after
-- scripts/supabase_time.sql and scripts/supabase_morning_timer.sql. Safe to run again.

-- 6 PM in Ohio is 22:00 UTC in summer and 23:00 UTC in winter. The early try does
-- nothing in winter, and the one five minutes later covers a dropped connection.
select cron.schedule(
  'vf-clock-reminders',
  '0,5 22,23 * * *',
  $$select net.http_get(url := 'https://natethegreat.vercel.app/api/clock-reminders', timeout_milliseconds := 30000)$$
);
