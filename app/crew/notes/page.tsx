"use client";

import React from "react";
import { Edited, HighLabel, NoteForm, NoteMessage, OFFICE_TARGET, useNoteEdit } from "@/components/CrewNotes";
import NotePhotos from "@/components/NotePhotos";
import { SwipeAway, TrashButton, TrashPanel } from "@/components/NoteTrash";
import PullToRefresh from "@/components/PullToRefresh";
import PushCard from "@/components/PushCard";
import { useCrew } from "@/components/crew/CrewShell";
import { GlassCard, PrimaryButton } from "@/components/ui";
import { isFor, noteTime, type CrewNote, type NoteRead } from "@/lib/crewNotes";
import { useNoteTrash } from "@/lib/useNoteTrash";

function SentNote({ note, seen }: { note: CrewNote; seen: NoteRead[] }) {
  const edit = useNoteEdit(note);
  return (
    <GlassCard className="p-4">
      {note.job_name ? <div className="break-words text-sm font-extrabold">{note.job_name}</div> : null}
      {note.high ? <HighLabel /> : null}
      {edit.words}
      <NotePhotos paths={note.photos} />
      <div className="mt-2 text-[12px] text-[var(--muted)]">Sent {noteTime(note.created_at)}</div>
      <Edited note={note} />
      {seen.map((r) => <div key={r.user_id} className="text-[13px] font-extrabold text-[rgb(120,225,170)]">✓ {r.name} read it {noteTime(r.read_at)}</div>)}
      {seen.length ? null : <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">Not read yet</div>}
      {edit.button}
    </GlassCard>
  );
}

export default function CrewNotesPage() {
  const { me, notes, reads, refresh } = useCrew();
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const clearMessage = React.useCallback(() => setMessage(""), []);
  const isCrew = me.role === "crew";
  const trash = useNoteTrash();
  const [trashOpen, setTrashOpen] = React.useState(false);
  const failed = (ok: boolean) => !ok && setMessage("That didn't save. Check your signal and try again.");
  const inTrash = (notes ?? []).filter((n) => trash.hidden.has(n.id) && trash.isInTrash(n.id)).sort((a, b) => trash.hidden.get(b.id)!.localeCompare(trash.hidden.get(a.id)!));
  // An office login previewing this has its own list on the Notes page.
  const away = (id: string, card: React.ReactElement) => (isCrew && trash.ready ? <SwipeAway key={id} onAway={() => void trash.hide(id).then(failed)}>{card}</SwipeAway> : card);
  const general = (notes ?? []).filter((n) => isFor(n, { id: me.id, role: "crew" }) && !n.day && !n.is_task && !(isCrew && trash.hidden.has(n.id)));
  const sent = isCrew ? (notes ?? []).filter((n) => n.posted_by === me.id && !trash.hidden.has(n.id)) : [];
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
          {n.high ? <HighLabel /> : null}<div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>
          <NotePhotos paths={n.photos} />
          <div className="mt-2 text-[12px] text-[var(--muted)]">{n.posted_by_name}, {noteTime(n.created_at)}</div>
          <Edited note={n} />
        </GlassCard>
      ))}
      {general.length ? null : <div className="text-sm text-[var(--muted)]">{notes ? "No notes yet." : "Loading… This needs a signal."}</div>}
      {sent.length ? <div className="pt-2 text-xl font-black tracking-tight">Sent by you</div> : null}
      {sent.map((n) => away(n.id, <SentNote key={n.id} note={n} seen={reads.filter((r) => r.note_id === n.id).reverse()} />))}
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
      {trashOpen ? <TrashPanel notes={inTrash} onClose={() => setTrashOpen(false)} onPutBack={(id) => void trash.putBack(id).then(failed)} /> : null}
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
