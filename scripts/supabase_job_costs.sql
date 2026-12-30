-- What each job really cost, and how long each part of each style takes. Run once,
-- after scripts/supabase_time.sql. Safe to run again.

begin;

create table if not exists public.vf_job_costs (
  workspace_id uuid not null,
  quote_id text not null,
  -- What was really paid, by kind, like {"materials": 1250.5}. One that isn't here uses the quote's.
  paid jsonb not null default '{}',
  -- What people were paid an hour when it was done, saved just before a raise.
  wages jsonb not null default '{}',
  -- Left out of the averages, like a job no one clocked in to properly.
  left_out boolean not null default false,
  updated_by_name text not null default '',
  updated_at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);
alter table public.vf_job_costs enable row level security;
revoke all on public.vf_job_costs from anon, authenticated;
grant select on public.vf_job_costs to authenticated;
drop policy if exists "Office" on public.vf_job_costs;
create policy "Office" on public.vf_job_costs for select to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()));

-- Receipts, dig tickets and signed contracts. Only the office sees them.
create table if not exists public.vf_job_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  quote_id text not null,
  kind text not null check (kind in ('receipt', 'dig', 'contract', 'other')),
  -- None for a dig ticket that's only a number.
  path text null unique,
  file_name text not null default '' check (length(file_name) <= 200),
  -- A ticket number, or where it was bought.
  label text not null default '' check (length(label) <= 200),
  amount numeric(10, 2) null check (amount >= 0),
  cost_kind text null check (cost_kind in ('materials', 'delivery', 'disposal', 'equipment', 'other')),
  added_by_name text not null,
  created_at timestamptz not null default now(),
  check (path is not null or trim(label) <> '')
);
create index if not exists vf_job_files_idx on public.vf_job_files (workspace_id, quote_id, created_at);

create or replace function public.vf_stamp_job_file()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.workspace_id, s.name, now() into new.workspace_id, new.added_by_name, new.created_at from public.vf_staff s where s.user_id = auth.uid() and s.active;
  return new;
end $$;
drop trigger if exists vf_stamp_job_file on public.vf_job_files;
create trigger vf_stamp_job_file before insert on public.vf_job_files
  for each row execute function public.vf_stamp_job_file();

