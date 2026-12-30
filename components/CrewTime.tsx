"use client";

import React from "react";
import { DotsButton, type MenuAction, type OpenMenu } from "@/components/ActionMenu";
import { Panel } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeCards from "@/components/SwipeCards";
import type { Install } from "@/components/crew/CrewShell";
import TimeClock from "@/components/crew/TimeClock";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { adpFile, DEFAULT_ADP, entriesIn, exportProblems, payLines, type AdpSettings, type PayLine } from "@/lib/adpExport";
import { readLast, recall, saveLast } from "@/lib/lastSeen";
import { money } from "@/lib/money";
import { approveTime, deleteTime, fetchAdp, fetchEdits, fetchJobOptions, fetchOpenEntries, fetchPay, jobSpot, milesBetween, recordExport, saveAdp, savePay, saveInPayroll, saveSalary, saveTime, saveWorkTasks, saveTimeSettings, timeError, type JobOption, type Pay, type TimeEdit, type TimeExport } from "@/lib/officeTime";
import { fetchStaff, readSavedMe, type StaffRow } from "@/lib/staff";
import { CLOCK_CHANGED, fetchTime, fetchTimeSettings, saveClock, TIME_COLUMNS, waitingPunches } from "@/lib/timeClock";
import { byDay, clockTime, dayName, dayOf, DEFAULT_SETTINGS, duration, momentOf, msOf, placeName, shiftDay, timeOf, unpaidTime, weekOf, workFor, type TimeEntry, type TimeKind, type TimeSettings } from "@/lib/timeMath";
import { isOffOn, type TimeOff } from "@/lib/timeOff";

const OWNERS = ["nathan@vasseurfencing.com", "cameron@vasseurfencing.com"];
// Kept in the history when no reason is typed.
const BAD_PUNCH = "Bad punch";
const FAR_MILES = 0.5;
// "7:00am", to fit a day on one line.
const shortTime = (at: string) => clockTime(at).replace(/\s?([AP])M/i, (_, x) => `${x.toLowerCase()}m`);
const LONG_MS = 14 * 3_600_000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FREQUENCIES = { weekly: "Every week", biweekly: "Every 2 weeks", semimonthly: "Twice a month", monthly: "Once a month" };
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none";
const PICKER = { WebkitAppearance: "none", appearance: "none" } as const;

type Editing = { entry: TimeEntry | null; userId: string; name: string; day: string };

function EditForm({ editing, jobs, tasks, isOffice, onDone, onDeleted, onClose }: { editing: Editing; jobs: JobOption[]; tasks: string[]; isOffice: boolean; onDone: () => void; onDeleted: (e: TimeEntry) => void; onClose: () => void }) {
  const e = editing.entry;
  const [asking, setAsking] = React.useState(false);
  // It opens at the bottom, below what fits on a phone.
  const askRef = React.useCallback((el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest" }), []);
  const [place, setPlace] = React.useState(e ? (e.kind === "job" ? `job:${e.job_id}` : e.kind) : "");
  const [task, setTask] = React.useState(e?.task ?? "");
  const [inDay, setInDay] = React.useState(e ? dayOf(e.in_at) : editing.day);
  const [inTime, setInTime] = React.useState(e ? timeOf(e.in_at) : "07:00");
  const [outDay, setOutDay] = React.useState(e?.out_at ? dayOf(e.out_at) : e ? dayOf(e.in_at) : editing.day);
  const [outTime, setOutTime] = React.useState(e?.out_at ? timeOf(e.out_at) : e ? "" : "15:30");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const options = e?.kind === "job" && !jobs.some((j) => j.id === e.job_id) ? [{ id: e.job_id!, name: e.job_name || "Job", address: "" }, ...jobs] : jobs;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      onDone();
    } catch (err) {
      setBusy(false);
      setError(timeError(err));
    }
  };
  // Times left alone keep their seconds.
  const moment = (day: string, time: string, was?: string | null) => (was && dayOf(was) === day && timeOf(was) === time ? was : new Date(momentOf(day, time)).toISOString());
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    const [kind, ...id] = place.split(":");
    void run(() => saveTime({ id: e?.id ?? null, userId: editing.userId, kind: kind as TimeKind, jobId: kind === "job" ? id.join(":") : null, task: kind === "job" ? task || null : null, in: moment(inDay, inTime, e?.in_at), out: outTime ? moment(outDay, outTime, e?.out_at) : null, reason }));
  };
  return (
    <Panel label={e ? "Fix time" : "Add time"} onClose={() => !busy && onClose()}>
      <form onSubmit={save} className="grid min-h-0 gap-3 overflow-y-auto overscroll-contain">
        <div className="text-lg font-black">{e ? "Fix time" : "Add time"} for {editing.name}</div>
        <label className="grid gap-1 text-[13px] font-extrabold">Working on
          <select required value={place} onChange={(ev) => setPlace(ev.target.value)} className={FIELD + " bg-[rgb(28,38,32)]"}>
            <option value="" disabled>Pick one</option>
            {workFor(isOffice).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            {options.map((j) => <option key={j.id} value={`job:${j.id}`}>{j.name}</option>)}
          </select>
        </label>
        {place.startsWith("job:") && (tasks.length || task) ? (
          <label className="grid gap-1 text-[13px] font-extrabold">Part of the job
            <select value={task} onChange={(ev) => setTask(ev.target.value)} className={FIELD + " bg-[rgb(28,38,32)]"}>
              <option value="">Just the job</option>
              {[...new Set([...tasks, ...(e?.task ? [e.task] : [])])].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        ) : null}
        {([["In", inDay, setInDay, inTime, setInTime, true], ["Out", outDay, setOutDay, outTime, setOutTime, !e || Boolean(e.out_at)]] as const).map(([label, day, setDay, time, setTime, needed]) => (
          <div key={label} className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">{label} day<input required type="date" value={day} onChange={(ev) => setDay(ev.target.value)} className={FIELD} style={PICKER} /></label>
            <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">{label} time<input required={needed} type="time" value={time} onChange={(ev) => setTime(ev.target.value)} className={FIELD} style={PICKER} /></label>
          </div>
        ))}
        {e && !e.out_at ? <div className="text-[12px] text-[rgba(255,255,255,.85)]">Leave the out time blank to keep him on the clock.</div> : null}
        <label className="grid gap-1 text-[13px] font-extrabold">Why<Input required maxLength={300} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Forgot to clock out" /></label>
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !place || !reason.trim()}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
        {e && !asking ? <button type="button" disabled={busy} onClick={() => setAsking(true)} className="min-h-11 rounded-xl border border-[rgba(255,120,120,.6)] text-[15px] font-extrabold text-[rgb(255,170,170)]">Delete this punch</button> : null}
        {e && asking ? (
          <div ref={askRef} role="alertdialog" aria-label="Delete this punch?" className="rounded-xl border border-[rgba(255,120,120,.6)] bg-[rgb(82,34,30)] p-3">
            <div className="text-[15px] font-extrabold">Delete this punch?</div>
            <div className="text-[13px]">{placeName(e)}, {dayName(dayOf(e.in_at))}, {shortTime(e.in_at)}{e.out_at ? ` – ${shortTime(e.out_at)}` : ""}. {e.out_at ? "It won't count toward pay or the job." : "It also takes them off the clock."}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={() => setAsking(false)}>No</SecondaryButton>
              <SecondaryButton type="button" className="min-h-11 !border-[rgb(255,140,140)]" disabled={busy} onClick={() => void run(() => deleteTime(e.id, reason.trim() || BAD_PUNCH).then(() => onDeleted(e)))}>{busy ? "Deleting…" : "Yes"}</SecondaryButton>
            </div>
          </div>
        ) : null}
      </form>
    </Panel>
  );
}

