-- Pretends to be an employee and lists what they could see. Run it after
-- supabase_crew.sql, before the employee gets a password. It makes two logins with
-- no password and deletes them again in the same step; no quote is touched.
-- Every "rows seen" must be 0, except installs on the calendar and their photos.
drop table if exists pg_temp.vf_check;
create temporary table vf_check (who text, what text, rows_seen bigint);

do $$
declare
  who record;
  t record;
  n bigint;
  shown text := '';
begin
  insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000c4e0', 'crew-check@example.invalid'),
  ('00000000-0000-4000-8000-00000000c4e1', 'stranger-check@example.invalid');
insert into public.vf_staff (user_id, workspace_id, email, name, role)
values ('00000000-0000-4000-8000-00000000c4e0', 'b0fbbfe6-9ee1-4e1b-bb9a-cb51ef240df7', 'crew-check@example.invalid', 'Check', 'crew');

  for who in select * from (values
    ('employee', '00000000-0000-4000-8000-00000000c4e0'),
    ('login not on the list', '00000000-0000-4000-8000-00000000c4e1')) v (label, id)
  loop
    perform set_config('request.jwt.claim.sub', who.id, true);
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    for t in select c.relname as name from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') order by 1
    loop
      begin
        set local role authenticated;
        execute format('select count(*) from public.%I', t.name) into n;
      exception when insufficient_privilege then
        n := 0;
      end;
      reset role;
      insert into vf_check values (who.label, t.name, n);
    end loop;
  end loop;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c4e0', true);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000c4e0","role":"authenticated"}', true);
  set local role authenticated;
  select count(*), string_agg(public.vf_crew_job(j ->> 'id')::text, ' ') into n, shown
    from jsonb_array_elements(public.vf_crew_calendar() -> 'jobs') j;
  reset role;
  insert into vf_check values ('employee', 'installs on the calendar', n),
    ('employee', 'price fields in those jobs',
      (select count(*) from regexp_matches(coalesce(shown, ''), '"(unitPrice|lineTotal|price|total|totals|priceKey|laborManualCost)":', 'g')));

  delete from auth.users where email in ('crew-check@example.invalid', 'stranger-check@example.invalid');
end $$;

select who, what, rows_seen from vf_check
where rows_seen > 0 or what in ('drafts', 'vf_quotes', 'installs on the calendar', 'price fields in those jobs')
order by 1, 2;
