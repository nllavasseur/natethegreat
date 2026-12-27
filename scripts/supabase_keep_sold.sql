-- An estimate save that arrives late can't take a job back from sold, complete or
-- trash. Run once. Safe to run again.

begin;

create or replace function public.vf_keep_newer_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  f text;
  old_at numeric := case when old.draft ->> 'updatedAt' ~ '^\d+(\.\d+)?$' then (old.draft ->> 'updatedAt')::numeric end;
  new_at numeric := case when new.draft ->> 'updatedAt' ~ '^\d+(\.\d+)?$' then (new.draft ->> 'updatedAt')::numeric end;
begin
  -- Changing it back on purpose is newer, so that still works.
  if old.draft ->> 'status' in ('sold', 'complete', 'void')
    and coalesce(new.draft ->> 'status', '') not in ('sold', 'complete', 'void')
    and new_at < old_at then
    foreach f in array array['status', 'updatedAt', 'calendarHidden', 'queueRank', 'holdDate', 'allowSaturday', 'allowSunday', 'queueLocked',
      'queueLockedAt', 'laborDays', 'originalLaborDays', 'scheduledAt', 'estimateAssignee', 'startDate', 'installDate'] loop
      new.draft := case when old.draft ? f then jsonb_set(new.draft, array[f], old.draft -> f) else new.draft - f end;
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.vf_keep_newer_status() from public, anon, authenticated;

drop trigger if exists vf_keep_newer_status on public.drafts;
create trigger vf_keep_newer_status before update on public.drafts
  for each row execute function public.vf_keep_newer_status();

commit;
