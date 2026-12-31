-- Notes someone swiped away. Only hides them from that person. Run once, after
-- scripts/supabase_crew_notes.sql. Safe to run again.

begin;

create table if not exists public.vf_note_hides (
  note_id uuid not null references public.vf_crew_notes (id) on delete cascade,
  user_id uuid not null default auth.uid(),
  hidden_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
alter table public.vf_note_hides enable row level security;
revoke all on public.vf_note_hides from anon, authenticated;
grant select, delete on public.vf_note_hides to authenticated;
grant insert (note_id) on public.vf_note_hides to authenticated;
drop policy if exists "Own" on public.vf_note_hides;
create policy "Own" on public.vf_note_hides for all to authenticated
  using (user_id = auth.uid() and ((select public.vf_is_office()) or (select public.vf_is_crew())))
  with check (user_id = auth.uid() and ((select public.vf_is_office()) or (select public.vf_is_crew())));

-- Emptied out of the trash. Kept, so the note stays out of their list.
alter table public.vf_note_hides add column if not exists cleared boolean not null default false;
grant update (cleared) on public.vf_note_hides to authenticated;

commit;
