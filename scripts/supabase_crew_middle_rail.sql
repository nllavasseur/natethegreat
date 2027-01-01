-- Picture framed: lets the crew see if the middle rail is centered or 22" down. No prices are in it.
-- Changes the one list in vf_crew_job, whatever version is running. Safe to run twice.
do $$
declare
  def text := pg_get_functiondef('public.vf_crew_job(text)'::regprocedure);
begin
  if position('''pictureFrameMiddle''' in def) > 0 then return; end if;
  if position('''pictureFrameTrimPieces''' in def) = 0 then raise exception 'The crew list is not what was expected. Nothing was changed.'; end if;
  execute replace(def, '''pictureFrameTrimPieces''', '''pictureFrameTrimPieces'', ''pictureFrameMiddle''');
end $$;
select case when position('''pictureFrameMiddle''' in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) > 0 then 'Success: the crew can see where the middle rail goes.' else 'That did not work.' end as result;
