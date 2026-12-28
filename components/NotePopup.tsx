"use client";

import React from "react";
import { createPortal } from "react-dom";
import NotePhotos from "@/components/NotePhotos";
import { PrimaryButton } from "@/components/ui";
import { noteTime, type CrewNote } from "@/lib/crewNotes";

// Stays up until it's acknowledged, since that's what tells whoever sent it that it was read.
export default function NotePopup({ note, title, left, onRead }: { note: CrewNote; title: string; left: number; onRead: () => void }) {
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[96] grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/70 p-4" role="alertdialog" aria-modal="true" aria-labelledby="note-title" aria-describedby="note-body">
      <div className={"flex max-h-[80dvh] w-full max-w-[460px] flex-col rounded-3xl border-2 p-4 " + (note.high ? "border-[rgb(255,90,90)] bg-[rgb(62,24,22)]" : "border-[rgb(255,214,10)] bg-[rgb(31,45,28)]")}>
        {note.high ? <div className="text-[15px] font-black text-[rgb(255,130,130)]">High priority</div> : null}
        <div id="note-title" className="text-lg font-black text-[rgb(255,214,10)]">{title}</div>
        <div className="text-[12px] text-[var(--muted)]">{note.posted_by_name}, {noteTime(note.created_at)}</div>
        {note.job_name ? <div className="mt-1 break-words text-sm font-extrabold">About {note.job_name}</div> : null}
        <div id="note-body" className="mt-3 min-h-0 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words text-[17px] leading-snug">{note.body}<NotePhotos paths={note.photos} /></div>
        <PrimaryButton className="mt-4 min-h-12 text-base" onClick={onRead}>Got it</PrimaryButton>
        {left ? <div className="mt-2 text-center text-[12px] text-[var(--muted)]">{left} more after this</div> : null}
      </div>
    </div>,
    document.body
  );
}
