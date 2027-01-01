-- Driveway gates: lets the crew see the sizes, swing and print. Prices are kept somewhere else and not sent.
-- Changes the one list in vf_crew_job, whatever version is running. Safe to run twice.
do $$
declare
  def text := pg_get_functiondef('public.vf_crew_job(text)'::regprocedure);
begin
  if position('''driveGates''' in def) > 0 then return; end if;
  if position('''vinylGateWidths''' in def) = 0 then raise exception 'The crew list is not what was expected. Nothing was changed.'; end if;
  execute replace(def, '''vinylGateWidths''', '''vinylGateWidths'', ''driveGates''');
end $$;
select case when position('''driveGates''' in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) > 0 then 'Success: the crew can see driveway gates.' else 'That did not work.' end as result;
