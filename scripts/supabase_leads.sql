-- Leads from the Hibu website form. Run once, after scripts/supabase_crew_notes.sql.
-- Safe to run again.

begin;

create table if not exists public.vf_leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  -- The email it came from, so the same one is never added twice.
  message_id text not null,
  -- The estimate made from it.
  draft_id text not null,
  name text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  contact_by text not null default '',
  services text not null default '',
  message text not null default '',
  score text not null default '',
  -- A customer already in Quotes with the same phone number.
  repeat_of text null,
  received_at timestamptz not null,
  handled_at timestamptz null,
  handled_by_name text null,
  created_at timestamptz not null default now(),
  unique (workspace_id, message_id)
);
create index if not exists vf_leads_draft_idx on public.vf_leads (workspace_id, draft_id);

alter table public.vf_leads enable row level security;
revoke all on public.vf_leads from anon, authenticated;
grant select on public.vf_leads to authenticated;
drop policy if exists "Office" on public.vf_leads;
create policy "Office" on public.vf_leads for select to authenticated using ((select public.vf_is_office()));

-- The script in the office's Gmail isn't signed in here, so it uses a key. Only the
-- key's hash is kept.
create table if not exists public.vf_lead_key (
  workspace_id uuid primary key,
  key_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz null
);
alter table public.vf_lead_key enable row level security;
revoke all on public.vf_lead_key from anon, authenticated;

create or replace function public.vf_new_lead_key()
returns text language plpgsql security definer set search_path = '' as $$
declare
  k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.vf_lead_key (workspace_id, key_hash)
  select s.workspace_id, encode(sha256(convert_to(k, 'UTF8')), 'hex') from public.vf_staff s where s.user_id = auth.uid()
  on conflict (workspace_id) do update set key_hash = excluded.key_hash, created_at = now(), last_seen_at = null;
  return k;
end $$;

create or replace function public.vf_lead_connection()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('created_at', k.created_at, 'last_seen_at', k.last_seen_at)
  from public.vf_lead_key k
  join public.vf_staff s on s.workspace_id = k.workspace_id and s.user_id = auth.uid() and s.active and s.role = 'office';
$$;

create or replace function public.vf_handle_lead(p_id uuid, p_handled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_leads set
    handled_at = case when p_handled then now() end,
    handled_by_name = case when p_handled then (select s.name from public.vf_staff s where s.user_id = auth.uid()) end
  where id = p_id;
end $$;

-- Makes the estimate and returns the office's phones to notify. With no message id,
-- it only notes that the script is still running.
create or replace function public.vf_add_lead(p_key text, p_message_id text, p_lead jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  wid uuid;
  lead_id uuid;
  did text := gen_random_uuid()::text;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
  digits text := right(regexp_replace(coalesce(p_lead ->> 'phone', ''), '\D', '', 'g'), 10);
  repeat_name text;
  f record;
begin
  update public.vf_lead_key k set last_seen_at = now()
  where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
  returning k.workspace_id into wid;
  if wid is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_message_id, '') = '' then
    return jsonb_build_object('added', false);
  end if;

  if length(digits) = 10 then
    select coalesce(nullif(trim(q.customer_name), ''), 'an earlier quote') into repeat_name
    from public.vf_quotes q
    where q.workspace_id = wid and right(regexp_replace(coalesce(q.phone_number, ''), '\D', '', 'g'), 10) = digits
    order by q.updated_at desc nulls last limit 1;
  end if;

  select
    left(trim(coalesce(p_lead ->> 'name', '')), 200) as name, left(trim(coalesce(p_lead ->> 'phone', '')), 60) as phone,
    left(trim(coalesce(p_lead ->> 'email', '')), 200) as email, left(trim(coalesce(p_lead ->> 'address', '')), 300) as address,
    left(trim(coalesce(p_lead ->> 'contact_by', '')), 100) as contact_by, left(trim(coalesce(p_lead ->> 'services', '')), 300) as services,
    left(trim(coalesce(p_lead ->> 'message', '')), 8000) as message, left(trim(coalesce(p_lead ->> 'score', '')), 60) as score
  into f;

  insert into public.vf_leads (workspace_id, message_id, draft_id, name, phone, email, address, contact_by, services, message, score, repeat_of, received_at)
  values (wid, left(p_message_id, 200), did, f.name, f.phone, f.email, f.address, f.contact_by, f.services, f.message, f.score, repeat_name,
    coalesce((p_lead ->> 'received_at')::timestamptz, now()))
  on conflict (workspace_id, message_id) do nothing
  returning id into lead_id;
  if lead_id is null then
    return jsonb_build_object('added', false);
  end if;

  insert into public.drafts (workspace_id, draft_id, draft)
  values (wid, did, jsonb_build_object(
    'id', did, 'status', 'estimate', 'customerName', coalesce(nullif(f.name, ''), 'New lead'), 'phoneNumber', f.phone, 'email', f.email,
    'projectAddress', f.address, 'createdAt', ms, 'updatedAt', ms));

  return jsonb_build_object('added', true, 'id', lead_id, 'repeat_of', repeat_name, 'phones', (
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
    from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
    where s.workspace_id = wid and s.role = 'office' and s.active));
end $$;

revoke all on function public.vf_new_lead_key() from public, anon, authenticated;
revoke all on function public.vf_lead_connection() from public, anon, authenticated;
revoke all on function public.vf_handle_lead(uuid, boolean) from public, anon, authenticated;
revoke all on function public.vf_add_lead(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.vf_new_lead_key() to authenticated;
grant execute on function public.vf_lead_connection() to authenticated;
grant execute on function public.vf_handle_lead(uuid, boolean) to authenticated;
grant execute on function public.vf_add_lead(text, text, jsonb) to anon;

commit;
