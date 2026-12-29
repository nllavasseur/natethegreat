-- Notes between the office and the crew: general ones, ones for a single day,
-- and ones the crew sends in. Run once, after scripts/supabase_crew.sql. Safe to
-- run again.

begin;

create table if not exists public.vf_crew_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  -- Who it's for: everyone with that role, everyone, or just to_user.
  audience text not null,
  to_user uuid null,
  to_name text null,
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
-- For a database that ran an earlier version of this file.
alter table public.vf_crew_notes add column if not exists to_user uuid null;
alter table public.vf_crew_notes add column if not exists to_name text null;
alter table public.vf_crew_notes drop constraint if exists vf_crew_notes_audience_check;
alter table public.vf_crew_notes add constraint vf_crew_notes_audience_check
  check (audience in ('crew', 'office', 'all', 'one') and (audience = 'one') = (to_user is not null));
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
  new.to_name := (select s.name from public.vf_staff s where s.user_id = new.to_user and s.active and s.workspace_id = new.workspace_id);
  if new.to_user is not null and new.to_name is null then
    raise exception 'no_such_person';
  end if;
  new.job_name := (select coalesce(nullif(trim(q.customer_name), ''), q.title) from public.vf_quotes q where q.workspace_id = new.workspace_id and q.id = new.job_id);
  return new;
end $$;
drop trigger if exists vf_stamp_crew_note on public.vf_crew_notes;
create trigger vf_stamp_crew_note before insert on public.vf_crew_notes
  for each row execute function public.vf_stamp_crew_note();

create or replace function public.vf_note_is_for(p_audience text, p_to uuid, p_user uuid, p_role text)
returns boolean language sql immutable set search_path = '' as $$
  select p_audience in ('all', p_role) or (p_audience = 'one' and p_to = p_user);
$$;

-- The office sees every note. An employee sees what they sent, and what was sent
-- to them: any day's note, and others posted since they were added.
create or replace function public.vf_can_see_crew_note(p_workspace uuid, p_audience text, p_to uuid, p_by uuid, p_day date, p_created timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vf_staff s
    where s.user_id = auth.uid() and s.active and s.workspace_id = p_workspace
      and (s.role = 'office' or p_by = s.user_id
        or public.vf_note_is_for(p_audience, p_to, s.user_id, s.role) and (p_day is not null or p_created >= s.created_at))
  );
$$;

alter table public.vf_crew_notes enable row level security;
revoke all on public.vf_crew_notes from anon, authenticated;
grant select, delete on public.vf_crew_notes to authenticated;
grant insert (audience, to_user, day, body, job_id) on public.vf_crew_notes to authenticated;
drop policy if exists "See" on public.vf_crew_notes;
create policy "See" on public.vf_crew_notes for select to authenticated using (public.vf_can_see_crew_note(workspace_id, audience, to_user, posted_by, day, created_at));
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
  where n.id = p_note and s.user_id = auth.uid() and s.active
    -- A day's note comes back to whoever wrote it, as a reminder.
    and (s.user_id <> n.posted_by or n.day is not null)
    and public.vf_note_is_for(n.audience, n.to_user, s.user_id, s.role)
    and public.vf_can_see_crew_note(n.workspace_id, n.audience, n.to_user, n.posted_by, n.day, n.created_at)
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
  where id = p_note and (audience = 'office' or exists (select 1 from public.vf_staff s where s.user_id = to_user and s.role = 'office'));
end $$;

alter table public.vf_push_subscriptions enable row level security;
revoke all on public.vf_push_subscriptions from anon, authenticated;

-- The phones a note goes to: everyone it's for, except whoever wrote it. Only for
-- the person who wrote it.
drop function if exists public.vf_note_phones(uuid);
create function public.vf_note_phones(p_note uuid)
returns table (endpoint text, user_id uuid, role text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select p.endpoint, p.user_id, s.role, p.p256dh, p.auth
  from public.vf_crew_notes n
  join public.vf_staff me on me.user_id = auth.uid() and me.active and me.user_id = n.posted_by
  join public.vf_staff s on s.workspace_id = n.workspace_id and s.active and s.user_id <> n.posted_by
    and public.vf_note_is_for(n.audience, n.to_user, s.user_id, s.role)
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

-- From an earlier version of this file.
drop function if exists public.vf_can_see_crew_note(uuid, text, uuid, date, timestamptz);

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'vf_stamp_crew_note', 'vf_note_is_for', 'vf_can_see_crew_note', 'vf_read_crew_note', 'vf_finish_note', 'vf_note_phones', 'vf_drop_phone', 'vf_save_push')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name <> 'vf_stamp_crew_note' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- Notes written ahead go out the morning of their day. The server that sends them
-- isn't signed in as anyone, so it proves itself with a token; only its hash is here.
alter table public.vf_crew_notes add column if not exists notified_at timestamptz null;
create table if not exists public.vf_morning_sender (
  id boolean primary key default true check (id),
  token_hash text not null
);
alter table public.vf_morning_sender enable row level security;
revoke all on public.vf_morning_sender from anon, authenticated;

