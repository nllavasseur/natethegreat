-- Customers already followed up with, so they leave everyone's Follow up list for a
-- while, and a morning reminder to ask for a review. Run once, after
-- scripts/supabase_crew_notes.sql. Safe to run again.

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

-- Finished jobs the office has been reminded about.
create table if not exists public.vf_review_reminders (
  workspace_id uuid not null,
  quote_id text not null,
  at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);
alter table public.vf_review_reminders enable row level security;
revoke all on public.vf_review_reminders from anon, authenticated;

-- Jobs finished a week ago, with the office's phones. Same proof as the morning
-- notes, not before 7, and each job once. Not ones already asked or swiped away.
create or replace function public.vf_take_review_reminders(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  found_jobs jsonb;
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if extract(hour from now() at time zone 'America/New_York') < 7 then
    return '[]';
  end if;
  with due as (
    insert into public.vf_review_reminders (workspace_id, quote_id)
    select q.workspace_id, q.id from public.vf_quotes q
    where q.status = 'complete' and q.updated_at between now() - interval '30 days' and now() - interval '7 days'
      and not exists (select 1 from public.vf_follow_ups f where f.workspace_id = q.workspace_id and f.quote_id = q.id || ':review')
    on conflict do nothing
    returning workspace_id, quote_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('names', o.names, 'phones', (
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
    from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
    where s.workspace_id = o.workspace_id and s.role = 'office' and s.active))), '[]')
  into found_jobs
  from (
    select d.workspace_id, jsonb_agg(coalesce(nullif(trim(q.customer_name), ''), q.title, 'A customer') order by q.updated_at) as names
    from due d join public.vf_quotes q on q.workspace_id = d.workspace_id and q.id = d.quote_id
    group by d.workspace_id
  ) o;
  return found_jobs;
end $$;
revoke all on function public.vf_take_review_reminders(text) from public, anon, authenticated;
grant execute on function public.vf_take_review_reminders(text) to anon;

commit;