alter table public.vf_job_files enable row level security;
revoke all on public.vf_job_files from anon, authenticated;
grant select, delete on public.vf_job_files to authenticated;
grant insert (quote_id, kind, path, file_name, label, amount, cost_kind) on public.vf_job_files to authenticated;
drop policy if exists "Office" on public.vf_job_files;
create policy "Office" on public.vf_job_files for all to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()))
  with check ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()) and (path is null or starts_with(path, quote_id || '/')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-files', 'job-files', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false;
drop policy if exists "Job files: office" on storage.objects;
create policy "Job files: office" on storage.objects for all to authenticated
  using (bucket_id = 'job-files' and (select public.vf_is_office()))
  with check (bucket_id = 'job-files' and (select public.vf_is_office()));

-- When each amount was typed in. An expense added after that goes on top of it; one from
-- before was already in it. Amounts from before this count everything up to now.
alter table public.vf_job_costs add column if not exists typed_at jsonb not null default '{}';
update public.vf_job_costs c set typed_at = (select jsonb_object_agg(k, now()) from jsonb_object_keys(c.paid) k)
where c.typed_at = '{}' and c.paid <> '{}';

-- p_amount null goes back to the quote's.
create or replace function public.vf_set_job_cost(p_job text, p_kind text, p_amount numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_kind not in ('materials', 'delivery', 'disposal', 'equipment', 'other') or p_amount < 0 or p_amount > 1000000 then
    raise exception 'bad_cost';
  end if;
  if not exists (select 1 from public.vf_quotes q where q.workspace_id = me.workspace_id and q.id = p_job) then
    raise exception 'job_gone';
  end if;
  insert into public.vf_job_costs as c (workspace_id, quote_id, paid, typed_at, updated_by_name)
  values (me.workspace_id, p_job, case when p_amount is null then '{}' else jsonb_build_object(p_kind, p_amount) end,
    case when p_amount is null then '{}' else jsonb_build_object(p_kind, now()) end, me.name)
  on conflict (workspace_id, quote_id) do update set
    paid = case when p_amount is null then c.paid - p_kind else c.paid || jsonb_build_object(p_kind, p_amount) end,
    typed_at = case when p_amount is null then c.typed_at - p_kind else c.typed_at || jsonb_build_object(p_kind, now()) end,
    updated_by_name = me.name, updated_at = now();
end $$;

create or replace function public.vf_leave_out_job(p_job text, p_out boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_job_costs (workspace_id, quote_id, left_out, updated_by_name) values (me.workspace_id, p_job, p_out, me.name)
  on conflict (workspace_id, quote_id) do update set left_out = excluded.left_out, updated_by_name = me.name, updated_at = now();
end $$;

-- Someone paid the same every week, whatever they work on. Each week's pay is split over
-- every hour they clocked that week, so a job carries its share.
alter table public.vf_pay_settings add column if not exists weekly_salary numeric(10, 2) null check (weekly_salary >= 0);
create or replace function public.vf_set_salary(p_user uuid, p_weekly numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_pay_settings (user_id, workspace_id, weekly_salary)
  select s.user_id, s.workspace_id, p_weekly from public.vf_staff s where s.user_id = p_user and s.workspace_id = public.vf_my_workspace()
  on conflict (user_id) do update set weekly_salary = excluded.weekly_salary;
  if not found then
    raise exception 'no_such_person';
  end if;
end $$;

-- A raise doesn't change what finished jobs cost.
create or replace function public.vf_keep_job_wages()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.hourly_cost is not null and new.hourly_cost is distinct from old.hourly_cost then
    insert into public.vf_job_costs as c (workspace_id, quote_id, wages)
    select distinct e.workspace_id, e.job_id, jsonb_build_object(e.user_id::text, old.hourly_cost)
    from public.vf_time_entries e
    join public.vf_quotes q on q.workspace_id = e.workspace_id and q.id = e.job_id and q.status = 'complete'
    where e.user_id = new.user_id
    -- One saved earlier wins.
    on conflict (workspace_id, quote_id) do update set wages = excluded.wages || c.wages;
  end if;
  return new;
end $$;
drop trigger if exists vf_keep_job_wages on public.vf_pay_settings;
create trigger vf_keep_job_wages after update on public.vf_pay_settings
  for each row execute function public.vf_keep_job_wages();

-- Every finished job someone clocked in to: its hours by part, and what's needed to
-- tell its style and size.
create or replace function public.vf_job_times()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id,
      'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), q.project_address, 'Job'),
      'last_day', h.last_day,
      'left_out', coalesce(c.left_out, false),
      'parts', h.parts,
      'people', h.people,
      'job', jsonb_build_object(
        'segments', q.data -> 'segments',
        'selectedStyle', q.selected_style,
        'comboCards', (select jsonb_agg(jsonb_build_object('selectedStyle', k -> 'selectedStyle'))
          from jsonb_array_elements(case when jsonb_typeof(q.data -> 'comboCards') = 'array' then q.data -> 'comboCards' else '[]' end) k),
        'takeoffMaterials', (select jsonb_agg(jsonb_build_object('name', m -> 'name', 'qty', m -> 'qty', 'section', m -> 'section'))
          from jsonb_array_elements(case when jsonb_typeof(q.data -> 'takeoffMaterials') = 'array' then q.data -> 'takeoffMaterials' else '[]' end) m))
    ) order by h.last_day desc)
    from (
      select t.job_id, max(t.last_day) as last_day, jsonb_object_agg(t.part, t.hours) as parts, max(t.people) as people
      from (
        select e.job_id, coalesce(e.task, '') as part,
          sum(extract(epoch from e.out_at - e.in_at)) / 3600.0 as hours,
          max((e.out_at at time zone 'America/New_York')::date) as last_day,
          (select count(distinct x.user_id) from public.vf_time_entries x where x.job_id = e.job_id and x.workspace_id = e.workspace_id
            and not exists (select 1 from public.vf_pay_settings p where p.user_id = x.user_id and not p.in_payroll)) as people
        from public.vf_time_entries e
        where e.workspace_id = public.vf_my_workspace() and e.job_id is not null and e.out_at is not null
          and not exists (select 1 from public.vf_pay_settings p where p.user_id = e.user_id and not p.in_payroll)
        group by e.workspace_id, e.job_id, coalesce(e.task, '')
      ) t group by t.job_id
    ) h
    join public.vf_quotes q on q.workspace_id = public.vf_my_workspace() and q.id = h.job_id and q.status = 'complete'
    left join public.vf_job_costs c on c.workspace_id = q.workspace_id and c.quote_id = q.id
  ), '[]'::jsonb);
