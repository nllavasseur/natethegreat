-- Quotes emptied out of the trash. The quote itself is kept, with its payments,
-- contracts, photos and hours. Run once, after scripts/supabase_crew.sql. Safe to run again.

begin;

create table if not exists public.vf_cleared_quotes (
  workspace_id uuid not null,
  quote_id text not null,
  by_name text not null,
  at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);
alter table public.vf_cleared_quotes enable row level security;
revoke all on public.vf_cleared_quotes from anon, authenticated;
grant select on public.vf_cleared_quotes to authenticated;
drop policy if exists "Office" on public.vf_cleared_quotes;
create policy "Office" on public.vf_cleared_quotes for select to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid()));

create or replace function public.vf_clear_quotes(p_quotes text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_cleared_quotes (workspace_id, quote_id, by_name)
  select distinct me.workspace_id, q, me.name from unnest(p_quotes) q where q <> ''
  on conflict do nothing;
end $$;
revoke all on function public.vf_clear_quotes(text[]) from public, anon;
grant execute on function public.vf_clear_quotes(text[]) to authenticated;

commit;
