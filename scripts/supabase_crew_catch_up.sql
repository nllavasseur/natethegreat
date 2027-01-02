-- Catches up what the crew can see about how a job is built: chain link, vinyl colors, gates and post caps, driveway
-- gates, aluminum colors, gate sizes, shapes and latches, and where a picture framed fence's middle rail goes. Adds only what's missing. No prices are in any of it.
-- Changes the one list in vf_crew_job, whatever version is running. Safe to run twice.
do $$
declare
  def text := pg_get_functiondef('public.vf_crew_job(text)'::regprocedure);
  item text;
begin
  if position('''pictureFrameTrimPieces''' in def) = 0 then raise exception 'The crew list is not what was expected. Nothing was changed.'; end if;
  foreach item in array array['vinylTop', 'vinylGateWidths', 'vinylGateStyles', 'vinylParts', 'vinylCap', 'chainLink', 'driveGates', 'pictureFrameMiddle', 'aluminumGateWidths', 'aluminumLatches', 'aluminumGateShapes', 'aluminumArchedGates', 'aluminumColor'] loop
    if position(quote_literal(item) in def) = 0 then
      def := replace(def, '''pictureFrameTrimPieces''', '''pictureFrameTrimPieces'', ' || quote_literal(item));
    end if;
  end loop;
  execute def;
end $$;
select case when count(*) = 0 then 'Success: the crew can see everything about the build.' else 'Still missing: ' || string_agg(item, ', ') end as result
from unnest(array['vinylTop', 'vinylGateWidths', 'vinylGateStyles', 'vinylParts', 'vinylCap', 'chainLink', 'driveGates', 'pictureFrameMiddle', 'aluminumGateWidths', 'aluminumLatches', 'aluminumGateShapes', 'aluminumArchedGates', 'aluminumColor']) item
where position(quote_literal(item) in pg_get_functiondef('public.vf_crew_job(text)'::regprocedure)) = 0;
