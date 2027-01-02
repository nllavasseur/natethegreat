-- Crew logins: only the office can reach quotes and prices. Employees get
-- price-free job info through the functions below, and nothing else.
-- Run in the Supabase SQL editor. All of it applies, or none of it does.
-- Undo: scripts/supabase_crew_undo.sql. Check: scripts/supabase_crew_check.sql.

begin;

-- 1) Who works here -------------------------------------------------------

create table if not exists public.vf_staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  email text not null,
  name text not null,
  role text not null check (role in ('office', 'crew')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.vf_staff (user_id, workspace_id, email, name, role)
select u.id, 'b0fbbfe6-9ee1-4e1b-bb9a-cb51ef240df7', lower(u.email), v.name, 'office'
from (values ('nathan@vasseurfencing.com', 'Nathan'), ('cameron@vasseurfencing.com', 'Cameron')) as v (email, name)
join auth.users u on lower(u.email) = v.email
on conflict (user_id) do update set role = 'office', active = true;

do $$
begin
  if (select count(*) from public.vf_staff where role = 'office' and active) < 2 then
    raise exception 'Stopped, nothing was changed: could not find both office logins.';
  end if;
end $$;

create or replace function public.vf_is_office()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vf_staff s where s.user_id = auth.uid() and s.role = 'office' and s.active);
$$;

create or replace function public.vf_is_crew()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vf_staff s where s.user_id = auth.uid() and s.role = 'crew' and s.active);
$$;

-- Who is signed in, or null for a login that isn't on the list or was shut off.
create or replace function public.vf_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.user_id, 'name', s.name, 'role', s.role)
  from public.vf_staff s where s.user_id = auth.uid() and s.active;
$$;

-- 2) Existing tables: office only -----------------------------------------

do $$
declare
  t record;
  p record;
  tbl text;
begin
  for t in
    select c.relname as name from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and c.relname not in ('vf_staff', 'vf_time_off', 'vf_install_photos', 'vf_crew_notes', 'vf_crew_note_reads', 'vf_push_subscriptions', 'vf_morning_sender', 'vf_leads', 'vf_lead_key',
        'vf_time_entries', 'vf_time_punches', 'vf_time_edits', 'vf_pay_settings', 'vf_time_settings', 'vf_time_exports', 'vf_adp_settings',
        'vf_note_hides', 'vf_dig_tickets', 'vf_dig_mails', 'vf_dig_key', 'vf_online_payments', 'vf_weekend_days', 'vf_contracts',
        'vf_warranty_requests', 'vf_warranty_mails', 'vf_warranty_files', 'vf_warranty_parts')
  loop
    execute format('alter table public.%I enable row level security', t.name);
    -- Holds even if some other rule on the table lets signed-in people in.
    execute format('drop policy if exists "Office only" on public.%I', t.name);
    execute format(
      'create policy "Office only" on public.%I as restrictive for all to authenticated
         using ((select public.vf_is_office())) with check ((select public.vf_is_office()))', t.name);
  end loop;

  foreach tbl in array array['drafts', 'vf_quotes', 'vf_jobs', 'quotes_entries', 'calendar_entries',
    'job_tasks', 'vf_calendar_blockouts']
  loop
    for p in select policyname from pg_policies
      where schemaname = 'public' and tablename = tbl and policyname <> 'Office only'
    loop
      execute format('drop policy %I on public.%I', p.policyname, tbl);
    end loop;
    execute format(
      'create policy "Office" on public.%I for all to authenticated
         using ((select public.vf_is_office())) with check ((select public.vf_is_office()))', tbl);
  end loop;
end $$;

-- 3) What an employee can read about a job --------------------------------

-- A number from saved text, or null when it isn't one.
create or replace function public.vf_num(v text)
returns numeric language sql immutable set search_path = '' as $$
  select case when v ~ '^-?[0-9]+(\.[0-9]+)?$' then v::numeric end;
$$;

create or replace function public.vf_list(v jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end;
$$;

-- Jobs on the install calendar: sold, not finished, not in the trash. Only the
-- ids: a job's saved data can hold whole photos, which is slow to open.
create or replace function public.vf_install_job_ids()
returns setof text language sql stable security definer set search_path = '' as $$
  select q.id
  from public.vf_quotes q
  where q.workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active)
    and q.status = 'sold'
    and not coalesce(q.calendar_hidden, false)
    and not exists (
      select 1 from public.quotes_entries e
      where e.workspace_id = q.workspace_id and e.draft_id = q.id
        and e.status in ('complete', 'void') and e.updated_at > q.updated_at
    );
$$;

create or replace function public.vf_install_jobs()
returns table (job_id text, q public.vf_quotes, d jsonb)
language sql stable security definer set search_path = '' as $$
  select q.id, q, d.draft
  from public.vf_quotes q
  join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
  where q.workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active)
    and q.id in (select public.vf_install_job_ids());
