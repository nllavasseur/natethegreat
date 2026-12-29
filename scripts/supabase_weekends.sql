-- The Saturdays and Sundays picked as work days. Every job can use them. Run once, after
-- scripts/supabase_time.sql, then scripts/supabase_alerts.sql again. Safe to run again.

begin;

create table if not exists public.vf_weekend_days (
  workspace_id uuid not null,
  day date not null check (extract(isodow from day) in (6, 7)),
  picked_by_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (workspace_id, day)
);
alter table public.vf_weekend_days enable row level security;
revoke all on public.vf_weekend_days from anon, authenticated;
grant select on public.vf_weekend_days to authenticated;
drop policy if exists "See" on public.vf_weekend_days;
create policy "See" on public.vf_weekend_days for select to authenticated
  using (workspace_id = (select public.vf_my_workspace()));

-- Only what changed, so two people picking at once don't undo each other.
create or replace function public.vf_set_weekends(p_on date[], p_off date[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
begin
  if ws is null or not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from public.vf_weekend_days w where w.workspace_id = ws and w.day = any (p_off);
  insert into public.vf_weekend_days (workspace_id, day, picked_by_name)
  select ws, d, (select s.name from public.vf_staff s where s.user_id = auth.uid()) from unnest(p_on) d
  on conflict do nothing;
end $$;
revoke all on function public.vf_set_weekends(date[], date[]) from public, anon, authenticated;
grant execute on function public.vf_set_weekends(date[], date[]) to authenticated;

commit;