// In hundredths of an hour, the way payroll takes them.
function HoursTable({ lines, hasIds = false }: { lines: PayLine[]; hasIds?: boolean }) {
  const total = (key: "regular" | "overtime") => lines.reduce((n, l) => n + l[key], 0).toFixed(2);
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="text-[12px] text-[rgba(255,255,255,.8)]">
          <th scope="col" className="pb-1 text-left font-semibold">Name</th>
          {hasIds ? <th scope="col" className="px-2 pb-1 text-left font-semibold">ADP ID</th> : null}
          <th scope="col" className="px-2 pb-1 text-right font-semibold">Regular</th>
          <th scope="col" className="pb-1 text-right font-semibold">Overtime</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.id} className="border-t border-[rgba(255,255,255,.14)]">
            <th scope="row" className="break-words py-2 text-left font-extrabold">{l.name}</th>
            {hasIds ? <td className="px-2 py-2">{l.adpId}</td> : null}
            <td className="px-2 py-2 text-right">{l.regular.toFixed(2)}</td>
            <td className="py-2 text-right">{l.overtime ? l.overtime.toFixed(2) : "–"}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-[rgba(255,255,255,.35)] font-extrabold">
          <th scope="row" colSpan={hasIds ? 2 : 1} className="pt-2 text-left">Total</th>
          <td className="px-2 pt-2 text-right">{total("regular")}</td>
          <td className="pt-2 text-right">{total("overtime")}</td>
        </tr>
      </tfoot>
    </table>
  );
}

// Checked over on screen first: this is what people get paid from.
function AdpPanel({ lines, first, last, adp, shifts, made, onClose, onMade }: { lines: PayLine[]; first: string; last: string; adp: AdpSettings; shifts: number; made: TimeExport | null; onClose: () => void; onMade: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await recordExport(first, last, shifts);
      const { name, text } = adpFile(lines, first, last, adp);
      const file = new File([text], name, { type: "text/csv" });
      if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      }
      setSaved(true);
      onMade();
    } catch (e: any) {
      // Closed the share sheet without picking anywhere.
      if (e?.name !== "AbortError") setError(timeError(e));
      else onMade();
    }
    setBusy(false);
  };
  return (
    <Panel label="ADP file" onClose={() => !busy && onClose()}>
      <div className="text-lg font-black">ADP file, {dayName(first)} – {dayName(last)}</div>
      <div className="mt-3 min-h-0 overflow-y-auto overscroll-contain">
        <HoursTable lines={lines} hasIds />
      </div>
      <div className="mt-3 text-[13px]">
        {saved ? "Saved. In RUN, start the payroll for these dates and import the file. Check the hours there before you submit." : made ? "You already made a file for this week. If you imported it, delete that one in RUN first so no one is paid twice." : "Compare these with what you expect before you save it."}
      </div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryButton className="min-h-11" disabled={busy} onClick={onClose}>{saved ? "Close" : "Cancel"}</SecondaryButton>
        <PrimaryButton className="min-h-11" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : saved ? "Save again" : "Save file"}</PrimaryButton>
      </div>
    </Panel>
  );
}

