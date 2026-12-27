import React from "react";
import { fetchJobTasks, upsertJobTasks } from "@/lib/jobTasksStore";
import { toTaskRow, type JobTaskRow } from "@/lib/jobReminders";
import { readLast, saveLast } from "@/lib/lastSeen";
import { readSavedMe } from "@/lib/staff";

const CHECK_MS = 20_000;
const LAST_KEY = "vf_last_job_tasks_v1";
const empty: JobTaskRow = { tasks: {}, labels: {}, hidden: {}, custom: [] };

// The checklist for each job on the calendar, shared by everyone in the office.
export function useJobTasks(jobs: Array<{ id: string; jobTasks?: any }>) {
  const [rows, setRows] = React.useState<Map<string, JobTaskRow>>(new Map());
  const [ready, setReady] = React.useState(false);
  // Whether that came from the database, not from what this phone remembered.
  const [isCurrent, setIsCurrent] = React.useState(false);
  const jobsRef = React.useRef(jobs);
  const savingRef = React.useRef(0);
  const ids = jobs.map((j) => String(j.id)).sort().join();
  React.useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  const load = React.useCallback(async () => {
    const list = jobsRef.current;
    if (!list.length || savingRef.current) return;
    const res = await fetchJobTasks({ draftIds: list.map((j) => String(j.id)) });
    if (!res.ok || savingRef.current) return;
    const byId = new Map(res.rows.map((r) => [r.draft_id, r]));
    const next = list.map((j): [string, JobTaskRow] => [String(j.id), toTaskRow(byId.get(String(j.id)), j.jobTasks)]);
    setRows(new Map(next));
    setReady(true);
    setIsCurrent(true);
    saveLast(LAST_KEY, next);
  }, []);

  React.useEffect(() => {
    if (!ids) return;
    const again = () => document.visibilityState === "visible" && void load();
    const first = window.setTimeout(() => {
      const last = new Map(readLast<Array<[string, JobTaskRow]>>(LAST_KEY));
      // A job it doesn't know would look like nothing's been done on it.
      if (ids.split(",").every((id) => last.has(id))) {
        setRows((prev) => (prev.size ? prev : last));
        setReady(true);
      }
      again();
    }, 0);
    const poll = window.setInterval(again, CHECK_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
    };
  }, [ids, load]);

  // Applied to the newest saved copy, not this phone's, so two people checking
  // things off the same job don't undo each other.
  const change = React.useCallback(
    async (jobId: string, edit: (row: JobTaskRow) => JobTaskRow) => {
      setRows((prev) => new Map(prev).set(jobId, edit(prev.get(jobId) ?? empty)));
      savingRef.current += 1;
      let ok = false;
      try {
        const res = await fetchJobTasks({ draftIds: [jobId] });
        if (res.ok) {
          const next = edit(toTaskRow(res.rows[0], jobsRef.current.find((j) => String(j.id) === jobId)?.jobTasks));
          const saved = await upsertJobTasks({
            draftId: jobId,
            jobTasks: next.tasks,
            jobTaskSnooze: res.rows[0]?.job_task_snooze,
            jobTaskLabels: next.labels,
            jobTaskHidden: next.hidden,
            jobCustomTasks: next.custom
          });
          ok = saved.ok;
        }
      } catch {
        // reported below
      }
      savingRef.current -= 1;
      await load();
      return ok;
    },
    [load]
  );

  const check = React.useCallback(
    (jobId: string, key: string, custom: boolean, done: boolean) => {
      const by = done ? { name: readSavedMe()?.name ?? "", at: new Date().toISOString() } : undefined;
      return change(jobId, (row) => ({
        ...row,
        tasks: { ...row.tasks, ...(custom ? {} : { [key]: done }), _by: { ...row.tasks._by, [key]: by } },
        custom: custom ? row.custom.map((t) => (t.id === key ? { ...t, done } : t)) : row.custom
      }));
    },
    [change]
  );
  const remove = React.useCallback(
    (jobId: string, key: string, custom: boolean) =>
      change(jobId, (row) => (custom ? { ...row, custom: row.custom.filter((t) => t.id !== key) } : { ...row, hidden: { ...row.hidden, [key]: true } })),
    [change]
  );
  const restore = React.useCallback((jobId: string) => change(jobId, (row) => ({ ...row, hidden: {} })), [change]);
  const add = React.useCallback(
    (jobId: string, label: string) => {
      const task = { id: crypto.randomUUID(), label, done: false, createdAt: Date.now() };
      return change(jobId, (row) => (row.custom.some((t) => t.id === task.id) ? row : { ...row, custom: [...row.custom, task] }));
    },
    [change]
  );
  return { rows, ready, isCurrent, check, remove, restore, add };
}
