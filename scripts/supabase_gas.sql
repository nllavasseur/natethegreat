-- Gas Nate and Cameron buy, for a job or just for the business. Run once, after
-- scripts/supabase_payments.sql. Safe to run again.

begin;

create table if not exists public.vf_gas (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  user_id uuid not null,
  added_by_name text not null,
  amount numeric(10, 2) not null check (amount > 0 and amount <= 10000),
  bought_on date not null,
  -- None when it isn't for one job.
  job_id text null,
  created_at timestamptz not null default now()
);
-- A photo of the receipt, in the private job-files bucket.
alter table public.vf_gas add column if not exists path text null unique check (starts_with(path, 'gas/'));
-- Driving to estimates, rather than for a job or the company.
alter table public.vf_gas add column if not exists for_estimates boolean not null default false;
alter table public.vf_gas drop constraint if exists vf_gas_one_thing;
alter table public.vf_gas add constraint vf_gas_one_thing check (not (for_estimates and job_id is not null));
create index if not exists vf_gas_idx on public.vf_gas (workspace_id, bought_on);

create or replace function public.vf_stamp_gas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select s.workspace_id, s.user_id, s.name, now() into new.workspace_id, new.user_id, new.added_by_name, new.created_at from public.vf_staff s where s.user_id = auth.uid() and s.active;
  if new.job_id is not null and not exists (select 1 from public.vf_quotes q where q.workspace_id = new.workspace_id and q.id = new.job_id) then
    raise exception 'job_gone';
  end if;
  return new;
end $$;
revoke all on function public.vf_stamp_gas() from public, anon, authenticated;
drop trigger if exists vf_stamp_gas on public.vf_gas;
create trigger vf_stamp_gas before insert on public.vf_gas for each row execute function public.vf_stamp_gas();

alter table public.vf_gas enable row level security;
revoke all on public.vf_gas from anon, authenticated;
grant select, delete on public.vf_gas to authenticated;
grant insert (amount, bought_on, job_id, path, for_estimates) on public.vf_gas to authenticated;
drop policy if exists "Office" on public.vf_gas;
create policy "Office" on public.vf_gas for all to authenticated
  using ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()))
  with check ((select public.vf_is_office()) and workspace_id = (select public.vf_my_workspace()));

commit;
