-- Paying an invoice online, from a bank account, through Stripe. Run once, after
-- scripts/supabase_payments.sql, supabase_crew_notes.sql and supabase_contracts.sql. Safe to run again.

begin;

create table if not exists public.vf_online_payments (
  -- Stripe's own id for it, so the same news twice is only counted once.
  session_id text primary key,
  intent_id text not null default '',
  workspace_id uuid not null,
  quote_id text not null,
  amount numeric(10, 2) not null check (amount > 0),
  -- pending: on its way. returned: it cleared, then the bank took it back.
  status text not null check (status in ('pending', 'paid', 'failed', 'returned')),
  is_test boolean not null default false,
  payment_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One that bounced stays on the Payments page until someone says it's handled.
alter table public.vf_online_payments add column if not exists handled_at timestamptz null;
create index if not exists vf_online_payments_idx on public.vf_online_payments (workspace_id, quote_id);
alter table public.vf_online_payments enable row level security;
revoke all on public.vf_online_payments from anon, authenticated;

create or replace function public.vf_stamp_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- One a customer made online, from vf_online_event. No one else can get here signed out.
  if auth.uid() is null then
    return new;
  end if;
  select s.workspace_id, s.name, now() into new.workspace_id, new.added_by_name, new.created_at from public.vf_staff s where s.user_id = auth.uid() and s.active;
  if not exists (select 1 from public.vf_quotes q where q.workspace_id = new.workspace_id and q.id = new.quote_id) then
    raise exception 'job_gone';
  end if;
  -- Being tracked now.
  delete from public.vf_settled_jobs x where x.workspace_id = new.workspace_id and x.quote_id = new.quote_id;
  return new;
end $$;

-- What Stripe said happened, from the app's own server, which proves itself the same way
-- the morning messages do. Returns the job and the office's phones if it's news.
drop function if exists public.vf_online_event(text, uuid, text, text, text, numeric, boolean);
create or replace function public.vf_online_event(p_token text, p_invoice uuid, p_session text, p_intent text, p_status text, p_amount numeric, p_test boolean, p_how text default 'Bank, online')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inv record;
  row_now public.vf_online_payments;
  was text;
  paid_before numeric;
  pid uuid;
begin
  if not exists (select 1 from public.vf_morning_sender m where m.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_status = 'returned' then
    select * into row_now from public.vf_online_payments o where o.intent_id = p_intent and p_intent <> '' for update;
  else
    select i.workspace_id, i.quote_id into inv from public.vf_invoices i where i.token = p_invoice;
    if inv.quote_id is null then
      raise exception 'no_invoice';
    end if;
    insert into public.vf_online_payments (session_id, intent_id, workspace_id, quote_id, amount, status, is_test)
    values (p_session, coalesce(p_intent, ''), inv.workspace_id, inv.quote_id, p_amount, 'pending', p_test)
    on conflict (session_id) do nothing;
    if found then
      was := '';
    end if;
    select * into row_now from public.vf_online_payments o where o.session_id = p_session for update;
  end if;
  if row_now.session_id is null then
    return jsonb_build_object('news', false);
  end if;
  was := coalesce(was, row_now.status);
  -- The news can come twice or out of order: one that's settled doesn't go back to on its way.
  if was = p_status or was = 'returned' or (p_status = 'pending' and was <> '') or (p_status = 'failed' and was = 'paid') or (p_status = 'returned' and was <> 'paid') then
    return jsonb_build_object('news', false);
  end if;

  if p_status = 'paid' then
    select coalesce(sum(p.amount), 0) into paid_before from public.vf_payments p where p.workspace_id = row_now.workspace_id and p.quote_id = row_now.quote_id;
    insert into public.vf_payments (workspace_id, quote_id, amount, paid_on, kind, method, added_by_name)
    select row_now.workspace_id, row_now.quote_id, row_now.amount, (now() at time zone 'America/New_York')::date,
      case when q.status = 'complete' and paid_before + row_now.amount >= coalesce((q.totals ->> 'total')::numeric, 0) - 0.004 then 'final'
        when q.status <> 'complete' and paid_before = 0 then 'deposit' else 'other' end,
      case when row_now.is_test then 'Online test, not real money' else left(coalesce(nullif(p_how, ''), 'Bank, online'), 60) end, 'the customer, online'
    from public.vf_quotes q where q.workspace_id = row_now.workspace_id and q.id = row_now.quote_id
    returning id into pid;
    delete from public.vf_settled_jobs x where x.workspace_id = row_now.workspace_id and x.quote_id = row_now.quote_id;
  elsif p_status = 'returned' then
    delete from public.vf_payments p where p.id = row_now.payment_id;
  end if;
  update public.vf_online_payments o set status = p_status, payment_id = pid, updated_at = now(),
    intent_id = case when coalesce(p_intent, '') = '' then o.intent_id else p_intent end
  where o.session_id = row_now.session_id;

  return jsonb_build_object('news', true, 'amount', row_now.amount, 'job', row_now.quote_id, 'name', (
      select coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), 'A customer') from public.vf_quotes q where q.workspace_id = row_now.workspace_id and q.id = row_now.quote_id),
    'phones', (
      select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'user_id', p.user_id, 'role', s.role, 'p256dh', p.p256dh, 'auth', p.auth)), '[]')
      from public.vf_staff s join public.vf_push_subscriptions p on p.user_id = s.user_id
      where s.workspace_id = row_now.workspace_id and s.role = 'office' and s.active));
