-- Lists any part of the app whose SQL hasn't been run, by what it's for. Only reads; changes nothing.
-- The timers (morning notes, clock and visit reminders) aren't checked.
with wanted(script, what, kind, item) as (values
  ('supabase_crew.sql', 'Crew logins', 'function', 'vf_crew_job'),
  ('supabase_crew_notes.sql', 'Crew notes: editing', 'function', 'vf_edit_note'),
  ('supabase_crew_notes.sql', 'Crew notes: task checklists', 'function', 'vf_check_task'),
  ('supabase_crew_notes.sql', 'Crew notes: marked done by the office', 'function', 'vf_finish_note'),
  ('supabase_note_trash.sql', 'Notes trash', 'column', 'vf_note_hides.cleared'),
  ('supabase_quote_trash.sql', 'Emptying the quotes trash', 'function', 'vf_clear_quotes'),
  ('supabase_clock_alerts.sql', 'Clock in and out alerts', 'function', 'vf_take_clock_notices'),
  ('supabase_time.sql', 'Time clock', 'function', 'vf_set_work_tasks'),
  ('supabase_quote_price.sql', 'Invoices use the saved price', 'function', 'vf_price_from_draft'),
  ('supabase_price_checks.sql', 'Wood price checks', 'table', 'vf_price_checks'),
  ('supabase_warranty.sql', 'Warranty requests', 'table', 'vf_warranty_requests'),
  ('supabase_contracts.sql', 'Signing contracts', 'table', 'vf_contracts'),
  ('supabase_weekends.sql', 'Working weekends', 'table', 'vf_weekend_days'),
  ('supabase_online_payments.sql', 'Online payments', 'table', 'vf_online_payments'),
  ('supabase_payments.sql', 'Payments and invoices', 'table', 'vf_payments'),
  ('supabase_dig.sql', 'Dig tickets', 'table', 'vf_dig_tickets'),
  ('supabase_gas.sql', 'Gas', 'column', 'vf_gas.for_estimates'),
  ('supabase_bills.sql', 'Monthly bills', 'table', 'vf_bills'),
  ('supabase_job_costs.sql', 'Job costs and files', 'table', 'vf_job_costs'),
  ('supabase_follow_ups.sql', 'Follow ups', 'table', 'vf_follow_ups'),
  ('supabase_pending_reminders.sql', 'Pending quote reminders', 'table', 'vf_pending_reminders'),
  ('supabase_visits.sql', 'Site revisits', 'table', 'vf_site_visits'),
  ('supabase_visit_reminders.sql', 'Visit reminders', 'table', 'vf_visit_reminders'),
  ('supabase_leads.sql', 'Website leads', 'table', 'vf_leads'),
  ('supabase_alerts.sql', 'Task and time off alerts', 'function', 'vf_take_task_alerts'),
  ('supabase_keep_sold.sql', 'Old saves can''t undo a sold job', 'function', 'vf_keep_newer_status')
), missing as (
  select * from wanted w where not case w.kind
    when 'function' then exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = w.item)
    when 'table' then to_regclass('public.' || w.item) is not null
    else exists (select 1 from pg_attribute a where a.attrelid = to_regclass('public.' || split_part(w.item, '.', 1)) and a.attname = split_part(w.item, '.', 2) and not a.attisdropped) end
)
select what as "Not turned on yet", script as "Script to run" from missing
union all select 'Nothing is missing', '' where not exists (select 1 from missing);
