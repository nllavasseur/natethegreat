-- Chain link: lets the crew see what was picked (height, color, posts, gates). No prices are in it.
-- Changes the one list in vf_crew_job, whatever version is running. Safe to run twice.
do $$
declare
  def text := pg_get_functiondef('public.vf_crew_job(text)'::regprocedure);
begin
  if position('''chainLink''' in def) > 0 then return; end if;
  if position('''vinylGateWidths''' in def) = 0 then raise exception 'The crew list is not what was expected. Nothing was changed.'; end if;
  execute replace(def, '''vinylGateWidths''', '''vinylGateWidths'', ''chainLink''');
end $$;
select case when position('''chainLink''' in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) > 0 then 'Success: the crew can see chain link details.' else 'That did not work.' end as result;
