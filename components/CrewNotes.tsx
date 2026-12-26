"use client";

import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { deleteCrewNote, finishNote, NOTE_MAX, notesChanged, noteTime, notifyCrew, postCrewNote, type Audience, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { toKey } from "@/lib/schedule";

const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const list = (names: string[]) => names.join(" and ");

export function Panel({ label, onClose, children }: React.PropsWithChildren<{ label: string; onClose: () => void }>) {
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[84] grid grid-cols-[minmax(0,1fr)] place-items-center p-3" role="dialog" aria-modal="true" aria-label={label} data-no-swipe="true">
      <div className="absolute inset-0 touch-none bg-black/55" onClick={onClose} />
      <div className="relative flex max-h-[85dvh] w-full max-w-[520px] flex-col rounded-3xl border border-[rgba(255,255,255,.2)] bg-[rgb(28,38,32)] p-4">{children}</div>
    </div>,
    document.body
  );
}

// Who has read a note and when, then who hasn't.
export function NoteReaders({ note, reads, people }: { note: CrewNote; reads: NoteRead[]; people: Person[] }) {
  const read = reads.filter((r) => r.note_id === note.id && r.user_id !== note.posted_by).sort((a, b) => a.read_at.localeCompare(b.read_at));
  const waiting = people.filter((p) => p.role === note.audience && p.id !== note.posted_by && !read.some((r) => r.user_id === p.id));
  return (
    <div className="grid gap-1 text-[13px]">
      {read.map((r) => (
        <div key={r.user_id} className="flex justify-between gap-3">
          <span className="min-w-0 break-words font-extrabold text-[rgb(120,225,170)]">✓ {r.name}</span>
          <span className="shrink-0">{noteTime(r.read_at)}</span>
        </div>
      ))}
      {waiting.map((p) => (
        <div key={p.id} className="flex justify-between gap-3 text-[rgb(255,214,10)]">
          <span className="min-w-0 break-words font-extrabold">{p.name}</span>
          <span className="shrink-0">Not read yet</span>
        </div>
      ))}
      {!read.length && !waiting.length && note.audience === "crew" ? <div className="text-[var(--muted)]">No one on your crew list yet.</div> : null}
    </div>
  );
}