$$;

create or replace function public.vf_can_see_install_job(p_job text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_job in (select public.vf_install_job_ids());
$$;

create or replace function public.vf_style_names(d jsonb)
returns text language sql immutable set search_path = '' as $$
  select string_agg(name, ' + ' order by at)
  from (
    select name, min(at) as at
    from (
      select c.v -> 'selectedStyle' ->> 'name' as name, c.at
      from jsonb_array_elements(public.vf_list(d -> 'comboCards')) with ordinality as c (v, at)
      union all
      select d -> 'selectedStyle' ->> 'name', 1000
    ) s
    where coalesce(name, '') <> ''
    group by name
  ) u;
$$;

-- The same inputs the office calendar works its dates out from.
create or replace function public.vf_crew_calendar()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ws uuid := (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active);
begin
  if ws is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (
  with ids as materialized (select public.vf_install_job_ids() as id)
  select jsonb_build_object(
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'status', 'sold',
        'customerName', q.customer_name,
        'title', q.title,
        'projectAddress', q.project_address,
        'style', public.vf_style_names(jsonb_build_object('comboCards', x."comboCards", 'selectedStyle', x."selectedStyle")),
        'lf', (select round(coalesce(sum(public.vf_num(s ->> 'length')), 0))
               from jsonb_array_elements(public.vf_list(x.segments)) s
               where coalesce(s ->> 'removed', 'false') <> 'true'),
        'laborDays', case when coalesce(q.labor_days, 0) > 0 then q.labor_days
                          else public.vf_num(x."laborManualDays") end,
        'allowSaturday', coalesce(q.allow_saturday, false),
        'allowSunday', coalesce(q.allow_sunday, false),
        'holdDate', q.hold_date,
        'queueRank', q.queue_rank,
        'queueLocked', x."queueLocked",
        'queueLockedAt', x."queueLockedAt",
        'startDate', x."startDate",
        'installDate', x."installDate"
      ))
      from public.vf_quotes q join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
      -- Opens the saved job once instead of once per field.
      cross join lateral jsonb_to_record(d.draft) as x ("comboCards" jsonb, "selectedStyle" jsonb, segments jsonb,
        "laborManualDays" text, "queueLocked" jsonb, "queueLockedAt" jsonb, "startDate" text, "installDate" text)
      where q.workspace_id = ws and q.id in (select ids.id from ids)), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(jsonb_build_object('startIso', b.start_date, 'endIso', b.end_date))
      from public.vf_calendar_blockouts b where b.workspace_id = ws), '[]'::jsonb),
    'colors', coalesce((
      select jsonb_object_agg(c.key, c.value)
      from public.drafts d, jsonb_each_text(d.draft -> 'colors') c
      where d.workspace_id = ws and d.draft_id = 'vf_calendar_colors_v1'
        and jsonb_typeof(d.draft -> 'colors') = 'object'
        and c.key in (select ids.id from ids)), '{}'::jsonb)
  ));
end $$;

