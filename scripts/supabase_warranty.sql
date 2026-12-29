-- Warranty requests from the office's Gmail, matched to their jobs. Run once, after
-- scripts/supabase_dig.sql, supabase_time.sql and supabase_visits.sql. Safe to run again.

begin;

create table if not exists public.vf_warranty_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  -- The first email's own id, which every reply to it carries.
  thread text not null,
  from_name text not null default '',
  from_email text not null default '',
  subject text not null default '',
  -- Null until a job is found or picked.
  quote_id text null,
  -- dismissed: not a warranty request at all.
  status text not null default 'new' check (status in ('new', 'scheduled', 'fixed', 'not_covered', 'dismissed')),
  visit_at timestamptz null,
  note text not null default '' check (length(note) <= 2000),
  status_by text not null default '',
  status_at timestamptz null,
  created_at timestamptz not null default now(),
  unique (workspace_id, thread)
);
create table if not exists public.vf_warranty_mails (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  request_id uuid not null references public.vf_warranty_requests (id) on delete cascade,
  message_id text not null,
  from_name text not null default '',
  body text not null default '',
  -- Attachments that weren't brought in, like videos.
  left_out int not null default 0,
  received_at timestamptz not null,
  unique (workspace_id, message_id)
);
create index if not exists vf_warranty_mails_idx on public.vf_warranty_mails (request_id);
-- Photos come in pieces, since one can be too big to send at once. An office phone puts
-- them together, makes them smaller and files them, and then the pieces are gone.
create table if not exists public.vf_warranty_files (
  mail_id uuid not null references public.vf_warranty_mails (id) on delete cascade,
  n int not null,
  name text not null default '',
  type text not null default '',
  parts int not null check (parts between 1 and 8),
  path text null,
  filing_until timestamptz null,
  primary key (mail_id, n)
);
create table if not exists public.vf_warranty_parts (
  mail_id uuid not null,
  n int not null,
  part int not null,
  data text not null check (length(data) <= 3000000),
  primary key (mail_id, n, part),
  foreign key (mail_id, n) references public.vf_warranty_files (mail_id, n) on delete cascade
);
do $$
declare t text;
begin
  -- Only through the functions below.
  foreach t in array array['vf_warranty_requests', 'vf_warranty_mails', 'vf_warranty_files', 'vf_warranty_parts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

alter table public.vf_dig_key add column if not exists warranty_seen_at timestamptz null;

create or replace function public.vf_warranty_key(p_key text)
returns uuid language sql security definer set search_path = '' as $$
  update public.vf_dig_key k set warranty_seen_at = now()
  where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
    and exists (select 1 from public.vf_staff s where s.user_id = k.user_id and s.active and s.role = 'office')
  returning k.workspace_id;
$$;

-- The one sold or finished job it's about: by their email, then an address in what they
-- wrote, then their name. Null when that isn't exactly one.
create or replace function public.vf_warranty_job(p_ws uuid, p_email text, p_name text, p_text text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  words text := ' ' || trim(regexp_replace(upper(coalesce(p_text, '')), '[^A-Z0-9]+', ' ', 'g')) || ' ';
  ids text[];
  best text[];
begin
  with jobs as (
    select q.id, q.status, public.vf_street(q.project_address) as st,
      trim(p_email) <> '' and lower(trim(coalesce(q.data ->> 'email', ''))) = lower(trim(p_email)) as by_email,
      length(trim(p_name)) > 4 and trim(p_name) like '% %' and lower(trim(q.customer_name)) = lower(trim(p_name)) as by_name
    from public.vf_quotes q where q.workspace_id = p_ws and q.status in ('sold', 'complete')
  ), scored as (
    select j.id, j.status, (case when j.by_email then 4 else 0 end)
      + (case when j.st is not null and length(j.st[3]) > 2 and words ~ (' ' || j.st[1] || ' ([A-Z]+ )?' || j.st[3] || ' ') then 2 else 0 end)
      + (case when j.by_name then 1 else 0 end) as score
    from jobs j
  ), top as (
    select s.id, s.status from scored s where s.score > 0 and s.score = (select max(x.score) from scored x)
  )
  select array_agg(t.id), array_agg(t.id) filter (where t.status = 'complete') into ids, best from top t;
  -- A finished fence before one that isn't built yet.
  return case when cardinality(best) = 1 then best[1] when coalesce(cardinality(best), 0) = 0 and cardinality(ids) = 1 then ids[1] end;
end $$;

-- From the script in Gmail, through the app's server. With no message id it's only saying
-- that it's still running.
create or replace function public.vf_add_warranty_mail(p_key text, p_mail jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_warranty_key(p_key);
  r public.vf_warranty_requests;
  m uuid;
  t text;
  msg text := left(coalesce(p_mail ->> 'message_id', ''), 300);
begin
  if ws is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if msg = '' or exists (select 1 from public.vf_warranty_mails x where x.workspace_id = ws and x.message_id = msg) then
    return jsonb_build_object('added', false);
  end if;
  t := left(coalesce(nullif(p_mail ->> 'thread', ''), msg), 300);
  -- Answering an email we wrote apart from theirs starts a new chain, so go by who it's from.
  if p_mail ->> 'subject' ~* '^\s*re:' and not exists (select 1 from public.vf_warranty_requests x where x.workspace_id = ws and x.thread = t) then
    t := coalesce((select x.thread from public.vf_warranty_requests x where x.workspace_id = ws and x.status <> 'dismissed' and x.from_email <> '' and lower(x.from_email) = lower(p_mail ->> 'from_email')
      and x.created_at > now() - interval '90 days' order by x.created_at desc limit 1), t);
  end if;
  insert into public.vf_warranty_requests as x (workspace_id, thread, from_name, from_email, subject, quote_id, created_at)
  values (ws, t, left(coalesce(p_mail ->> 'from_name', ''), 200), left(coalesce(p_mail ->> 'from_email', ''), 200), left(coalesce(p_mail ->> 'subject', ''), 300),
    public.vf_warranty_job(ws, coalesce(p_mail ->> 'from_email', ''), coalesce(p_mail ->> 'from_name', ''), (p_mail ->> 'subject') || ' ' || (p_mail ->> 'body')), (p_mail ->> 'received_at')::timestamptz)
  on conflict (workspace_id, thread) do update set created_at = least(x.created_at, excluded.created_at) returning * into r;
  insert into public.vf_warranty_mails (workspace_id, request_id, message_id, from_name, body, left_out, received_at)
  values (ws, r.id, msg, left(coalesce(p_mail ->> 'from_name', ''), 200), left(coalesce(p_mail ->> 'body', ''), 20000), coalesce((p_mail ->> 'left_out')::int, 0), (p_mail ->> 'received_at')::timestamptz)
  on conflict (workspace_id, message_id) do nothing returning id into m;
  if m is null then
    return jsonb_build_object('added', false);
  end if;
  insert into public.vf_warranty_files (mail_id, n, name, type, parts)
  select m, (f.v ->> 'n')::int, left(f.v ->> 'name', 200), left(f.v ->> 'type', 100), (f.v ->> 'parts')::int from jsonb_array_elements(p_mail -> 'files') as f (v);
  return jsonb_build_object('added', true, 'request', r.id, 'job', r.quote_id, 'name', coalesce((select nullif(trim(q.customer_name), '') from public.vf_quotes q where q.workspace_id = ws and q.id = r.quote_id), nullif(r.from_name, ''), r.from_email),
    'is_first', (select count(*) = 1 from public.vf_warranty_mails x where x.request_id = r.id), 'is_hidden', r.status = 'dismissed',
    'phones', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
      from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id where s.workspace_id = ws and s.role = 'office' and s.active));
end $$;

create or replace function public.vf_add_warranty_part(p_key text, p_message_id text, p_n int, p_part int, p_data text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_warranty_key(p_key);
begin
  if ws is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- One that's already filed isn't needed again.
  insert into public.vf_warranty_parts (mail_id, n, part, data)
  select f.mail_id, f.n, p_part, p_data from public.vf_warranty_files f join public.vf_warranty_mails m on m.id = f.mail_id
  where m.workspace_id = ws and m.message_id = left(p_message_id, 300) and f.n = p_n and f.path is null and p_part between 0 and f.parts - 1
  on conflict do nothing;
end $$;

-- p_job: one job's, or null for all of them. finished: the last time anyone clocked in
-- there, or when it was last changed.
create or replace function public.vf_list_warranty(p_job text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'from_name', r.from_name, 'from_email', r.from_email, 'subject', r.subject, 'job', q.id, 'status', r.status, 'visit_at', r.visit_at, 'note', r.note,
      'status_by', r.status_by, 'status_at', r.status_at, 'created_at', r.created_at,
      'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), ''), 'title', coalesce(q.title, ''), 'address', coalesce(q.project_address, ''), 'phone', coalesce(q.phone_number, ''),
      'finished', case when q.status = 'complete' then coalesce((select max(e.out_at) from public.vf_time_entries e where e.workspace_id = r.workspace_id and e.job_id = q.id and e.out_at < r.created_at), q.updated_at) end,
      'mails', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'from_name', m.from_name, 'body', m.body, 'left_out', m.left_out, 'received_at', m.received_at,
          'coming', (select count(*) from public.vf_warranty_files f where f.mail_id = m.id and f.path is null),
          'files', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'path', f.path) order by f.n), '[]') from public.vf_warranty_files f where f.mail_id = m.id and f.path is not null)) order by m.received_at), '[]')
        from public.vf_warranty_mails m where m.request_id = r.id))
    order by r.created_at desc), '[]')
  from public.vf_warranty_requests r left join public.vf_quotes q on q.workspace_id = r.workspace_id and q.id = r.quote_id
  where public.vf_is_office() and r.workspace_id = public.vf_my_workspace() and r.status <> 'dismissed' and (p_job is null or r.quote_id = p_job);
