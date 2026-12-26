-- Notes for the crew: general ones, and ones for a single day. Run once, after
-- scripts/supabase_crew.sql. Safe to run again.

begin;

create table if not exists public.vf_crew_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  -- Null for a general note.
  day date null,
  body text not null check (length(trim(body)) between 1 and 1000),
  posted_by uuid not null,
  posted_by_name text not null,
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
  return new;
end $$;
drop trigger if exists vf_stamp_crew_note on public.vf_crew_notes;
create trigger vf_stamp_crew_note before insert on public.vf_crew_notes
  for each row execute function public.vf_stamp_crew_note();

-- An employee sees a day's note once that day comes, and general notes posted
-- since they were added.
create or replace function public.vf_can_see_crew_note(p_workspace uuid, p_day date, p_created timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vf_staff s
    where s.user_id = auth.uid() and s.active and s.workspace_id = p_workspace
      and (s.role = 'office'
        or case when p_day is null then p_created >= s.created_at else p_day <= (now() at time zone 'America/New_York')::date end)
  );
$$;

alter table public.vf_crew_notes enable row level security;
revoke all on public.vf_crew_notes from anon, authenticated;
grant select, delete on public.vf_crew_notes to authenticated;
grant insert (day, body) on public.vf_crew_notes to authenticated;
drop policy if exists "See" on public.vf_crew_notes;
create policy "See" on public.vf_crew_notes for select to authenticated using (public.vf_can_see_crew_note(workspace_id, day, created_at));
drop policy if exists "Post" on public.vf_crew_notes;
create policy "Post" on public.vf_crew_notes for insert to authenticated with check ((select public.vf_is_office()));
drop policy if exists "Remove" on public.vf_crew_notes;
create policy "Remove" on public.vf_crew_notes for delete to authenticated using ((select public.vf_is_office()));

alter table public.vf_crew_note_reads enable row level security;
revoke all on public.vf_crew_note_reads from anon, authenticated;
grant select on public.vf_crew_note_reads to authenticated;
drop policy if exists "See" on public.vf_crew_note_reads;
create policy "See" on public.vf_crew_note_reads for select to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and user_id = auth.uid()));

-- p_at: when they tapped it, which can be earlier than now if they had no signal.
create or replace function public.vf_read_crew_note(p_note uuid, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into public.vf_crew_note_reads (note_id, user_id, name, read_at)
  select n.id, s.user_id, s.name, greatest(n.created_at, least(coalesce(p_at, now()), now()))
  from public.vf_crew_notes n, public.vf_staff s
  where n.id = p_note and s.user_id = auth.uid() and s.active and s.role = 'crew'
    and public.vf_can_see_crew_note(n.workspace_id, n.day, n.created_at)
  on conflict do nothing;
$$;

alter table public.vf_push_subscriptions enable row level security;
revoke all on public.vf_push_subscriptions from anon, authenticated;
grant select, delete on public.vf_push_subscriptions to authenticated;
drop policy if exists "Office" on public.vf_push_subscriptions;
create policy "Office" on public.vf_push_subscriptions for select to authenticated using ((select public.vf_is_office()));
drop policy if exists "Office clears old ones" on public.vf_push_subscriptions;
create policy "Office clears old ones" on public.vf_push_subscriptions for delete to authenticated using ((select public.vf_is_office()));

create or replace function public.vf_save_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_crew() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

revoke all on function public.vf_stamp_crew_note() from public, anon, authenticated;
revoke all on function public.vf_can_see_crew_note(uuid, date, timestamptz) from public, anon;
revoke all on function public.vf_read_crew_note(uuid, timestamptz) from public, anon;
revoke all on function public.vf_save_push(text, text, text) from public, anon;
grant execute on function public.vf_can_see_crew_note(uuid, date, timestamptz) to authenticated;
grant execute on function public.vf_read_crew_note(uuid, timestamptz) to authenticated;
grant execute on function public.vf_save_push(text, text, text) to authenticated;

commit;
