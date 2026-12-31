"use client";

import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import NotePhotos from "@/components/NotePhotos";
import TaskLines from "@/components/TaskLines";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { editNote, finishNote, isFor, NOTE_MAX, notesChanged, noteTime, noteTo, notifyCrew, postCrewNote, setNoteHigh, type Audience, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { MAX_NOTE_PHOTOS, removeNotePhotos, uploadNotePhotos } from "@/lib/notePhotos";
import { toKey } from "@/lib/schedule";

const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
// Daily notes wait until 7 that morning.
const isBeforeSeven = () => new Date().getHours() < 7;
const list = (names: string[]) => (names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(" and "));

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
  const waiting = people.filter((p) => isFor(note, p) && p.id !== note.posted_by && !read.some((r) => r.user_id === p.id));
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
      {!read.length && !waiting.length && note.audience === "crew" && people.length ? <div className="text-[var(--muted)]">No one on your crew list yet.</div> : null}
    </div>
  );
}

export const HighLabel = () => <div className="mb-1 text-[12px] font-black text-[rgb(255,130,130)]">High priority</div>;

// Only what's asked of someone in the office gets checked off.
export const canFinish = (n: CrewNote, people: Person[]) => n.audience === "office" || people.some((p) => p.id === n.to_user && p.role === "office");

export const Edited = ({ note }: { note: CrewNote }) => (note.edited_at ? <div className="text-[12px] text-[var(--muted)]">Edited by {note.edited_by_name}, {noteTime(note.edited_at)}</div> : null);

