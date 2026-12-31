"use client";

import React from "react";
import { Edited, HighLabel, NoteForm, NoteMessage, OFFICE_TARGET, useNoteEdit } from "@/components/CrewNotes";
import NotePhotos from "@/components/NotePhotos";
import { SwipeAway, TrashButton, TrashPanel } from "@/components/NoteTrash";
import PullToRefresh from "@/components/PullToRefresh";
import PushCard from "@/components/PushCard";
import { useCrew } from "@/components/crew/CrewShell";
import TaskLines from "@/components/TaskLines";
import { GlassCard, PrimaryButton } from "@/components/ui";
import { isFor, noteTime, type CrewNote, type NoteRead } from "@/lib/crewNotes";
import { useNoteTrash } from "@/lib/useNoteTrash";

const DAY_MS = 86_400_000;
// Notes leave the crew's lists after this. The office keeps them all.
const KEEP_DAYS = 14;

// onClear: for one the office has checked off.
function SentNote({ note, seen, onClear }: { note: CrewNote; seen: NoteRead[]; onClear?: () => void }) {
  const edit = useNoteEdit(note);
  return (
    <GlassCard className={"p-4" + (note.done_at ? " !border-2 !border-[rgb(31,200,120)]" : "")}>
      {note.done_at ? (
        <div className="mb-3 flex items-center gap-3">
          <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[rgb(31,200,120)] text-[34px] font-black leading-none text-black">✓</span>
          <div className="min-w-0 flex-1">
            <div className="text-lg font-black leading-tight text-[rgb(150,240,190)]">Taken care of</div>
            <div className="break-words text-[13px]">{note.done_by_name ? `${note.done_by_name}, ` : ""}{noteTime(note.done_at)}</div>
          </div>
          {onClear ? <PrimaryButton data-no-swipe="true" className="min-h-11 shrink-0" onClick={onClear}>Clear it</PrimaryButton> : null}
        </div>
      ) : null}
      {note.job_name ? <div className="break-words text-sm font-extrabold">{note.job_name}</div> : null}
      {note.high ? <HighLabel /> : null}
      {edit.words}
      <NotePhotos paths={note.photos} />
      <div className="mt-2 text-[12px] text-[var(--muted)]">Sent {noteTime(note.created_at)}</div>
      <Edited note={note} />
      {seen.map((r) => <div key={r.user_id} className="text-[13px] font-extrabold text-[rgb(120,225,170)]">✓ {r.name} read it {noteTime(r.read_at)}</div>)}
      {seen.length || note.done_at ? null : <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">Not read yet</div>}
      {note.done_at ? null : edit.button}
    </GlassCard>
  );
}

export default function CrewNotesPage() {
  const { me, notes, reads, refresh, today } = useCrew();
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const clearMessage = React.useCallback(() => setMessage(""), []);
  const isCrew = me.role === "crew";
  const trash = useNoteTrash();
  const [trashOpen, setTrashOpen] = React.useState(false);
  const failed = (ok: boolean) => !ok && setMessage("That didn't save. Check your signal and try again.");
  // Something still waiting to be done stays until it is.
  const isKept = (n: CrewNote) => +today - Date.parse(n.done_at ?? n.created_at) < KEEP_DAYS * DAY_MS || (!n.done_at && (n.is_task || n.posted_by === me.id));
  const inTrash = (notes ?? []).filter((n) => isKept(n) && trash.hidden.has(n.id) && trash.isInTrash(n.id)).sort((a, b) => trash.hidden.get(b.id)!.localeCompare(trash.hidden.get(a.id)!));
  // An office login previewing this has its own list on the Notes page.
  const away = (id: string, card: React.ReactElement) => (isCrew && trash.ready ? <SwipeAway key={id} onAway={() => void trash.hide(id).then(failed)}>{card}</SwipeAway> : card);
  const general = (notes ?? []).filter((n) => isFor(n, { id: me.id, role: "crew" }) && !n.day && isKept(n) && !(isCrew && trash.hidden.has(n.id)));
  const sent = isCrew ? (notes ?? []).filter((n) => n.posted_by === me.id && isKept(n) && !trash.hidden.has(n.id)).sort((a, b) => Number(Boolean(b.done_at)) - Number(Boolean(a.done_at))) : [];
  return (
    <div className="space-y-3">
      <PullToRefresh onRefresh={refresh} />
      {isCrew ? <PushCard scope="/crew" about="Get a notification when the office posts a note." /> : null}
      {isCrew ? <PrimaryButton className="min-h-12 w-full text-base" onClick={() => setWriting(true)}>Send the office a note</PrimaryButton> : null}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="text-xl font-black tracking-tight">From the office</div>
        {isCrew && trash.ready ? <TrashButton count={inTrash.length} onOpen={() => setTrashOpen(true)} /> : null}
      </div>
      {general.map((n) => away(n.id,
        <GlassCard key={n.id} className="p-4">
          {n.high && !n.done_at ? <HighLabel /> : null}
          {n.is_task ? <TaskLines note={n} readOnly={!isCrew} /> : <div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>}
          <NotePhotos paths={n.photos} />
          <div className="mt-2 text-[12px] text-[var(--muted)]">{n.posted_by_name}, {noteTime(n.created_at)}</div>
          <Edited note={n} />
        </GlassCard>
      ))}
      {general.length ? null : <div className="text-sm text-[var(--muted)]">{notes ? "No notes yet." : "Loading… This needs a signal."}</div>}
      {sent.length ? <div className="pt-2 text-xl font-black tracking-tight">Sent by you</div> : null}
      {sent.map((n) => away(n.id, <SentNote key={n.id} note={n} seen={reads.filter((r) => r.note_id === n.id).reverse()} onClear={trash.ready ? () => void trash.hide(n.id).then(failed) : undefined} />))}
      {writing ? (
        <NoteForm
          title="Note to the office"
          targets={[OFFICE_TARGET]}
          onClose={() => setWriting(false)}
          onPosted={(text) => {
            setWriting(false);
            setMessage(text);
          }}
        />
      ) : null}
      {trashOpen ? <TrashPanel notes={inTrash} onClear={trash.clear} onClose={() => setTrashOpen(false)} onPutBack={(id) => void trash.putBack(id).then(failed)} /> : null}
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
