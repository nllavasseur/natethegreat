-- Contracts signed in the app or from a link, and whether each has been opened or signed.
-- Run once, after scripts/supabase_payments.sql, supabase_job_costs.sql,
-- supabase_job_tasks.sql and supabase_crew_notes.sql, then supabase_payments.sql and
-- supabase_online_payments.sql again. Safe to run again.

begin;

create table if not exists public.vf_contracts (
  -- The key in the customer's link.
  token uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  quote_id text not null,
  -- The contract just as it was when it was made, so later changes don't touch what they sign.
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 400000),
  title text not null default '' check (length(title) <= 300),
  total numeric(12, 2) not null,
  -- The job's price then. If that moves, an unsigned link stops working.
  quote_total numeric(12, 2) not null,
  -- For added work: the price before it.
  was_total numeric(12, 2) null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  opened_at timestamptz null,
  signed_at timestamptz null,
  signed_here boolean not null default false,
  signatures jsonb null,
  cancelled_at timestamptz null,
  file_id uuid null,
  filing_until timestamptz null
);
create index if not exists vf_contracts_idx on public.vf_contracts (workspace_id, quote_id, created_at desc);
alter table public.vf_contracts enable row level security;
-- Only through the functions below.
revoke all on public.vf_contracts from anon, authenticated;

-- Signed, but not marked Sold yet: whichever office phone opens next does that.
create or replace function public.vf_has_signed(p_ws uuid, p_job text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vf_contracts c where c.workspace_id = p_ws and c.quote_id = p_job and c.signed_at is not null);
$$;
revoke all on function public.vf_has_signed(uuid, text) from public, anon, authenticated;

create or replace function public.vf_put_job_task(p_ws uuid, p_job text, p_key text, p_done boolean, p_by text)
returns void language sql security definer set search_path = '' as $$
  insert into public.job_tasks as t (workspace_id, draft_id, updated_at, job_tasks)
  select p_ws, p_job, now(), (case when jsonb_typeof(d.draft -> 'jobTasks') = 'object' then d.draft -> 'jobTasks' else '{}' end)
    || jsonb_build_object(p_key, p_done, '_by', case when p_done then jsonb_build_object(p_key, jsonb_build_object('name', p_by, 'at', now())) else '{}' end)
  from public.drafts d where d.workspace_id = p_ws and d.draft_id = p_job
  on conflict (workspace_id, draft_id) do update set updated_at = now(),
    job_tasks = (case when jsonb_typeof(t.job_tasks) = 'object' then t.job_tasks else coalesce(excluded.job_tasks, '{}') end)
      || jsonb_build_object(p_key, p_done, '_by', (coalesce(t.job_tasks -> '_by', '{}') - p_key)
        || case when p_done then jsonb_build_object(p_key, jsonb_build_object('name', p_by, 'at', now())) else '{}' end);
$$;

