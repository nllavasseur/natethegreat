-- Read-only. Lists who can reach what, to compare with scripts/supabase_crew.sql
-- before running it. Shows no customer data.
select '1 table' as kind, c.relname::text as name,
  case when c.relrowsecurity then 'rules on' else 'RULES OFF' end as details
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
union all
select '2 view', c.relname::text, coalesce(array_to_string(c.reloptions, ', '), 'no options')
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
union all
select '3 rule', schemaname || '.' || tablename || ': ' || policyname,
  cmd || ' for ' || array_to_string(roles, ',') || ' | ' || coalesce(qual, '-') || ' | ' || coalesce(with_check, '-')
from pg_policies where schemaname in ('public', 'storage')
union all
select '4 function', p.oid::regprocedure::text,
  case when p.prosecdef then 'skips rules' else 'follows rules' end || ', returns ' || pg_get_function_result(p.oid)
from pg_proc p where p.pronamespace = 'public'::regnamespace
  and has_function_privilege('authenticated', p.oid, 'execute')
union all
select '5 trigger', t.tgrelid::regclass || ': ' || t.tgname, t.tgfoid::regproc::text
from pg_trigger t join pg_class c on c.oid = t.tgrelid
where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
union all
select '6 photo folder', id, case when public then 'public links' else 'private' end from storage.buckets
union all
select '7 column', table_name || '.' || column_name, data_type from information_schema.columns
where table_schema = 'public'
  and table_name in ('drafts', 'vf_quotes', 'quotes_entries', 'vf_calendar_blockouts')
order by 1, 2;
