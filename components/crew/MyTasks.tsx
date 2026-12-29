"use client";

import React from "react";
import { HighLabel } from "@/components/CrewNotes";
import NotePhotos from "@/components/NotePhotos";
import TaskLines from "@/components/TaskLines";
import { useCrew } from "@/components/crew/CrewShell";
import { GlassCard } from "@/components/ui";
import { isFor, taskLines, type CrewNote } from "@/lib/crewNotes";
import { addDays, toKey } from "@/lib/schedule";

// A day's tasks that didn't get done keep showing this long.
const KEEP_DAYS = 14;

// At the top of the crew's schedule: today's, what's left from before, and any time.
export default function MyTasks() {
  const { me, notes, today } = useCrew();
  const now = toKey(today);
  const since = toKey(addDays(today, -KEEP_DAYS));
  const mine = (notes ?? []).filter((n) => n.is_task && isFor(n, { id: me.id, role: "crew" })).sort((a, b) => Number(Boolean(b.high)) - Number(Boolean(a.high)) || a.created_at.localeCompare(b.created_at));
  // Finished ones stay for the rest of the day, in case one was tapped by mistake.
  const isShowing = (n: CrewNote) => !n.done_at || toKey(new Date(n.done_at)) === now;
  const groups = [
    ["Today's tasks", mine.filter((n) => n.day === now)],
    ["Left from before", mine.filter((n) => n.day && n.day < now && n.day >= since && isShowing(n))],
    ["Any time", mine.filter((n) => !n.day && isShowing(n))]
  ] as const;
  if (!groups.some(([, list]) => list.length)) return null;
  const left = groups.flatMap(([, list]) => list).reduce((sum, n) => sum + taskLines(n).filter((l) => !n.checks?.[l]).length, 0);
  return (
    <GlassCard className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-lg font-black">Tasks</div>
        <div className={"text-[13px] font-extrabold " + (left ? "text-[rgb(255,214,10)]" : "text-[rgb(150,240,190)]")}>{left ? `${left} left` : "✓ All done"}</div>
      </div>
      {groups.map(([title, list]) =>
        list.length ? (
          <div key={title} className="mt-2 border-t border-[rgba(255,255,255,.2)] pt-2">
            <div className="text-[13px] font-extrabold text-[var(--muted)]">{title}</div>
            {list.map((n) => (
              <div key={n.id} className="mt-1">
                {n.high && !n.done_at ? <HighLabel /> : null}
                <TaskLines note={n} readOnly={me.role !== "crew"} />
                <NotePhotos paths={n.photos} />
                <div className="text-[12px] text-[var(--muted)]">From {n.posted_by_name}{n.day && n.day < now ? `, for ${new Date(`${n.day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}` : ""}{n.audience === "one" ? ", just for you" : ""}</div>
              </div>
            ))}
          </div>
        ) : null
      )}
    </GlassCard>
  );
}