// The parts of a job to pick from when clocking in.
function TaskList({ tasks, onClose, onSaved }: { tasks: string[]; onClose: () => void; onSaved: () => void }) {
  const [list, setList] = React.useState(tasks);
  const [adding, setAdding] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const next = [...list, ...(adding.trim() ? [adding.trim()] : [])];
  const swap = (i: number) => setList((prev) => prev.map((t, n) => (n === i - 1 ? prev[i] : n === i ? prev[i - 1] : t)));
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await saveWorkTasks(next);
      onSaved();
      onClose();
    } catch (e) {
      setBusy(false);
      setError(timeError(e));
    }
  };
  return (
    <Panel label="Job tasks" onClose={() => !busy && onClose()}>
      <div className="text-lg font-black">Job tasks</div>
      <div className="text-[13px]">What people pick from when they clock in to a job. Changing this doesn&apos;t change hours already on a job.</div>
      <div className="mt-3 grid min-h-0 content-start gap-2 overflow-y-auto overscroll-contain">
        {list.map((t, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_44px_44px] gap-2">
            <Input aria-label={`Task ${i + 1}`} maxLength={40} value={t} onChange={(e) => setList((prev) => prev.map((x, n) => (n === i ? e.target.value : x)))} />
            <SecondaryButton aria-label={`Move ${t} up`} className="min-h-11 !px-0" disabled={!i} onClick={() => swap(i)}>↑</SecondaryButton>
            <SecondaryButton aria-label={`Remove ${t}`} className="min-h-11 !px-0" onClick={() => setList((prev) => prev.filter((_, n) => n !== i))}>✕</SecondaryButton>
          </div>
        ))}
        <form
          className="grid grid-cols-[minmax(0,1fr)_96px] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setList(next);
            setAdding("");
          }}
        >
          <Input aria-label="New task" maxLength={40} placeholder="Add a task" value={adding} onChange={(e) => setAdding(e.target.value)} />
          <SecondaryButton type="submit" className="min-h-11" disabled={!adding.trim()}>Add</SecondaryButton>
        </form>
      </div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryButton className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton className="min-h-11" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</PrimaryButton>
      </div>
    </Panel>
  );
}

function AdpRow({ adp, onSaved }: { adp: AdpSettings; onSaved: () => void }) {
  const [values, setValues] = React.useState(adp);
  const [state, setState] = React.useState("");
  const field = (key: keyof AdpSettings, label: string) => (
    <label className="grid min-w-0 gap-1 text-[12px]">{label}<Input required pattern="[A-Za-z0-9_\-]+" title="Letters and numbers only" autoCapitalize="characters" autoComplete="off" value={values[key]} onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value.trim() }))} /></label>
  );
  return (
    <form
      className="grid gap-2 border-t border-[rgba(255,255,255,.2)] pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setState("Saving…");
        saveAdp(values).then(() => { setState("Saved"); onSaved(); }, (err) => setState(timeError(err)));
      }}
    >
      <div className="font-extrabold">ADP RUN</div>
      <div className="grid grid-cols-3 gap-2">{field("company_code", "Company code")}{field("regular_code", "Regular code")}{field("overtime_code", "Overtime code")}</div>
      <PrimaryButton type="submit" className="min-h-10">Save</PrimaryButton>
      {state ? <div role="status" className="text-[12px]">{state}</div> : null}
    </form>
  );
}

function PayRow({ person, pay, onSaved }: { person: StaffRow; pay?: Pay; onSaved: () => void }) {
  const [file, setFile] = React.useState(pay?.adp_file_number ?? "");
  // The owners are paid by the week, the crew by the hour.
  const isOwner = person.role === "office";
  const saved = isOwner ? pay?.weekly_salary : pay?.hourly_cost;
  const [cost, setCost] = React.useState(saved == null ? "" : String(saved));
  const [state, setState] = React.useState("");
  const amount = cost.trim() ? Number(cost) : null;
  const isValid = amount === null || (Number.isFinite(amount) && amount >= 0);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("Saving…");
    try {
      await (isOwner ? saveSalary(person.user_id, amount) : savePay(person.user_id, file, amount));
      setState("Saved");
      onSaved();
    } catch (err) {
      setState(timeError(err));
    }
  };
  return (
    <form onSubmit={(e) => void save(e)} className="grid gap-2 border-t border-[rgba(255,255,255,.2)] pt-3">
      <div className="font-extrabold">{person.name}</div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        {person.role === "crew" && pay?.in_payroll !== false ? <label className="grid min-w-0 gap-1 text-[12px]">ADP employee ID<Input value={file} onChange={(e) => setFile(e.target.value)} autoComplete="off" /></label> : <div className="self-center text-[12px]">Not in the ADP file</div>}
        <label className="grid min-w-0 gap-1 text-[12px]">{isOwner ? "Weekly salary" : "Hourly wage"}<Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="$" autoComplete="off" /></label>
        <PrimaryButton type="submit" className="min-h-10" disabled={!isValid}>Save</PrimaryButton>
      </div>
      {state ? <div role="status" className="text-[12px]">{state}</div> : null}
    </form>
  );
}

// This week as the phone last saw it. No wages: those stay in the database.
type Last = { first: string; entries: TimeEntry[]; open: TimeEntry[]; edits: TimeEdit[]; staff: StaffRow[]; settings: TimeSettings; jobs: JobOption[]; hasAdp: boolean };
const LAST_KEY = "vf_last_crew_time_v1";
const isThisWeek = (l: Last | undefined): l is Last => Boolean(l && l.first === weekOf(dayOf(Date.now()), l.settings.week_start));