end $$;
revoke all on function public.vf_online_event(text, uuid, text, text, text, numeric, boolean, text) from public, anon, authenticated;
grant execute on function public.vf_online_event(text, uuid, text, text, text, numeric, boolean, text) to anon;

create or replace function public.vf_handle_online(p_session text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.vf_online_payments o set handled_at = now()
  where o.session_id = p_session and o.workspace_id = public.vf_my_workspace() and o.status in ('failed', 'returned');
end $$;
revoke all on function public.vf_handle_online(text) from public, anon, authenticated;
grant execute on function public.vf_handle_online(text) to authenticated;

-- Every sold or finished job with what's been paid, what's on its way, and every payment.
create or replace function public.vf_balances()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'jobs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'status', q.status,
        'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), q.project_address, 'Job'),
        'address', coalesce(q.project_address, ''), 'phone', coalesce(q.phone_number, ''), 'email', coalesce(q.data ->> 'email', ''),
        'price', coalesce((q.totals ->> 'total')::numeric, 0), 'deposit', coalesce((q.totals ->> 'materialsSubtotal')::numeric, 0),
        'paid', coalesce(p.paid, 0), 'settled', x.quote_id is not null, 'coming', coalesce(o.coming, 0), 'updated_at', q.updated_at))
      from public.vf_quotes q
      left join (select y.quote_id, sum(y.amount) as paid from public.vf_payments y where y.workspace_id = ws group by 1) p on p.quote_id = q.id
      left join (select z.quote_id, sum(z.amount) as coming from public.vf_online_payments z where z.workspace_id = ws and z.status = 'pending' group by 1) o on o.quote_id = q.id
      left join public.vf_settled_jobs x on x.workspace_id = ws and x.quote_id = q.id
      where q.workspace_id = ws and q.status in ('sold', 'complete') and not starts_with(q.id, 'vf_')), '[]'),
    'online', coalesce((select jsonb_agg(jsonb_build_object('id', o.session_id, 'quote_id', o.quote_id, 'name', coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), 'Job'),
        'amount', o.amount, 'status', o.status, 'is_test', o.is_test, 'at', o.created_at, 'changed_at', o.updated_at) order by o.created_at desc)
      from public.vf_online_payments o left join public.vf_quotes q on q.workspace_id = ws and q.id = o.quote_id
      where o.workspace_id = ws and (o.status = 'pending' or (o.status in ('failed', 'returned') and o.handled_at is null))), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('name', (select coalesce(nullif(trim(q.customer_name), ''), nullif(trim(q.title), ''), 'Job') from public.vf_quotes q where q.workspace_id = ws and q.id = y.quote_id), 'id', y.id, 'quote_id', y.quote_id, 'amount', y.amount, 'paid_on', y.paid_on, 'kind', y.kind, 'method', y.method, 'added_by_name', y.added_by_name) order by y.paid_on, y.created_at)
      from public.vf_payments y where y.workspace_id = ws), '[]'));
