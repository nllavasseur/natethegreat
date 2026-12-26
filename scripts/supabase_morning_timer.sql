-- Sends the day's notes to phones at 7:00 AM. Run once, after
-- scripts/supabase_crew_notes.sql. Safe to run again.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 7 AM in Ohio is 11:00 UTC in summer and 12:00 UTC in winter. The early try does
-- nothing in winter, and the one five minutes later covers a dropped connection.
select cron.schedule(
  'vf-morning-notes',
  '0,5 11,12 * * *',
  $$select net.http_get(url := 'https://natethegreat.vercel.app/api/morning-notes', timeout_milliseconds := 30000)$$
);
