-- Reminds whoever's going 90 minutes before an estimate or a site revisit. Run once, after
-- scripts/supabase_crew_notes.sql and scripts/supabase_visits.sql. Safe to run again.

begin;

-- What's been sent. A new time gets its own reminder.
create table if not exists public.vf_visit_reminders (
  ref text not null,
  at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (ref, at)
);
alter table public.vf_visit_reminders enable row level security;
revoke all on public.vf_visit_reminders from anon, authenticated;

-- Each appointment in the next 90 minutes, once, with the phones it goes to: the person
-- assigned, or both when no one is. Same proof as the morning notes.
create or replace function public.vf_take_visit_reminders(p_token text)
returns table (ref text, kind text, at timestamptz, name text, address text, phone text, who text, endpoint text, user_id uuid, role text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    with appointments as (
      select 'estimate:' || q.id as ref, 'estimate' as kind, q.workspace_id, lower(coalesce(d.draft ->> 'estimateAssignee', '')) as who,
        coalesce(nullif(trim(q.customer_name), ''), q.title) as name, q.project_address as address, q.phone_number as phone,
        -- Only ones with a time. A date by itself has no hour to count back from.
        case when d.draft ->> 'scheduledAt' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$' then (d.draft ->> 'scheduledAt')::timestamptz end as at
      from public.vf_quotes q
      join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
      where q.status = 'estimate' and d.draft ->> 'status' = 'estimate' and not coalesce(q.calendar_hidden, false)
      union all
      select 'visit:' || v.id, 'visit', v.workspace_id, coalesce(v.who, ''),
        coalesce(nullif(trim(q.customer_name), ''), nullif(v.name, ''), q.title), coalesce(nullif(trim(q.project_address), ''), v.address), coalesce(nullif(trim(q.phone_number), ''), v.phone), v.at
      from public.vf_site_visits v
      left join public.vf_quotes q on q.workspace_id = v.workspace_id and q.id = v.quote_id
    ), sent as (
      insert into public.vf_visit_reminders (ref, at)
      select a.ref, a.at from appointments a where a.at > now() and a.at <= now() + interval '90 minutes'
      on conflict do nothing
      returning ref, at
    )
    select a.ref, a.kind, a.at, a.name, a.address, a.phone, a.who, p.endpoint, p.user_id, s.role, p.p256dh, p.auth
    from sent x
    join appointments a on a.ref = x.ref and a.at = x.at
    join public.vf_staff s on s.workspace_id = a.workspace_id and s.role = 'office' and s.active
      and s.email = any (case a.who when 'nate' then array['nathan@vasseurfencing.com'] when 'cam' then array['cameron@vasseurfencing.com']
        else array['nathan@vasseurfencing.com', 'cameron@vasseurfencing.com'] end)
    join public.vf_push_subscriptions p on p.user_id = s.user_id;
end $$;
revoke all on function public.vf_take_visit_reminders(text) from public, anon, authenticated;
grant execute on function public.vf_take_visit_reminders(text) to anon;

commit;