-- One job. Lists what to include, so anything new stays out until it's added here.
create or replace function public.vf_crew_job(p_job text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with j as (
    select i.job_id, i.q, i.d from public.vf_install_jobs() i where i.job_id = p_job
  ), rows as (
    select e.v, e.at, 'takeoff' as src from j, jsonb_array_elements(public.vf_list(j.d -> 'takeoffMaterials')) with ordinality e (v, at)
    union all
    select e.v, e.at, 'items' from j, jsonb_array_elements(public.vf_list(j.d -> 'items')) with ordinality e (v, at)
    union all
    select e.v, 10000 + e.at, 'manual' from j, jsonb_array_elements(public.vf_list(j.d -> 'takeoffManualItems')) with ordinality e (v, at)
  ), materials as (
    select src, at, v ->> 'name' as name, public.vf_num(v ->> 'qty') as qty, v ->> 'unit' as unit
    from rows
    where v ->> 'section' = 'materials' and public.vf_num(v ->> 'qty') > 0
  ), combos as (
    select c.v, c.at from j, jsonb_array_elements(public.vf_list(j.d -> 'comboCards')) with ordinality c (v, at)
    where coalesce(c.v -> 'selectedStyle' ->> 'name', '') <> ''
  ), cards as (
    select v, at from combos
    union all
    select jsonb_build_object('fenceType', j.d -> 'selectedFenceType', 'selectedStyle', j.d -> 'selectedStyle',
      'materialsDetails', j.d -> 'materialsDetails', 'extraPosts', j.d -> 'extraPosts'), 1
    from j where not exists (select 1 from combos) and coalesce(j.d -> 'selectedStyle' ->> 'name', '') <> ''
  ), design as (
    select x.v from j, jsonb_array_elements(public.vf_list(j.d -> 'fenceBuilder' -> 'designs')) x (v)
    where x.v ->> 'id' = j.d -> 'fenceBuilder' ->> 'selectedDesignId'
      and exists (select 1 from cards where lower(trim(cards.v -> 'selectedStyle' ->> 'name')) = 'fence builder')
    limit 1
  ), parts as (
    -- A part added by hand is saved as "catalog:<key>", with its name in the catalog.
    select p.src, p.at, p.qty, coalesce((
      select c ->> 'name' from j, jsonb_array_elements(public.vf_list(j.d -> 'fenceBuilder' -> 'catalog')) c
      where 'catalog:' || (c ->> 'key') = p.name limit 1), p.name) as name
    from (
      select 'panel' as src, x.at, x.v ->> 'materialKey' as name, public.vf_num(x.v ->> 'qtyPerPanel') as qty
      from design, jsonb_array_elements(public.vf_list(design.v -> 'panelComponents')) with ordinality x (v, at)
      union all
      select 'post', x.at, x.v ->> 'materialKey', public.vf_num(x.v ->> 'qtyPerPost')
      from design, jsonb_array_elements(public.vf_list(design.v -> 'postComponents')) with ordinality x (v, at)
    ) p
    where coalesce(p.name, '') <> '' and p.qty > 0
  )
  select jsonb_build_object(
    'id', j.job_id,
    'customerName', j.d ->> 'customerName',
    'title', j.d ->> 'title',
    'phoneNumber', j.d ->> 'phoneNumber',
    'email', j.d ->> 'email',
    'projectAddress', j.d ->> 'projectAddress',
    'style', public.vf_style_names(j.d),
    'notes', j.d ->> 'notes',
    'segments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.v ->> 'id',
        'build', s.v ->> 'cardId',
        'label', s.v ->> 'label',
        'length', public.vf_num(s.v ->> 'length'),
        'gate', coalesce(s.v ->> 'gateType', case when s.v ->> 'gate' = 'true' then 'walk' else 'none' end),
        'removed', coalesce(s.v ->> 'removed', 'false') = 'true',
        'tearOut', 'true' in (coalesce(s.v ->> 'removal', ''), coalesce(s.v ->> 'removed', ''))
      ) order by s.at)
      from jsonb_array_elements(public.vf_list(j.d -> 'segments')) with ordinality s (v, at)
      where public.vf_num(s.v ->> 'length') > 0), '[]'::jsonb),
    -- How it's built. Only the settings named here, none of which hold a price.
    'builds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.v ->> 'id',
        'fenceType', c.v ->> 'fenceType',
        'style', c.v -> 'selectedStyle' ->> 'name',
        'extraPosts', public.vf_num(c.v ->> 'extraPosts'),
        'extraPostSize', public.vf_num(c.v ->> 'extraPostSize'),
        'details', coalesce((
          select jsonb_object_agg(m.key, m.value)
          from jsonb_each(case when jsonb_typeof(c.v -> 'materialsDetails') = 'object' then c.v -> 'materialsDetails' else '{}'::jsonb end) m
          where m.key in ('woodType', 'railMaterial', 'topCapMaterial', 'picketMaterial', 'picketSpacingIn', 'trimMaterial',
            'twoByTwoMaterial', 'horizontalCedarBoardProfile', 'horizontalCedarBoardMaterial', 'horizontalCedarVerticals',
            'shadowboxBoardMaterial', 'postDim', 'postSize', 'postType', 'postCaps', 'topCaps', 'arbor', 'splitRailRails',
            'splitRailWireMesh', 'splitRailMaterial', 'fourRailPoplarWireMesh', 'fourRailPoplarPostCaps', 'fourRailPoplarThreeRail',
            'fourRailWireMeshWireMesh', 'fourRailWireMeshPostCaps', 'fourRailWireMeshThreeRail', 'pictureFrameTrimPieces',
            'pictureFrameMiddle', 'pictureFrameTrimMaterial', 'takeoffPreset', 'aluminumPanelHeight', 'aluminumGateWidths', 'aluminumLatches', 'aluminumGateShapes', 'aluminumArchedGates', 'aluminumColor', 'mansfieldWalkGateOptions', 'mansfieldDoubleGateOptions',
            'atlanticWalkGateOptions', 'atlanticDoubleGateOptions', 'pacificWalkGateOptions', 'pacificDoubleGateOptions',
            'toledoWalkGateOptions', 'toledoDoubleGateOptions', 'vinylColor', 'vinylPanelWidthFt', 'vinylPanelHeightFt',
            'vinylPostSize', 'vinylTop', 'vinylCap', 'vinylGateWidths', 'vinylGateStyles', 'vinylParts', 'chainLink', 'driveGates')), '{}'::jsonb)
      ) order by c.at)
      from cards c), '[]'::jsonb),
    'design', (
      select jsonb_build_object(
        'name', x.v ->> 'name',
        'postCentersFt', public.vf_num(x.v ->> 'postCentersFt'),
        'pickets', case when x.v ->> 'picketsEnabled' = 'true' then x.v ->> 'picketMaterial' end,
        'picketSpacingIn', case when x.v ->> 'picketsEnabled' = 'true' then public.vf_num(x.v ->> 'picketSpacingIn') end,
        'wireMesh', coalesce(x.v ->> 'wireMeshEnabled', 'false') = 'true',
        'perPanel', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'qty', p.qty) order by p.at) from parts p where p.src = 'panel'), '[]'::jsonb),
        'perPost', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'qty', p.qty) order by p.at) from parts p where p.src = 'post'), '[]'::jsonb))
      from design x),
    -- The contract's rule: the takeoff if there is one, or the older item list.
    'materials', coalesce((
      select jsonb_agg(jsonb_build_object('name', m.name, 'qty', m.qty, 'unit', m.unit) order by m.at)
      from materials m
      where m.src in ('manual', case when exists (select 1 from materials where src = 'takeoff') then 'takeoff' else 'items' end)
        and lower(trim(m.name)) not in ('disposal', 'delivery', 'equipment fees', 'equipment fee')), '[]'::jsonb),
    'extraWork', coalesce((
      select jsonb_agg(distinct regexp_replace(r.v ->> 'name', '\s*\([0-9.]+%\)', ''))
      from rows r
      where r.src = 'items' and r.v ->> 'section' in ('labor', 'additional')
        and coalesce(r.v ->> 'name', '') not in ('', 'Days labor')
        and public.vf_num(r.v ->> 'lineTotal') <> 0), '[]'::jsonb),
    'projectPhotoUrl', coalesce(nullif(j.d ->> 'projectPhotoUrl', ''), j.d ->> 'projectPhotoDataUrl'),
    'styles', coalesce((
      select jsonb_agg(jsonb_build_object('name', c -> 'selectedStyle' ->> 'name', 'thumb', c -> 'selectedStyle' ->> 'thumb'))
      from jsonb_array_elements(public.vf_list(j.d -> 'comboCards') || jsonb_build_array(jsonb_build_object('selectedStyle', j.d -> 'selectedStyle'))) c
      where coalesce(c -> 'selectedStyle' ->> 'thumb', '') <> ''), '[]'::jsonb),
    'preInstallPhotos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'src', case when jsonb_typeof(p.v) = 'string' then p.v #>> '{}' else p.v ->> 'src' end,
        'note', p.v ->> 'note') order by p.at)
      from jsonb_array_elements(public.vf_list(j.d -> 'preInstallPhotos')) with ordinality p (v, at)), '[]'::jsonb)
  )
  from j;
