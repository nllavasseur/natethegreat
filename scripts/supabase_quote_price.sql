-- One price for each job. Payments, invoices and totals read it from vf_quotes, which a
-- phone with an older copy could write over. Now it always comes from the saved quote.
-- Run once. Safe to run again. Shows the jobs whose price was wrong.

begin;

create or replace function public.vf_price_from_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t jsonb := (select d.draft -> 'totals' from public.drafts d where d.workspace_id = new.workspace_id and d.draft_id = new.id);
begin
  if jsonb_typeof(t) = 'object' then
    new.totals := t;
    if jsonb_typeof(new.data) = 'object' then
      new.data := new.data || jsonb_build_object('totals', t);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.vf_price_from_draft() from public, anon, authenticated;
drop trigger if exists vf_price_from_draft on public.vf_quotes;
create trigger vf_price_from_draft before insert or update on public.vf_quotes
  for each row execute function public.vf_price_from_draft();

create temp table if not exists vf_price_fixes (customer text, status text, price_was numeric, price_now numeric);
truncate vf_price_fixes;
insert into vf_price_fixes
select q.customer_name, q.status, round((q.totals ->> 'total')::numeric, 2), round((d.draft -> 'totals' ->> 'total')::numeric, 2)
from public.vf_quotes q join public.drafts d on d.workspace_id = q.workspace_id and d.draft_id = q.id
where jsonb_typeof(d.draft -> 'totals') = 'object' and (q.totals ->> 'total')::numeric is distinct from (d.draft -> 'totals' ->> 'total')::numeric;

update public.vf_quotes q set totals = d.draft -> 'totals'
from public.drafts d
where d.workspace_id = q.workspace_id and d.draft_id = q.id and jsonb_typeof(d.draft -> 'totals') = 'object' and q.totals is distinct from d.draft -> 'totals';

commit;

select * from vf_price_fixes where status in ('sold', 'complete', 'pending') order by status desc, customer;