-- A link for one job. Making another turns off any that isn't signed yet, unless it's the same contract.
create or replace function public.vf_make_contract(p_job text, p_data jsonb, p_title text, p_total numeric, p_was numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
  price numeric;
  t uuid;
begin
  if ws is null or not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select coalesce(public.vf_num(q.totals ->> 'total'), 0) into price from public.vf_quotes q where q.workspace_id = ws and q.id = p_job;
  if price is null then
    raise exception 'job_gone';
  end if;
  select c.token into t from public.vf_contracts c
  where c.workspace_id = ws and c.quote_id = p_job and c.signed_at is null and c.cancelled_at is null and c.data = p_data and c.quote_total = round(price, 2)
    and c.was_total is not distinct from round(p_was, 2)
  order by c.created_at desc limit 1;
  update public.vf_contracts c set cancelled_at = now()
  where c.workspace_id = ws and c.quote_id = p_job and c.signed_at is null and c.cancelled_at is null and c.token is distinct from t;
  if t is null then
    insert into public.vf_contracts (workspace_id, quote_id, data, title, total, quote_total, was_total, created_by_name)
    values (ws, p_job, p_data, left(coalesce(p_title, ''), 300), p_total, price, p_was, (select s.name from public.vf_staff s where s.user_id = auth.uid()))
    returning token into t;
    -- Added work needs its own signature.
    if p_was is not null then
      perform public.vf_put_job_task(ws, p_job, 'signedContract', false, '');
    end if;
  end if;
  return t;
end $$;

create or replace function public.vf_cancel_contract(p_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_contracts c set cancelled_at = now() where c.token = p_token and c.workspace_id = public.vf_my_workspace() and c.signed_at is null;
end $$;

-- For the customer, who isn't signed in. Only the contract itself.
create or replace function public.vf_open_contract(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.vf_contracts;
begin
  select * into c from public.vf_contracts x where x.token = p_token;
  if c.token is null then
    return null;
  end if;
  if c.signed_at is not null then
    return jsonb_build_object('state', 'signed', 'data', c.data, 'title', c.title, 'was', c.was_total, 'signatures', c.signatures, 'signed_at', c.signed_at,
      'invoice', (select i.token from public.vf_invoices i where i.workspace_id = c.workspace_id and i.quote_id = c.quote_id));
  end if;
  if c.cancelled_at is not null or not exists (
    select 1 from public.vf_quotes q where q.workspace_id = c.workspace_id and q.id = c.quote_id and q.status <> 'void' and round(coalesce(public.vf_num(q.totals ->> 'total'), 0), 2) = c.quote_total) then
    return jsonb_build_object('state', 'old');
  end if;
  if auth.uid() is null and c.opened_at is null then
    update public.vf_contracts x set opened_at = now() where x.token = p_token;
  end if;
  return jsonb_build_object('state', 'open', 'data', c.data, 'title', c.title, 'was', c.was_total);
end $$;

-- Signed here by someone in the office, or from the link through the app's own server,
-- which proves itself with p_proof. Once only.
create or replace function public.vf_sign_contract(p_proof text, p_token uuid, p_signatures jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.vf_contracts;
  is_server boolean := exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_proof, ''), 'UTF8')), 'hex'));
  who text;
begin
  select * into c from public.vf_contracts x where x.token = p_token for update;
  if not is_server and not coalesce(public.vf_is_office() and c.workspace_id = public.vf_my_workspace(), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if c.token is null then
    raise exception 'contract_gone';
  end if;
  if c.signed_at is not null then
    return jsonb_build_object('news', false);
  end if;
  if public.vf_open_contract(p_token) ->> 'state' <> 'open' then
    raise exception 'contract_old';
  end if;
  if jsonb_typeof(p_signatures) <> 'array' or jsonb_array_length(p_signatures) not between 1 and 12 or pg_column_size(p_signatures) > 400000
    or exists (select 1 from jsonb_array_elements(p_signatures) s where s <> 'null' and not (jsonb_typeof(s -> 'strokes') = 'array' and jsonb_array_length(s -> 'strokes') > 0 and length(trim(coalesce(s ->> 'name', ''))) between 1 and 80)) then
    raise exception 'bad_signature';
  end if;
  who := (select string_agg(trim(s ->> 'name'), ' and ') from jsonb_array_elements(p_signatures) s where s <> 'null');
  if who is null then
    raise exception 'bad_signature';
  end if;
  update public.vf_contracts x set signed_at = now(), signatures = p_signatures, signed_here = not is_server where x.token = p_token;
  perform public.vf_put_job_task(c.workspace_id, c.quote_id, 'signedContract', true, who);
  -- So their page can take the deposit right after.
  insert into public.vf_invoices (workspace_id, quote_id) select c.workspace_id, c.quote_id
  where not exists (select 1 from public.vf_invoices i where i.workspace_id = c.workspace_id and i.quote_id = c.quote_id) on conflict do nothing;
  return jsonb_build_object('news', true, 'name', who, 'job', c.quote_id, 'total', c.total, 'was', c.was_total, 'phones', case when is_server then (
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
    from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
    where s.workspace_id = c.workspace_id and s.role = 'office' and s.active) else '[]' end);
end $$;

-- Signed ones whose PDF hasn't been made yet. Each is handed to one phone at a time.
create or replace function public.vf_take_signed_contracts()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
  out jsonb;
begin
  if ws is null or not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  with mine as (
    select x.token from public.vf_contracts x
    where x.workspace_id = ws and x.signed_at is not null and x.file_id is null and coalesce(x.filing_until, '-infinity') < now()
    order by x.signed_at limit 5 for update skip locked
  ), taken as (
    update public.vf_contracts x set filing_until = now() + interval '2 minutes' from mine where x.token = mine.token returning x.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('token', t.token, 'job', t.quote_id, 'data', t.data, 'title', t.title, 'was', t.was_total, 'total', t.total, 'signatures', t.signatures, 'signed_at', t.signed_at, 'status', q.status)), '[]') into out
  from taken t left join public.vf_quotes q on q.workspace_id = ws and q.id = t.quote_id;
  return out;