$$;

-- 4) Install photos --------------------------------------------------------

create table if not exists public.vf_install_photos (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  job_id text not null,
  path text not null unique,
  note text not null default '' check (length(note) <= 500),
  added_by uuid not null,
  added_by_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists vf_install_photos_job_idx on public.vf_install_photos (workspace_id, job_id, created_at);

-- Changes whenever the job or its install photos do, so an open job knows to reload.
create or replace function public.vf_crew_job_stamp(p_job text)
returns text language sql stable security definer set search_path = '' as $$
  select concat_ws('|', d.updated_at, q.updated_at, q.status,
    (select count(*) || ' ' || max(p.created_at) from public.vf_install_photos p where p.workspace_id = q.workspace_id and p.job_id = q.id))
  from public.vf_quotes q
  join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
  where q.id = p_job and q.id in (select public.vf_install_job_ids())
    and q.workspace_id = (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid() and s.active);
$$;

-- Employees can add to jobs they can see; the office can add to any.
create or replace function public.vf_can_add_install_photo(p_job text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.vf_is_office() or (public.vf_is_crew() and public.vf_can_see_install_job(p_job));
$$;

create or replace function public.vf_stamp_install_photo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.user_id, s.name, s.workspace_id, now()
    into new.added_by, new.added_by_name, new.workspace_id, new.created_at
    from public.vf_staff s where s.user_id = auth.uid() and s.active;
  return new;
end $$;
drop trigger if exists vf_stamp_install_photo on public.vf_install_photos;
create trigger vf_stamp_install_photo before insert on public.vf_install_photos
  for each row execute function public.vf_stamp_install_photo();

alter table public.vf_install_photos enable row level security;
revoke all on public.vf_install_photos from anon, authenticated;
grant select, delete on public.vf_install_photos to authenticated;
grant insert (job_id, path, note) on public.vf_install_photos to authenticated;

drop policy if exists "See" on public.vf_install_photos;
create policy "See" on public.vf_install_photos for select to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and public.vf_can_see_install_job(job_id)));
drop policy if exists "Add" on public.vf_install_photos;
create policy "Add" on public.vf_install_photos for insert to authenticated
  with check (public.vf_can_add_install_photo(job_id) and starts_with(path, job_id || '/' || auth.uid() || '/'));
