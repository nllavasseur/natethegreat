-- Time clock for the crew. Run once, after scripts/supabase_crew_notes.sql. Safe to
-- run again.

begin;

create table if not exists public.vf_time_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  user_id uuid not null,
  name text not null,
  kind text not null check (kind in ('job', 'shop', 'drive', 'break', 'lunch', 'landfill', 'estimate', 'delivery', 'maintenance', 'office', 'app')),
  job_id text null,
  job_name text null,
  in_at timestamptz not null,
  out_at timestamptz null,
  in_lat double precision null,
  in_lng double precision null,
  in_accuracy double precision null,
  out_lat double precision null,
  out_lng double precision null,
  out_accuracy double precision null,
  -- Sent after the fact with the phone's own time, because there was no signal.
  in_late boolean not null default false,
  out_late boolean not null default false,
  approved_at timestamptz null,
  approved_by_name text null,
  reminded_at timestamptz null,
  created_at timestamptz not null default now(),
  check ((kind = 'job') = (job_id is not null)),
  check (out_at is null or out_at >= in_at),
  check (approved_at is null or out_at is not null)
);
create unique index if not exists vf_time_one_open on public.vf_time_entries (user_id) where out_at is null;
create index if not exists vf_time_week_idx on public.vf_time_entries (workspace_id, in_at);
create index if not exists vf_time_job_idx on public.vf_time_entries (workspace_id, job_id) where job_id is not null;

-- Every tap that has been handled, so one sent twice only counts once.
create table if not exists public.vf_time_punches (
  id uuid primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);

-- What the office changed. Kept even if the entry is deleted.
create table if not exists public.vf_time_edits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  entry_id uuid not null,
  before jsonb null,
  after jsonb null,
  reason text not null check (length(trim(reason)) between 1 and 500),
  edited_by_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists vf_time_edits_idx on public.vf_time_edits (entry_id, created_at);

create table if not exists public.vf_pay_settings (
  user_id uuid primary key references public.vf_staff (user_id) on delete cascade,
  workspace_id uuid not null,
  adp_file_number text not null default '',
  -- With payroll taxes and insurance, for job costs. Not what they're paid.
  hourly_cost numeric(8, 2) null check (hourly_cost >= 0)
);

-- False for a login that's only for testing: it can clock in, but is never paid.
alter table public.vf_pay_settings add column if not exists in_payroll boolean not null default true;

create table if not exists public.vf_time_settings (
  workspace_id uuid primary key,
  pay_frequency text not null default 'weekly' check (pay_frequency in ('weekly', 'biweekly', 'semimonthly', 'monthly')),
  -- 0 is Sunday.
  week_start int not null default 0 check (week_start between 0 and 6),
  overtime_after numeric(5, 2) not null default 40 check (overtime_after > 0)
);
-- What part of a job it was, like Holes. As it was called then, since the list changes.
alter table public.vf_time_entries add column if not exists task text null check (length(task) between 1 and 40);
-- The last six are only for the office.
alter table public.vf_time_entries drop constraint if exists vf_time_entries_kind_check;
alter table public.vf_time_entries add constraint vf_time_entries_kind_check check (kind in ('job', 'shop', 'drive', 'break', 'lunch', 'landfill', 'estimate', 'delivery', 'maintenance', 'office', 'app'));
-- between: driving to the first stop of the day and home from the last isn't paid.
alter table public.vf_time_settings add column if not exists drive_paid text not null default 'between' check (drive_paid in ('all', 'between'));

-- The parts of a job to pick from, in order. The office changes them.
alter table public.vf_time_settings add column if not exists tasks text[] not null
  default array['Tear out', 'Layout', 'Holes', 'Posts', 'Rails standard', 'Rails picture framed', 'Framing', 'Pickets', 'Trim', 'Gates', 'Clean up'];

-- For ADP RUN's Time Sheet Import file.
create table if not exists public.vf_adp_settings (
  workspace_id uuid primary key,
  company_code text not null default '',
  regular_code text not null default 'REG',
  overtime_code text not null default 'OVT'
);

create table if not exists public.vf_time_exports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  first_day date not null,
  last_day date not null check (last_day >= first_day),
  exported_by_name text not null,
  created_at timestamptz not null default now(),
  -- Something in it was changed after the file was made.
  changed_at timestamptz null
);