end $$;

-- Every finished, sold and pending job in one list: what was charged, what it cost, its hours and its size.
-- The overtime and drive rules match lib/jobCost.ts and lib/timeMath.ts.
create or replace function public.vf_job_numbers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    with rules as materialized (
      select coalesce(max(t.week_start), 0) as week_start, coalesce(max(t.overtime_after), 40) as overtime_after, coalesce(max(t.drive_paid), 'between') as drive_paid
      from public.vf_time_settings t where t.workspace_id = ws
    ), shifts as (
      select e.*, (e.in_at at time zone 'America/New_York')::date as day, extract(epoch from e.out_at - e.in_at)::numeric / 3600 as hours
      from public.vf_time_entries e
      where e.workspace_id = ws and e.out_at is not null and e.kind <> 'lunch' -- isn't paid
        and not exists (select 1 from public.vf_pay_settings p where p.user_id = e.user_id and not p.in_payroll)
    ), stops as (
      select s.*, s.day - ((extract(dow from s.day)::int - r.week_start + 7) % 7) as week, min(s.in_at) filter (where s.kind <> 'drive') over d as first_stop, max(s.in_at) filter (where s.kind <> 'drive') over d as last_stop
      from shifts s cross join rules r window d as (partition by s.user_id, s.day)
    ), weeks as (
      select s.user_id, s.week, sum(s.hours) as hours from stops s group by 1, 2
    ), paid_time as (
      select s.*, sum(s.hours) over (partition by s.user_id, s.week order by s.in_at, s.id) as so_far, r.overtime_after
      from stops s cross join rules r
      where not (r.drive_paid = 'between' and s.kind = 'drive' and s.first_stop is not null and (s.in_at < s.first_stop or s.in_at > s.last_stop))
    ), costed as (
      select t.job_id, t.task, t.user_id, t.name, t.day, t.hours,
        case when f.role = 'crew' then least(t.hours, greatest(0, t.so_far - t.overtime_after)) else 0 end as overtime,
        p.weekly_salary is not null as is_salaried,
        case when p.weekly_salary is not null then p.weekly_salary / nullif(k.hours, 0) else coalesce((c.wages ->> t.user_id::text)::numeric, p.hourly_cost) end as wage
      from paid_time t
      join weeks k on k.user_id = t.user_id and k.week = t.week
      left join public.vf_staff f on f.user_id = t.user_id
      left join public.vf_pay_settings p on p.user_id = t.user_id
      left join public.vf_job_costs c on c.workspace_id = ws and c.quote_id = t.job_id
      where t.job_id is not null
    ), worked as (
      select w.job_id, sum(w.hours) as hours, sum((w.hours + w.overtime * 0.5) * w.wage) as wages, sum(w.hours * w.wage) filter (where w.is_salaried) as salary, max(w.day) as last_day,
        count(distinct w.user_id) as people, count(distinct w.user_id) filter (where w.wage is null) as no_wage
      from costed w group by w.job_id
    ), parts as (
      select x.job_id, jsonb_object_agg(x.part, x.hours) as parts, jsonb_object_agg(x.part, x.cost) as part_costs
      from (select w.job_id, coalesce(w.task, '') as part, sum(w.hours) as hours,
        sum((w.hours + w.overtime * 0.5) * coalesce(w.wage, 0)) as cost from costed w group by 1, 2) x group by x.job_id
    ), receipts as (
      select x.quote_id, jsonb_object_agg(x.cost_kind, x.amount) as receipts, jsonb_object_agg(x.cost_kind, x.since) as since
      from (select f.quote_id, f.cost_kind, sum(f.amount) as amount,
          coalesce(sum(f.amount) filter (where f.created_at > (k.typed_at ->> f.cost_kind)::timestamptz), 0) as since
        from public.vf_job_files f left join public.vf_job_costs k on k.workspace_id = ws and k.quote_id = f.quote_id where f.workspace_id = ws and f.cost_kind is not null and f.amount is not null group by 1, 2) x group by x.quote_id
    )
    select jsonb_agg(jsonb_build_object(
      'id', q.id,
      'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), q.project_address, 'Job'),
      'address', coalesce(q.project_address, ''),
      'status', q.status,
      -- The last day worked for a finished one, or when it's set to start. Blank without a date.
      'day', coalesce(case when q.status = 'complete' then w.last_day::text end, case when q.status <> 'pending' then coalesce(j.start_date::text, nullif(left(q.data ->> 'startDate', 10), ''), nullif(left(q.data ->> 'installDate', 10), '')) end,
        case when q.status = 'complete' then (q.updated_at at time zone 'America/New_York')::date::text end, ''),
      'left_out', coalesce(c.left_out, false),
      'hours', coalesce(w.hours, 0), 'wages', coalesce(w.wages, 0), 'salary', coalesce(w.salary, 0), 'part_costs', coalesce(t.part_costs, '{}'), 'people', coalesce(w.people, 0), 'no_wage', coalesce(w.no_wage, 0),
      'parts', coalesce(t.parts, '{}'), 'paid', coalesce(c.paid, '{}'), 'receipts', coalesce(r.receipts, '{}'), 'since', coalesce(r.since, '{}'),
      'job', jsonb_build_object(
        'totals', q.totals,
        'tenPercentDiscountEnabled', q.data -> 'tenPercentDiscountEnabled',
        'materialUnitPrices', jsonb_build_object('Materials & expenses markup %', q.data -> 'materialUnitPrices' -> 'Materials & expenses markup %'),
        'selectedStyle', jsonb_build_object('name', q.selected_style -> 'name'),
        'comboCards', (select jsonb_agg(jsonb_build_object('selectedStyle', jsonb_build_object('name', k -> 'selectedStyle' -> 'name'))) from jsonb_array_elements(public.vf_list(q.data -> 'comboCards')) k),
        'segments', (select jsonb_agg(jsonb_build_object('length', g -> 'length', 'removal', g -> 'removal', 'removed', g -> 'removed', 'gate', g -> 'gate', 'gateType', g -> 'gateType')) from jsonb_array_elements(public.vf_list(q.data -> 'segments')) g),
        'items', (select jsonb_agg(jsonb_build_object('section', 'materials', 'name', i -> 'name', 'qty', i -> 'qty', 'lineTotal', i -> 'lineTotal')) from jsonb_array_elements(public.vf_list(q.data -> 'items')) i
          where i ->> 'section' = 'materials' and jsonb_array_length(public.vf_list(q.data -> 'takeoffMaterials')) = 0),
        'takeoffMaterials', (select jsonb_agg(jsonb_build_object('section', i -> 'section', 'name', i -> 'name', 'qty', i -> 'qty', 'lineTotal', i -> 'lineTotal')) from jsonb_array_elements(public.vf_list(q.data -> 'takeoffMaterials')) i),
        'takeoffManualItems', (select jsonb_agg(jsonb_build_object('section', i -> 'section', 'name', i -> 'name', 'qty', i -> 'qty', 'lineTotal', i -> 'lineTotal')) from jsonb_array_elements(public.vf_list(q.data -> 'takeoffManualItems')) i))
    ))
    from public.vf_quotes q
    left join public.vf_jobs j on j.workspace_id = q.workspace_id and j.quote_id = q.id
    left join worked w on w.job_id = q.id
    left join parts t on t.job_id = q.id
    left join receipts r on r.quote_id = q.id
    left join public.vf_job_costs c on c.workspace_id = ws and c.quote_id = q.id
    where q.workspace_id = ws and q.status in ('complete', 'sold', 'pending') and not starts_with(q.id, 'vf_')
  ), '[]'::jsonb);
end $$;

revoke all on function public.vf_set_salary(uuid, numeric), public.vf_set_job_cost(text, text, numeric), public.vf_leave_out_job(text, boolean), public.vf_keep_job_wages(), public.vf_stamp_job_file(), public.vf_job_times(), public.vf_job_numbers() from public, anon, authenticated;
grant execute on function public.vf_set_salary(uuid, numeric), public.vf_set_job_cost(text, text, numeric), public.vf_leave_out_job(text, boolean), public.vf_job_times(), public.vf_job_numbers() to authenticated;

commit;