// One note as the office sees it. Ones for the office get a box to check off.
export function OfficeNote({ note, reads, people, onError, children }: React.PropsWithChildren<{ note: CrewNote; reads: NoteRead[]; people: Person[]; onError: (message: string) => void }>) {
  // Shows the tap right away; the saved answer follows.
  const [tapped, setTapped] = React.useState<boolean | null>(null);
  const done = tapped ?? Boolean(note.done_at);
  const toggle = async () => {
    setTapped(!done);
    try {
      await finishNote(note.id, !done);
      notesChanged();
    } catch {
      setTapped(null);
      onError("That didn't save. Check your signal and try again.");
    }
  };
  return (
    <div className="flex items-start gap-2">
      {note.audience === "office" ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={`Done: ${note.body.slice(0, 60)}`} data-no-swipe="true" onClick={() => void toggle()} className="-ml-2 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center">
          <span className={"grid h-6 w-6 place-items-center rounded border-2 text-base font-black leading-none " + (done ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{done ? "✓" : ""}</span>
        </button>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className={"whitespace-pre-wrap break-words text-[15px]" + (done ? " text-[var(--muted)] line-through" : "")}>{note.body}</div>
        <div className="mt-1 break-words text-[12px] text-[var(--muted)]">
          {note.posted_by_name}, {noteTime(note.created_at)}
          {note.job_id && note.job_name ? <>{" · "}<Link href={`/quotes/${encodeURIComponent(note.job_id)}`} className="font-extrabold text-white underline underline-offset-2">{note.job_name}</Link></> : null}
        </div>
        {done && note.done_by_name ? <div className="text-[12px] text-[rgb(120,225,170)]">Done by {note.done_by_name}</div> : null}
        <div className="mt-1.5"><NoteReaders note={note} reads={reads} people={people} /></div>
      </div>
      {children}
    </div>
  );
}

export type NoteTarget = { audience: Audience; label: string; help: string };

// Who the office can write to, and what happens when they do.
export function officeTargets(day: string | null, meId: string, people: Person[]): NoteTarget[] {
  const others = list(people.filter((p) => p.role === "office" && p.id !== meId).map((p) => p.name)) || "Office";
  const crew = list(people.filter((p) => p.role === "crew").map((p) => p.name));
  const today = day === toKey(new Date()) ? " That's today, so they're notified now." : "";
  return [
    { audience: "crew", label: "Crew", help: day ? `Pops up for ${crew || "your crew"} on ${dayText(day)}.${today}` : `${crew || "Your crew"} gets a notification as soon as you post it.` },
    { audience: "office", label: others, help: day ? `Pops up for you and ${others} on ${dayText(day)}.${today}` : `${others} gets a notification as soon as you post it.` }
  ];
}

export function NoteForm({ title, targets, day = null, job, onClose, onPosted }: { title: string; targets: NoteTarget[]; day?: string | null; job?: { id: string; name: string }; onClose: () => void; onPosted: (message: string) => void }) {
  const [body, setBody] = React.useState("");
  const [to, setTo] = React.useState<Audience>(targets[0].audience);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const post = async () => {
    setBusy(true);
    setError("");
    try {
      const id = await postCrewNote({ audience: to, body, day, jobId: job?.id });
      notesChanged();
      if (day && day !== toKey(new Date())) return onPosted("Note saved. It pops up that day.");
      const sent = await notifyCrew(id);
      onPosted(
        sent.ok
          ? sent.phones
            ? `Sent. ${sent.phones} ${sent.phones === 1 ? "person was" : "people were"} notified.`
            : "Sent. They don't have notifications turned on yet, so it pops up when they open the app."
          : sent.reason === "not_configured"
            ? "Sent. Phone notifications aren't set up yet, so it pops up when they open the app."
            : "Sent, but the notification didn't go through. It still pops up when they open the app."
      );
    } catch (e: any) {
      setBusy(false);
      setError(e?.code === "PGRST205" || e?.code === "42P01" ? "Notes aren't set up in Supabase yet." : "That didn't send. Check your signal and try again.");
    }
  };

  return (
    <Panel label={title} onClose={() => !busy && !body.trim() && onClose()}>
      <div className="text-lg font-black">{title}</div>
      {job ? <div className="break-words text-sm font-extrabold">About {job.name}</div> : null}
      {targets.length > 1 ? (
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Who it's for">
          {targets.map((t) => (
            <button key={t.audience} type="button" aria-pressed={to === t.audience} onClick={() => setTo(t.audience)} className={"min-h-11 min-w-0 truncate rounded-xl border px-2 text-sm font-extrabold " + (to === t.audience ? "border-[rgb(31,200,120)] bg-[rgba(31,200,120,.28)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(255,255,255,.06)]")}>
              {t.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-2 text-[13px] text-[var(--muted)]">{targets.find((t) => t.audience === to)?.help}</div>
      <textarea autoFocus rows={5} maxLength={NOTE_MAX} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Note" placeholder="Write your note…" className="mt-3 w-full resize-none rounded-xl border px-3 py-2.5 text-[16px] outline-none" />
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryButton className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton className="min-h-11" disabled={busy || !body.trim()} onClick={() => void post()}>{busy ? "Sending…" : "Send"}</PrimaryButton>
      </div>
    </Panel>
  );
}

export function NotesPanel({ notes, reads, people, onNew, onClose }: { notes: CrewNote[]; reads: NoteRead[]; people: Person[]; onNew: () => void; onClose: () => void }) {
  const [tab, setTab] = React.useState<Audience>("crew");
  const [error, setError] = React.useState("");
  // Unfinished first, each newest first.
  const shown = notes.filter((n) => n.audience === tab).sort((a, b) => Number(Boolean(a.done_at)) - Number(Boolean(b.done_at)));
  const remove = async (n: CrewNote) => {
    if (!window.confirm("Delete this note for everyone?")) return;
    setError("");
    try {
      await deleteCrewNote(n.id);
      notesChanged();
    } catch {
      setError("That didn't delete. Check your signal and try again.");
    }
  };
  return (
    <Panel label="Notes" onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-lg font-black">Notes</div>
        <PrimaryButton className="min-h-11 shrink-0" onClick={onNew}>New note</PrimaryButton>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {([["crew", "To the crew"], ["office", "To the office"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={"min-h-11 rounded-xl border text-sm font-extrabold " + (tab === key ? "border-white bg-[rgba(255,255,255,.2)]" : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.05)] text-[rgba(255,255,255,.8)]")}>{label}</button>
        ))}
      </div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
        {shown.map((n) => (
          <div key={n.id} className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
            {n.day ? <div className="mb-1 text-[12px] font-extrabold text-[rgb(255,214,10)]">For {dayText(n.day)}</div> : null}
            <OfficeNote note={n} reads={reads} people={people} onError={setError} />
            <button type="button" onClick={() => void remove(n)} className="mt-1 min-h-9 text-[12px] font-extrabold underline underline-offset-2">Delete</button>
          </div>
        ))}
        {shown.length ? null : <div className="text-sm text-[var(--muted)]">No notes yet.</div>}
      </div>
      <SecondaryButton className="mt-3 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}

// Lets you know how a note went, then gets out of the way.
export function NoteMessage({ text, onClose }: { text: string; onClose: () => void }) {
  React.useEffect(() => {
    const t = window.setTimeout(onClose, 7000);
    return () => window.clearTimeout(t);
  }, [onClose, text]);
  return createPortal(
    <div className="vf-sharp fixed inset-x-0 z-[92] flex justify-center px-4" style={{ top: "calc(env(safe-area-inset-top) + 12px)" }}>
      <button type="button" role="status" onClick={onClose} className="max-w-[460px] rounded-2xl border border-[rgba(255,255,255,.3)] bg-[rgb(24,60,42)] px-4 py-3 text-left text-sm font-extrabold">{text}</button>
    </div>,
    document.body
  );
}