export default function CrewTime({ onPicking, installs, today, timeOff, setupOpen, onSetup, tasksOpen, onTasks, onMenu }: { onPicking?: () => Promise<void>; installs: Install[]; today: Date; timeOff: TimeOff[]; setupOpen: boolean; onSetup: (isOpen: boolean) => void; tasksOpen: boolean; onTasks: (isOpen: boolean) => void; onMenu: (menu: OpenMenu) => void }) {
  const [picked, setPicked] = React.useState("");
  const [openPicked, setOpenPicked] = React.useState("");
  const [openHeading, setOpenHeading] = React.useState<-1 | 0 | 1>(0);
  // Which way the employees are sliding, so the name changes as the finger lifts.
  const [heading, setHeading] = React.useState<-1 | 0 | 1>(0);
  // Stays open from one person to the next, to compare the same day.
  const [openDay, setOpenDay] = React.useState("");
  // Whose shifts are listed, to pick one to edit.
  const [choosing, setChoosing] = React.useState("");
  const [settings, setSettings] = React.useState<TimeSettings>(DEFAULT_SETTINGS);
  const [back, setBack] = React.useState(0);
  const [now, setNow] = React.useState(0);
  const [entries, setEntries] = React.useState<TimeEntry[] | "off" | null>(null);
  const [open, setOpen] = React.useState<TimeEntry[]>([]);
  const [edits, setEdits] = React.useState<TimeEdit[]>([]);
  const [staff, setStaff] = React.useState<StaffRow[]>([]);
  const [pay, setPay] = React.useState<Pay[] | null>(null);
  const [jobs, setJobs] = React.useState<JobOption[]>([]);
  const [far, setFar] = React.useState<Record<string, string>>({});
  const [failed, setFailed] = React.useState(false);
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [adp, setAdp] = React.useState<{ adp: AdpSettings; made: TimeExport | null } | "off" | null>(null);
  const [adpOpen, setAdpOpen] = React.useState(false);
  // Whether what's shown came from the database, not from what this phone remembered.
  const [isCurrent, setIsCurrent] = React.useState(false);
  const meId = readSavedMe()?.id ?? "";

  const showLast = React.useCallback((last: Last | undefined) => {
    if (!isThisWeek(last)) return;
    setNow(Date.now());
    setSettings(last.settings);
    setEntries(last.entries);
    setOpen(last.open);
    setEdits(last.edits);
    setStaff(last.staff);
    setJobs(last.jobs);
    setAdp((prev) => prev ?? (last.hasAdp ? { adp: DEFAULT_ADP, made: null } : null));
  }, []);
  React.useLayoutEffect(() => showLast(recall<Last>(LAST_KEY)), [showLast]);

  const load = React.useCallback(async () => {
    const rules = await fetchTimeSettings();
    const first = shiftDay(weekOf(dayOf(Date.now()), rules.week_start), -7 * back);
    try {
      // A day either side, since the days are Ohio's and the filter is UTC.
      const [list, opened, people, paid, options, payroll] = await Promise.all([fetchTime(shiftDay(first, -1), shiftDay(first, 9)), fetchOpenEntries(TIME_COLUMNS), fetchStaff(), fetchPay(), fetchJobOptions(), fetchAdp(first)]);
      setNow(Date.now());
      setSettings(rules);
      setFailed(!list);
      if (!list) return;
      setEntries(list);
      setOpen(opened);
      setStaff(people);
      setPay(paid);
      setJobs(options);
      if (payroll) setAdp(payroll);
      setIsCurrent(true);
      if (list === "off") return;
      const fixes = await fetchEdits(list.map((e) => e.id));
      setEdits(fixes);
      if (!back) saveLast(LAST_KEY, { first, entries: list, open: opened, edits: fixes, staff: people, settings: rules, jobs: options, hasAdp: Boolean(payroll && payroll !== "off") } satisfies Last);
    } catch {
      setFailed(true);
    }
  }, [back]);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(() => {
      setIsCurrent(false);
      if (!back) showLast(readLast<Last>(LAST_KEY));
      again();
    }, 0);
    const poll = window.setInterval(again, 30_000);
    document.addEventListener("visibilitychange", again);
    // Your own clock, just now.
    window.addEventListener(CLOCK_CHANGED, again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener(CLOCK_CHANGED, again);
    };
  }, [back, load, showLast]);

  const firstDay = shiftDay(weekOf(dayOf(now || 0), settings.week_start), -7 * back);
  const days = [...Array(7).keys()].map((i) => shiftDay(firstDay, i));
  const all = React.useMemo(() => (Array.isArray(entries) ? entries : []), [entries]);

  // Only a flag. A phone's location can be off, so it never blocks anyone.
  React.useEffect(() => {
    let stopped = false;
    void (async () => {
      for (const e of [...all, ...open]) {
        const address = jobs.find((j) => j.id === e.job_id)?.address;
        if (e.kind !== "job" || !address || (e.in_lat == null && e.out_lat == null)) continue;
        const spot = await jobSpot(address);
        if (stopped) return;
        if (!spot) continue;
        const notes = ([["In", e.in_lat, e.in_lng, e.in_accuracy], ["Out", e.out_lat, e.out_lng, e.out_accuracy]] as const).flatMap(([label, lat, lng, accuracy]) => {
          if (lat == null || lng == null) return [];
          const miles = milesBetween(spot, { lat, lng }) - (accuracy ?? 0) / 1609;
          return miles > FAR_MILES ? [`${label} ${miles.toFixed(1)} mi from the job`] : [];
        });
        setFar((prev) => (prev[e.id] === notes.join(" · ") ? prev : { ...prev, [e.id]: notes.join(" · ") }));
      }
    })();
    return () => {
      stopped = true;
    };
  }, [all, jobs, open]);

  const crew = staff.filter((s) => s.role === "crew");
  // The office's own time only goes toward what a job cost.
  const isOffice = (id: string) => staff.some((s) => s.user_id === id && s.role === "office");
  const isTester = (id: string) => pay?.find((x) => x.user_id === id)?.in_payroll === false;
  const paid = crew.filter((s) => !isTester(s.user_id));
  const crewTime = all.filter((e) => crew.some((s) => s.user_id === e.user_id));
  const paidTime = crewTime.filter((e) => !isTester(e.user_id));
  const unpaid = new Set([...unpaidTime(crewTime, settings.drive_paid), ...all.filter((e) => e.kind === "lunch").map((e) => e.id)]);
  const adpSettings = adp && adp !== "off" ? adp.adp : DEFAULT_ADP;
  const made = adp && adp !== "off" ? adp.made : null;
  const weekEntries = entriesIn(paidTime, days[0], days[6]);
  const lines = payLines(paidTime, paid.map((s) => ({ id: s.user_id, name: s.name, adpId: pay?.find((x) => x.user_id === s.user_id)?.adp_file_number ?? "" })), days[0], settings);
  const problems = exportProblems({ entries: weekEntries, lines, last: days[6], today: dayOf(now || 0), settings, adp: adpSettings });
  const hasTime = (id: string) => all.some((e) => e.user_id === id);
  const people = [
    ...crew.filter((s) => s.active || hasTime(s.user_id)),
    // Then the owners, and anyone else in the office who clocks in.
    ...staff.filter((s) => s.role === "office" && ((s.active && (OWNERS.includes(s.email) || s.user_id === meId)) || hasTime(s.user_id))),
    ...[...new Map(all.filter((e) => !staff.some((s) => s.user_id === e.user_id)).map((e) => [e.user_id, e])).values()].map((e): StaffRow => ({ user_id: e.user_id, name: e.name, email: "", role: "crew", active: false }))
  ];
  const approve = async (list: TimeEntry[], yes: boolean, name: string) => {
    setBusy(list[0]?.user_id ?? "");
    setMessage("");
    try {
      const n = await approveTime(list, yes);
      if (n < list.length) setMessage(`Some of ${name}'s time changed just now, so it wasn't ${yes ? "approved" : "changed"}. Look it over and try again.`);
    } catch (err) {
      setMessage(timeError(err));
    }
    await load();
    setBusy("");
  };
  const flags = (e: TimeEntry) =>
    [
      !e.out_at && now - Date.parse(e.in_at) > LONG_MS ? "May have forgotten to clock out" : "",
      e.kind === "lunch" ? "Not paid" : unpaid.has(e.id) ? "Not paid: to the first stop or home" : "",
      far[e.id],
      e.in_late || e.out_late ? "Sent late, no signal" : "",
      e.kind === "job" && e.in_lat == null && !edits.some((x) => x.entry_id === e.id) ? "No location" : ""
    ].filter(Boolean);

  const openAt = Math.max(0, open.findIndex((e) => e.id === openPicked));
  const at = Math.max(0, people.findIndex((p) => p.user_id === picked));
  const tabsRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (row && tab) row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [at, heading]);

  // One person's week: a line for each day, which opens to what they worked on.
  const renderPerson = (p: StaffRow) => {
    const his = all.filter((e) => e.user_id === p.user_id);
    const shown = his.filter((e) => days.includes(dayOf(e.in_at)));
    const worked = byDay(his.filter((e) => !unpaid.has(e.id)), now);
    const isJobCost = isOffice(p.user_id) || isTester(p.user_id);
    const total = days.reduce((n, d) => n + (worked.get(d) ?? 0), 0);
    const salary = pay?.find((x) => x.user_id === p.user_id)?.weekly_salary;
    const over = isJobCost ? 0 : Math.max(0, total - settings.overtime_after * 3_600_000);
    const waiting = isJobCost ? [] : shown.filter((e) => e.out_at && !e.approved_at);
    const approved = shown.filter((e) => e.approved_at);
    const onNow = open.find((e) => e.user_id === p.user_id);
    const actions: MenuAction[] = [
      { label: "Add time", disabled: !p.active, onSelect: () => setEditing({ entry: null, userId: p.user_id, name: p.name, day: days.includes(dayOf(now)) ? dayOf(now) : days[0] }) },
      {
        label: "Edit time",
        note: shown.length ? "Pick a shift from this week" : "No time this week",
        disabled: !shown.length,
        onSelect: () => (shown.length === 1 ? setEditing({ entry: shown[0], userId: p.user_id, name: p.name, day: dayOf(shown[0].in_at) }) : setChoosing(p.user_id))
      },
      ...(waiting.length ? [{ label: "Approve week", disabled: Boolean(busy) || !isCurrent, onSelect: () => void approve(waiting, true, p.name) }] : []),
      ...(approved.length ? [{ label: "Take back approval", disabled: Boolean(busy) || !isCurrent, onSelect: () => void (window.confirm(`Take back approval of ${p.name}'s week?`) && approve(approved, false, p.name)) }] : []),
      { label: isOffice(p.user_id) ? "Weekly salary" : isJobCost ? "Hourly wage" : "Wage and ADP ID", divider: true, onSelect: () => onSetup(true) },
      ...(isOffice(p.user_id) || !isCurrent ? [] : [{
        label: isTester(p.user_id) ? "Put in payroll" : "Leave out of payroll",
        note: isTester(p.user_id) ? "" : "For a login that's only for testing",
        onSelect: () => {
          const isIn = isTester(p.user_id);
          if (!isIn && !window.confirm(`Leave ${p.name} out of payroll? Their hours won't be in the weekly totals or the ADP file.`)) return;
          void saveInPayroll(p.user_id, isIn).then(load, (e) => setMessage(timeError(e)));
        }
      }])
    ];
    return (
      <GlassCard className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="break-words text-lg font-black">{p.name}</div>
            {onNow ? <div className="break-words text-[13px] font-extrabold text-[rgb(150,240,190)]">On the clock: {placeName({ ...onNow, task: null })}{onNow.task ? `, working on ${onNow.task}` : ""}, since {dayOf(onNow.in_at) === dayOf(now) ? "" : `${dayName(dayOf(onNow.in_at))}, `}{clockTime(onNow.in_at)}</div> : null}
          </div>
          <div className="flex shrink-0 items-start gap-3">
            <div className="text-right">
              <div className="text-lg font-black tabular-nums">{duration(total)}</div>
              {over ? <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">{duration(over)} overtime</div> : null}
            </div>
            <DotsButton label={`Options for ${p.name}`} title={p.name} actions={actions} onOpen={onMenu} />
          </div>
        </div>
        <div className="mt-2">
          {days.map((d) => {
            // One that ran past midnight belongs to both days.
            const list = his.filter((e) => dayOf(e.in_at) <= d && dayOf(e.out_at ?? now) >= d);
            const isOpen = openDay === d;
            const last = list.at(-1);
            const isOff = timeOff.some((t) => t.name === p.name && isOffOn(t, d));
            const needsLook = list.some((e) => flags(e).some((f) => !f.startsWith("Not paid")));
            return (
              <div key={d} className="border-t border-[rgba(255,255,255,.2)]">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpenDay(isOpen ? "" : d)} className="flex min-h-12 w-full items-center gap-2 text-left text-sm">
                  <span className={"w-[88px] shrink-0 whitespace-nowrap font-extrabold" + (d === dayOf(now) ? " text-[rgb(150,240,190)]" : "")}>{dayName(d)}</span>
                  <span className="min-w-0 flex-1 whitespace-nowrap text-[13px]">
                    {last ? `${shortTime(list[0].in_at)} – ${last.out_at ? shortTime(last.out_at) : "now"}` : isOff ? <span className="font-extrabold text-[rgb(255,214,10)]">Off</span> : "–"}
                  </span>
                  {needsLook ? <span role="img" aria-label="Something to check" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[rgb(255,214,10)] text-[12px] font-black text-black">!</span> : null}
                  <span className="shrink-0 font-extrabold tabular-nums">{list.length ? duration(worked.get(d) ?? 0) : ""}</span>
                  <span aria-hidden="true" className={"shrink-0 text-xs" + (isOpen ? " rotate-180" : "")}>▾</span>
                </button>
                {isOpen ? (
                  <div className="mb-3 grid gap-2">
                    {list.map((e) => (
                      <button key={e.id} type="button" onClick={() => setEditing({ entry: e, userId: e.user_id, name: p.name, day: dayOf(e.in_at) })} className="flex min-h-12 w-full items-start justify-between gap-3 rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.2)] px-3 py-2 text-left text-sm">
                        <span className="min-w-0">
                          <span className="block break-words font-extrabold">{placeName(e)}</span>
                          <span className="block text-[13px]">{clockTime(e.in_at)} – {e.out_at ? clockTime(e.out_at) : "now"}</span>
                          {flags(e).length ? <span className="block text-[12px] font-extrabold text-[rgb(255,214,10)]">{flags(e).join(" · ")}</span> : null}
                          {edits.filter((x) => x.entry_id === e.id).map((x) => <span key={x.id} className="block text-[12px] text-[rgba(255,255,255,.85)]">{x.edited_by_name} fixed it: {x.reason}</span>)}
                        </span>
                        <span className="shrink-0 text-right tabular-nums">{duration(msOf(e, now))}{e.approved_at ? <span className="block text-[12px] text-[rgb(150,240,190)]">✓ Approved</span> : null}<span className="block text-[12px] font-extrabold underline underline-offset-2">Fix</span></span>
                      </button>
                    ))}
                    <button type="button" disabled={!p.active || d > dayOf(now)} onClick={() => setEditing({ entry: null, userId: p.user_id, name: p.name, day: d })} className="min-h-11 justify-self-start text-[13px] font-extrabold underline underline-offset-2 disabled:opacity-50">Add time</button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {salary && total ? <div className="border-t border-[rgba(255,255,255,.2)] py-2 text-[13px]"><b>{money(salary / (total / 3_600_000))} an hour</b>, from {money(salary)} over {duration(total)} clocked{back ? "" : " so far"}. That&apos;s what each job is charged for {p.name}&apos;s time.</div> : null}
        {isJobCost ? <div className="border-t border-[rgba(255,255,255,.2)] pt-2 text-[12px]">{isTester(p.user_id) ? "Not in payroll. Never in the weekly totals or the ADP file." : "For job costs only. Never in the ADP file."}</div> : null}
        {waiting.length ? (
          <PrimaryButton className="mt-2 min-h-11 w-full" disabled={Boolean(busy) || !isCurrent} onClick={() => void approve(waiting, true, p.name)}>{busy === p.user_id ? "Saving…" : `Approve ${duration(waiting.reduce((n, e) => n + (unpaid.has(e.id) ? 0 : msOf(e, now)), 0))}`}</PrimaryButton>
        ) : approved.length ? (
          <SecondaryButton className="mt-2 min-h-11 w-full" disabled={Boolean(busy) || !isCurrent} onClick={() => window.confirm(`Take back approval of ${p.name}'s week?`) && void approve(approved, false, p.name)}>✓ Approved</SecondaryButton>
        ) : null}
      </GlassCard>
    );
  };

  return (
    <>
      <PullToRefresh onRefresh={load} />
      {entries === "off" ? <GlassCard className="p-4 text-sm">The time clock isn&apos;t set up in Supabase yet.</GlassCard> : null}
      {entries === null && !failed ? <div className="text-sm">Loading…</div> : null}
      {failed ? <div role="alert" className="text-sm font-extrabold">Couldn&apos;t load the hours. Check your signal and try again.</div> : null}
      {message ? <div role="alert" className="text-sm font-extrabold">{message}</div> : null}

      {Array.isArray(entries) ? (
        <>
          {meId && adp && adp !== "off" ? <TimeClock me={{ id: meId }} installs={installs} today={today} onPicking={onPicking} isOffice /> : null}
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[15px] font-black">
                <span className={"grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[13px] font-black leading-none " + (open.length ? "bg-[rgb(31,150,90)]" : "bg-[rgba(0,0,0,.3)]")}>{open.length}</span>
                on the clock
              </div>
              {open.length > 1 ? (
                <div className="flex gap-1.5" role="img" aria-label={`${openAt + 1} of ${open.length}`}>
                  {open.map((e, i) => <span key={e.id} className={"h-2 w-2 rounded-full " + (i === openAt + openHeading ? "bg-white" : "bg-[rgba(255,255,255,.4)]")} />)}
                </div>
              ) : null}
            </div>
            {open.length ? (
              <SwipeCards
                keys={open.map((e) => e.id)}
                at={openAt}
                onAt={(n) => setOpenPicked(open[n].id)}
                onHeading={setOpenHeading}
                render={(n) => {
                  const e = open[n];
                  return (
                    <GlassCard className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <div className="break-words text-base font-black">{e.name}</div>
                        <div className="break-words text-[15px] font-extrabold text-[rgb(150,240,190)]">{placeName({ ...e, task: null })}</div>
                        {e.kind === "job" ? <div className="break-words text-[15px] font-extrabold">{e.task ? `Working on: ${e.task}` : <span className="text-[13px] text-[rgb(255,214,10)]">Didn&apos;t pick what part</span>}</div> : null}
                        <div className="text-[13px]">Since {dayOf(e.in_at) === dayOf(now) ? "" : `${dayName(dayOf(e.in_at))}, `}{clockTime(e.in_at)}</div>
                        {flags(e).length ? <div className="text-[12px] font-extrabold text-[rgb(255,214,10)]">{flags(e).join(" · ")}</div> : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-lg font-black tabular-nums">{duration(msOf(e, now))}</div>
                        <button type="button" className="min-h-10 text-[13px] font-extrabold underline underline-offset-2" onClick={() => setEditing({ entry: e, userId: e.user_id, name: e.name, day: dayOf(now) })}>Fix</button>
                      </div>
                    </GlassCard>
                  );
                }}
              />
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2">
            <SecondaryButton aria-label="Week before" className="min-h-11" onClick={() => setBack((n) => n + 1)}>‹</SecondaryButton>
            <div className="text-base font-black">{back ? `${dayName(days[0])} – ${dayName(days[6])}` : "This week"}</div>
            <SecondaryButton aria-label="Week after" className="min-h-11" disabled={!back} onClick={() => setBack((n) => n - 1)}>›</SecondaryButton>
          </div>

          {people.length ? (
            <div>
              {people.length > 1 ? (
                <div ref={tabsRef} className="mb-2 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Employee">
                  {people.map((p, i) => (
                    <button
                      key={p.user_id}
                      type="button"
                      aria-pressed={i === at + heading}
                      onClick={() => {
                        setHeading(0);
                        setPicked(p.user_id);
                      }}
                      className={"inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-[14px] font-extrabold " + (i === at + heading ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}
                    >
                      {p.name}
                      {open.some((e) => e.user_id === p.user_id) ? <span role="img" aria-label="On the clock" className="h-2.5 w-2.5 rounded-full bg-[rgb(60,225,140)]" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
              <SwipeCards keys={people.map((p) => p.user_id)} at={at} onAt={(n) => setPicked(people[n].user_id)} onHeading={setHeading} render={(n) => renderPerson(people[n])} />
            </div>
          ) : null}
          {people.length ? null : <div className="text-sm">No one on your crew list yet.</div>}

          <GlassCard className="p-4">
            <div className="text-base font-black">Weekly totals</div>
            {lines.length ? <div className="mt-2"><HoursTable lines={lines} /></div> : <div className="mt-1 text-sm">No paid hours{back ? "" : " yet"}.</div>}
            {!isCurrent ? <div className="mt-3 text-[13px]">Checking for changes…</div> : problems.hours.length && lines.length ? (
              <div className="mt-3 text-[13px] font-extrabold text-[rgb(255,214,10)]">Don&apos;t pay from this yet. {problems.hours.join(" ")}</div>
            ) : lines.length ? (
              <div className="mt-3 text-[13px] font-extrabold text-[rgb(150,240,190)]">✓ Approved and ready to type into RUN.</div>
            ) : null}
            {/* Until ADP turns the import on, there's no code and nothing to make. */}
            {isCurrent && adpSettings.company_code && lines.length && !problems.hours.length ? (
              problems.file.length ? (
                <ul className="mt-3 grid list-disc gap-1 pl-5 text-[13px]">{problems.file.map((t) => <li key={t}>{t}</li>)}</ul>
              ) : (
                <PrimaryButton className="mt-3 min-h-11 w-full" onClick={() => setAdpOpen(true)}>Make ADP file</PrimaryButton>
              )
            ) : null}
            {made ? (
              <div className={"mt-2 text-[13px] " + (made.changed_at ? "font-extrabold text-[rgb(255,214,10)]" : "")}>
                {made.changed_at ? "Hours changed after the ADP file was made. Delete it in RUN and make a new one." : `ADP file made by ${made.exported_by_name}, ${dayName(dayOf(made.created_at))} at ${clockTime(made.created_at)}.`}
              </div>
            ) : null}
          </GlassCard>
        </>
      ) : null}

      {choosing ? (
        <Panel label="Pick a shift" onClose={() => setChoosing("")}>
          <div className="text-lg font-black">Which one, for {people.find((p) => p.user_id === choosing)?.name}?</div>
          <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
            {all.filter((e) => e.user_id === choosing && days.includes(dayOf(e.in_at))).map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => {
                  setChoosing("");
                  setEditing({ entry: e, userId: e.user_id, name: people.find((p) => p.user_id === choosing)?.name ?? e.name, day: dayOf(e.in_at) });
                }}
                className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(255,255,255,.08)] px-3 py-2 text-left text-sm"
              >
                <span className="min-w-0"><span className="block break-words font-extrabold">{placeName(e)}</span><span className="block text-[13px]">{dayName(dayOf(e.in_at))}, {shortTime(e.in_at)} – {e.out_at ? shortTime(e.out_at) : "now"}</span></span>
                <span className="shrink-0 font-extrabold tabular-nums">{duration(msOf(e, now))}</span>
              </button>
            ))}
          </div>
          <SecondaryButton className="mt-3 min-h-11" onClick={() => setChoosing("")}>Close</SecondaryButton>
        </Panel>
      ) : null}
      {tasksOpen && Array.isArray(entries) ? <TaskList tasks={settings.tasks} onClose={() => onTasks(false)} onSaved={() => void load()} /> : null}
      {setupOpen && Array.isArray(entries) ? (
        <Panel label="Payroll setup" onClose={() => onSetup(false)}>
          <div className="text-lg font-black">Payroll setup</div>
          {message ? <div role="alert" className="mt-1 text-sm font-extrabold text-[rgb(255,170,170)]">{message}</div> : null}
          <div className="mt-3 grid min-h-0 gap-3 overflow-y-auto overscroll-contain text-sm">
            <div className="grid grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-1 text-[12px]">You pay
                <select value={settings.pay_frequency} onChange={(e) => void saveTimeSettings({ ...settings, pay_frequency: e.target.value as TimeSettings["pay_frequency"] }).then(load, (err) => setMessage(timeError(err)))} className={FIELD + " bg-[rgb(28,38,32)]"}>
                  {Object.entries(FREQUENCIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-[12px]">Workweek starts
                <select value={settings.week_start} onChange={(e) => void saveTimeSettings({ ...settings, week_start: Number(e.target.value) }).then(load, (err) => setMessage(timeError(err)))} className={FIELD + " bg-[rgb(28,38,32)]"}>
                  {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
              </label>
            </div>
            <label className="grid min-w-0 gap-1 text-[12px]">Drive time
              <select value={settings.drive_paid} onChange={(e) => void saveTimeSettings({ ...settings, drive_paid: e.target.value as TimeSettings["drive_paid"] }).then(load, (err) => setMessage(timeError(err)))} className={FIELD + " bg-[rgb(28,38,32)]"}>
                <option value="between">Paid between stops only</option>
                <option value="all">All paid</option>
              </select>
            </label>
            <div className="text-[12px]">Overtime is anything over {settings.overtime_after} hours in a workweek. The hourly wage is for what each job costs you, with overtime at time and a half. It doesn&apos;t include payroll taxes or insurance, it doesn&apos;t change anyone&apos;s pay, and your crew never sees it. A weekly salary is split over every hour clocked that week, so each job carries its share.</div>
            {adp && adp !== "off" ? <AdpRow key={JSON.stringify(adp.adp)} adp={adp.adp} onSaved={() => void load()} /> : null}
            {pay ? staff.filter((s) => s.active).map((s) => <PayRow key={s.user_id} person={s} pay={pay.find((x) => x.user_id === s.user_id)} onSaved={() => void load()} />) : null}
          </div>
          <SecondaryButton className="mt-3 min-h-11" onClick={() => onSetup(false)}>Close</SecondaryButton>
        </Panel>
      ) : null}
      {adpOpen ? <AdpPanel lines={lines} first={days[0]} last={days[6]} adp={adpSettings} shifts={weekEntries.length} made={made} onClose={() => setAdpOpen(false)} onMade={() => void load()} /> : null}
      {editing ? (
        <EditForm
          key={editing.entry?.id ?? "new"}
          editing={editing}
          jobs={jobs}
          tasks={settings.tasks}
          isOffice={isOffice(editing.userId)}
          onClose={() => setEditing(null)}
          // Your own clock at the top shouldn't keep running.
          onDeleted={(e) => e.user_id === meId && !e.out_at && !waitingPunches(meId) && saveClock(meId, open.filter((x) => x.id !== e.id))}
          onDone={() => {
            setEditing(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}
