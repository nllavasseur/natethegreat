-- Notifies the office about day-off requests, and each morning about urgent job
-- tasks. Run once, after scripts/supabase_crew_notes.sql and
-- scripts/supabase_weekends.sql. Safe to run again.

begin;

alter table public.vf_time_off add column if not exists notified_at timestamptz null;

-- The office's phones for a request the person signed in just made. Once each.
create or replace function public.vf_take_time_off_notice(p_id uuid)
returns table (name text, start_date date, end_date date, reason text, endpoint text, user_id uuid, role text, p256dh text, auth text)
language sql security definer set search_path = '' as $$
  with asked as (
    update public.vf_time_off t set notified_at = now()
    where t.id = p_id and t.user_id = auth.uid() and t.status = 'pending' and t.notified_at is null and public.vf_is_crew()
    returning t.*
  )
  select a.name, a.start_date, a.end_date, a.reason, p.endpoint, p.user_id, s.role, p.p256dh, p.auth
  from asked a
  join public.vf_staff s on s.workspace_id = a.workspace_id and s.role = 'office' and s.active
  join public.vf_push_subscriptions p on p.user_id = s.user_id;
$$;

-- The last day the urgent tasks went out.
alter table public.vf_morning_sender add column if not exists tasks_on date null;

-- What the server needs to work out install dates and what's urgent, with the
-- office's phones. Same proof as the morning notes, once a day, not before 7.
create or replace function public.vf_take_task_alerts(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  here timestamp := now() at time zone 'America/New_York';
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if extract(hour from here) < 7 then
    return '[]';
  end if;
  update public.vf_morning_sender m set tasks_on = here::date where m.tasks_on is distinct from here::date;
  if not found then
    return '[]';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'phones', o.phones,
      -- The same jobs and inputs as vf_crew_calendar, which works for one person at a time.
      'jobs', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', q.id, 'status', 'sold', 'customerName', q.customer_name, 'title', q.title, 'projectAddress', q.project_address,
          'laborDays', case when coalesce(q.labor_days, 0) > 0 then q.labor_days else public.vf_num(x."laborManualDays") end,
          'allowSaturday', coalesce(q.allow_saturday, false), 'allowSunday', coalesce(q.allow_sunday, false),
          'holdDate', q.hold_date, 'queueRank', q.queue_rank, 'queueLocked', x."queueLocked", 'queueLockedAt', x."queueLockedAt",
          'startDate', x."startDate", 'installDate', x."installDate", 'jobTasks', x."jobTasks",
          'row', (select to_jsonb(t) from public.job_tasks t where t.workspace_id = q.workspace_id and t.draft_id = q.id)))
        from public.vf_quotes q
        join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
        cross join lateral jsonb_to_record(d.draft) as x ("laborManualDays" text, "queueLocked" jsonb, "queueLockedAt" jsonb,
          "startDate" text, "installDate" text, "jobTasks" jsonb)
        where q.workspace_id = o.workspace_id and q.status = 'sold' and not coalesce(q.calendar_hidden, false)
          and not exists (
            select 1 from public.quotes_entries e
            where e.workspace_id = q.workspace_id and e.draft_id = q.id and e.status in ('complete', 'void') and e.updated_at > q.updated_at
          )), '[]'),
      'blocked', coalesce((
        select jsonb_agg(jsonb_build_object('startIso', b.start_date, 'endIso', b.end_date))
        from public.vf_calendar_blockouts b where b.workspace_id = o.workspace_id), '[]'),
      'open', coalesce((select jsonb_agg(w.day) from public.vf_weekend_days w where w.workspace_id = o.workspace_id), '[]')
    )), '[]')
    from (
      select s.workspace_id, jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)) as phones
      from public.vf_staff s
      join public.vf_push_subscriptions p on p.user_id = s.user_id
      where s.role = 'office' and s.active
      group by s.workspace_id
    ) o);
end $$;

revoke all on function public.vf_take_time_off_notice(uuid) from public, anon, authenticated;
revoke all on function public.vf_take_task_alerts(text) from public, anon, authenticated;
grant execute on function public.vf_take_time_off_notice(uuid) to authenticated;
grant execute on function public.vf_take_task_alerts(text) to anon;

commit;
