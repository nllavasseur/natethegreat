"use client";

import React from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { deleteCrewNote, NOTE_MAX, noteTime, notifyCrew, postCrewNote, type CrewNote, type NoteRead } from "@/lib/crewNotes";
import { toKey } from "@/lib/schedule";

type Person = { id: string; name: string };
const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

function Panel({ label, onClose, children }: React.PropsWithChildren<{ label: string; onClose: () => void }>) {
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[84] grid grid-cols-[minmax(0,1fr)] place-items-center p-3" role="dialog" aria-modal="true" aria-label={label} data-no-swipe="true">
      <div className="absolute inset-0 touch-none bg-black/55" onClick={onClose} />
      <div className="relative flex max-h-[85dvh] w-full max-w-[520px] flex-col rounded-3xl border border-[rgba(255,255,255,.2)] bg-[rgb(28,38,32)] p-4">{children}</div>
    </div>,
    document.body
  );
}

// Who has read a note and when, then who hasn't.
export function NoteReaders({ note, reads, crew }: { note: CrewNote; reads: NoteRead[]; crew: Person[] }) {
  const read = reads.filter((r) => r.note_id === note.id).sort((a, b) => a.read_at.localeCompare(b.read_at));
  const waiting = crew.filter((c) => !read.some((r) => r.user_id === c.id));
  return (
    <div className="mt-2 grid gap-1 text-[13px]">
      {read.map((r) => (
        <div key={r.user_id} className="flex justify-between gap-3">
          <span className="min-w-0 break-words font-extrabold text-[rgb(120,225,170)]">✓ {r.name}</span>
          <span className="shrink-0">{noteTime(r.read_at)}</span>
        </div>
      ))}
      {waiting.map((c) => (
        <div key={c.id} className="flex justify-between gap-3 text-[rgb(255,214,10)]">
          <span className="min-w-0 break-words font-extrabold">{c.name}</span>
          <span className="shrink-0">Not read yet</span>
        </div>
      ))}
      {read.length || waiting.length ? null : <div className="text-[var(--muted)]">No one on your crew list yet.</div>}
    </div>
  );
}

// day: the day it's for, or null for a general note.
export function NoteForm({ day, onClose, onPosted }: { day: string | null; onClose: () => void; onPosted: (message: string) => void }) {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const isToday = day === toKey(new Date());

  const post = async () => {
    setBusy(true);
    setError("");
    try {
      const id = await postCrewNote(body, day);
      if (day && !isToday) return onPosted("Note saved. It pops up for your crew that day.");
      const sent = await notifyCrew(id);
      onPosted(
        sent.ok
          ? sent.phones
            ? `Posted. Notification sent to ${sent.phones} ${sent.phones === 1 ? "person" : "people"}.`
            : "Posted. No one has notifications turned on yet, so it pops up when they open the app."
          : sent.reason === "not_configured"
            ? "Posted. Phone notifications aren't set up yet, so it pops up when they open the app."
            : "Posted, but the notification didn't send. It still pops up when they open the app."
      );
    } catch (e: any) {
      setBusy(false);
      setError(e?.code === "PGRST205" || e?.code === "42P01" ? "Crew notes aren't set up in Supabase yet." : "That didn't post. Check your signal and try again.");
    }
  };

  return (
    <Panel label={day ? "Daily note" : "General note"} onClose={() => !busy && !body.trim() && onClose()}>
      <div className="text-lg font-black">{day ? "Daily note" : "General note"}</div>
      <div className="text-[13px] text-[var(--muted)]">
        {day ? `Pops up for your crew on ${dayText(day)}.${isToday ? " That's today, so they're notified now." : ""}` : "Your crew is notified as soon as you post it."}
      </div>
      <textarea
        autoFocus
        rows={6}
        maxLength={NOTE_MAX}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-label="Note"
        placeholder={day ? "Bring the long ladder…" : "Write your note…"}
        className="mt-3 w-full resize-none rounded-xl border px-3 py-2.5 text-[16px] outline-none"
      />
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryButton className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton className="min-h-11" disabled={busy || !body.trim()} onClick={() => void post()}>{busy ? "Posting…" : "Post"}</PrimaryButton>
      </div>
    </Panel>
  );
}

export function GeneralNotes({ notes, reads, crew, onNew, onChanged, onClose }: { notes: CrewNote[]; reads: NoteRead[]; crew: Person[]; onNew: () => void; onChanged: () => void; onClose: () => void }) {
  const [error, setError] = React.useState("");
  const general = notes.filter((n) => !n.day);
  const remove = async (n: CrewNote) => {
    if (!window.confirm("Delete this note? Your crew won't see it anymore.")) return;
    setError("");
    try {
      await deleteCrewNote(n.id);
      onChanged();
    } catch {
      setError("That didn't delete. Check your signal and try again.");
    }
  };
  return (
    <Panel label="General notes" onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-lg font-black">General notes</div>
        <PrimaryButton className="min-h-11 shrink-0" onClick={onNew}>New note</PrimaryButton>
      </div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
        {general.map((n) => (
          <div key={n.id} className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
            <div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>
            <div className="mt-1 flex items-center justify-between gap-3 text-[12px] text-[var(--muted)]">
              <span>{n.posted_by_name}, {noteTime(n.created_at)}</span>
              <button type="button" onClick={() => void remove(n)} className="min-h-9 shrink-0 px-1 font-extrabold underline underline-offset-2">Delete</button>
            </div>
            <div className="mt-1 border-t border-[rgba(255,255,255,.14)]"><NoteReaders note={n} reads={reads} crew={crew} /></div>
          </div>
        ))}
        {general.length ? null : <div className="text-sm text-[var(--muted)]">No general notes yet.</div>}
      </div>
      <SecondaryButton className="mt-3 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
