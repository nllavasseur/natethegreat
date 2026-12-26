"use client";

import React from "react";
import { NoteForm, NoteMessage, OFFICE_TARGET } from "@/components/CrewNotes";
import NotePhotos from "@/components/NotePhotos";
import PullToRefresh from "@/components/PullToRefresh";
import PushCard from "@/components/PushCard";
import { useCrew } from "@/components/crew/CrewShell";
import { GlassCard, PrimaryButton } from "@/components/ui";
import { isFor, noteTime } from "@/lib/crewNotes";

export default function CrewNotesPage() {
  const { me, notes, reads, refresh } = useCrew();
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const clearMessage = React.useCallback(() => setMessage(""), []);
  const isCrew = me.role === "crew";
  const general = (notes ?? []).filter((n) => isFor(n, { id: me.id, role: "crew" }) && !n.day);
  const sent = isCrew ? (notes ?? []).filter((n) => n.posted_by === me.id) : [];
  return (
    <div className="space-y-3">
      <PullToRefresh onRefresh={refresh} />
      {isCrew ? <PushCard scope="/crew" about="Get a notification when the office posts a note." /> : null}
      {isCrew ? <PrimaryButton className="min-h-12 w-full text-base" onClick={() => setWriting(true)}>Send the office a note</PrimaryButton> : null}
      <div className="text-xl font-black tracking-tight">From the office</div>
      {general.map((n) => (
        <GlassCard key={n.id} className="p-4">
          <div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>
          <NotePhotos paths={n.photos} />
          <div className="mt-2 text-[12px] text-[var(--muted)]">{n.posted_by_name}, {noteTime(n.created_at)}</div>
        </GlassCard>
      ))}
      {general.length ? null : <div className="text-sm text-[var(--muted)]">{notes ? "No notes yet." : "Loading… This needs a signal."}</div>}
      {sent.length ? <div className="pt-2 text-xl font-black tracking-tight">Sent by you</div> : null}
      {sent.map((n) => {
        const seen = reads.filter((r) => r.note_id === n.id).reverse();
        return (
          <GlassCard key={n.id} className="p-4">
            {n.job_name ? <div className="break-words text-sm font-extrabold">{n.job_name}</div> : null}
            <div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>
            <NotePhotos paths={n.photos} />
            <div className="mt-2 text-[12px] text-[var(--muted)]">Sent {noteTime(n.created_at)}</div>
            {seen.map((r) => <div key={r.user_id} className="text-[13px] font-extrabold text-[rgb(120,225,170)]">✓ {r.name} read it {noteTime(r.read_at)}</div>)}
            {seen.length ? null : <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">Not read yet</div>}
          </GlassCard>
        );
      })}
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
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
