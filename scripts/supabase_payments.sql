-- What customers have paid, what they still owe, and invoices they can open from a
-- text or email. Run once, after scripts/supabase_bills.sql. Safe to run again, but then run
-- scripts/supabase_online_payments.sql again too, which adds to three of these functions.

begin;

create table if not exists public.vf_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  quote_id text not null,
  amount numeric(10, 2) not null check (amount > 0),
  paid_on date not null,
  kind text not null check (kind in ('deposit', 'final', 'other')),
  method text not null default '' check (length(method) <= 60),
  added_by_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists vf_payments_idx on public.vf_payments (workspace_id, quote_id);

-- Finished jobs from before payments were tracked, so they don't all look unpaid.
do $$
begin
  if to_regclass('public.vf_settled_jobs') is null then
    create table public.vf_settled_jobs (workspace_id uuid not null, quote_id text not null, primary key (workspace_id, quote_id));
    insert into public.vf_settled_jobs select q.workspace_id, q.id from public.vf_quotes q where q.status = 'complete';
  end if;
end $$;

create table if not exists public.vf_invoices (
  workspace_id uuid not null,
  quote_id text not null,
  number int generated always as identity (start with 1001),
  -- Whoever has it can open the invoice, so it can't be guessed.
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  primary key (workspace_id, quote_id)
);

create or replace function public.vf_stamp_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.workspace_id, s.name, now() into new.workspace_id, new.added_by_name, new.created_at from public.vf_staff s where s.user_id = auth.uid() and s.active;
  if not exists (select 1 from public.vf_quotes q where q.workspace_id = new.workspace_id and q.id = new.quote_id) then
    raise exception 'job_gone';
  end if;
  -- Being tracked now.
  delete from public.vf_settled_jobs x where x.workspace_id = new.workspace_id and x.quote_id = new.quote_id;
  return new;
end $$;
drop trigger if exists vf_stamp_payment on public.vf_payments;
create trigger vf_stamp_payment before insert on public.vf_payments for each row execute function public.vf_stamp_payment();

alter table public.vf_payments enable row level security;
alter table public.vf_settled_jobs enable row level security;
alter table public.vf_invoices enable row level security;
revoke all on public.vf_payments, public.vf_settled_jobs, public.vf_invoices from anon, authenticated;
grant select, delete on public.vf_payments to authenticated;
grant insert (quote_id, amount, paid_on, kind, method) on public.vf_payments to authenticated;
drop policy if exists "Office" on public.vf_payments;
create policy "Office" on public.vf_payments for all to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()))
  with check ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()));

-- Every sold or finished job with what's been paid, and every payment.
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
        'paid', coalesce(p.paid, 0), 'settled', x.quote_id is not null, 'updated_at', q.updated_at))
      from public.vf_quotes q
      left join (select y.quote_id, sum(y.amount) as paid from public.vf_payments y where y.workspace_id = ws group by 1) p on p.quote_id = q.id
      left join public.vf_settled_jobs x on x.workspace_id = ws and x.quote_id = q.id
      where q.workspace_id = ws and q.status in ('sold', 'complete') and not starts_with(q.id, 'vf_')), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'quote_id', y.quote_id, 'amount', y.amount, 'paid_on', y.paid_on, 'kind', y.kind, 'method', y.method, 'added_by_name', y.added_by_name) order by y.paid_on, y.created_at)
      from public.vf_payments y where y.workspace_id = ws), '[]'));
end $$;

-- A job from before this that still isn't paid, or the other way around.
create or replace function public.vf_set_settled(p_job text, p_settled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_settled then
    insert into public.vf_settled_jobs values (public.vf_my_workspace(), p_job) on conflict do nothing;
  else
    delete from public.vf_settled_jobs x where x.workspace_id = public.vf_my_workspace() and x.quote_id = p_job;
  end if;
end $$;

-- The same link every time for a job.
create or replace function public.vf_invoice_link(p_job text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ws uuid := public.vf_my_workspace();
begin
  if not public.vf_is_office() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vf_quotes q where q.workspace_id = ws and q.id = p_job
    and (q.status in ('sold', 'complete') or (q.status in ('estimate', 'pending') and public.vf_has_signed(q.workspace_id, q.id)))) then
    raise exception 'job_gone';
  end if;
  if not exists (select 1 from public.vf_invoices i where i.workspace_id = ws and i.quote_id = p_job) then
    insert into public.vf_invoices (workspace_id, quote_id) values (ws, p_job) on conflict do nothing;
  end if;
  return (select i.token from public.vf_invoices i where i.workspace_id = ws and i.quote_id = p_job);
end $$;

-- For the customer, who isn't signed in. Only what an invoice says: no phone, email,
-- notes or line prices.
create or replace function public.vf_open_invoice(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', i.number, 'status', q.status,
    'name', coalesce(q.customer_name, ''), 'address', coalesce(q.project_address, ''),
    'style', coalesce(q.selected_style ->> 'name', ''),
    'price', coalesce((q.totals ->> 'total')::numeric, 0), 'deposit', coalesce((q.totals ->> 'materialsSubtotal')::numeric, 0),
    'settled', exists (select 1 from public.vf_settled_jobs x where x.workspace_id = i.workspace_id and x.quote_id = i.quote_id),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'paid_on', p.paid_on, 'kind', p.kind, 'method', p.method) order by p.paid_on, p.created_at)
      from public.vf_payments p where p.workspace_id = i.workspace_id and p.quote_id = i.quote_id), '[]'))
  from public.vf_invoices i
  join public.vf_quotes q on q.workspace_id = i.workspace_id and q.id = i.quote_id and q.status in ('sold', 'complete')
  where i.token = p_token;
$$;

revoke all on function public.vf_stamp_payment(), public.vf_balances(), public.vf_set_settled(text, boolean), public.vf_invoice_link(text), public.vf_open_invoice(uuid) from public, anon, authenticated;
grant execute on function public.vf_balances(), public.vf_set_settled(text, boolean), public.vf_invoice_link(text) to authenticated;
grant execute on function public.vf_open_invoice(uuid) to anon, authenticated;

commit;
