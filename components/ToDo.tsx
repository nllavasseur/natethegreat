"use client";

import React from "react";
import { OfficeNote, Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { noteTime, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { tasksFor, whenText, type JobTask } from "@/lib/jobReminders";
import type { useJobTasks } from "@/lib/useJobTasks";

type Tasks = ReturnType<typeof useJobTasks>;
export type ToDoJob = { id: string; name: string; startIso: string; address: string; phone: string };

// What tapping a task's words does. The box beside it checks it off.
const ACTIONS: Partial<Record<string, { hint: string; needs?: "address" | "phone"; missing?: string }>> = {
  collectDeposit: { hint: "Text to set up a time to meet", needs: "phone", missing: "No phone number saved" },
  orderMaterials: { hint: "Open the contract" },
  call811: { hint: "Open the address in Google Maps", needs: "address", missing: "No address saved" },
  notifyCustomer: { hint: "Text the customer", needs: "phone", missing: "No phone number saved" }
};
export type ToDoAction = (job: ToDoJob, key: string) => void;

const COLOR = { late: "text-[rgb(255,140,140)]", due: "text-[rgb(255,214,10)]", later: "text-[var(--muted)]" };
// Only the next jobs to start are worth a reminder.
const REMIND_JOBS = 3;

function TaskLine({ task, job, onAct, onCheck, onRemove }: { task: JobTask; job: ToDoJob; onAct: ToDoAction; onCheck: () => void; onRemove?: () => void }) {
  const action = task.custom ? undefined : ACTIONS[task.key];
  const canAct = Boolean(action) && (!action!.needs || Boolean(job[action!.needs].trim()));
  return (
    <div className="flex items-center gap-1">
      <button type="button" role="checkbox" aria-checked={task.done} aria-label={`Done: ${task.label}`} data-no-swipe="true" onClick={onCheck} className="-ml-2 grid h-11 w-11 shrink-0 place-items-center">
        <span className={"grid h-6 w-6 shrink-0 place-items-center rounded border-2 text-base font-black leading-none " + (task.done ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{task.done ? "✓" : ""}</span>
      </button>
      {/* Without an action of its own, the words check it off too. */}
      <button type="button" data-no-swipe="true" disabled={Boolean(action) && !canAct} onClick={() => (action ? onAct(job, task.key) : onCheck())} className="min-h-11 min-w-0 flex-1 py-1 text-left">
        <span className="block min-w-0">
          <span className={"block break-words text-[15px] font-extrabold" + (task.done ? " text-[var(--muted)] line-through" : canAct ? " underline underline-offset-2" : "")}>{task.label}</span>
          {action && !task.done ? <span className="block text-[12px] text-[rgba(255,255,255,.8)]">{canAct ? action.hint : action.missing}</span> : null}
          {task.done ? (
            task.by?.name ? <span className="block text-[12px] text-[rgb(120,225,170)]">{task.by.name}, {noteTime(task.by.at)}</span> : null
          ) : task.level === "later" ? null : (
            <span className={"block text-[12px] font-extrabold " + COLOR[task.level]}>{task.level === "late" ? "Needs to be done now" : "Due"}</span>
          )}
        </span>
      </button>
      {onRemove ? (
        <button type="button" data-no-swipe="true" onClick={onRemove} className="min-h-11 shrink-0 px-2 text-[12px] font-extrabold text-[var(--muted)] underline underline-offset-2">{task.custom ? "Delete" : "Not needed"}</button>
      ) : null}
    </div>
  );
}

// Everything for one job, including what isn't due yet. quiet: no "due" labels,
// for jobs that aren't coming up next.
export function JobTasksPanel({ job, tasks, todayKey, quiet, onAct, onClose }: { job: ToDoJob; tasks: Tasks; todayKey: string; quiet: boolean; onAct: ToDoAction; onClose: () => void }) {
  const [label, setLabel] = React.useState("");
  const [error, setError] = React.useState("");
  const row = tasks.rows.get(job.id);
  const run = async (work: Promise<boolean>) => {
    setError("");
    if (!(await work)) setError("That didn't save. Check your signal and try again.");
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    void run(tasks.add(job.id, label.trim()));
    setLabel("");
  };
  return (
    <Panel label={`Tasks for ${job.name}`} onClose={onClose}>
      <div className="break-words text-lg font-black">{job.name}</div>
      <div className="text-[13px] text-[var(--muted)]">{whenText(job.startIso, todayKey)}</div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
        {tasksFor(row, job.startIso, todayKey).map((t) => (
          <TaskLine key={t.key} job={job} onAct={onAct} task={quiet ? { ...t, level: "later" } : t} onCheck={() => void run(tasks.check(job.id, t.key, t.custom, !t.done))} onRemove={t.done ? undefined : () => void run(tasks.remove(job.id, t.key, t.custom))} />
        ))}
        {Object.values(row?.hidden ?? {}).some(Boolean) ? (
          <button type="button" onClick={() => void run(tasks.restore(job.id))} className="min-h-11 text-[13px] font-extrabold underline underline-offset-2">Bring back the ones marked not needed</button>
        ) : null}
      </div>
      <form onSubmit={add} className="mt-2 flex gap-2">
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Add a task" aria-label="Add a task" className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-[16px] outline-none" />
        <PrimaryButton type="submit" className="min-h-11 shrink-0" disabled={!label.trim()}>Add</PrimaryButton>
      </form>
      <SecondaryButton className="mt-3 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}

// What's waiting on the office: notes no one has checked off, and the next jobs
// to start with whatever is due for each.
export function toDoSummary({ jobs, tasks, notes, todayKey }: { jobs: ToDoJob[]; tasks: Tasks; notes: CrewNote[]; todayKey: string }) {
  const upcoming = jobs
    .filter((job) => job.startIso >= todayKey)
    .sort((a, b) => a.startIso.localeCompare(b.startIso))
    .slice(0, REMIND_JOBS)
    .map((job) => {
      const all = tasksFor(tasks.rows.get(job.id), job.startIso, todayKey);
      return { job, due: all.filter((t) => !t.done && t.level !== "later"), left: all.filter((t) => !t.done).length };
    });
  const due = upcoming.flatMap((u) => u.due);
  return { upcoming: tasks.ready ? upcoming : [], count: (tasks.ready ? due.length : 0) + notes.length, late: tasks.ready ? due.filter((t) => t.level === "late").length : 0 };
}

export function ToDoPanel({ summary, tasks, notes, reads, people, todayKey, focusJobId, onAct, onOpenJob, onClose }: { summary: ReturnType<typeof toDoSummary>; tasks: Tasks; notes: CrewNote[]; reads: NoteRead[]; people: Person[]; todayKey: string; focusJobId?: string; onAct: ToDoAction; onOpenJob: (job: ToDoJob) => void; onClose: () => void }) {
  const [error, setError] = React.useState("");
  // Checked off here: they stay in view, so a wrong tap can be undone.
  const [checked, setChecked] = React.useState<Record<string, string[]>>({});
  // Coming back to a job partway down the list.
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const isLoaded = summary.upcoming.length > 0;
  React.useEffect(() => {
    if (isLoaded && focusJobId) listRef.current?.querySelector(`[data-to-do-job="${CSS.escape(focusJobId)}"]`)?.scrollIntoView({ block: "start" });
  }, [focusJobId, isLoaded]);
  const check = async (jobId: string, t: JobTask) => {
    setError("");
    setChecked((prev) => ({ ...prev, [jobId]: [...new Set([...(prev[jobId] ?? []), t.key])] }));
    if (!(await tasks.check(jobId, t.key, t.custom, !t.done))) setError("That didn't save. Check your signal and try again.");
  };
  return (
    <Panel label="To do" onClose={onClose}>
      <div className="text-lg font-black">To do</div>
      {error ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div ref={listRef} className="mt-2 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-y-auto overscroll-contain">
        {notes.length ? (
          <div className="rounded-2xl border border-[rgba(255,214,10,.4)] bg-[rgba(255,214,10,.08)] p-3">
            <div className="text-sm font-black text-[rgb(255,214,10)]">Notes</div>
            {notes.map((n) => (
              <div key={n.id} className="mt-3"><OfficeNote note={n} reads={reads} people={people} onError={setError} /></div>
            ))}
          </div>
        ) : null}
        {summary.upcoming.map(({ job, left }) => {
          const shown = tasksFor(tasks.rows.get(job.id), job.startIso, todayKey).filter((t) => (!t.done && t.level !== "later") || checked[job.id]?.includes(t.key));
          return (
            <div key={job.id} data-to-do-job={job.id} className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-words text-base font-black">{job.name}</div>
                  <div className="text-[13px] text-[rgba(255,255,255,.85)]">{whenText(job.startIso, todayKey)}</div>
                </div>
                <button type="button" onClick={() => onOpenJob(job)} className="min-h-11 shrink-0 px-1 text-[12px] font-extrabold underline underline-offset-2">All tasks</button>
              </div>
              {shown.map((t) => <TaskLine key={t.key} job={job} onAct={onAct} task={t} onCheck={() => void check(job.id, t)} />)}
              {shown.length ? null : <div className="mt-1 text-[13px] font-extrabold text-[rgb(120,225,170)]">{left ? "Nothing due yet" : "✓ All set"}</div>}
            </div>
          );
        })}
        {notes.length || summary.upcoming.length ? null : <div className="text-sm text-[var(--muted)]">{tasks.ready ? "Nothing to do right now." : "Loading…"}</div>}
      </div>
      <SecondaryButton className="mt-3 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