do $$
declare t text;
begin
  foreach t in array array['vf_time_entries', 'vf_time_punches', 'vf_time_edits', 'vf_pay_settings', 'vf_time_settings', 'vf_time_exports', 'vf_adp_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public.vf_my_workspace()
returns uuid language sql stable security definer set search_path = '' as $$
  select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active;
$$;

-- Read only. Every change goes through the functions below.
grant select on public.vf_time_entries, public.vf_time_edits, public.vf_pay_settings, public.vf_time_settings, public.vf_time_exports, public.vf_adp_settings to authenticated;
drop policy if exists "See" on public.vf_time_entries;
create policy "See" on public.vf_time_entries for select to authenticated
  using (workspace_id = (select public.vf_my_workspace()) and ((select public.vf_is_office()) or user_id = auth.uid()));
do $$
declare t text;
begin
  foreach t in array array['vf_time_edits', 'vf_pay_settings', 'vf_time_settings', 'vf_time_exports', 'vf_adp_settings'] loop
    execute format('drop policy if exists "Office" on public.%I', t);
    execute format('create policy "Office" on public.%I for select to authenticated
      using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()))', t);
  end loop;
end $$;
-- The crew needs to know which day their week starts.
drop policy if exists "Office" on public.vf_time_settings;
drop policy if exists "See" on public.vf_time_settings;
create policy "See" on public.vf_time_settings for select to authenticated using (workspace_id = (select public.vf_my_workspace()));

-- A change inside a pay period that was already sent to payroll.
create or replace function public.vf_mark_export_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  e record;
begin
  if tg_op = 'UPDATE' and (old.in_at, old.out_at, old.user_id) is not distinct from (new.in_at, new.out_at, new.user_id) then
    return null;
  end if;
  for e in select v.workspace_id, v.in_at, v.out_at from (values (old.workspace_id, old.in_at, old.out_at), (new.workspace_id, new.in_at, new.out_at)) v (workspace_id, in_at, out_at) where v.in_at is not null loop
    update public.vf_time_exports x set changed_at = now()
    where x.workspace_id = e.workspace_id and x.changed_at is null
      and (e.in_at at time zone 'America/New_York')::date <= x.last_day
      and (coalesce(e.out_at, e.in_at) at time zone 'America/New_York')::date >= x.first_day;
  end loop;
  return null;
end $$;
drop trigger if exists vf_mark_export_changed on public.vf_time_entries;
create trigger vf_mark_export_changed after insert or update or delete on public.vf_time_entries
  for each row execute function public.vf_mark_export_changed();

-- Clocks the person signed in in or out. The office's own time is only for job costs. p_action: 'in' (also switches jobs) or
-- 'out'. p_at is the phone's time, used only when the tap was sent late.
drop function if exists public.vf_punch(uuid, text, text, text, timestamptz, double precision, double precision, double precision);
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

-- Adds a missed shift (p_id null) or corrects one. Takes back any approval.
drop function if exists public.vf_edit_time(uuid, uuid, text, text, timestamptz, timestamptz, text);
create or replace function public.vf_edit_time(p_id uuid, p_user uuid, p_kind text, p_job text, p_in timestamptz, p_out timestamptz, p_reason text, p_task text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  who public.vf_staff;
  old_row public.vf_time_entries;
  new_row public.vf_time_entries;
  jname text;
  part text := case when p_kind = 'job' then nullif(left(trim(p_task), 40), '') end;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'reason_needed';
  end if;
  if p_id is not null then
    select * into old_row from public.vf_time_entries e where e.id = p_id and e.workspace_id = me.workspace_id;
    if old_row.id is null then
      raise exception 'entry_gone';
    end if;
    p_user := old_row.user_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vf_punch' || p_user::text, 0));
  if p_id is not null then
    -- Again, now that no one else can be changing it.
    select * into old_row from public.vf_time_entries e where e.id = p_id;
  end if;
  select * into who from public.vf_staff s where s.user_id = p_user and s.workspace_id = me.workspace_id;
  if who.user_id is null and old_row.id is null then
    raise exception 'no_such_person';
  end if;
  if who.role = 'crew' and p_kind not in ('job', 'shop', 'drive', 'break', 'lunch') then
    raise exception 'bad_punch';
  end if;
  if p_in is null or p_in > now() or p_out > now() or p_out <= p_in or p_out - p_in > interval '24 hours' or (p_out is null and p_id is null) then
    raise exception 'bad_times';
  end if;
  if p_kind = 'job' then
    select coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), q.project_address, 'Job') into jname
    from public.vf_quotes q where q.workspace_id = me.workspace_id and q.id = p_job;
    -- Its quote may have been deleted since.
    jname := coalesce(jname, case when old_row.job_id = p_job then old_row.job_name end);
    if jname is null then
      raise exception 'job_gone';
    end if;
  end if;
  if exists (
    select 1 from public.vf_time_entries e
    where e.user_id = p_user and e.id is distinct from p_id
      and e.in_at < coalesce(p_out, 'infinity') and coalesce(e.out_at, 'infinity') > p_in
  ) then
    raise exception 'overlaps';
  end if;

  if p_id is null then
    insert into public.vf_time_entries (workspace_id, user_id, name, kind, job_id, job_name, task, in_at, out_at)
    values (me.workspace_id, p_user, who.name, p_kind, case when p_kind = 'job' then p_job end, jname, part, p_in, p_out)
    returning * into new_row;
  else
    update public.vf_time_entries e set kind = p_kind, job_id = case when p_kind = 'job' then p_job end, job_name = jname, task = part, in_at = p_in, out_at = p_out,
      approved_at = null, approved_by_name = null
    where e.id = p_id returning * into new_row;
  end if;
  insert into public.vf_time_edits (workspace_id, entry_id, before, after, reason, edited_by_name)
  values (me.workspace_id, new_row.id, case when old_row.id is not null then to_jsonb(old_row) end, to_jsonb(new_row), trim(p_reason), me.name);
  return new_row.id;