drop policy if exists "Remove" on public.vf_install_photos;
create policy "Remove" on public.vf_install_photos for delete to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and added_by = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('install-photos', 'install-photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false;

-- Files are <job>/<who added it>/<file>.
drop policy if exists "Install photos: see" on storage.objects;
create policy "Install photos: see" on storage.objects for select to authenticated
  using (bucket_id = 'install-photos' and ((select public.vf_is_office())
    or ((select public.vf_is_crew()) and public.vf_can_see_install_job((storage.foldername(name))[1]))));
drop policy if exists "Install photos: add" on storage.objects;
create policy "Install photos: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'install-photos' and (storage.foldername(name))[2] = auth.uid()::text
    and public.vf_can_add_install_photo((storage.foldername(name))[1]));
drop policy if exists "Install photos: remove" on storage.objects;
create policy "Install photos: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'install-photos' and ((select public.vf_is_office())
    or ((select public.vf_is_crew()) and (storage.foldername(name))[2] = auth.uid()::text)));

-- 5) The office's own job photos -------------------------------------------

-- By the photo's saved link: a "Save as new" copy points at another job's folder.
create or replace function public.vf_crew_can_open_photo(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.vf_is_crew() and exists (
    select 1 from public.vf_install_jobs() j
    where strpos(left(coalesce(j.d ->> 'projectPhotoUrl', ''), 2000), p_path) > 0
      or exists (
        select 1 from jsonb_array_elements(public.vf_list(j.d -> 'preInstallPhotos')) p
        where strpos(left(coalesce(p ->> 'src', p #>> '{}'), 2000), p_path) > 0
      )
  );
$$;

do $$
declare p record;
begin
  for p in select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || coalesce(with_check, '')) like '%draft-photos%'
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;
create policy "Job photos: see" on storage.objects for select to authenticated
  using (bucket_id = 'draft-photos' and ((select public.vf_is_office()) or public.vf_crew_can_open_photo(name)));
create policy "Job photos: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'draft-photos' and (select public.vf_is_office()));
create policy "Job photos: replace" on storage.objects for update to authenticated
  using (bucket_id = 'draft-photos' and (select public.vf_is_office()))
  with check (bucket_id = 'draft-photos' and (select public.vf_is_office()));

-- 6) Days off ---------------------------------------------------------------

create table if not exists public.vf_time_off (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  user_id uuid not null,
  name text not null,
  start_date date not null,
  end_date date not null,
  reason text not null default '' check (length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  decided_by_name text null,
  decided_at timestamptz null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 60)
);

create or replace function public.vf_stamp_time_off()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.user_id, s.name, s.workspace_id, 'pending', null, null, now()
    into new.user_id, new.name, new.workspace_id, new.status, new.decided_by_name, new.decided_at, new.created_at
    from public.vf_staff s where s.user_id = auth.uid() and s.active;
  return new;
end $$;
drop trigger if exists vf_stamp_time_off on public.vf_time_off;
create trigger vf_stamp_time_off before insert on public.vf_time_off
  for each row execute function public.vf_stamp_time_off();

alter table public.vf_time_off enable row level security;
revoke all on public.vf_time_off from anon, authenticated;
grant select, delete on public.vf_time_off to authenticated;
grant insert (start_date, end_date, reason) on public.vf_time_off to authenticated;

drop policy if exists "See" on public.vf_time_off;
create policy "See" on public.vf_time_off for select to authenticated
  using ((select public.vf_is_office()) or ((select public.vf_is_crew()) and user_id = auth.uid()));
drop policy if exists "Ask" on public.vf_time_off;
create policy "Ask" on public.vf_time_off for insert to authenticated
  with check ((select public.vf_is_crew()) and user_id = auth.uid());
drop policy if exists "Cancel" on public.vf_time_off;
create policy "Cancel" on public.vf_time_off for delete to authenticated
  using ((select public.vf_is_crew()) and user_id = auth.uid() and status = 'pending');

create or replace function public.vf_decide_time_off(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_time_off set
    status = case when p_approve then 'approved' else 'denied' end,
    decided_by_name = (select s.name from public.vf_staff s where s.user_id = auth.uid()),
    decided_at = now()
  where id = p_id;
  if not found then
    raise exception 'request_gone';
  end if;
end $$;

-- 7) The Crew screen ----------------------------------------------------------

alter table public.vf_staff enable row level security;
revoke all on public.vf_staff from anon, authenticated;
grant select on public.vf_staff to authenticated;
drop policy if exists "Office" on public.vf_staff;
create policy "Office" on public.vf_staff for select to authenticated using ((select public.vf_is_office()));

create or replace function public.vf_add_crew(p_email text, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if trim(coalesce(p_name, '')) = '' then
    raise exception 'name_needed';
  end if;
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if uid is null then
    raise exception 'no_login';
  end if;
  if exists (select 1 from public.vf_staff s where s.user_id = uid and s.role = 'office') then
    raise exception 'is_office';
  end if;
  insert into public.vf_staff (user_id, workspace_id, email, name, role)
  values (uid, (select s.workspace_id from public.vf_staff s where s.user_id = auth.uid()), lower(trim(p_email)), trim(p_name), 'crew')
  on conflict (user_id) do update set name = excluded.name, email = excluded.email, active = true;
end $$;

create or replace function public.vf_set_crew_active(p_user uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_staff set active = p_active where user_id = p_user and role = 'crew';
end $$;

-- 8) Only signed-in people may call any of this. -------------------------------

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'vf_is_office', 'vf_is_crew', 'vf_me', 'vf_num', 'vf_list', 'vf_install_job_ids', 'vf_install_jobs', 'vf_can_see_install_job',
      'vf_style_names', 'vf_crew_calendar', 'vf_crew_job', 'vf_crew_job_stamp', 'vf_can_add_install_photo', 'vf_stamp_install_photo',
      'vf_crew_can_open_photo', 'vf_stamp_time_off', 'vf_decide_time_off', 'vf_add_crew', 'vf_set_crew_active')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    -- vf_install_jobs returns whole quotes, so only the functions here may use it.
    if f.name not in ('vf_install_job_ids', 'vf_install_jobs', 'vf_num', 'vf_list', 'vf_style_names', 'vf_stamp_install_photo', 'vf_stamp_time_off') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

commit;
