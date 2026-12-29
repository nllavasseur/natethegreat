-- Dig ticket emails, matched to their jobs. Run once, after scripts/supabase_leads.sql.
-- Safe to run again.

begin;

create table if not exists public.vf_dig_tickets (
  workspace_id uuid not null,
  ticket text not null check (ticket ~ '^\d{10}$'),
  address text not null default '',
  place text not null default '',
  -- The job it's for. Null until one is found or picked.
  quote_id text null,
  -- address, number (typed on the job before) or hand.
  matched_by text null,
  -- Not for a job in here.
  dismissed boolean not null default false,
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  primary key (workspace_id, ticket)
);
create index if not exists vf_dig_tickets_job_idx on public.vf_dig_tickets (workspace_id, quote_id);

create table if not exists public.vf_dig_mails (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  ticket text not null,
  -- The email it came from, so the same one is never added twice.
  message_id text not null,
  utility text not null default '',
  subject text not null default '',
  body text not null default '',
  -- It says something about a high priority line.
  high boolean not null default false,
  pdf_names text[] not null default '{}',
  -- [{"name", "data"}], in base64.
  pdfs jsonb not null default '[]',
  received_at timestamptz not null,
  unique (workspace_id, ticket, message_id),
  foreign key (workspace_id, ticket) references public.vf_dig_tickets (workspace_id, ticket) on delete cascade
);

alter table public.vf_dig_tickets enable row level security;
alter table public.vf_dig_mails enable row level security;
revoke all on public.vf_dig_tickets, public.vf_dig_mails from anon, authenticated;
grant select on public.vf_dig_tickets, public.vf_dig_mails to authenticated;
-- An employee sees the ones for jobs they can already open.
drop policy if exists "See" on public.vf_dig_tickets;
create policy "See" on public.vf_dig_tickets for select to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and quote_id is not null and public.vf_can_see_install_job(quote_id)));
drop policy if exists "See" on public.vf_dig_mails;
create policy "See" on public.vf_dig_mails for select to authenticated
  using (exists (select 1 from public.vf_dig_tickets t where t.workspace_id = vf_dig_mails.workspace_id and t.ticket = vf_dig_mails.ticket));

-- One for each person whose Gmail gets tickets, apart from the website leads' key.
create table if not exists public.vf_dig_key (
  user_id uuid primary key,
  workspace_id uuid not null,
  key_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz null
);
alter table public.vf_dig_key enable row level security;
revoke all on public.vf_dig_key from anon, authenticated;

create or replace function public.vf_new_dig_key()
returns text language plpgsql security definer set search_path = '' as $$
declare
  k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_dig_key (user_id, workspace_id, key_hash)
  select s.user_id, s.workspace_id, encode(sha256(convert_to(k, 'UTF8')), 'hex') from public.vf_staff s where s.user_id = auth.uid()
  on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now(), last_seen_at = null;
  return k;
end $$;

create or replace function public.vf_dig_connection()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('created_at', k.created_at, 'last_seen_at', k.last_seen_at)
  from public.vf_dig_key k where k.user_id = auth.uid() and (select public.vf_is_office());
$$;

-- An address as {number, direction, street, ending}: "10 West Beechwold Boulevard, Columbus"
-- is {10, W, BEECHWOLD, BLVD}. The street is everything up to its ending or a comma.
create or replace function public.vf_street(p_address text)
returns text[] language plpgsql immutable set search_path = '' as $$
declare
  dirs jsonb := '{"N":"N","NORTH":"N","S":"S","SOUTH":"S","E":"E","EAST":"E","W":"W","WEST":"W","NE":"NE","NW":"NW","SE":"SE","SW":"SW","NORTHEAST":"NE","NORTHWEST":"NW","SOUTHEAST":"SE","SOUTHWEST":"SW"}';
  ends jsonb := '{"ST":"ST","STREET":"ST","AVE":"AVE","AV":"AVE","AVENUE":"AVE","RD":"RD","ROAD":"RD","DR":"DR","DRIVE":"DR","LN":"LN","LANE":"LN","CT":"CT","COURT":"CT","CIR":"CIR","CIRCLE":"CIR","BLVD":"BLVD","BOULEVARD":"BLVD","PL":"PL","PLACE":"PL","WAY":"WAY","TER":"TER","TERRACE":"TER","PKWY":"PKWY","PARKWAY":"PKWY","PIKE":"PIKE","TRL":"TRL","TRAIL":"TRL","LOOP":"LOOP","RUN":"RUN","SQ":"SQ","SQUARE":"SQ","HWY":"HWY","HIGHWAY":"HWY","XING":"XING","CROSSING":"XING","ALY":"ALY","ALLEY":"ALY"}';
  words text[] := regexp_split_to_array(trim(regexp_replace(upper(split_part(coalesce(p_address, ''), ',', 1)), '[^A-Z0-9]+', ' ', 'g')), ' ');
  dir text := '';
  street text := '';
  ending text := '';
  i int := 2;
