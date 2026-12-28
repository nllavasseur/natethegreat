"use client";

import React from "react";
import { GlassCard, SectionTitle } from "@/components/ui";
import { money } from "@/lib/money";
import type { JobHours as Row } from "@/lib/jobCost";
import { fetchJobHours } from "@/lib/officeTime";

// Actual man-hours beside what was estimated. Hidden until someone has clocked in.
export default function JobHours({ jobId, laborPrice }: { jobId: string; laborPrice: number }) {
  const [rows, setRows] = React.useState<Row[] | null>(null);
  React.useEffect(() => {
    let stopped = false;
    const load = () => void fetchJobHours(jobId).then((r) => !stopped && r && setRows(r));
    const first = window.setTimeout(load, 0);
    const poll = window.setInterval(load, 60_000);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
    };
  }, [jobId]);

  if (!rows?.length) return null;
  const hours = rows.reduce((n, r) => n + r.hours, 0);
  const cost = rows.reduce((n, r) => n + (r.cost ?? 0), 0);
  const missing = rows.filter((r) => r.cost == null).map((r) => r.name);
  // Longest first, with time no one put a part to at the end.
  const parts = new Map<string, number>();
  for (const r of rows) for (const [task, n] of Object.entries(r.tasks)) parts.set(task, (parts.get(task) ?? 0) + n);
  const byPart = [...parts].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y - x);
  const line = (label: string, value: string, className = "") => (
    <div className={"flex justify-between gap-3 " + className}>
      <div>{label}</div>
      <div className="font-extrabold tabular-nums">{value}</div>
    </div>
  );
  return (
    <>
      <SectionTitle title="Hours on this job" />
      <GlassCard className="p-4">
        <div className="grid gap-2 text-sm">
          {rows.map((r) => (
            <div key={r.user_id} className="flex justify-between gap-3">
              <div className="min-w-0 break-words">{r.name}{r.on_now ? <span className="font-extrabold text-[rgb(150,240,190)]"> · on now</span> : null}{r.overtime >= 0.01 ? <span className="block text-[12px]">{r.overtime.toFixed(2)} of it overtime</span> : null}</div>
              <div className="shrink-0 font-extrabold tabular-nums">{r.hours.toFixed(2)} hrs{r.cost == null ? "" : ` · ${money(r.cost)}`}</div>
            </div>
          ))}
          <div className="mt-1 grid gap-2 border-t border-[rgba(255,255,255,.3)] pt-3">
            {line("Man-hours", hours.toFixed(2), "text-base font-black")}
            {line("Wages so far", missing.length === rows.length ? "Not set" : money(cost))}
            {line("Labor in the estimate", money(laborPrice))}
          </div>
          {byPart.some(([task]) => task) ? (
            <div className="mt-1 grid gap-2 border-t border-[rgba(255,255,255,.3)] pt-3">
              <div className="font-black">By part of the job</div>
              {byPart.map(([task, n]) => <React.Fragment key={task}>{line(task || "Not picked", `${n.toFixed(2)} hrs`)}</React.Fragment>)}
            </div>
          ) : null}
          {missing.length ? <div className="text-[12px] text-[rgb(255,214,10)]">Not counting {missing.join(" and ")}. Set the hourly wage on the Crew page.</div> : null}
        </div>
      </GlassCard>
    </>
  );
}
