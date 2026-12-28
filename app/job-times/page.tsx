"use client";

import Link from "next/link";
import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { saveFile } from "@/lib/fileBundle";
import { fetchJobTimes, fileError } from "@/lib/jobFiles";
import { averages, csv, howLong, jobSize, jobStyle, type JobTimes } from "@/lib/jobReport";
import { dayName, dayOf } from "@/lib/timeMath";

const ALL = "All styles";

export default function JobTimesPage() {
  const [jobs, setJobs] = React.useState<JobTimes[] | null>(null);
  const [error, setError] = React.useState("");
  const [style, setStyle] = React.useState(ALL);
  const load = React.useCallback(async () => {
    try {
      setJobs(await fetchJobTimes());
      setError("");
    } catch (e) {
      const why = fileError(e);
      setError(why.startsWith("That didn't save") ? "Couldn't load the times. Check your signal and try again." : why);
    }
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const all = jobs ?? [];
  const counts = new Map<string, number>();
  for (const j of all) counts.set(jobStyle(j.job), (counts.get(jobStyle(j.job)) ?? 0) + 1);
  const styles = [ALL, ...[...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s)];
  const shown = all.filter((j) => style === ALL || jobStyle(j.job) === style);
  const counted = shown.filter((j) => !j.left_out);
  const rows = averages(counted);

  // One line for each part of each job, to sort and chart anywhere.
  const download = () => {
    const lines = all.flatMap((j) => {
      const s = jobSize(j.job);
      return Object.entries(j.parts).map(([task, hours]) => [j.last_day, j.name, jobStyle(j.job), s.feet, s.posts, s.gates, s.removal, j.people, task || "Not picked", Number(Number(hours).toFixed(2)), j.left_out ? "Yes" : ""]);
    });
    const text = csv([["Last day", "Job", "Style", "Feet", "Posts", "Gates", "Feet torn out", "People", "Part", "Man-hours", "Left out"], ...lines]);
    void saveFile(new File([text], `Job times ${dayOf(Date.now())}.csv`, { type: "text/csv" })).catch((e) => e?.name !== "AbortError" && setError("Couldn't save it. Try again."));
  };

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+40px)]">
      <PullToRefresh onRefresh={load} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="!text-xl font-black !normal-case !tracking-tight">Job times</h1>
          <div className="text-[13px]">From finished jobs people clocked in to. It grows on its own.</div>
        </div>
        <SecondaryButton className="min-h-11 shrink-0" onClick={() => window.history.back()}>Back</SecondaryButton>
      </div>
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
      {!jobs && !error ? <div className="text-sm">Loading…</div> : null}
      {jobs && !all.length ? <GlassCard className="p-4 text-sm">Nothing yet. Once a job people clocked in to is marked complete, its times show up here.</GlassCard> : null}
      {all.length ? (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Style">
            {styles.map((s) => (
              <button key={s} type="button" aria-pressed={s === style} onClick={() => setStyle(s)} className={"min-h-11 shrink-0 rounded-xl border px-4 text-[14px] font-extrabold " + (s === style ? "border-[rgba(185,135,255,.80)] bg-[rgba(150,80,255,.42)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}>
                {s} · {s === ALL ? all.length : counts.get(s)}
              </button>
            ))}
          </div>
          <GlassCard className="p-4">
            <div className="text-base font-black">Average man-hours, {counted.length} job{counted.length === 1 ? "" : "s"}</div>
            {counted.length && counted.length < 3 ? <div className="text-[12px] font-extrabold text-[rgb(255,214,10)]">Too few jobs to count on yet.</div> : null}
            {rows.map((r) => (
              <div key={r.task} className="mt-2 flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.2)] pt-2 text-sm">
                <div className="min-w-0"><div className="break-words font-extrabold">{r.task}</div><div className="text-[12px] text-[var(--muted)]">{r.jobs} job{r.jobs === 1 ? "" : "s"}</div></div>
                <div className="shrink-0 text-right tabular-nums">
                  {r.rate == null ? null : <div className="font-black">{howLong(r.rate)} <span className="text-[12px] font-extrabold">{r.rateLabel}</span></div>}
                  <div className={r.rate == null ? "font-black" : "text-[12px]"}>{howLong(r.perJob)} a job</div>
                </div>
              </div>
            ))}
            {rows.length ? null : <div className="mt-1 text-sm">No one picked parts on these jobs, like Holes or Pickets, so there&apos;s nothing to average.</div>}
          </GlassCard>
          <GlassCard className="p-4">
            <div className="text-base font-black">Jobs</div>
            {shown.map((j) => (
              <Link key={j.id} href={`/jobs/${encodeURIComponent(j.id)}`} className="mt-2 flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.2)] pt-2 text-sm">
                <span className="min-w-0"><span className="block break-words font-extrabold underline underline-offset-2">{j.name}</span><span className="block text-[12px]">{[dayName(j.last_day), style === ALL ? jobStyle(j.job) : "", `${jobSize(j.job).feet} ft`, j.left_out ? "left out" : ""].filter(Boolean).join(" · ")}</span></span>
                <span className="shrink-0 font-extrabold tabular-nums">{howLong(Object.values(j.parts).reduce((n, h) => n + Number(h), 0))}</span>
              </Link>
            ))}
          </GlassCard>
          <SecondaryButton className="min-h-12 w-full" onClick={download}>Download every job as a spreadsheet</SecondaryButton>
        </>
      ) : null}
    </div>
  );
}