end $$;

-- Files the PDF with the job's signed contracts. False if another phone already did.
create or replace function public.vf_file_contract(p_token uuid, p_path text, p_file_name text, p_label text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  c public.vf_contracts;
  f uuid;
begin
  select * into c from public.vf_contracts x where x.token = p_token and x.workspace_id = public.vf_my_workspace() for update;
  if c.token is null or not public.vf_is_office() or not starts_with(p_path, c.quote_id || '/') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if c.signed_at is null or c.file_id is not null then
    return false;
  end if;
  insert into public.vf_job_files (quote_id, kind, path, file_name, label) values (c.quote_id, 'contract', p_path, left(p_file_name, 200), left(p_label, 200)) returning id into f;
  update public.vf_contracts x set file_id = f where x.token = p_token;
  return true;
end $$;

-- One job's, or everyone's from the last few months. price: what the job costs now.
create or replace function public.vf_list_contracts(p_job text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('token', c.token, 'job', c.quote_id, 'total', c.total, 'was', c.was_total, 'created_at', c.created_at, 'created_by_name', c.created_by_name,
      'opened_at', c.opened_at, 'signed_at', c.signed_at, 'signed_here', c.signed_here,
      'signed_by', (select string_agg(trim(s ->> 'name'), ' and ') from jsonb_array_elements(case when jsonb_typeof(c.signatures) = 'array' then c.signatures else '[]' end) s where s <> 'null'),
      'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), 'Job'), 'phone', coalesce(q.phone_number, ''), 'email', coalesce(q.data ->> 'email', ''), 'status', q.status,
      'price', round(coalesce(public.vf_num(q.totals ->> 'total'), 0), 2), 'quote_total', c.quote_total)
    order by c.created_at desc), '[]')
  from public.vf_contracts c join public.vf_quotes q on q.workspace_id = c.workspace_id and q.id = c.quote_id
  where public.vf_is_office() and c.workspace_id = public.vf_my_workspace() and c.cancelled_at is null
    and (c.quote_id = p_job or (p_job is null and c.created_at > now() - interval '120 days'));
$$;

-- One added by hand counts as signed too.
create or replace function public.vf_contract_file_added()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.vf_put_job_task(new.workspace_id, new.quote_id, 'signedContract', true, new.added_by_name);
  return new;
end $$;
drop trigger if exists vf_contract_file_added on public.vf_job_files;
create trigger vf_contract_file_added after insert on public.vf_job_files
  for each row when (new.kind = 'contract') execute function public.vf_contract_file_added();

-- Jobs that already have one, the first time this is run.
do $$
declare f record;
begin
  for f in
    select distinct on (x.workspace_id, x.quote_id) x.workspace_id, x.quote_id, x.added_by_name from public.vf_job_files x
    left join public.job_tasks t on t.workspace_id = x.workspace_id and t.draft_id = x.quote_id
    where x.kind = 'contract' and not coalesce(t.job_tasks ? 'signedContract', false)
    order by x.workspace_id, x.quote_id, x.created_at desc
  loop
    perform public.vf_put_job_task(f.workspace_id, f.quote_id, 'signedContract', true, f.added_by_name);
  end loop;
  for f in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('vf_put_job_task', 'vf_make_contract', 'vf_cancel_contract', 'vf_open_contract', 'vf_sign_contract',
      'vf_take_signed_contracts', 'vf_file_contract', 'vf_list_contracts', 'vf_contract_file_added')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.name not in ('vf_put_job_task', 'vf_contract_file_added') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if f.name in ('vf_open_contract', 'vf_sign_contract') then
      execute format('grant execute on function %s to anon', f.sig);
    end if;
  end loop;
end $$;

commit;