$$;

-- p_change has only what's changing: job, status, visit_at, note.
create or replace function public.vf_change_warranty(p_id uuid, p_change jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
begin
  if ws is null or not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_change ? 'job' and not exists (select 1 from public.vf_quotes q where q.workspace_id = ws and q.id = p_change ->> 'job') then
    raise exception 'job_gone';
  end if;
  update public.vf_warranty_requests r set
    quote_id = case when p_change ? 'job' then p_change ->> 'job' else r.quote_id end,
    note = case when p_change ? 'note' then trim(coalesce(p_change ->> 'note', '')) else r.note end,
    visit_at = case when p_change ? 'visit_at' then (p_change ->> 'visit_at')::timestamptz else r.visit_at end,
    status = case when p_change ? 'status' then p_change ->> 'status' else r.status end,
    status_by = case when p_change ? 'status' then (select s.name from public.vf_staff s where s.user_id = auth.uid()) else r.status_by end,
    status_at = case when p_change ? 'status' then now() else r.status_at end
  where r.id = p_id and r.workspace_id = ws;
  if not found then
    raise exception 'request_gone';
  end if;
end $$;

-- Photos that are all here but not filed. Each is handed to one phone at a time.
create or replace function public.vf_take_warranty_files()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  out jsonb;
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  with mine as (
    select f.mail_id, f.n from public.vf_warranty_files f join public.vf_warranty_mails m on m.id = f.mail_id
    where m.workspace_id = public.vf_my_workspace() and f.path is null and coalesce(f.filing_until, '-infinity') < now()
      and (select count(*) from public.vf_warranty_parts p where p.mail_id = f.mail_id and p.n = f.n) = f.parts
    order by m.received_at, f.n limit 4 for update of f skip locked
  ), taken as (
    update public.vf_warranty_files f set filing_until = now() + interval '3 minutes' from mine where f.mail_id = mine.mail_id and f.n = mine.n returning f.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('mail', t.mail_id, 'n', t.n, 'name', t.name, 'type', t.type, 'parts', t.parts)), '[]') into out from taken t;
  return out;
