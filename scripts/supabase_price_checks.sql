-- When each wood price was last checked, so old ones can be pointed out. Run once.
-- Safe to run again.

begin;

create table if not exists public.vf_price_checks (
  workspace_id uuid not null,
  -- Plain lowercase, the way lib/priceChecks.ts writes it.
  name text not null check (length(name) between 1 and 200),
  checked_at timestamptz not null default now(),
  by_name text not null default '',
  primary key (workspace_id, name)
);
alter table public.vf_price_checks enable row level security;
revoke all on public.vf_price_checks from anon, authenticated;
grant select on public.vf_price_checks to authenticated;
drop policy if exists "Office" on public.vf_price_checks;
create policy "Office" on public.vf_price_checks for select to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()));

create or replace function public.vf_check_prices(p_names text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_price_checks as c (workspace_id, name, by_name)
  select public.vf_my_workspace(), n, (select s.name from public.vf_staff s where s.user_id = auth.uid()) from (select distinct unnest(p_names) as n) x where n <> ''
  on conflict (workspace_id, name) do update set checked_at = now(), by_name = excluded.by_name;
end $$;
revoke all on function public.vf_check_prices(text[]) from public, anon, authenticated;
grant execute on function public.vf_check_prices(text[]) to authenticated;

commit;
