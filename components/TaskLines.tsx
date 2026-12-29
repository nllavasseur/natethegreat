"use client";

import React from "react";
import { checkTask, notesChanged, noteTime, sendChecks, taskLines, type CrewNote } from "@/lib/crewNotes";

// Each line of a task note with its own box. One person checking it does it for everyone.
export default function TaskLines({ note, readOnly = false }: { note: CrewNote; readOnly?: boolean }) {
  // Shows a tap right away, until the saved copy changes.
  const [tapped, setTapped] = React.useState<Record<string, { done: boolean; was: string }>>({});
  const [state, setState] = React.useState("");
  const tap = async (line: string, done: boolean) => {
    setTapped((prev) => ({ ...prev, [line]: { done, was: JSON.stringify(note.checks?.[line] ?? null) } }));
    setState("");
    checkTask(note.id, line, done);
    const isOk = await sendChecks();
    if (isOk) return notesChanged();
    if (navigator.onLine === false) return setState("No signal. This gets sent when you have one.");
    setState("That didn't save yet. Pull down to check it.");
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      {taskLines(note).map((line) => {
        const saved = note.checks?.[line];
        const mine = tapped[line];
        const done = mine && mine.was === JSON.stringify(saved ?? null) ? mine.done : Boolean(saved);
        return (
          <button key={line} type="button" role="checkbox" aria-checked={done} disabled={readOnly} data-no-swipe="true" onClick={() => void tap(line, !done)} className="flex min-h-11 w-full items-center gap-3 py-1 text-left">
            <span aria-hidden="true" className={"grid h-6 w-6 shrink-0 place-items-center rounded border-2 text-base font-black leading-none " + (done ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{done ? "✓" : ""}</span>
            <span className="min-w-0 flex-1">
              <span className={"block whitespace-normal break-words text-[15px] font-extrabold" + (done ? " text-[var(--muted)] line-through" : "")}>{line}</span>
              {done && saved ? <span className="block text-[12px] text-[rgb(120,225,170)]">{saved.by}, {noteTime(saved.at)}</span> : null}
            </span>
          </button>
        );
      })}
      {state ? <div role="status" className="text-[13px] font-extrabold text-[rgb(255,214,10)]">{state}</div> : null}
    </div>
  );
}
