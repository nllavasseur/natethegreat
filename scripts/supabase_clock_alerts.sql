-- Notifications when someone clocks in or out. Run once. Safe to run again.

begin;

-- What to tell the office about a tap: null when it was only a switch.
alter table public.vf_time_punches add column if not exists notice text null;
alter table public.vf_time_punches add column if not exists happened_at timestamptz null;
alter table public.vf_time_punches add column if not exists kind text null;
alter table public.vf_time_punches add column if not exists job_name text null;
alter table public.vf_time_punches add column if not exists task text null;
alter table public.vf_time_punches add column if not exists told_at timestamptz null;

create or replace function public.vf_punch(p_id uuid, p_action text, p_kind text, p_job text, p_at timestamptz, p_lat double precision, p_lng double precision, p_accuracy double precision, p_task text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  cur public.vf_time_entries;
  late boolean := p_at < now() - interval '2 minutes';
  at timestamptz;
  latest timestamptz;
  jname text;
  part text := case when p_kind = 'job' then nullif(left(trim(p_task), 40), '') end;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active;
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_id is null or p_at is null or p_action not in ('in', 'out') then
    raise exception 'bad_punch';
  end if;
  -- One at a time per person, so two taps at once can't both go through.
  perform pg_advisory_xact_lock(hashtextextended('vf_punch' || me.user_id::text, 0));
  insert into public.vf_time_punches (id, user_id) values (p_id, me.user_id) on conflict do nothing;
  if not found then
    return;
  end if;

  -- To the millisecond, which is as fine as the app can send back.
  at := date_trunc('milliseconds', case when late then greatest(p_at, now() - interval '7 days') else now() end);
  select * into cur from public.vf_time_entries e where e.user_id = me.user_id and e.out_at is null;

  if p_action = 'in' then
    if p_kind not in ('job', 'shop', 'drive', 'break', 'lunch', 'landfill', 'estimate', 'delivery', 'maintenance', 'office', 'app') or (p_kind = 'job') <> (p_job is not null)
      or (p_kind not in ('job', 'shop', 'drive', 'break', 'lunch') and me.role <> 'office') then
      raise exception 'bad_punch';
    end if;
    if p_kind = 'job' then
      -- One started with no signal may have been finished by the time it's sent.
      select coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), q.project_address, 'Job') into jname
      from public.vf_quotes q
      where q.workspace_id = me.workspace_id and q.id = p_job
        and (public.vf_can_see_install_job(q.id) or (late and q.status in ('sold', 'complete')));
      if jname is null then
        raise exception 'job_gone';
      end if;
    end if;
    if cur.id is not null and cur.kind = p_kind and cur.job_id is not distinct from p_job and cur.task is not distinct from part then
      return;
    end if;
  elsif cur.id is null then
    return;
  end if;

  -- Never before what's already recorded.
  select max(greatest(e.in_at, coalesce(e.out_at, e.in_at))) into latest from public.vf_time_entries e where e.user_id = me.user_id;
  at := greatest(at, coalesce(latest, at));

  if cur.id is not null then
    update public.vf_time_entries e set out_at = at, out_late = late, out_lat = p_lat, out_lng = p_lng, out_accuracy = p_accuracy where e.id = cur.id;
  end if;
  if p_action = 'in' then
    insert into public.vf_time_entries (workspace_id, user_id, name, kind, job_id, job_name, task, in_at, in_late, in_lat, in_lng, in_accuracy)
    values (me.workspace_id, me.user_id, me.name, p_kind, p_job, jname, part, at, late, p_lat, p_lng, p_accuracy);
  end if;
  -- Starting or finishing, not switching. For scripts/supabase_clock_alerts.sql.
  if p_action = 'out' or cur.id is null then
    update public.vf_time_punches set notice = p_action, happened_at = at,
      kind = case when p_action = 'in' then p_kind else cur.kind end, job_name = case when p_action = 'in' then jname else cur.job_name end, task = case when p_action = 'in' then part else cur.task end
    where id = p_id;
  end if;
end $$;

-- Who in the office wants them.
create table if not exists public.vf_clock_alerts (
  user_id uuid primary key references public.vf_staff (user_id) on delete cascade,
  is_on boolean not null
);
alter table public.vf_clock_alerts enable row level security;
revoke all on public.vf_clock_alerts from anon, authenticated;
insert into public.vf_clock_alerts (user_id, is_on)
select s.user_id, true from public.vf_staff s where lower(s.email) = 'nathan@vasseurfencing.com' and s.role = 'office'
on conflict do nothing;

-- p_on: null only asks.
create or replace function public.vf_my_clock_alerts(p_on boolean default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_on is not null then
    insert into public.vf_clock_alerts (user_id, is_on) values (auth.uid(), p_on)
    on conflict (user_id) do update set is_on = excluded.is_on;
  end if;
  return coalesce((select a.is_on from public.vf_clock_alerts a where a.user_id = auth.uid()), false);
end $$;

-- Hands over each of the caller's own taps once, with the phones to tell. One that took
-- half a day to send isn't news.
create or replace function public.vf_take_clock_notices()
returns table (punch_id uuid, name text, notice text, happened_at timestamptz, kind text, job_name text, task text, endpoint text, user_id uuid, role text, p256dh text, auth text)
language sql security definer set search_path = '' as $$
  with mine as (
    update public.vf_time_punches t set told_at = now()
    where t.user_id = auth.uid() and t.notice is not null and t.told_at is null
    returning t.*
  )
  select m.id, me.name, m.notice, m.happened_at, m.kind, m.job_name, m.task, p.endpoint, p.user_id, s.role, p.p256dh, p.auth
  from mine m
  join public.vf_staff me on me.user_id = m.user_id and me.active
  join public.vf_staff s on s.workspace_id = me.workspace_id and s.active and s.role = 'office' and s.user_id <> me.user_id
  join public.vf_clock_alerts a on a.user_id = s.user_id and a.is_on
  join public.vf_push_subscriptions p on p.user_id = s.user_id
  where m.happened_at > now() - interval '12 hours'
  order by m.happened_at;
$$;
revoke all on function public.vf_my_clock_alerts(boolean), public.vf_take_clock_notices() from public, anon, authenticated;
grant execute on function public.vf_my_clock_alerts(boolean), public.vf_take_clock_notices() to authenticated;

commit;
