-- Bills, and what the crew was paid each month. Run once, after
-- scripts/supabase_job_costs.sql. Safe to run again.

begin;

create table if not exists public.vf_bills (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  amount numeric(10, 2) not null check (amount >= 0),
  -- Months between payments. 0 is one time.
  every_months int not null default 1 check (every_months in (0, 1, 3, 6, 12)),
  -- The first of the month it starts in, and of the last month it counts for.
  first_month date not null check (extract(day from first_month) = 1),
  last_month date null check (extract(day from last_month) = 1),
  updated_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists vf_bills_idx on public.vf_bills (workspace_id);
alter table public.vf_bills enable row level security;
revoke all on public.vf_bills from anon, authenticated;
grant select on public.vf_bills to authenticated;
drop policy if exists "Office" on public.vf_bills;
create policy "Office" on public.vf_bills for select to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()));

-- p_from: a changed bill keeps its old amount before this month. Null fixes every month.
create or replace function public.vf_save_bill(p_id uuid, p_name text, p_amount numeric, p_every int, p_first date, p_from date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
  was public.vf_bills;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  p_first := date_trunc('month', p_first)::date;
  p_from := date_trunc('month', p_from)::date;
  if p_id is null then
    insert into public.vf_bills (workspace_id, name, amount, every_months, first_month, updated_by_name)
    values (me.workspace_id, trim(p_name), p_amount, p_every, p_first, me.name);
    return;
  end if;
  select * into was from public.vf_bills b where b.id = p_id and b.workspace_id = me.workspace_id for update;
  if was.id is null then
    raise exception 'bill_gone';
  end if;
  if p_from is null or p_from <= was.first_month then
    update public.vf_bills b set name = trim(p_name), amount = p_amount, every_months = p_every, first_month = p_first, updated_by_name = me.name where b.id = p_id;
    return;
  end if;
  -- One paid every few months keeps its place in the cycle.
  if was.every_months > 1 and p_every = was.every_months then
    while ((extract(year from p_from) - extract(year from was.first_month)) * 12 + extract(month from p_from) - extract(month from was.first_month))::int % was.every_months <> 0 loop
      p_from := (p_from + interval '1 month')::date;
    end loop;
  end if;
  update public.vf_bills b set last_month = (p_from - interval '1 month')::date where b.id = p_id;
  insert into public.vf_bills (workspace_id, name, amount, every_months, first_month, last_month, updated_by_name)
  values (me.workspace_id, trim(p_name), p_amount, p_every, p_from, was.last_month, me.name);
end $$;

-- p_last: the last month it counts for. Null deletes it from every month.
create or replace function public.vf_end_bill(p_id uuid, p_last date default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  p_last := date_trunc('month', p_last)::date;
  delete from public.vf_bills b where b.id = p_id and b.workspace_id = public.vf_my_workspace() and (p_last is null or p_last < b.first_month);
  update public.vf_bills b set last_month = p_last where b.id = p_id and b.workspace_id = public.vf_my_workspace() and p_last is not null;
end $$;

-- What the crew earned each month, for everything they clocked and not just jobs. The
-- same overtime and drive rules as vf_job_numbers.
create or replace function public.vf_month_wages()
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
      join public.vf_staff f on f.user_id = e.user_id and f.role = 'crew'
      where e.workspace_id = ws and e.out_at is not null and e.kind <> 'lunch' -- isn't paid
        and not exists (select 1 from public.vf_pay_settings p where p.user_id = e.user_id and (not p.in_payroll or p.weekly_salary is not null))
    ), stops as (
      select s.*, min(s.in_at) filter (where s.kind <> 'drive') over d as first_stop, max(s.in_at) filter (where s.kind <> 'drive') over d as last_stop
      from shifts s window d as (partition by s.user_id, s.day)
    ), paid_time as (
      select s.*, sum(s.hours) over (partition by s.user_id, s.day - ((extract(dow from s.day)::int - r.week_start + 7) % 7) order by s.in_at, s.id) as so_far, r.overtime_after
      from stops s cross join rules r
      where not (r.drive_paid = 'between' and s.kind = 'drive' and s.first_stop is not null and (s.in_at < s.first_stop or s.in_at > s.last_stop))
    )
    select jsonb_object_agg(x.month, jsonb_build_object('wages', x.wages, 'hours', x.hours, 'no_wage', x.no_wage))
    from (
      select to_char(t.day, 'YYYY-MM') as month, sum(t.hours) as hours,
        coalesce(sum((t.hours + least(t.hours, greatest(0, t.so_far - t.overtime_after)) * 0.5) * coalesce((c.wages ->> t.user_id::text)::numeric, p.hourly_cost)), 0) as wages,
        count(*) filter (where p.hourly_cost is null) as no_wage
      from paid_time t
      left join public.vf_pay_settings p on p.user_id = t.user_id
      left join public.vf_job_costs c on c.workspace_id = ws and c.quote_id = t.job_id
      group by 1
    ) x
  ), '{}'::jsonb);
end $$;

revoke all on function public.vf_save_bill(uuid, text, numeric, int, date, date), public.vf_end_bill(uuid, date), public.vf_month_wages() from public, anon, authenticated;
grant execute on function public.vf_save_bill(uuid, text, numeric, int, date, date), public.vf_end_bill(uuid, date), public.vf_month_wages() to authenticated;

commit;
