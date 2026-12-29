"use client";

import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import { LostDaysCard } from "@/components/LostDays";
import MonthlyMoney, { Placeholder } from "@/components/MonthlyMoney";
import PaymentsList from "@/components/PaymentsList";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import SwipeCards from "@/components/SwipeCards";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { saveFile } from "@/lib/fileBundle";
import { fileError } from "@/lib/jobFiles";
import { addUp, averages, installOf, csv, howLong, jobSize, jobStyle, moneyOf, type JobNumbers } from "@/lib/jobReport";
import { money } from "@/lib/money";
import { keepScrollTop, pageScroller } from "@/lib/quotesPlace";
import { dayName, dayOf } from "@/lib/timeMath";
import { lastTotals, loadTotals } from "@/lib/totalsData";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px] outline-none";
const VIEWS = { done: "Completed", ahead: "Coming up", times: "Analytics", monthly: "Monthly", paid: "Payments" } as const;
type View = keyof typeof VIEWS;
const ALL_YEARS = "all";
const MONTHS = [...Array(12).keys()].map((i) => ({ key: String(i + 1).padStart(2, "0"), label: new Date(Date.UTC(2026, i, 15)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" }) }));
const FIRST_JOBS = 40;

// First and last day, both counted. period: "" for the whole year, a month, or "custom".
function datesFor(year: string, period: string, from: string, to: string): [string, string] {
  if (year === ALL_YEARS) return ["", "9999"];
  const [first, last] = [`${year}-01-01`, `${year}-12-31`];
  if (period === "custom") return [from > first ? from : first, to && to < last ? to : last];
  return period ? [`${year}-${period}-01`, new Date(Date.UTC(Number(year), Number(period), 0)).toISOString().slice(0, 10)] : [first, last];
}
const monthName = (key: string) => (!key ? "No date yet" : new Date(`${key}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" }));
const whole = (n: number) => `${n < 0 ? "-" : ""}$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
const profitColor = (n: number) => (n < 0 ? "text-[rgb(255,140,140)]" : "text-[rgb(150,240,190)]");

function groupBy(jobs: JobNumbers[], keyOf: (j: JobNumbers) => string) {
  const groups = new Map<string, JobNumbers[]>();
  for (const j of jobs) groups.set(keyOf(j), [...(groups.get(keyOf(j)) ?? []), j]);
  return groups;
}

const noChanges = () => () => {};

// How the page looked when a job was opened, so Back puts it all back.
type Kept = { view: View; query: string; style: string; year: string; period: string; from: string; to: string; onlyReal: boolean; withPending: boolean; rows: number; cut: string; jobs: JobNumbers[]; salaries: Array<{ name: string; weekly: number }>; top: number };
let kept: Kept | null = null;

export default function TotalsPage() {
  const [was] = React.useState(() => kept);
  React.useEffect(() => {
    kept = null;
    return was ? keepScrollTop(was.top) : undefined;
  }, [was]);
  const [jobs, setJobs] = React.useState<JobNumbers[] | null>(() => was?.jobs ?? lastTotals()?.jobs ?? null);
  const [salaries, setSalaries] = React.useState<Array<{ name: string; weekly: number }>>(() => was?.salaries ?? lastTotals()?.salaries ?? []);
  const [error, setError] = React.useState("");
  const [view, setView] = React.useState<View>(was?.view ?? "done");
  const [query, setQuery] = React.useState(was?.query ?? "");
  const [style, setStyle] = React.useState(was?.style ?? "");
  const [year, setYear] = React.useState(() => was?.year ?? dayOf(Date.now()).slice(0, 4));
  const [period, setPeriod] = React.useState(was?.period ?? "");
  const [from, setFrom] = React.useState(was?.from ?? "");
  const [to, setTo] = React.useState(was?.to ?? "");
  const [onlyReal, setOnlyReal] = React.useState(was?.onlyReal ?? false);
  const [withPending, setWithPending] = React.useState(was?.withPending ?? false);
  const [rows, setRows] = React.useState(was?.rows ?? FIRST_JOBS);
  const [cut, setCut] = React.useState(was?.cut ?? "month");
  // Which way they're sliding, so the tab changes as the finger lifts.
  const [heading, setHeading] = React.useState<-1 | 0 | 1>(0);
  // Pulling down refreshes the bills too.
  const [loads, setLoads] = React.useState(0);
  const today = dayOf(Date.now());
  // There from the first moment when coming from another page.
  const portalReady = React.useSyncExternalStore(noChanges, () => true, () => false);

  const load = React.useCallback(async () => {
    try {
      const next = await loadTotals();
      setJobs(next.jobs);
      setLoads((n) => n + 1);
      setSalaries(next.salaries);
      setError("");
    } catch (e) {
      const why = fileError(e);
      setError(why.startsWith("That didn't save") ? "Couldn't load your jobs. Check your signal and try again." : why);
    }
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const asked = new URLSearchParams(window.location.search).get("view");
      if ((asked === "times" || asked === "paid") && !was) setView(asked);
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load, was]);

  const isAhead = view === "ahead";
  const all = React.useMemo(() => (jobs ?? []).filter((j) => (isAhead ? j.status === "sold" || (withPending && j.status === "pending") : j.status === "complete")), [isAhead, jobs, withPending]);
  const [periodFirst, periodLast] = datesFor(year, period, from, to);
  // One without a date yet could still be done this year.
  const isInDates = React.useCallback((j: JobNumbers) => (j.day ? j.day >= periodFirst && j.day <= periodLast : year === ALL_YEARS || (!period && year >= today.slice(0, 4))), [period, periodFirst, periodLast, today, year]);
  const styles = React.useMemo(() => [...groupBy(all.filter(isInDates), (j) => jobStyle(j.job))].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])), [all, isInDates]);
  // This year and next, and every year with a job in it, newest first.
  const years = React.useMemo(() => [...new Set([today.slice(0, 4), String(Number(today.slice(0, 4)) + 1), ...(jobs ?? []).filter((j) => j.status !== "pending" && j.day).map((j) => j.day.slice(0, 4))])].sort().reverse(), [jobs, today]);
  const nextYear = String(Number(year) + 1);
  const laterJobs = isAhead ? all.filter((j) => j.day.startsWith(nextYear)).length : 0;
  const shown = React.useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return all
      .filter((j) => {
        const text = `${j.name} ${j.address} ${jobStyle(j.job)}`.toLowerCase();
        return isInDates(j) && (!style || jobStyle(j.job) === style) && words.every((w) => text.includes(w)) && (isAhead || !onlyReal || moneyOf(j).isReal);
      })
      // Newest first, or for what's ahead, soonest first and no date last.
      .sort((a, b) => (isAhead ? (a.day || "9999").localeCompare(b.day || "9999") : b.day.localeCompare(a.day)) || a.name.localeCompare(b.name));
  }, [all, isAhead, isInDates, onlyReal, query, style]);

  const sum = React.useMemo(() => addUp(shown), [shown]);
  const byStyle = React.useMemo(() => [...groupBy(shown, (j) => jobStyle(j.job))].map(([name, list]) => ({ name, ...addUp(list) })).sort((a, b) => (isAhead ? b.beforeLabor - a.beforeLabor : b.profit - a.profit)), [isAhead, shown]);
  const byMonth = React.useMemo(() => [...groupBy(shown, (j) => j.day.slice(0, 7))].sort((a, b) => (isAhead ? (a[0] || "9999").localeCompare(b[0] || "9999") : b[0].localeCompare(a[0]))).map(([key, list]) => ({ key, name: monthName(key), ...addUp(list) })), [isAhead, shown]);
  // Salaries go by the calendar, not by job, so only against everything in the period.
  const weekly = salaries.reduce((n, p) => n + p.weekly, 0);
  const canTakePay = weekly > 0 && !query.trim() && !style && !onlyReal;
  const firstDay = all.reduce((min, j) => (j.day < min ? j.day : min), today);
  const weeksIn = (first: string, last: string) => Math.max(0, (Date.parse(`${last < today ? last : today}T12:00:00Z`) - Date.parse(`${first > firstDay ? first : firstDay}T12:00:00Z`)) / 86_400_000 + 1) / 7;
  const weeks = weeksIn(periodFirst, periodLast);
  // Job hours already carry their share, so only the rest is left to take out.
  const salaryPaid = Math.max(0, weeks * weekly - sum.salary);
  const monthWeeks = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return weeksIn(periodFirst > `${key}-01` ? periodFirst : `${key}-01`, periodLast < last ? periodLast : last);
  };
  const payNames = salaries.map((p) => p.name.split(" ")[0]).join(" and ");
  const timed = shown.filter((j) => !j.left_out && Number(j.hours) > 0);
  const parts = averages(timed);
  const install = installOf(timed);
  const installStyles = [...groupBy(timed, (j) => jobStyle(j.job))].map(([name, list]) => ({ name, ...installOf(list) })).sort((a, b) => a.laborPerFoot - b.laborPerFoot);

  const keep = () => {
    kept = { view, query, style, year, period, from, to, onlyReal, withPending, rows, cut, jobs: jobs ?? [], salaries, top: pageScroller()?.scrollTop ?? 0 };
  };
  const download = () => {
    const name = { done: "Completed jobs", ahead: "Jobs coming up", times: "Job times", monthly: "", paid: "Payments" }[view];
    const text = isAhead
      ? csv([
          ["Starts", "Job", "Status", "Address", "Style", "Feet", "Gates", "Customer price", "Labor in the price", "Your markup", "Materials", "Other costs", "Profit before labor"],
          ...shown.map((j) => {
            const m = moneyOf(j);
            const s = jobSize(j.job);
            return [j.day, j.name, j.status === "sold" ? "Sold" : "Pending", j.address, jobStyle(j.job), s.feet, s.gates, m.price, Number(j.job?.totals?.laborSubtotal) || 0, m.markup, m.costs[0].cost, Number((m.costs.slice(1).reduce((n, c) => n + c.cost, 0) + m.gas).toFixed(2)), Number((m.profit + m.wages).toFixed(2))];
          })
        ])
      : view === "done"
        ? csv([
            ["Day", "Job", "Address", "Style", "Feet", "Gates", "Customer price", "Your markup", "Materials at store price", "Materials cost", "Materials are", "Saved on materials", "Delivery", "Disposal", "Equipment", "Other", "Gas", "Man-hours", "Wages", "Profit", "Profit %"],
            ...shown.map((j) => {
              const m = moneyOf(j);
              const s = jobSize(j.job);
              return [j.day, j.name, j.address, jobStyle(j.job), s.feet, s.gates, m.price, m.markup, m.store, m.costs[0].cost, m.costs[0].from === "store" ? "Store price" : "What you paid", m.saved ?? "", ...m.costs.slice(1).map((c) => c.cost), m.gas, Number(m.hours.toFixed(2)), m.wages, m.profit, Number(m.margin.toFixed(1))];
            })
          ])
        : csv([
            ["Day", "Job", "Style", "Feet", "Posts", "Gates", "Feet torn out", "People", "Part", "Man-hours", "Left out"],
            ...shown.flatMap((j) => {
              const s = jobSize(j.job);
              return Object.entries(j.parts).map(([task, h]) => [j.day, j.name, jobStyle(j.job), s.feet, s.posts, s.gates, s.removal, j.people, task || "Not picked", Number(Number(h).toFixed(2)), j.left_out ? "Yes" : ""]);
            })
          ]);
    void saveFile(new File([text], `${name} ${year === ALL_YEARS ? "all years" : year}.csv`, { type: "text/csv" })).catch((e) => e?.name !== "AbortError" && setError("Couldn't save it. Try again."));
  };

  const line = (label: string, value: string, note = "") => (
    <div className="flex items-baseline justify-between gap-3">
      <span className="min-w-0">{label}{note ? <span className="ml-2 text-[12px] text-[var(--muted)]">{note}</span> : null}</span>
      <span className="shrink-0 font-extrabold tabular-nums">{value}</span>
    </div>
  );
  const table = (title: string, first: string, list: Array<{ name: string } & ReturnType<typeof addUp>>, onPick?: (name: string) => void, afterPay?: (r: { name: string; profit: number }) => number) => (
    <GlassCard className="p-4">
      <div className="text-base font-black">{title}</div>
      <table className="mt-2 w-full table-fixed text-[13px]">
        <thead>
          <tr className="text-[12px] text-[var(--muted)]"><th className={(afterPay ? "w-[27%]" : "w-[36%]") + " pb-1 text-left"}>{first}</th><th className="w-[12%] pb-1 text-right">Jobs</th><th className="pb-1 text-right">Price</th><th className="pb-1 text-right">{isAhead ? "Before labor" : "Profit"}</th>{afterPay ? <th className="pb-1 text-right">After pay</th> : null}</tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.name} className={LINE + " align-top tabular-nums"}>
              <td className="break-words py-2 pr-2 font-extrabold">{onPick ? <button type="button" className="text-left underline underline-offset-2" onClick={() => onPick(r.name)}>{r.name}</button> : r.name}</td>
              <td className="py-2 text-right">{r.jobs}</td>
              <td className="py-2 text-right">{whole(r.price)}</td>
              <td className={"py-2 text-right font-extrabold " + profitColor(isAhead ? r.beforeLabor : r.profit)}>{whole(isAhead ? r.beforeLabor : r.profit)}{isAhead ? null : <span className="block text-[12px]">{r.margin.toFixed(0)}%</span>}</td>
              {afterPay ? <td className={"py-2 text-right font-extrabold " + profitColor(afterPay(r))}>{whole(afterPay(r))}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </GlassCard>
  );

  const jobsCard = (
    <GlassCard className="p-4">
      <div className="text-base font-black">Jobs</div>
      {shown.slice(0, rows).map((j) => {
        const m = moneyOf(j);
        return (
          <Link key={j.id} href={`/jobs/${encodeURIComponent(j.id)}`} onClick={keep} className={"mt-2 flex items-start justify-between gap-3 pt-2 text-sm " + LINE}>
            <span className="min-w-0"><span className="block break-words font-extrabold underline underline-offset-2">{j.name}</span><span className="block text-[12px]">{[j.status === "pending" ? "Pending" : j.day ? dayName(j.day) : "No date yet", jobStyle(j.job), `${jobSize(j.job).feet} ft`].join(" · ")}</span></span>
            {view === "times" ? <span className="shrink-0 text-right font-extrabold tabular-nums">{Number(j.hours) ? howLong(Number(j.hours)) : "–"}<span className="block text-[12px] font-normal">{j.left_out ? "left out" : Number(j.hours) && jobSize(j.job).feet ? `${howLong(installOf([j]).hoursPerFoot)}, ${money(installOf([j]).laborPerFoot)} a foot` : ""}</span></span> : (
              <span className="shrink-0 text-right tabular-nums"><span className={"block font-extrabold " + profitColor(isAhead ? m.profit + m.wages : m.profit)}>{money(isAhead ? m.profit + m.wages : m.profit)}{isAhead || m.isReal ? "" : "*"}</span><span className="block text-[12px]">of {money(m.price)}</span></span>
            )}
          </Link>
        );
      })}
      {shown.length > rows ? <SecondaryButton className="mt-3 min-h-11 w-full" onClick={() => setRows((n) => n + FIRST_JOBS)}>Show more ({shown.length - rows} left)</SecondaryButton> : null}
      {view === "done" && shown.some((j) => !moneyOf(j).isReal) ? <div className={"mt-2 pt-2 text-[12px] " + LINE}>* Missing hours, a wage or what you paid for materials.</div> : null}
    </GlassCard>
  );
  const tasksCard = (
    <GlassCard className="p-4">
      <div className="text-base font-black">Time for each task</div>
      {parts.map((r) => (
        <div key={r.task} className={"mt-2 flex items-start justify-between gap-3 pt-2 text-sm " + LINE}>
          <div className="min-w-0"><div className="break-words font-extrabold">{r.task}</div><div className="text-[12px] text-[var(--muted)]">{r.jobs} job{r.jobs === 1 ? "" : "s"}</div></div>
          <div className="shrink-0 text-right tabular-nums">
            {r.rate == null ? null : <div className="font-black">{howLong(r.rate)} <span className="text-[12px] font-extrabold">{r.rateLabel}</span></div>}
            <div className={r.rate == null ? "font-black" : "text-[12px]"}>{howLong(r.perJob)} a job</div>
          </div>
        </div>
      ))}
      {parts.length ? null : <div className="mt-1 text-sm">{timed.length ? "No one picked parts on these jobs, like Holes or Pickets, so there's nothing to average." : "No one clocked in to these jobs."}</div>}
    </GlassCard>
  );
  const installCard = (
    <GlassCard className="p-4">
      <div className="text-base font-black">Installing each style</div>
      <table className="mt-2 w-full table-fixed text-[13px]">
        <thead>
          <tr className="text-[12px] text-[var(--muted)]"><th className="w-[38%] pb-1 text-left">Style</th><th className="pb-1 text-right">Jobs</th><th className="w-[24%] pb-1 text-right">Time a foot</th><th className="w-[24%] pb-1 text-right">Labor a foot</th></tr>
        </thead>
        <tbody>
          {installStyles.map((r) => (
            <tr key={r.name} className={LINE + " align-top tabular-nums"}>
              <td className="break-words py-2 pr-2 font-extrabold"><button type="button" className="text-left underline underline-offset-2" onClick={() => setStyle(r.name)}>{r.name}</button><span className="block text-[12px] font-normal">{Math.round(r.feet).toLocaleString("en-US")} ft</span></td>
              <td className="py-2 text-right">{r.jobs}</td>
              <td className="py-2 text-right font-extrabold">{r.feet ? howLong(r.hoursPerFoot) : "–"}</td>
              <td className="py-2 text-right font-extrabold">{r.feet ? money(r.laborPerFoot) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </GlassCard>
  );
  const cuts = view === "times" ? [
    { key: "style", label: "By style", card: () => installCard },
    { key: "task", label: "By task", card: () => tasksCard },
    { key: "job", label: "By job", card: () => jobsCard }
  ] : [
    { key: "month", label: "By month", card: () => table("By month", isAhead ? "Starts" : "Month", byMonth, undefined, isAhead ? undefined : canTakePay ? (r) => r.profit - Math.max(0, monthWeeks(byMonth.find((m) => m.name === r.name)?.key ?? "") * weekly - (byMonth.find((m) => m.name === r.name)?.salary ?? 0)) : undefined) },
    { key: "style", label: "By style", card: () => table("By style", "Style", byStyle, setStyle) },
    { key: "job", label: "By job", card: () => jobsCard }
  ];
  const at = Math.max(0, cuts.findIndex((c) => c.key === cut));
  const sideBySide = (
    <div>
      <div className="mb-2 grid grid-cols-3 gap-2" role="group" aria-label="Break it down">
        {cuts.map((c, i) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={i === at + heading}
            onClick={() => {
              setHeading(0);
              setCut(c.key);
            }}
            className={"min-h-11 rounded-xl border px-1 text-[14px] font-extrabold " + (i === at + heading ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}
          >
            {c.label}
          </button>
        ))}
      </div>
      <SwipeCards isLong keys={cuts.map((c) => c.key)} at={at} onAt={(n) => setCut(cuts[n].key)} onHeading={setHeading} render={(n) => cuts[n].card()} />
    </div>
  );

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+136px)]">
      <PullToRefresh onRefresh={load} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
        <h1 className="!text-xl font-black !normal-case !tracking-tight">{VIEWS[view]}</h1>
        <div className="text-[13px]">{{ done: "Completed jobs, added up.", ahead: "A guess at what's sold but not done.", times: "What an install takes, from completed jobs.", monthly: "Money in, money out and your bills.", paid: "What's coming, owed and received." }[view]}</div>
        </div>
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setStyle("");
            setPeriod("");
            setFrom("");
            setTo("");
          }}
          className="min-h-11 shrink-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[17px] font-black outline-none"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
          <option value={ALL_YEARS}>All years</option>
        </select>
      </div>
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}

      {view === "paid" ? <PaymentsList year={year} refreshKey={loads} onOpen={keep} /> : null}
      {!jobs && !error && view === "monthly" ? <Placeholder /> : null}
      {jobs && view === "monthly" ? <MonthlyMoney jobs={all} weekly={weekly} year={year} since={firstDay} today={today} refreshKey={loads} onChanged={() => void load()} /> : null}
      {(jobs || !error) && view !== "monthly" && view !== "paid" ? (
        <>
          <GlassCard className="grid grid-cols-[minmax(0,1fr)] gap-2 p-3">
            <input type="search" aria-label="Search jobs" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Customer, address or style" className={FIELD} style={{ WebkitAppearance: "none", appearance: "none" }} />
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Fence style" value={style} onChange={(e) => setStyle(e.target.value)} className={FIELD}>
                <option value="">All styles</option>
                {styles.map(([name, list]) => <option key={name} value={name}>{name} ({list.length})</option>)}
              </select>
              <select aria-label="Time period" value={period} disabled={year === ALL_YEARS} onChange={(e) => setPeriod(e.target.value)} className={FIELD + " disabled:opacity-50"}>
                <option value="">{year === ALL_YEARS ? "All of it" : `All of ${year}`}</option>
                {MONTHS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                <option value="custom">Pick dates</option>
              </select>
            </div>
            {period === "custom" && year !== ALL_YEARS ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="grid min-w-0 gap-1 text-[12px] font-extrabold">From<input type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={from} onChange={(e) => setFrom(e.target.value)} className={FIELD} style={{ WebkitAppearance: "none", appearance: "none" }} /></label>
                <label className="grid min-w-0 gap-1 text-[12px] font-extrabold">To<input type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={to} onChange={(e) => setTo(e.target.value)} className={FIELD} style={{ WebkitAppearance: "none", appearance: "none" }} /></label>
              </div>
            ) : null}
            <label className="flex min-h-10 items-center gap-3 text-[13px]"><input type="checkbox" className="h-5 w-5 shrink-0" checked={isAhead ? withPending : onlyReal} onChange={(e) => (isAhead ? setWithPending : setOnlyReal)(e.target.checked)} />{isAhead ? "Count pending quotes too, as if they all sell" : "Only jobs with hours and what you paid for materials"}</label>
          </GlassCard>

          {laterJobs ? <button type="button" onClick={() => { setYear(nextYear); setPeriod(""); setStyle(""); }} className="min-h-11 text-left text-[14px] font-extrabold underline underline-offset-2">{laterJobs} more start{laterJobs === 1 ? "s" : ""} in {nextYear}. See {laterJobs === 1 ? "it" : "them"}</button> : null}
          {!jobs ? <Placeholder /> : !shown.length ? <GlassCard className="p-4 text-sm">{all.some(isInDates) ? "No jobs match that." : all.length && year !== ALL_YEARS ? `Nothing in ${year}${period ? " for those dates" : " yet"}.` : isAhead ? "Nothing sold is waiting to be done." : "Nothing yet. Jobs show up here once they're marked complete."}</GlassCard> : isAhead ? (
            <>
              <GlassCard className="p-4">
                <div className="text-base font-black">{sum.jobs} job{sum.jobs === 1 ? "" : "s"}, {Math.round(sum.feet).toLocaleString("en-US")} ft</div>
                <div className="mt-2 grid gap-1 text-sm">
                  {line("Customer prices", money(sum.price))}
                  {line("Materials", `-${money(sum.materials)}`, sum.storePrice === sum.jobs ? "at store price" : `${sum.storePrice} at store price`)}
                  {sum.other + sum.gas ? line("Costs you've added", `-${money(sum.other + sum.gas)}`) : null}
                </div>
                <div className={"mt-2 flex items-baseline justify-between gap-3 pt-2 text-xl font-black " + LINE}><span>Profit before labor</span><span className={"tabular-nums " + profitColor(sum.beforeLabor)}>{money(sum.beforeLabor)}</span></div>
                <div className={"mt-3 grid gap-1 pt-3 text-[13px] " + LINE}>
                  {line("Labor in those prices", money(sum.laborCharged))}
                  {line("Markup in those prices", money(sum.markup))}
                  {line("Average before labor", money(sum.beforeLabor / sum.jobs))}
                  {weekly ? line("Weeks of your salaries it covers", (Math.max(0, sum.beforeLabor) / weekly).toFixed(1), `at ${whole(weekly)} a week`) : null}
                </div>
                <div className="mt-3 text-[12px] text-[var(--muted)]">A guess. Crew wages, your salaries, delivery, disposal and equipment come out of this as you pay them.</div>
              </GlassCard>
              {sideBySide}
            </>
          ) : view === "done" ? (
            <>
              <GlassCard className="p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-base font-black">{sum.jobs} job{sum.jobs === 1 ? "" : "s"}, {Math.round(sum.feet).toLocaleString("en-US")} ft</div>
                  <div className="text-[13px]">{sum.margin.toFixed(1)}% profit</div>
                </div>
                <div className="mt-2 grid gap-1 text-sm">
                  {line("What you charged", money(sum.price))}
                  {line("Materials", `-${money(sum.materials)}`)}
                  {sum.other ? line("Delivery, disposal, equipment, other", `-${money(sum.other)}`) : null}
                  {sum.gas ? line("Gas", `-${money(sum.gas)}`) : null}
                  {line("Crew wages", `-${money(sum.wages - sum.salary)}`)}
                  {sum.salary ? line(`${payNames}'s time on these jobs`, `-${money(sum.salary)}`) : null}
                </div>
                <div className={"mt-2 flex items-baseline justify-between gap-3 pt-2 text-xl font-black " + LINE}><span>Profit</span><span className={"tabular-nums " + profitColor(sum.profit)}>{money(sum.profit)}</span></div>
                {canTakePay ? (
                  <>
                    <div className="mt-2 text-sm">{line("Rest of your salaries", `-${money(salaryPaid)}`, `${weeks.toFixed(1)} weeks`)}</div>
                    <div className={"mt-2 flex items-baseline justify-between gap-3 pt-2 text-xl font-black " + LINE}><span>Left for the business</span><span className={"tabular-nums " + profitColor(sum.profit - salaryPaid)}>{money(sum.profit - salaryPaid)}</span></div>
                  </>
                ) : weekly ? <div className="mt-1 text-[12px] text-[var(--muted)]">The rest of your salaries isn&apos;t in this. It only comes out when you&apos;re looking at every job in a period.</div> : null}
                <div className={"mt-3 grid gap-1 pt-3 text-[13px] " + LINE}>
                  {line("Average price", money(sum.price / sum.jobs))}
                  {line("Average profit", money(sum.profit / sum.jobs))}
                  {sum.feet ? line("Price per foot", money(sum.price / sum.feet)) : null}
                  {sum.feet ? line("Profit per foot", money(sum.profit / sum.feet)) : null}
                  {line("Markup you charged", money(sum.markup))}
                  {sum.saved ? line(sum.saved < 0 ? "Paid over store price" : "Saved off store price", money(Math.abs(sum.saved))) : null}
                </div>
                {sum.noHours || sum.storePrice ? (
                  <div className="mt-3 text-[13px] font-extrabold text-[rgb(255,214,10)]">
                    {[sum.noHours ? `${sum.noHours} ${sum.noHours === 1 ? "job is" : "jobs are"} missing hours or a wage, so profit looks too high.` : "", sum.storePrice ? `${sum.storePrice} still ${sum.storePrice === 1 ? "uses" : "use"} store price for materials.` : ""].filter(Boolean).join(" ")}
                  </div>
                ) : null}
                <div className="mt-2 text-[12px] text-[var(--muted)]">Before payroll taxes, insurance and other overhead. Company and estimate gas is on Monthly.</div>
              </GlassCard>
              {sideBySide}
            </>
          ) : (
            <>
              <GlassCard className="p-4">
                <div className="text-base font-black">{timed.length} job{timed.length === 1 ? "" : "s"}{install.feet ? `, ${Math.round(install.feet).toLocaleString("en-US")} ft` : ""}</div>
                {install.feet && install.hours ? (
                  <>
                    <div className="mt-2 grid gap-1 text-sm">
                      {line("Man-hours to install", howLong(install.hours))}
                      {line("Labor to install", money(install.labor))}
                    </div>
                    <div className={"mt-3 grid grid-cols-2 gap-3 pt-3 " + LINE}>
                      <div><div className="text-xl font-black tabular-nums">{howLong(install.hoursPerFoot)}</div><div className="text-[13px]">man-time a foot</div></div>
                      <div className="text-right"><div className="text-xl font-black tabular-nums">{money(install.laborPerFoot)}</div><div className="text-[13px]">labor a foot</div></div>
                    </div>
                    <div className={"mt-3 grid gap-1 pt-3 text-[13px] " + LINE}>
                      {line("100 ft takes", howLong(install.hoursPerFoot * 100), "man-hours")}
                      {line("With 2 people", `${((install.hoursPerFoot * 100) / 16).toFixed(1)} days`, "8-hour days")}
                      {line("Labor for 100 ft", money(install.laborPerFoot * 100))}
                    </div>
                  </>
                ) : <div className="mt-1 text-sm">{timed.length ? "These jobs have no footage to go by." : "No one clocked in to these jobs."}</div>}
                {timed.length && timed.length < 3 ? <div className="mt-3 text-[13px] font-extrabold text-[rgb(255,214,10)]">Too few jobs to count on yet.</div> : null}
                {install.noWage ? <div className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">{install.noWage} {install.noWage === 1 ? "job has" : "jobs have"} someone with no wage, so labor looks too low.</div> : null}
                <div className="mt-2 text-[12px] text-[var(--muted)]">Tearing out old fence isn&apos;t counted here.{weekly ? " Your own hours count at that week's salary, split over every hour you clocked." : ""} Before payroll taxes and insurance.</div>
              </GlassCard>
              {timed.length ? sideBySide : null}
            </>
          )}

          {view === "times" && year !== ALL_YEARS ? <LostDaysCard year={year} today={today} refreshKey={loads} /> : null}
          {shown.length ? (
            <>
              <SecondaryButton className="min-h-12 w-full" onClick={download}>Download these as a spreadsheet</SecondaryButton>
            </>
          ) : null}
        </>
      ) : null}
      {portalReady
        ? createPortal(
            <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate" aria-label="Totals pages">
              <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
                <SwipeBar page="/totals">
                  <div className="mx-auto grid w-full max-w-[560px] grid-cols-5 gap-1" role="group" aria-label="Show">
                    {(Object.keys(VIEWS) as View[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={v === view}
                        onClick={() => {
                          setView(v);
                          setRows(FIRST_JOBS);
                          window.scrollTo(0, 0);
                          document.body.scrollTop = 0;
                          // These don't mean the same thing looking ahead and looking back.
                          if ((v === "ahead") !== isAhead) {
                            setPeriod("");
                            setStyle("");
                          }
                        }}
                        className={"min-h-12 min-w-0 rounded-xl border px-0 text-[11px] font-black leading-tight tracking-tight sm:text-[13px] " + (v === view ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)]")}
                      >
                        {VIEWS[v]}
                      </button>
                    ))}
                  </div>
                </SwipeBar>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
