-- Customers already followed up with, so they leave everyone's Follow up list for a
-- while. Run once. Safe to run again.

begin;

create table if not exists public.vf_follow_ups (
  workspace_id uuid not null,
  quote_id text not null,
  -- Off the list until then. Null: for good.
  until timestamptz null,
  by_name text not null,
  at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);
alter table public.vf_follow_ups enable row level security;
revoke all on public.vf_follow_ups from anon, authenticated;
grant select on public.vf_follow_ups to authenticated;
drop policy if exists "Office" on public.vf_follow_ups;
create policy "Office" on public.vf_follow_ups for select to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid()));

-- p_days: how long to leave them alone. 0 puts them back on the list, null is for good.
create or replace function public.vf_follow_up(p_quote text, p_days int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office';
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_days = 0 then
    delete from public.vf_follow_ups f where f.workspace_id = me.workspace_id and f.quote_id = p_quote;
    return;
  end if;
  insert into public.vf_follow_ups (workspace_id, quote_id, until, by_name)
  values (me.workspace_id, p_quote, now() + make_interval(days => p_days), me.name)
  on conflict (workspace_id, quote_id) do update set until = excluded.until, by_name = excluded.by_name, at = now();
end $$;
revoke all on function public.vf_follow_up(text, int) from public, anon;
grant execute on function public.vf_follow_up(text, int) to authenticated;

commit;