// A note's words, which turn into a box to type in, and the button that does it.
export function useNoteEdit(note: CrewNote, className = "") {
  const [text, setText] = React.useState<string | null>(null);
  const [state, setState] = React.useState("");
  // Shows the new words until the saved note catches up.
  const [saved, setSaved] = React.useState<{ was: string; now: string } | null>(null);
  const body = saved?.was === note.body ? saved.now : note.body;
  const isEmpty = !text?.trim() && !note.photos?.length;
  const save = async () => {
    if (text === null) return;
    if (text.trim() === body) return setText(null);
    setState("Saving…");
    try {
      await editNote(note.id, text);
      setSaved({ was: note.body, now: text.trim() });
      setText(null);
      setState("");
      notesChanged();
    } catch (e: any) {
      setState(e?.code === "PGRST202" ? "Editing isn't set up in Supabase yet." : /note_gone/.test(String(e?.message)) ? "That note was deleted." : "That didn't save. Check your signal and try again.");
    }
  };
  const words = text === null && note.is_task ? <TaskLines note={{ ...note, body }} /> : text === null ? (
    <div className={"whitespace-pre-wrap break-words text-[15px]" + className}>{body}</div>
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2" onClick={(e) => e.stopPropagation()}>
      <textarea autoFocus rows={4} maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit note" className="w-full resize-none rounded-xl border px-3 py-2.5 text-[16px] outline-none" />
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton type="button" className="min-h-11" disabled={state === "Saving…"} onClick={() => { setText(null); setState(""); }}>Cancel</SecondaryButton>
        <PrimaryButton type="button" className="min-h-11" disabled={isEmpty || state === "Saving…"} onClick={() => void save()}>{state === "Saving…" ? state : "Save"}</PrimaryButton>
      </div>
      {state && state !== "Saving…" ? <div role="alert" className="text-[13px] font-extrabold text-[rgb(255,170,170)]">{state}</div> : null}
    </div>
  );
  const button = text === null ? <button type="button" data-no-swipe="true" onClick={(e) => { e.stopPropagation(); setText(body); }} className="min-h-10 pr-4 text-left text-[13px] font-extrabold underline underline-offset-2">Edit</button> : null;
  return { words, button };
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
  const [high, setHigh] = React.useState<boolean | null>(null);
  const isHigh = high ?? Boolean(note.high);
  const toggleHigh = async () => {
    setHigh(!isHigh);
    try {
      await setNoteHigh(note.id, !isHigh);
      notesChanged();
    } catch {
      setHigh(null);
      onError("That didn't save. Check your signal and try again.");
    }
  };
  const edit = useNoteEdit(note, done ? " text-[var(--muted)] line-through" : "");
  return (
    <div className="flex items-start gap-2">
      {canFinish(note, people) ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={`Done: ${note.body.slice(0, 60) || "picture"}`} data-no-swipe="true" onClick={() => void toggle()} className="-ml-2 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center">
          <span className={"grid h-6 w-6 place-items-center rounded border-2 text-base font-black leading-none " + (done ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{done ? "✓" : ""}</span>
        </button>
      ) : null}
      <div className="min-w-0 flex-1">
        {isHigh ? <HighLabel /> : null}
        {edit.words}
        <NotePhotos paths={note.photos} />
        <div className="mt-1 break-words text-[12px] text-[var(--muted)]">
          {note.posted_by_name} to {noteTo(note)}, {noteTime(note.created_at)}
          {note.job_id && note.job_name ? <>{" · "}<Link href={`/quotes/${encodeURIComponent(note.job_id)}`} className="font-extrabold text-white underline underline-offset-2">{note.job_name}</Link></> : null}
        </div>
        <Edited note={note} />
        {done && note.done_by_name && !note.is_task ? <div className="text-[12px] text-[rgb(120,225,170)]">Done by {note.done_by_name}</div> : null}
        <div className="mt-1.5"><NoteReaders note={note} reads={reads} people={people} /></div>
        {edit.button}
      </div>
      {note.high === undefined ? null : (
        <button type="button" data-no-swipe="true" aria-pressed={isHigh} aria-label="High priority" onClick={() => void toggleHigh()} className="-mr-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center">
          <span className={"grid h-8 w-8 place-items-center rounded-full border-2 text-lg font-black leading-none " + (isHigh ? "border-[rgb(255,90,90)] bg-[rgb(230,50,50)] text-white" : "border-[rgba(255,255,255,.45)] text-[rgba(255,255,255,.7)]")}>!</span>
        </button>
      )}
      {children}
    </div>
  );
}

// canCheck: they have somewhere to check a task off.
export type NoteTarget = { canCheck?: boolean; key: string; audience: Audience; toUser?: string; label: string; help: string };
export const OFFICE_TARGET: NoteTarget = { key: "office", audience: "office", label: "Office", help: "The office gets a notification." };

// Who someone in the office can write to: each person, the crew, or everyone.
export function officeTargets(day: string | null, meId: string, people: Person[]): NoteTarget[] {
  const others = people.filter((p) => p.id !== meId).sort((a, b) => Number(a.role === "crew") - Number(b.role === "crew"));
  const crew = others.filter((p) => p.role === "crew").map((p) => p.name);
  const today = day === toKey(new Date()) ? (isBeforeSeven() ? " It notifies them at 7 AM." : " That's today, so it notifies them now.") : "";
  const help = (names: string[]) => {
    const who = list(names) || "No one yet";
    return day ? `For ${who} on ${dayText(day)}.${today}` : `Notifies ${who} as soon as you send it.`;
  };
  return [
    ...others.map((p): NoteTarget => ({ key: p.id, audience: "one", toUser: p.id, label: p.name, help: help([p.name]), canCheck: p.role === "crew" })),
    { key: "crew", audience: "crew", label: "Crew", help: help(crew), canCheck: true },
    { key: "all", audience: "all", label: "All", help: help(others.map((p) => p.name)), canCheck: true }
  ];
}

// The same, for tasks: only the people who can check them off.
export const crewTargets = (day: string | null, meId: string, people: Person[]) => {
  const crew = new Set(people.filter((p) => p.role === "crew").map((p) => p.id));
  return officeTargets(day, meId, people).filter((t) => t.key === "crew" || crew.has(t.key)).reverse();
};

export function NoteForm({ title, targets, isTask: isAlwaysTask = false, day = null, dayField, dayInfo, job, onClose, onPosted }: { title: string; targets: NoteTarget[]; isTask?: boolean; day?: string | null; dayField?: React.ReactNode; dayInfo?: React.ReactNode; job?: { id: string; name: string }; onClose: () => void; onPosted: (message: string) => void }) {
  const [body, setBody] = React.useState("");
  const [picked, setPicked] = React.useState(targets.length === 1 ? targets[0].key : "");
  const to = targets.find((t) => t.key === picked);
  const [photos, setPhotos] = React.useState<Array<{ file: File; src: string }>>([]);
  const [high, setHigh] = React.useState(false);
  const [asTask, setAsTask] = React.useState(false);
  const canBeTask = !isAlwaysTask && Boolean(to?.canCheck);
  const isTask = isAlwaysTask || (canBeTask && asTask);
  const [busy, setBusy] = React.useState(false);
  const isEmpty = !body.trim() && (isTask || !photos.length);

  const addPhotos = (files: FileList | null) => {
    const added = [...(files ?? [])].slice(0, MAX_NOTE_PHOTOS - photos.length).map((file) => ({ file, src: URL.createObjectURL(file) }));
    setPhotos((prev) => [...prev, ...added]);
  };
  const [error, setError] = React.useState("");

  const post = async () => {
    if (!to) return;
    setBusy(true);
    setError("");
    let paths: string[] = [];
    let id = "";
    try {
      paths = await uploadNotePhotos(photos.map((p) => p.file));
      id = await postCrewNote({ audience: to.audience, toUser: to.toUser, body, isTask, day, jobId: job?.id, photos: paths, high });
      notesChanged();
      const sent = await notifyCrew(id);
      if (day && (day !== toKey(new Date()) || isBeforeSeven())) return onPosted(sent.ok ? "Saved. They get a notification that morning." : "Saved. It pops up when they open the app that day.");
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
      if (!id) void removeNotePhotos(paths);
      setBusy(false);
      if (/bucket not found/i.test(String(e?.message)) || e?.code === "PGRST204") return setError("Pictures aren't set up in Supabase yet.");
      if (e?.name === "EncodingError" || e?.message === "photo_unreadable") return setError("One of those pictures couldn't be read. Take it off and try another.");
      setError(e?.code === "PGRST205" || e?.code === "42P01" || e?.code === "PGRST204" ? "Notes aren't set up in Supabase yet." : "That didn't send. Check your signal and try again.");
    }
  };

  return (
    <Panel label={title} onClose={() => !busy && isEmpty && !photos.length && onClose()}>
      <div className="text-lg font-black">{title}</div>
      {job ? <div className="break-words text-sm font-extrabold">About {job.name}</div> : null}
      {targets.length > 1 || dayField ? (
        <div className={"mt-2 grid gap-2 " + (targets.length > 1 && dayField ? "grid-cols-2" : "")}>
          {targets.length > 1 ? (
            <div className={"relative flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border px-3 text-[15px] font-extrabold " + (to ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgb(255,214,10)] bg-[rgba(0,0,0,.25)]")}>
              <span className="min-w-0 truncate" aria-hidden="true">{to?.label ?? "Who's it for?"}</span>
              <span aria-hidden="true">▾</span>
              <select aria-label="Who it's for" value={picked} disabled={busy} onChange={(e) => setPicked(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-black opacity-0">
                <option value="" disabled>Who&apos;s it for?</option>
                {targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>
          ) : null}
          {dayField}
        </div>
      ) : null}
      {dayInfo}
      <div className="mt-2 text-[13px] text-[var(--muted)]">{to?.help ?? "Pick who it's for."}</div>
      {canBeTask ? (
        <button type="button" role="switch" aria-checked={asTask} disabled={busy} onClick={() => setAsTask((v) => !v)} className={"mt-2 flex min-h-11 items-center gap-3 rounded-xl border px-3 text-left text-[15px] font-extrabold " + (asTask ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.25)] bg-[rgba(255,255,255,.06)]")}>
          <span aria-hidden="true" className={"grid h-6 w-6 shrink-0 place-items-center rounded border-2 text-base font-black leading-none " + (asTask ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{asTask ? "✓" : ""}</span>
          Make it a task they check off
        </button>
      ) : null}
      {isTask ? <div className="mt-2 text-[13px] font-extrabold">Put each task on its own line. Each one gets a box to check off.</div> : null}
      <textarea autoFocus rows={5} maxLength={NOTE_MAX} value={body} onChange={(e) => setBody(e.target.value)} aria-label={isTask ? "Tasks" : "Note"} placeholder={isTask ? "Load the trailer\nPick up concrete\nFill the gas cans" : "Write your note…"} className="mt-3 w-full resize-none rounded-xl border px-3 py-2.5 text-[16px] outline-none" />
      <button type="button" aria-pressed={high} disabled={busy} onClick={() => setHigh((v) => !v)} className={"mt-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border text-[15px] font-extrabold " + (high ? "border-[rgb(255,120,120)] bg-[rgb(150,32,30)]" : "border-[rgba(255,255,255,.25)] bg-[rgba(255,255,255,.06)]")}>
        <span aria-hidden="true" className={"grid h-6 w-6 place-items-center rounded-full border-2 text-sm font-black leading-none " + (high ? "border-white bg-white text-[rgb(170,30,30)]" : "border-[rgba(255,255,255,.6)]")}>!</span>
        High priority
      </button>
      <div className="mt-2 flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <div key={p.src} className="relative h-16 w-16">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={`Picture ${i + 1}`} className="h-full w-full rounded-xl object-cover" />
            <button type="button" aria-label={`Remove picture ${i + 1}`} disabled={busy} onClick={() => setPhotos((prev) => prev.filter((x) => x !== p))} className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border border-white bg-black text-base font-black leading-none">×</button>
          </div>
        ))}
        {photos.length < MAX_NOTE_PHOTOS ? (
          <label className={"relative grid h-16 place-items-center rounded-xl border border-dashed border-[rgba(255,255,255,.45)] px-4 text-sm font-extrabold" + (busy ? " opacity-50" : "")}>
            {photos.length ? "Add more" : "Add pictures"}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        ) : null}
      </div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryButton className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton className="min-h-11" disabled={busy || !to || isEmpty} onClick={() => void post()}>{busy ? "Sending…" : "Send"}</PrimaryButton>
      </div>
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
