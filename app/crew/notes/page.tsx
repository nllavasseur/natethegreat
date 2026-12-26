"use client";

import PullToRefresh from "@/components/PullToRefresh";
import { useCrew } from "@/components/crew/CrewShell";
import PushCard from "@/components/crew/PushCard";
import { GlassCard } from "@/components/ui";
import { noteTime } from "@/lib/crewNotes";

export default function CrewNotesPage() {
  const { me, notes, refresh } = useCrew();
  const general = (notes ?? []).filter((n) => !n.day);
  return (
    <div className="space-y-3">
      <PullToRefresh onRefresh={refresh} />
      {me.role === "crew" ? <PushCard /> : null}
      <div className="text-xl font-black tracking-tight">Notes</div>
      {general.map((n) => (
        <GlassCard key={n.id} className="p-4">
          <div className="whitespace-pre-wrap break-words text-[15px]">{n.body}</div>
          <div className="mt-2 text-[12px] text-[var(--muted)]">{n.posted_by_name}, {noteTime(n.created_at)}</div>
        </GlassCard>
      ))}
      {general.length ? null : <div className="text-sm text-[var(--muted)]">{notes ? "No notes yet." : "Loading… This needs a signal."}</div>}
    </div>
  );
}