end $$;

create or replace function public.vf_delete_time(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  old_row public.vf_time_entries;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'reason_needed';
  end if;
  delete from public.vf_time_entries e where e.id = p_id and e.workspace_id = me.workspace_id returning * into old_row;
  if old_row.id is null then
    raise exception 'entry_gone';
  end if;
  insert into public.vf_time_edits (workspace_id, entry_id, before, reason, edited_by_name) values (me.workspace_id, p_id, to_jsonb(old_row), trim(p_reason), me.name);
end $$;

-- By entry, with the hours that were on screen: one that changed since isn't approved.
create or replace function public.vf_approve_time(p_entries jsonb, p_approve boolean)
returns int language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  n int;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_time_entries e set
    approved_at = case when p_approve then now() end,
    approved_by_name = case when p_approve then me.name end
  from jsonb_to_recordset(p_entries) as x (id uuid, in_at timestamptz, out_at timestamptz)
  where e.id = x.id and e.workspace_id = me.workspace_id and e.out_at is not null and e.in_at = x.in_at and e.out_at = x.out_at;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.vf_set_pay(p_user uuid, p_file_number text, p_hourly_cost numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_pay_settings (user_id, workspace_id, adp_file_number, hourly_cost)
  select s.user_id, s.workspace_id, trim(coalesce(p_file_number, '')), p_hourly_cost
  from public.vf_staff s where s.user_id = p_user and s.workspace_id = public.vf_my_workspace()
  on conflict (user_id) do update set adp_file_number = excluded.adp_file_number, hourly_cost = excluded.hourly_cost;
  if not found then
    raise exception 'no_such_person';
  end if;
end $$;

create or replace function public.vf_set_in_payroll(p_user uuid, p_in boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_pay_settings (user_id, workspace_id, in_payroll)
  select s.user_id, s.workspace_id, p_in from public.vf_staff s where s.user_id = p_user and s.workspace_id = public.vf_my_workspace()
  on conflict (user_id) do update set in_payroll = excluded.in_payroll;
  if not found then
    raise exception 'no_such_person';
  end if;
end $$;

drop function if exists public.vf_set_time_settings(text, int, numeric);
create or replace function public.vf_set_time_settings(p_pay_frequency text, p_week_start int, p_overtime_after numeric, p_drive_paid text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_time_settings as t (workspace_id, pay_frequency, week_start, overtime_after, drive_paid)
  values (public.vf_my_workspace(), p_pay_frequency, p_week_start, p_overtime_after, coalesce(p_drive_paid, 'between'))
  on conflict (workspace_id) do update set pay_frequency = excluded.pay_frequency, week_start = excluded.week_start, overtime_after = excluded.overtime_after,
    drive_paid = coalesce(p_drive_paid, t.drive_paid);
end $$;

create or replace function public.vf_set_work_tasks(p_tasks text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  list text[];
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- In the order given, without blanks or the same one twice.
  select coalesce(array_agg(x.label order by x.first), '{}') into list
  from (select left(trim(t.label), 40) as label, min(t.at) as first from unnest(p_tasks) with ordinality t (label, at) where trim(t.label) <> '' group by 1) x;
  if cardinality(list) > 60 then
    raise exception 'too_many';
  end if;
  insert into public.vf_time_settings (workspace_id, tasks) values (public.vf_my_workspace(), list)
  on conflict (workspace_id) do update set tasks = excluded.tasks;
end $$;

create or replace function public.vf_set_adp(p_company_code text, p_regular_code text, p_overtime_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_adp_settings (workspace_id, company_code, regular_code, overtime_code)
  values (public.vf_my_workspace(), trim(p_company_code), trim(p_regular_code), trim(p_overtime_code))
  on conflict (workspace_id) do update set company_code = excluded.company_code, regular_code = excluded.regular_code, overtime_code = excluded.overtime_code;
end $$;

-- Notes that a week's file was made. p_entries is how many shifts it was made from:
-- one added, reopened or not approved since then stops it.
create or replace function public.vf_record_export(p_first date, p_last date, p_entries int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  total int;
  ready int;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- So nothing can change between the check and the note.
  lock table public.vf_time_entries in share mode;
  select count(*), count(*) filter (where e.out_at is not null and e.approved_at is not null) into total, ready
  from public.vf_time_entries e
  join public.vf_staff s on s.user_id = e.user_id and s.role = 'crew'
  where e.workspace_id = me.workspace_id
    and not exists (select 1 from public.vf_pay_settings p where p.user_id = e.user_id and not p.in_payroll)
    and (e.in_at at time zone 'America/New_York')::date <= p_last
    and (coalesce(e.out_at, now()) at time zone 'America/New_York')::date >= p_first;
  if total <> ready or total <> p_entries then
    raise exception 'hours_changed';
  end if;
  insert into public.vf_time_exports (workspace_id, first_day, last_day, exported_by_name) values (me.workspace_id, p_first, p_last, me.name);
end $$;

-- Hours so far on one job. cost is null for anyone whose hourly cost isn't set.
create or replace function public.vf_job_hours(p_job text)
returns table (user_id uuid, name text, hours numeric, cost numeric, on_now boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select e.user_id, max(e.name), round(sum(h.hrs), 2), round(sum(h.hrs) * max(p.hourly_cost), 2), bool_or(e.out_at is null)
    from public.vf_time_entries e
    cross join lateral (select (extract(epoch from coalesce(e.out_at, now()) - e.in_at) / 3600)::numeric as hrs) h
    left join public.vf_pay_settings p on p.user_id = e.user_id
    where e.workspace_id = public.vf_my_workspace() and e.job_id = p_job
    group by e.user_id
    order by 2;
end $$;

-- Phones of anyone still on the clock at 6 PM. Same proof as the morning notes, and
-- each shift is only handed over once.
create or replace function public.vf_take_clock_reminders(p_token text)
returns table (entry_id uuid, job_name text, in_at timestamptz, endpoint text, user_id uuid, role text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if extract(hour from now() at time zone 'America/New_York') < 18 then
    return;
  end if;
  return query
    with due as (
      update public.vf_time_entries e set reminded_at = now()
      where e.out_at is null and e.reminded_at is null and e.in_at < now() - interval '1 hour'
      returning e.*
    )
    select d.id, coalesce(d.job_name || coalesce(': ' || d.task, ''), initcap(case when d.kind in ('office', 'app') then d.kind || ' work' else d.kind end)), d.in_at, p.endpoint, p.user_id, s.role, p.p256dh, p.auth
    from due d
    join public.vf_staff s on s.user_id = d.user_id and s.active
    join public.vf_push_subscriptions p on p.user_id = d.user_id;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'vf_my_workspace', 'vf_mark_export_changed', 'vf_punch', 'vf_edit_time', 'vf_delete_time', 'vf_approve_time', 'vf_set_pay',
      'vf_set_time_settings', 'vf_set_work_tasks', 'vf_set_in_payroll', 'vf_set_adp', 'vf_record_export', 'vf_job_hours', 'vf_take_clock_reminders')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name = 'vf_take_clock_reminders' then
      execute format('grant execute on function %s to anon', f.sig);
    elsif f.name <> 'vf_mark_export_changed' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

commit;
