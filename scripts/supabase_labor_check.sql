-- Only looks, changes nothing. Jobs whose days were changed on the calendar and whose
-- labor was then repriced with those days when the estimate was saved again.
with jobs as (
  select q.customer_name, q.status, q.draft, q.sold_days, q.labor, q.total,
    case when q.draft -> 'materialUnitPrices' ->> 'Day rate' ~ '^\d+(\.\d+)?$' then (q.draft -> 'materialUnitPrices' ->> 'Day rate')::numeric else 1300 end as rate
  from (
    select d.draft ->> 'customerName' as customer_name, d.draft ->> 'status' as status, d.draft,
      nullif(d.draft ->> 'originalLaborDays', '')::numeric as sold_days,
      (d.draft -> 'totals' ->> 'laborSubtotal')::numeric as labor,
      (d.draft -> 'totals' ->> 'total')::numeric as total
    from public.drafts d
    where d.draft ->> 'status' in ('pending', 'sold', 'complete') and coalesce(d.draft ->> 'laborManualCost', '') = ''
  ) q
)
select customer_name as customer, status, total as price_now, labor as labor_now, round(labor / nullif(rate, 0), 2) as days_charged_now,
  sold_days as days_before_calendar_change, sold_days * rate as labor_before_about, total + (sold_days * rate - labor) as price_before_about
from jobs
where sold_days > 0 and rate > 0 and labor > 0 and abs(labor / rate - sold_days) > 0.5
order by status desc, customer;
