"use client";

import React from "react";
import { OfficeNote, Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { deleteCrewNote, notesChanged, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { toKey } from "@/lib/schedule";
import { dayName } from "@/lib/timeMath";

const DONE_SHOWN = 10;

// What the crew's been asked to do, and what's been checked off.
export default function CrewTasksPanel({ notes, reads, people, onError, onAdd, onClose }: { notes: CrewNote[]; reads: NoteRead[]; people: Person[]; onError: (message: string) => void; onAdd: (day: string | null) => void; onClose: () => void }) {
  const today = toKey(new Date());
  const all = notes.filter((n) => n.is_task);
  const open = all.filter((n) => !n.done_at);
  const byDay = (a: CrewNote, b: CrewNote) => a.day!.localeCompare(b.day!);
  const groups = [
    ["Today", all.filter((n) => n.day === today)],
    ["Not finished", open.filter((n) => n.day && n.day < today).sort(byDay)],
    ["Any time", open.filter((n) => !n.day)],
    ["Coming up", open.filter((n) => n.day && n.day > today).sort(byDay)],
    ["Done", all.filter((n) => n.done_at && n.day !== today).sort((a, b) => b.done_at!.localeCompare(a.done_at!)).slice(0, DONE_SHOWN)]
  ] as const;
  const remove = (n: CrewNote) => {
    if (window.confirm("Delete these tasks? They come off the crew's phones too.")) void deleteCrewNote(n).then(notesChanged, () => onError("Those didn't delete. Check your signal and try again."));
  };
  return (
    <Panel label="Crew tasks" onClose={onClose}>
      <div className="text-lg font-black">Crew tasks</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <PrimaryButton type="button" className="min-h-12" onClick={() => onAdd(today)}>For a day</PrimaryButton>
        <PrimaryButton type="button" className="min-h-12" onClick={() => onAdd(null)}>Any time</PrimaryButton>
      </div>
      <div className="mt-2 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
        {groups.map(([title, list]) =>
          list.length ? (
            <div key={title} className="mt-2">
              <div className="text-[15px] font-black">{title}</div>
              {list.map((n) => (
                <div key={n.id} className="mt-1 border-t border-[rgba(255,255,255,.2)] py-2">
                  {n.day && n.day !== today ? <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">{dayName(n.day)}</div> : null}
                  <OfficeNote note={n} reads={reads} people={people} onError={onError} />
                  <button type="button" onClick={() => remove(n)} className="min-h-10 text-[13px] font-extrabold text-[rgb(255,170,170)] underline underline-offset-2">Delete</button>
                </div>
              ))}
            </div>
          ) : null
        )}
        {all.length ? null : <div className="mt-2 text-sm">Nothing yet. Tasks show at the top of the crew&apos;s app, and they check each one off.</div>}
      </div>
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