end $$;

-- For the customer, who isn't signed in. Only what's on their contract: no phone, email,
-- notes, or what each material costs.
create or replace function public.vf_open_invoice(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', i.number, 'status', case when q.status = 'complete' then 'complete' else 'sold' end,
    'name', coalesce(q.customer_name, ''), 'address', coalesce(q.project_address, ''),
    'style', coalesce(public.vf_style_names(d.draft), q.selected_style ->> 'name', ''),
    'price', coalesce((q.totals ->> 'total')::numeric, 0), 'deposit', coalesce((q.totals ->> 'materialsSubtotal')::numeric, 0),
    'title', coalesce(q.title, ''),
    'parts', jsonb_build_object('materials', coalesce(public.vf_num(q.totals ->> 'materialsSubtotal'), 0),
      'labor', coalesce(public.vf_num(q.totals ->> 'laborSubtotal'), 0) + coalesce(public.vf_num(q.totals ->> 'additionalSubtotal'), 0),
      'removal', coalesce(public.vf_num(q.totals ->> 'removalTotal'), 0)),
    'fence', (select jsonb_build_object(
        'feet', coalesce(sum(public.vf_num(g.v ->> 'length')) filter (where not g.gone), 0),
        'torn_out', coalesce(sum(public.vf_num(g.v ->> 'length')) filter (where g.gone or g.v ->> 'removal' = 'true'), 0),
        'walk_gates', count(*) filter (where not g.gone and g.gate = 'walk'), 'double_gates', count(*) filter (where not g.gone and g.gate = 'double'))
      from (select x.v, coalesce(x.v ->> 'removed', '') = 'true' as gone, coalesce(x.v ->> 'gateType', case when x.v ->> 'gate' = 'true' then 'walk' else 'none' end) as gate
        from jsonb_array_elements(public.vf_list(d.draft -> 'segments')) as x (v)) g),
    'extras', coalesce((select jsonb_agg(distinct e.v ->> 'name') from jsonb_array_elements(public.vf_list(d.draft -> 'items')) as e (v)
      where (e.v ->> 'section' = 'additional' or (e.v ->> 'section' = 'labor' and e.v ->> 'name' <> 'Days labor')) and coalesce(e.v ->> 'name', '') <> '' and coalesce(public.vf_num(e.v ->> 'lineTotal'), 0) <> 0), '[]'),
    'settled', exists (select 1 from public.vf_settled_jobs x where x.workspace_id = i.workspace_id and x.quote_id = i.quote_id),
    'coming', coalesce((select sum(z.amount) from public.vf_online_payments z where z.workspace_id = i.workspace_id and z.quote_id = i.quote_id and z.status = 'pending'), 0),
    'tries', (select count(*) from public.vf_online_payments z where z.workspace_id = i.workspace_id and z.quote_id = i.quote_id),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'paid_on', p.paid_on, 'kind', p.kind, 'method', p.method) order by p.paid_on, p.created_at)
      from public.vf_payments p where p.workspace_id = i.workspace_id and p.quote_id = i.quote_id), '[]'))
  from public.vf_invoices i
  join public.vf_quotes q on q.workspace_id = i.workspace_id and q.id = i.quote_id
    and (q.status in ('sold', 'complete') or (q.status in ('estimate', 'pending') and public.vf_has_signed(q.workspace_id, q.id)))
  left join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
  where i.token = p_token;
$$;

commit;
