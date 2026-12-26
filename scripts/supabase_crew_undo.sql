-- Puts access back to how it was before scripts/supabase_crew.sql: anyone who can
-- sign in can reach every quote. Shut off employee logins in Supabase before
-- running this. Deletes nothing.

begin;

do $$
declare t text;
begin
  for t in select tablename from pg_policies where schemaname = 'public' and policyname = 'Office only' loop
    execute format('drop policy "Office only" on public.%I', t);
  end loop;
  foreach t in array array['drafts', 'vf_quotes', 'vf_jobs', 'quotes_entries', 'calendar_entries',
    'job_tasks', 'vf_calendar_blockouts']
  loop
    execute format('drop policy if exists "Office" on public.%I', t);
    execute format('drop policy if exists "Signed-in users" on public.%I', t);
    execute format('create policy "Signed-in users" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
  -- Quotes were limited to this workspace.
  alter policy "Signed-in users" on public.drafts
    using (workspace_id = 'b0fbbfe6-9ee1-4e1b-bb9a-cb51ef240df7')
    with check (workspace_id = 'b0fbbfe6-9ee1-4e1b-bb9a-cb51ef240df7');
end $$;

drop policy if exists "Job photos: see" on storage.objects;
drop policy if exists "Job photos: add" on storage.objects;
drop policy if exists "Job photos: replace" on storage.objects;
drop policy if exists "Signed-in users can view draft photos" on storage.objects;
drop policy if exists "Signed-in users can add draft photos" on storage.objects;
drop policy if exists "Signed-in users can replace draft photos" on storage.objects;
create policy "Signed-in users can view draft photos" on storage.objects for select to authenticated
  using (bucket_id = 'draft-photos');
create policy "Signed-in users can add draft photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'draft-photos');
create policy "Signed-in users can replace draft photos" on storage.objects for update to authenticated
  using (bucket_id = 'draft-photos') with check (bucket_id = 'draft-photos');

commit;