begin
  if words[1] is null or words[1] !~ '^\d+[A-Z]?$' or words[2] is null then
    return null;
  end if;
  if dirs ? words[2] and words[3] is not null and not ends ? words[3] then
    dir := dirs ->> words[2];
    i := 3;
  end if;
  while words[i] is not null loop
    -- An ending only counts after the street has a name: "Court St" is a street.
    if street <> '' and ends ? words[i] then
      ending := ends ->> words[i];
      exit;
    end if;
    street := trim(street || ' ' || words[i]);
    i := i + 1;
  end loop;
  return array[words[1], dir, street, ending];
end $$;

-- The same number and street. A direction or an ending only one of them has is let go;
-- two that disagree are different streets.
create or replace function public.vf_same_street(a text, b text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    x[1] = y[1] and (x[2] = y[2] or x[2] = '' or y[2] = '') and (x[4] = y[4] or x[4] = '' or y[4] = '')
      -- With no comma or ending, the city runs on after the street.
      and (x[3] = y[3] or (x[4] = '' and x[3] like y[3] || ' %') or (y[4] = '' and y[3] like x[3] || ' %')), false)
  from (select public.vf_street(a) as x, public.vf_street(b) as y) s;
$$;

create or replace function public.vf_put_dig_on_job(p_ws uuid, p_ticket text, p_job text, p_how text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.vf_dig_tickets set quote_id = p_job, matched_by = p_how, dismissed = false where workspace_id = p_ws and ticket = p_ticket;
  -- The utilities answered, so it was called in.
  insert into public.job_tasks as t (workspace_id, draft_id, updated_at, job_tasks)
  select p_ws, p_job, now(), (case when jsonb_typeof(d.draft -> 'jobTasks') = 'object' then d.draft -> 'jobTasks' else '{}' end) || '{"call811": true}'
  from public.drafts d where d.workspace_id = p_ws and d.draft_id = p_job
  on conflict (workspace_id, draft_id) do update set
    job_tasks = (case when jsonb_typeof(t.job_tasks) = 'object' then t.job_tasks else coalesce(excluded.job_tasks, '{}') end) || '{"call811": true}', updated_at = now();
end $$;

-- Only when exactly one job fits. Sold jobs are looked at first, then finished, then quoted.
-- One customer can have several quotes at an address. Then it's the one an earlier ticket for
-- that address is on, and one on a quote moves to the job that sells.
create or replace function public.vf_match_digs(p_ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  s text;
  ids text[];
begin
  for t in select * from public.vf_dig_tickets x where x.workspace_id = p_ws and x.quote_id is null and not x.dismissed loop
    select array_agg(distinct f.quote_id) into ids from public.vf_job_files f
    where f.workspace_id = p_ws and f.kind = 'dig' and regexp_replace(f.label, '\D', '', 'g') = t.ticket;
    if cardinality(ids) = 1 then
      perform public.vf_put_dig_on_job(p_ws, t.ticket, ids[1], 'number');
      continue;
    end if;
    continue when t.address = '';
    foreach s in array array['sold', 'complete', 'pending'] loop
      select array_agg(q.id) into ids from public.vf_quotes q
      where q.workspace_id = p_ws and q.status = s and public.vf_same_street(q.project_address, t.address);
      if cardinality(ids) > 1 then
        select coalesce(nullif(array_agg(distinct x.quote_id), '{}'), ids) into ids from public.vf_dig_tickets x
        where x.workspace_id = p_ws and x.ticket <> t.ticket and x.quote_id = any (ids) and public.vf_same_street(x.address, t.address);
      end if;
      if cardinality(ids) = 1 then
        perform public.vf_put_dig_on_job(p_ws, t.ticket, ids[1], 'address');
      end if;
      exit when cardinality(ids) > 0;
    end loop;
  end loop;
  for t in
    select x.ticket, q.project_address as address, lower(trim(q.customer_name)) as customer from public.vf_dig_tickets x
    join public.vf_quotes q on q.workspace_id = p_ws and q.id = x.quote_id and q.status not in ('sold', 'complete')
    where x.workspace_id = p_ws
  loop
    select array_agg(q.id) into ids from public.vf_quotes q
    where q.workspace_id = p_ws and q.status = 'sold' and lower(trim(q.customer_name)) = t.customer and public.vf_same_street(q.project_address, t.address);
    if cardinality(ids) = 1 then
      perform public.vf_put_dig_on_job(p_ws, t.ticket, ids[1], 'address');
    end if;
  end loop;
end $$;

-- From the script in Gmail. With no message id it's only saying that it's still running.
create or replace function public.vf_add_dig_mail(p_key text, p_message_id text, p_mail jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  wid uuid;
  n text;
  new_id uuid;
  added text[] := '{}';
begin
  update public.vf_dig_key k set last_seen_at = now()
  where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
    and exists (select 1 from public.vf_staff s where s.user_id = k.user_id and s.active and s.role = 'office')
  returning k.workspace_id into wid;
  if wid is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_message_id, '') <> '' then
    for n in select distinct v from jsonb_array_elements_text(p_mail -> 'tickets') v where v ~ '^\d{10}$' loop
      insert into public.vf_dig_tickets as t (workspace_id, ticket, address, place)
      values (wid, n, left(trim(coalesce(p_mail ->> 'address', '')), 300), left(trim(coalesce(p_mail ->> 'place', '')), 100))
      on conflict (workspace_id, ticket) do update set
        address = case when t.address = '' then excluded.address else t.address end,
        place = case when t.place = '' then excluded.place else t.place end;
      new_id := null;
      insert into public.vf_dig_mails (workspace_id, ticket, message_id, utility, subject, body, high, pdf_names, pdfs, received_at)
      values (wid, n, left(p_message_id, 200), left(coalesce(p_mail ->> 'utility', ''), 120), left(coalesce(p_mail ->> 'subject', ''), 300),
        left(coalesce(p_mail ->> 'body', ''), 20000), coalesce((p_mail ->> 'high')::boolean, false),
        coalesce((select array_agg(left(v ->> 'name', 200)) from jsonb_array_elements(p_mail -> 'pdfs') v), '{}'),
        coalesce(p_mail -> 'pdfs', '[]'), coalesce((p_mail ->> 'received_at')::timestamptz, now()))
      on conflict (workspace_id, ticket, message_id) do nothing
      returning id into new_id;
      if new_id is not null then
        added := added || n;
      end if;
    end loop;
  end if;
  perform public.vf_match_digs(wid);
  return jsonb_build_object('added', cardinality(added), 'job', (
      select max(coalesce(nullif(trim(q.customer_name), ''), q.title)) from public.vf_dig_tickets t join public.vf_quotes q on q.workspace_id = wid and q.id = t.quote_id
      where t.workspace_id = wid and t.ticket = any (added)),
    'phones', case when cardinality(added) = 0 then '[]' else (
      select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
      from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
      where s.workspace_id = wid and s.role = 'office' and s.active) end);
end $$;

-- p_job null: not for any job in here.
create or replace function public.vf_set_dig_job(p_ticket text, p_job text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office');
begin
  if ws is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_job is null then
    update public.vf_dig_tickets set quote_id = null, matched_by = null, dismissed = true where workspace_id = ws and ticket = p_ticket;
  elsif not exists (select 1 from public.vf_quotes q where q.workspace_id = ws and q.id = p_job) then
    raise exception 'job_gone';
  else
    perform public.vf_put_dig_on_job(ws, p_ticket, p_job, 'hand');
  end if;
end $$;

create or replace function public.vf_set_dig_note(p_ticket text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.vf_dig_tickets set note = trim(coalesce(p_note, ''))
  where ticket = p_ticket and workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active and s.role = 'office');
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'vf_new_dig_key', 'vf_dig_connection', 'vf_street', 'vf_same_street', 'vf_put_dig_on_job', 'vf_match_digs', 'vf_add_dig_mail', 'vf_set_dig_job', 'vf_set_dig_note')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name in ('vf_new_dig_key', 'vf_dig_connection', 'vf_set_dig_job', 'vf_set_dig_note') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.vf_add_dig_mail(text, text, jsonb) to anon;

-- Ohio 811's emails also have the caller's own address, which was taken for the job's at
-- first. This puts the right one back and looks for its job again.
with right_one as (
  select distinct on (m.workspace_id, m.ticket) m.workspace_id, m.ticket, trim(replace(substring(m.body from '(?i)address/street\s*:[ \t]*([^\n]+)'), '*', '')) as address
  from public.vf_dig_mails m where m.body ~* 'address/street\s*:[ \t]*\*?\d' order by m.workspace_id, m.ticket, m.received_at desc
)
update public.vf_dig_tickets t set address = r.address,
  quote_id = case when t.matched_by = 'address' then null else t.quote_id end,
  matched_by = case when t.matched_by = 'address' then null else t.matched_by end
from right_one r
where r.workspace_id = t.workspace_id and r.ticket = t.ticket and r.address <> '' and not public.vf_same_street(r.address, t.address);
do $$
declare w uuid;
begin
  for w in select distinct t.workspace_id from public.vf_dig_tickets t loop
    perform public.vf_match_digs(w);
  end loop;
end $$;

commit;
