-- A morning reminder, every 7 days, to follow up with customers whose quotes are all still pending. Run once, after
-- scripts/supabase_follow_ups.sql. Safe to run again. Changes no quotes.

begin;

-- When the office was last reminded, by the customer's newest pending quote.
create table if not exists public.vf_pending_reminders (
  workspace_id uuid not null,
  quote_id text not null,
  at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);
alter table public.vf_pending_reminders enable row level security;
revoke all on public.vf_pending_reminders from anon, authenticated;

-- Who's due, with the office's phones. Same proof as the morning notes, and not before 7. The same customers as "Waiting on
-- an answer" in lib/followUps.ts: nothing else of theirs is open, sold or finished, and no changes in 7 days. Not ones that
-- were hidden or stopped there, or with no changes in 90 days.
create or replace function public.vf_take_pending_reminders(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  found_customers jsonb;
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if extract(hour from now() at time zone 'America/New_York') < 7 then
    return '[]';
  end if;
  with q as materialized (
    select v.workspace_id, v.id, v.updated_at, trim(coalesce(v.customer_name, '')) as customer, coalesce(v.title, '') as title,
      -- Whichever copy is newer says what it is now.
      lower(coalesce(case when e.updated_at > v.updated_at then e.status end, v.status, 'estimate')) as status,
      least(v.created_at, to_timestamp(nullif(e.created_at_ms, 0) / 1000.0)) as made_at,
      regexp_replace(lower(coalesce(v.customer_name, '')), '[^[:alnum:]]+', '', 'g') as name_key,
      regexp_replace(lower(coalesce(v.project_address, '')), '[^[:alnum:]]+', '', 'g') as place_key,
      case when length(d.digits) >= 7 then d.digits else '' end as phone_key
    from public.vf_quotes v
    left join public.quotes_entries e on e.workspace_id = v.workspace_id and e.draft_id = v.id
    cross join lateral (select regexp_replace(regexp_replace(coalesce(v.phone_number, ''), '\D', '', 'g'), '^1(?=\d{10}$)', '') as digits) d
  ), due as (
    insert into public.vf_pending_reminders as r (workspace_id, quote_id)
    select p.workspace_id, p.id from q p
    where p.status = 'pending' and (p.name_key <> '' or p.phone_key <> '')
      and p.updated_at between now() - interval '90 days' and now() - interval '7 days'
      and not exists (select 1 from public.vf_follow_ups f where f.workspace_id = p.workspace_id and f.quote_id = p.id and (f.until is null or f.until > now()))
      and not exists (
        select 1 from q o
        where o.workspace_id = p.workspace_id and o.id <> p.id
          -- The same customer, by the rule in lib/sameCustomer.ts.
          and ((p.phone_key <> '' and p.phone_key = o.phone_key)
            or (p.name_key <> '' and p.name_key = o.name_key
              and not (p.phone_key <> '' and o.phone_key <> '' and p.place_key <> '' and o.place_key <> '' and p.place_key <> o.place_key)))
          and case o.status
            -- One made after a job was last touched is for something new.
            when 'sold' then p.made_at <= o.updated_at
            when 'complete' then p.made_at <= o.updated_at
            when 'estimate' then o.updated_at > now() - interval '90 days'
            -- Their newest one speaks for the rest.
            when 'pending' then (o.updated_at, o.id) > (p.updated_at, p.id)
            else false end)
    -- A little under 7 days, so it's still due if it went out a few minutes later last time.
    on conflict (workspace_id, quote_id) do update set at = now() where r.at < now() - interval '6 days 12 hours'
    returning r.workspace_id, r.quote_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('names', o.names, 'phones', (
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
    from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
    where s.workspace_id = o.workspace_id and s.role = 'office' and s.active))), '[]')
  into found_customers
  from (
    select d.workspace_id, jsonb_agg(coalesce(nullif(q.customer, ''), nullif(q.title, ''), 'A customer') order by q.updated_at) as names
    from due d join q on q.workspace_id = d.workspace_id and q.id = d.quote_id
    group by d.workspace_id
  ) o;
  return found_customers;
end $$;
revoke all on function public.vf_take_pending_reminders(text) from public, anon, authenticated;
grant execute on function public.vf_take_pending_reminders(text) to anon;

commit;
select 'Success: you''ll be reminded every 7 days about customers with only pending quotes.' as result;
