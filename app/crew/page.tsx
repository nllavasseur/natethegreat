"use client";

import Link from "next/link";
import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import { installDates, useCrew, type Install } from "@/components/crew/CrewShell";
import { GlassCard } from "@/components/ui";
import { addDays, toKey } from "@/lib/schedule";
import { isOffOn } from "@/lib/timeOff";
import { useSwipe } from "@/lib/useSwipe";

const GAP_PX = 8;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const longDay = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

function InstallCard({ job }: { job: Install }) {
  return (
    <Link href={`/crew/job/${encodeURIComponent(job.id)}`} className="block rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] p-3">
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: job.color }} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-base font-extrabold">{job.name}</span>
        <span className="shrink-0 text-[12px] font-extrabold underline underline-offset-2">Open</span>
      </div>
      <div className="mt-1 text-[13px] font-semibold">{installDates(job)}</div>
      <div className="mt-0.5 truncate text-[12px] text-[var(--muted)] first-letter:uppercase">
        {[job.style, job.lf ? `${job.lf} LF` : "", job.address].filter(Boolean).join(" · ")}
      </div>
    </Link>
  );
}

export default function CrewSchedulePage() {
  const { me, installs, installsOn, blocked, today, timeOff, ready, refresh, month, setMonth, day, setDay } = useCrew();
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: () => true,
    commit: (side) => setMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + side, 1))
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  // An employee only gets their own; the office preview has everyone's.
  const offLabel = (key: string) => {
    const names = (timeOff ?? []).filter((t) => isOffOn(t, key)).map((t) => t.name);
    return !names.length ? "" : me.role === "crew" ? "You're off" : `Off: ${names.join(", ")}`;
  };

  const renderMonth = (m: Date) => {
    const start = addDays(m, -m.getDay());
    return (
      <GlassCard className="p-3">
        <div className="text-center text-xl font-black tracking-tight">{m.toLocaleString("en-US", { month: "long", year: "numeric" })}</div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-extrabold text-[var(--muted)]">
          {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {[...Array(42).keys()].map((i) => {
            const d = addDays(start, i);
            const key = toKey(d);
            const jobs = installsOn(key);
            const isBlocked = blocked.has(key);
            return (
              <button
                key={key}
                type="button"
                aria-label={[longDay(d), ...jobs.map((j) => j.name), isBlocked ? "Blocked" : "", offLabel(key)].filter(Boolean).join(", ")}
                aria-pressed={key === toKey(day)}
                onClick={() => setDay(d)}
                className={
                  "flex h-14 flex-col items-stretch rounded-xl border p-1 text-left " +
                  (isBlocked ? "border-[rgba(255,80,80,.55)] bg-[rgba(180,20,20,.36)] " : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.2)] ") +
                  (d.getMonth() !== m.getMonth() || d < today ? "opacity-50 " : "") +
                  (key === toKey(day) ? "ring-2 ring-white" : key === toKey(today) ? "ring-2 ring-[rgb(31,200,120)]" : "")
                }
              >
                <span className="text-sm font-black leading-none">{d.getDate()}</span>
                <span className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-sm">
                  {jobs.slice(0, 3).map((j) => <span key={j.id} className="flex-1" style={{ background: j.color }} />)}
                </span>
                {offLabel(key) ? <span className="mt-auto text-[10px] font-extrabold leading-none text-[rgb(255,214,10)]">Off</span> : null}
              </button>
            );
          })}
        </div>
      </GlassCard>
    );
  };

  const dayKey = toKey(day);
  const dayJobs = installsOn(dayKey);
  const later = installs.filter((j) => j.last >= toKey(today) && !dayJobs.includes(j));

  return (
    <div className="space-y-4">
      <PullToRefresh onRefresh={refresh} />
      <div
        ref={area}
        onPointerDown={(e) => swipe.down(e)}
        onPointerMove={(e) => swipe.move(e)}
        onPointerUp={(e) => swipe.end(e)}
        onPointerCancel={(e) => swipe.end(e, true)}
        onClickCapture={(e) => {
          if (!swipe.justSwiped()) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        style={{ touchAction: "pan-y", overflow: "clip" }}
      >
        <div ref={trackRef} className="vf-swipe-track relative">
          {[-1, 0, 1].map((side) => {
            const m = new Date(month.getFullYear(), month.getMonth() + side, 1);
            return (
              <div key={toKey(m)} inert={side !== 0} className={side ? "absolute top-0 w-full" : undefined} style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${GAP_PX}px)` } : undefined}>
                {renderMonth(m)}
              </div>
            );
          })}
        </div>
      </div>

      <GlassCard className="p-3">
        <div className="text-base font-extrabold">{longDay(day)}</div>
        {blocked.has(dayKey) ? <div className="mt-1 text-sm font-extrabold text-[rgb(255,150,150)]">Blocked</div> : null}
        {offLabel(dayKey) ? <div className="mt-1 text-sm font-extrabold text-[rgb(255,214,10)]">{offLabel(dayKey)}</div> : null}
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
          {dayJobs.map((j) => <InstallCard key={j.id} job={j} />)}
          {dayJobs.length ? null : <div className="text-sm text-[var(--muted)]">{ready ? "No installs this day." : "Loading…"}</div>}
        </div>
      </GlassCard>

      {later.length ? (
        <GlassCard className="p-3">
          <div className="text-base font-extrabold">Other installs</div>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
            {later.map((j) => <InstallCard key={j.id} job={j} />)}
          </div>
        </GlassCard>
      ) : null}
    </div>
  );
}