create or replace function public.vf_set_morning_sender(p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_morning_sender (token_hash) values (p_hash)
  on conflict (id) do update set token_hash = excluded.token_hash;
end $$;

-- High priority: whoever writes it can mark it, and the office can turn it on or off later.
alter table public.vf_crew_notes add column if not exists high boolean not null default false;
grant insert (high) on public.vf_crew_notes to authenticated;
create or replace function public.vf_set_note_high(p_note uuid, p_high boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_crew_notes n set high = p_high
  where n.id = p_note and n.workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active);
  if not found then
    raise exception 'note_gone';
  end if;
end $$;
revoke all on function public.vf_set_note_high(uuid, boolean) from public, anon, authenticated;
grant execute on function public.vf_set_note_high(uuid, boolean) to authenticated;

-- Fixing a note after it's sent: the office can change any, an employee only their own.
alter table public.vf_crew_notes add column if not exists edited_at timestamptz null;
alter table public.vf_crew_notes add column if not exists edited_by_name text null;
create or replace function public.vf_edit_note(p_note uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active;
  if me.user_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_crew_notes n set body = trim(p_body), edited_at = now(), edited_by_name = me.name
  where n.id = p_note and n.workspace_id = me.workspace_id and (me.role = 'office' or n.posted_by = me.user_id);
  if not found then
    raise exception 'note_gone';
  end if;
end $$;
revoke all on function public.vf_edit_note(uuid, text) from public, anon, authenticated;
grant execute on function public.vf_edit_note(uuid, text) to authenticated;

-- Tasks for the crew: a note where every line is something to check off.
-- checks: {"the line": {"by", "at"}}. Rewording a line makes it a new task.
alter table public.vf_crew_notes add column if not exists is_task boolean not null default false;
alter table public.vf_crew_notes add column if not exists checks jsonb not null default '{}';
grant insert (is_task) on public.vf_crew_notes to authenticated;

-- Done once every line is.
create or replace function public.vf_settle_task()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lines text[] := array(select distinct trim(l) from regexp_split_to_table(new.body, E'\n') l where trim(l) <> '');
begin
  new.checks := coalesce((select jsonb_object_agg(c.key, c.value) from jsonb_each(new.checks) c where c.key = any (lines)), '{}');
  if cardinality(lines) > 0 and new.checks ?& lines then
    new.done_at := coalesce(old.done_at, now());
    new.done_by_name := (select c.value ->> 'by' from jsonb_each(new.checks) c order by c.value ->> 'at' desc limit 1);
  else
    new.done_at := null;
    new.done_by_name := null;
  end if;
  return new;
end $$;
drop trigger if exists vf_settle_task on public.vf_crew_notes;
create trigger vf_settle_task before update of body, checks on public.vf_crew_notes
  for each row when (new.is_task) execute function public.vf_settle_task();
revoke all on function public.vf_settle_task() from public, anon, authenticated;

-- By anyone it's for, or the office. p_at: when they tapped it, if there was no signal.
create or replace function public.vf_check_task(p_note uuid, p_line text, p_done boolean, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.vf_staff;
begin
  select * into me from public.vf_staff s where s.user_id = auth.uid() and s.active;
  update public.vf_crew_notes n set checks = case when p_done
      then case when n.checks ? trim(p_line) then n.checks else n.checks || jsonb_build_object(trim(p_line), jsonb_build_object('by', me.name, 'at', greatest(n.created_at, least(coalesce(p_at, now()), now())))) end
      else n.checks - trim(p_line) end
  where n.id = p_note and n.is_task and n.workspace_id = me.workspace_id
    and (me.role = 'office' or public.vf_note_is_for(n.audience, n.to_user, me.user_id, me.role) and public.vf_can_see_crew_note(n.workspace_id, n.audience, n.to_user, n.posted_by, n.day, n.created_at));
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;
revoke all on function public.vf_check_task(uuid, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.vf_check_task(uuid, text, boolean, timestamptz) to authenticated;

drop function if exists public.vf_take_morning_notes(text);
create function public.vf_take_morning_notes(p_token text)
returns table (is_task boolean, high boolean, note_id uuid, body text, posted_by_name text, job_name text, endpoint text, user_id uuid, role text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
declare
  here timestamp := now() at time zone 'America/New_York';
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if extract(hour from here) < 7 then
    return;
  end if;
  return query
    with due as (
      update public.vf_crew_notes n set notified_at = now()
      where n.day = here::date and n.notified_at is null and n.done_at is null
        -- One written that day after 7 already went out.
        and (n.created_at at time zone 'America/New_York') < n.day + time '07:00'
      returning n.*
    )
    select d.is_task, d.high, d.id, d.body, d.posted_by_name, d.job_name, p.endpoint, p.user_id, s.role, p.p256dh, p.auth
    from due d -- to everyone it's for, whoever wrote it and whether or not they've read it
    join public.vf_staff s on s.workspace_id = d.workspace_id and s.active
      and public.vf_note_is_for(d.audience, d.to_user, s.user_id, s.role)
    join public.vf_push_subscriptions p on p.user_id = s.user_id;
end $$;
revoke all on function public.vf_set_morning_sender(text) from public, anon, authenticated;
revoke all on function public.vf_take_morning_notes(text) from public, anon, authenticated;
grant execute on function public.vf_set_morning_sender(text) to authenticated;
grant execute on function public.vf_take_morning_notes(text) to anon;

-- Pictures ------------------------------------------------------------------

alter table public.vf_crew_notes add column if not exists photos jsonb not null default '[]';
alter table public.vf_crew_notes drop constraint if exists vf_crew_notes_photos_check;
alter table public.vf_crew_notes add constraint vf_crew_notes_photos_check
  check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6);
-- A picture can go without words.
alter table public.vf_crew_notes drop constraint if exists vf_crew_notes_body_check;
alter table public.vf_crew_notes add constraint vf_crew_notes_body_check
  check (length(body) <= 1000 and (trim(body) <> '' or photos <> '[]'));
grant insert (photos) on public.vf_crew_notes to authenticated;

-- Only pictures the sender added themselves.
create or replace function public.vf_check_note_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from jsonb_array_elements(new.photos) p where jsonb_typeof(p) <> 'string' or not starts_with(p #>> '{}', auth.uid() || '/')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists vf_check_note_photos on public.vf_crew_notes;
create trigger vf_check_note_photos before insert on public.vf_crew_notes
  for each row when (new.photos <> '[]') execute function public.vf_check_note_photos();
revoke all on function public.vf_check_note_photos() from public, anon, authenticated;

-- Whoever can see the note can open its pictures.
create or replace function public.vf_can_open_note_photo(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vf_crew_notes n
    where n.photos ? p_path
      and public.vf_can_see_crew_note(n.workspace_id, n.audience, n.to_user, n.posted_by, n.day, n.created_at)
  );
$$;
revoke all on function public.vf_can_open_note_photo(text) from public, anon, authenticated;
grant execute on function public.vf_can_open_note_photo(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-photos', 'note-photos', false, 15728640, array['image/jpeg'])
on conflict (id) do update set public = false;

-- Files are <who sent it>/<file>.
drop policy if exists "Note photos: see" on storage.objects;
create policy "Note photos: see" on storage.objects for select to authenticated
  using (bucket_id = 'note-photos' and (public.vf_can_open_note_photo(name)
    or (((select public.vf_is_office()) or (select public.vf_is_crew())) and (storage.foldername(name))[1] = auth.uid()::text)));
drop policy if exists "Note photos: add" on storage.objects;
create policy "Note photos: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-photos' and ((select public.vf_is_office()) or (select public.vf_is_crew()))
    and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Note photos: remove" on storage.objects;
create policy "Note photos: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'note-photos' and ((select public.vf_is_office())
    or ((select public.vf_is_crew()) and (storage.foldername(name))[1] = auth.uid()::text)));

commit;
