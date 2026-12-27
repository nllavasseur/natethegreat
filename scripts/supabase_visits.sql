-- Going back to a customer's site, for a quote in any status. Run once. Safe to run again.

begin;

create table if not exists public.vf_site_visits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  quote_id text not null,
  at timestamptz not null,
  who text null check (who in ('nate', 'cam')),
  -- As they were when it was added, for a quote the calendar hasn't loaded.
  name text not null default '',
  title text not null default '',
  address text not null default '',
  phone text not null default '',
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists vf_site_visits_at_idx on public.vf_site_visits (workspace_id, at);

create or replace function public.vf_stamp_site_visit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.workspace_id, s.name into new.workspace_id, new.created_by_name from public.vf_staff s where s.user_id = auth.uid() and s.active;
  return new;
end $$;
revoke all on function public.vf_stamp_site_visit() from public, anon, authenticated;
drop trigger if exists vf_stamp_site_visit on public.vf_site_visits;
create trigger vf_stamp_site_visit before insert on public.vf_site_visits
  for each row execute function public.vf_stamp_site_visit();

alter table public.vf_site_visits enable row level security;
revoke all on public.vf_site_visits from anon, authenticated;
grant select, delete on public.vf_site_visits to authenticated;
grant insert (quote_id, at, who, name, title, address, phone), update (at, who) on public.vf_site_visits to authenticated;
drop policy if exists "Office" on public.vf_site_visits;
create policy "Office" on public.vf_site_visits for all to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid()))
  with check ((select public.vf_is_office()) and workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid()));

commit;
