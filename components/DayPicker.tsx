"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { buildInstalls } from "@/components/crew/CrewShell";
import SwipeCards from "@/components/SwipeCards";
import { SecondaryButton } from "@/components/ui";
import { fetchCrewCalendar } from "@/lib/crewStore";
import { addDays, startOfDay, toKey } from "@/lib/schedule";
import { supabase } from "@/lib/supabaseClient";
import { dayOf } from "@/lib/timeMath";

const ESTIMATE_COLOR = "hsla(210, 96%, 66%, 0.92)";
const MONTHS = 13;
export type DayJob = { id: string; name: string; color: string; isEstimate: boolean };
export type DayJobs = Map<string, DayJob[]> | null;

// Installs and estimates by day, for the office. Null while loading or with no signal.
export function useDayJobs(isWanted: boolean): DayJobs {
  const [jobs, setJobs] = React.useState<DayJobs>(null);
  React.useEffect(() => {
    if (!isWanted) return;
    let stopped = false;
    void (async () => {
      const [calendar, estimates] = await Promise.all([
        fetchCrewCalendar(),
        supabase.from("vf_quotes").select("id,customer_name,title,project_address,scheduled_at").eq("status", "estimate").not("scheduled_at", "is", null).limit(1000)
      ]);
      if (stopped || !calendar.ok) return;
      const map = new Map<string, DayJob[]>();
      const add = (day: string, job: DayJob) => map.set(day, [...(map.get(day) ?? []), job]);
      for (const j of buildInstalls(calendar.data, startOfDay(new Date())).installs) for (const day of j.days) add(day, { id: j.id, name: j.name, color: j.color, isEstimate: false });
      for (const q of (estimates.data ?? []) as any[]) {
        if (Number.isFinite(Date.parse(q.scheduled_at))) add(dayOf(q.scheduled_at), { id: q.id, name: q.customer_name || q.title || q.project_address || "Estimate", color: ESTIMATE_COLOR, isEstimate: true });
      }
      setJobs(map);
    })().catch(() => null);
    return () => {
      stopped = true;
    };
  }, [isWanted]);
  return jobs;
}

const Mark = ({ job }: { job: DayJob }) => <span className={"inline-block h-2 shrink-0 rounded-sm " + (job.isEstimate ? "w-2" : "w-3")} style={{ background: job.color }} />;

function cellsFor(month: Date) {
  const first = addDays(month, -month.getDay());
  return [...Array(42).keys()].map((n) => addDays(first, n));
}

// The date, which opens a calendar with the jobs on it. Today and later.
export function DayField({ day, jobs, disabled, onPick }: { day: string; jobs: DayJobs; disabled?: boolean; onPick: (day: string) => void }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const today = toKey(new Date());
  const months = [...Array(MONTHS).keys()].map((n) => new Date(new Date().getFullYear(), new Date().getMonth() + n, 1));
  const [at, setAt] = React.useState(0);
  const grid = (month: Date) => (
    <div>
      <div className="text-center text-[17px] font-extrabold">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div>
      <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[12px] font-extrabold text-[var(--muted)]">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((w) => <div key={w}>{w}</div>)}</div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {cellsFor(month).map((d) => {
          const key = toKey(d);
          const on = jobs?.get(key) ?? [];
          const isIn = d.getMonth() === month.getMonth();
          const row = (list: DayJob[], place: string) => (list.length ? <span className={"absolute inset-x-0 flex justify-center gap-1 " + place}>{list.slice(0, 3).map((j) => <Mark key={j.id} job={j} />)}</span> : null);
          return (
            <button
              key={key}
              type="button"
              disabled={key < today}
              aria-pressed={key === day}
              aria-label={[d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }), ...on.map((j) => j.name)].join(", ")}
              onClick={() => {
                setIsOpen(false);
                onPick(key);
              }}
              className={"relative h-14 rounded-xl border text-[15px] font-black disabled:opacity-40 " + (isIn ? "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]" : "border-transparent text-[rgba(255,255,255,.3)]") + (key === day ? " ring-2 ring-[rgba(31,200,120,.75)]" : "")}
            >
              {d.getDate()}
              {row(on.filter((j) => !j.isEstimate), "top-1.5")}
              {row(on.filter((j) => j.isEstimate), "bottom-1.5")}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={`Day: ${day}. Tap to change`}
        onClick={() => {
          setAt(Math.max(0, months.findIndex((m) => toKey(m).slice(0, 7) === day.slice(0, 7))));
          setIsOpen(true);
        }}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[rgba(255,255,255,.25)] bg-[rgba(0,0,0,.25)] px-3 text-[15px] font-extrabold disabled:opacity-50"
      >
        <span className="truncate">{day === today ? "Today" : new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {isOpen ? (
        <Panel label="Pick a day" onClose={() => setIsOpen(false)}>
          <SwipeCards keys={months.map(toKey)} at={at} onAt={setAt} render={(n) => grid(months[n])} />
          <SecondaryButton className="mt-3 min-h-11 justify-self-start" onClick={() => setIsOpen(false)}>Close</SecondaryButton>
        </Panel>
      ) : null}
    </>
  );
}

// Who the crew will be at that day.
export function DayJobNames({ day, jobs }: { day: string; jobs: DayJobs }) {
  if (!jobs) return null;
  const on = jobs.get(day) ?? [];
  return (
    <div className="mt-2 grid gap-1 text-[13px]">
      {on.length ? on.map((j) => <div key={j.id} className="flex items-center gap-2"><Mark job={j} /><span className="min-w-0 break-words font-extrabold">{j.name}</span>{j.isEstimate ? <span className="text-[12px]">Estimate</span> : null}</div>) : <div>No jobs that day.</div>}
    </div>
  );
}
