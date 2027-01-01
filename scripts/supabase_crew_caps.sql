-- Lets the crew's drawings show two things that were picked: the vinyl post cap, and where a picture framed fence's
-- middle rail goes. No prices are in them. Changes the one list in vf_crew_job, whatever version is running. Safe to run twice.
do $$
declare
  def text := pg_get_functiondef('public.vf_crew_job(text)'::regprocedure);
begin
  if position('''vinylTop''' in def) = 0 or position('''pictureFrameTrimPieces''' in def) = 0 then raise exception 'The crew list is not what was expected. Nothing was changed.'; end if;
  if position('''vinylCap''' in def) = 0 then def := replace(def, '''vinylTop''', '''vinylTop'', ''vinylCap'''); end if;
  if position('''pictureFrameMiddle''' in def) = 0 then def := replace(def, '''pictureFrameTrimPieces''', '''pictureFrameTrimPieces'', ''pictureFrameMiddle'''); end if;
  execute def;
end $$;
select case when position('''vinylCap''' in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) > 0 and position('''pictureFrameMiddle''' in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) > 0 then 'Success: the crew can see the post caps and the middle rail.' else 'That did not work.' end as result;