end $$;

create or replace function public.vf_warranty_part(p_mail uuid, p_n int, p_part int)
returns text language sql stable security definer set search_path = '' as $$
  select p.data from public.vf_warranty_parts p join public.vf_warranty_mails m on m.id = p.mail_id
  where public.vf_is_office() and m.workspace_id = public.vf_my_workspace() and p.mail_id = p_mail and p.n = p_n and p.part = p_part;
$$;

-- False if another phone already did.
create or replace function public.vf_file_warranty(p_mail uuid, p_n int, p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() or not starts_with(p_path, 'warranty/' || p_mail || '/') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_warranty_files f set path = p_path from public.vf_warranty_mails m
  where m.id = f.mail_id and m.workspace_id = public.vf_my_workspace() and f.mail_id = p_mail and f.n = p_n and f.path is null;
  if not found then
    return false;
  end if;
  delete from public.vf_warranty_parts p where p.mail_id = p_mail and p.n = p_n;
  return true;
end $$;

-- Whose Gmail is sending these.
create or replace function public.vf_warranty_senders()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'is_me', s.user_id = auth.uid(), 'seen_at', case when k.warranty_seen_at > k.created_at then k.warranty_seen_at end) order by s.name), '[]')
  from public.vf_staff s join public.vf_dig_key k on k.user_id = s.user_id
  where public.vf_is_office() and s.workspace_id = public.vf_my_workspace() and s.role = 'office' and s.active;
$$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('vf_warranty_key', 'vf_warranty_job', 'vf_add_warranty_mail', 'vf_add_warranty_part', 'vf_list_warranty',
      'vf_change_warranty', 'vf_take_warranty_files', 'vf_warranty_part', 'vf_file_warranty', 'vf_warranty_senders')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name in ('vf_add_warranty_mail', 'vf_add_warranty_part') then
      execute format('grant execute on function %s to anon', f.sig);
    elsif f.name not in ('vf_warranty_key', 'vf_warranty_job') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

commit;
