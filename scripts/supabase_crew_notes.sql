-- Notes between the office and the crew: general ones, ones for a single day,
-- and ones the crew sends in. Run once, after scripts/supabase_crew.sql. Safe to
-- run again.

begin;

create table if not exists public.vf_crew_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  -- Who it's for. The same words as vf_staff.role.
  audience text not null check (audience in ('crew', 'office')),
  -- Null for a general note.
  day date null,
  body text not null check (length(trim(body)) between 1 and 1000),
  posted_by uuid not null,
  posted_by_name text not null,
  -- The job it's about, if any.
  job_id text null,
  job_name text null,
  -- Notes to the office are reminders until someone finishes them.
  done_by_name text null,
  done_at timestamptz null,
  created_at timestamptz not null default now()
);
create index if not exists vf_crew_notes_idx on public.vf_crew_notes (workspace_id, created_at desc);

create table if not exists public.vf_crew_note_reads (
  note_id uuid not null references public.vf_crew_notes (id) on delete cascade,
  user_id uuid not null,
  name text not null,
  read_at timestamptz not null default now(),
  primary key (note_id, user_id)
);

-- Where to send a phone's notifications.
create table if not exists public.vf_push_subscriptions (
  endpoint text primary key check (length(endpoint) <= 1000),
  user_id uuid not null references public.vf_staff (user_id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);

create or replace function public.vf_stamp_crew_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.user_id, s.name, s.workspace_id, now()
    into new.posted_by, new.posted_by_name, new.workspace_id, new.created_at
    from public.vf_staff s where s.user_id = auth.uid() and s.active;
  new.job_name := (select coalesce(nullif(trim(q.customer_name), ''), q.title) from public.vf_quotes q where q.workspace_id = new.workspace_id and q.id = new.job_id);
  return new;
end $$;
drop trigger if exists vf_stamp_crew_note on public.vf_crew_notes;
create trigger vf_stamp_crew_note before insert on public.vf_crew_notes
  for each row execute function public.vf_stamp_crew_note();

-- The office sees every note. An employee sees what they sent, a day's note once
-- that day comes, and general notes to the crew posted since they were added.
create or replace function public.vf_can_see_crew_note(p_workspace uuid, p_audience text, p_by uuid, p_day date, p_created timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vf_staff s
    where s.user_id = auth.uid() and s.active and s.workspace_id = p_workspace
      and (s.role = 'office' or p_by = s.user_id
        or p_audience = 'crew' and case when p_day is null then p_created >= s.created_at else p_day <= (now() at time zone 'America/New_York')::date end)
  );
$$;

alter table public.vf_crew_notes enable row level security;
revoke all on public.vf_crew_notes from anon, authenticated;
grant select, delete on public.vf_crew_notes to authenticated;
grant insert (audience, day, body, job_id) on public.vf_crew_notes to authenticated;
drop policy if exists "See" on public.vf_crew_notes;
create policy "See" on public.vf_crew_notes for select to authenticated using (public.vf_can_see_crew_note(workspace_id, audience, posted_by, day, created_at));
drop policy if exists "Post" on public.vf_crew_notes;
create policy "Post" on public.vf_crew_notes for insert to authenticated
  with check ((select public.vf_is_office())
    or ((select public.vf_is_crew()) and audience = 'office' and day is null and (job_id is null or public.vf_can_see_install_job(job_id))));
drop policy if exists "Remove" on public.vf_crew_notes;
create policy "Remove" on public.vf_crew_notes for delete to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and posted_by = auth.uid()));

alter table public.vf_crew_note_reads enable row level security;
revoke all on public.vf_crew_note_reads from anon, authenticated;
grant select on public.vf_crew_note_reads to authenticated;
drop policy if exists "See" on public.vf_crew_note_reads;
create policy "See" on public.vf_crew_note_reads for select to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew())
    and (user_id = auth.uid() or exists (select 1 from public.vf_crew_notes n where n.id = note_id and n.posted_by = auth.uid()))));

-- p_at: when they tapped it, which can be earlier than now if they had no signal.
create or replace function public.vf_read_crew_note(p_note uuid, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into public.vf_crew_note_reads (note_id, user_id, name, read_at)
  select n.id, s.user_id, s.name, greatest(n.created_at, least(coalesce(p_at, now()), now()))
  from public.vf_crew_notes n, public.vf_staff s
  where n.id = p_note and s.user_id = auth.uid() and s.active and s.role = n.audience
    and public.vf_can_see_crew_note(n.workspace_id, n.audience, n.posted_by, n.day, n.created_at)
  on conflict do nothing;
$$;

create or replace function public.vf_finish_note(p_note uuid, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_crew_notes set
    done_at = case when p_done then now() end,
    done_by_name = case when p_done then (select s.name from public.vf_staff s where s.user_id = auth.uid()) end
  where id = p_note and audience = 'office';
end $$;

alter table public.vf_push_subscriptions enable row level security;
revoke all on public.vf_push_subscriptions from anon, authenticated;

-- The phones a note goes to: everyone it's for, except whoever wrote it. Only for
-- the person who wrote it.
create or replace function public.vf_note_phones(p_note uuid)
returns table (endpoint text, user_id uuid, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select p.endpoint, p.user_id, p.p256dh, p.auth
  from public.vf_crew_notes n
  join public.vf_staff me on me.user_id = auth.uid() and me.active and me.user_id = n.posted_by
  join public.vf_staff s on s.workspace_id = n.workspace_id and s.role = n.audience and s.active and s.user_id <> n.posted_by
  join public.vf_push_subscriptions p on p.user_id = s.user_id
  where n.id = p_note;
$$;

-- For a phone the app was deleted from.
create or replace function public.vf_drop_phone(p_note uuid, p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.vf_push_subscriptions p
  where p.endpoint = p_endpoint and exists (select 1 from public.vf_note_phones(p_note) t where t.endpoint = p_endpoint);
$$;

create or replace function public.vf_save_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (public.vf_is_crew() or public.vf_is_office()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'vf_stamp_crew_note', 'vf_can_see_crew_note', 'vf_read_crew_note', 'vf_finish_note', 'vf_note_phones', 'vf_drop_phone', 'vf_save_push')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name <> 'vf_stamp_crew_note' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

commit;
