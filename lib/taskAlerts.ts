import { nextJobs, tasksFor, toTaskRow, whenText } from "@/lib/jobReminders";
import { addDays, buildSoldQueue, createWorkdays, toKey, type DraftEntry } from "@/lib/schedule";
import { dayOf } from "@/lib/timeMath";

export type AlertInputs = { jobs: Array<DraftEntry & { jobTasks?: any; row?: any }>; blocked: Array<{ startIso: string; endIso: string }> };

// The tasks that are red on the office's To do list, worked out the same way.
export function urgentTasks({ jobs, blocked }: AlertInputs, todayKey: string) {
  const days = new Set<string>();
  for (const b of blocked) for (let d = new Date(`${b.startIso}T12:00:00`), n = 0; toKey(d) <= b.endIso && n < 366; d = addDays(d, 1), n++) days.add(toKey(d));
  // The server's clock is on UTC, where an evening lock would land on the next day.
  const drafts = jobs.map((j) => (Number(j.queueLockedAt) > 0 ? { ...j, queueLockedAt: new Date(`${dayOf(Number(j.queueLockedAt))}T12:00:00`).getTime() } : j));
  const queue = buildSoldQueue({ drafts, workdays: createWorkdays(days), today0: new Date(`${todayKey}T00:00:00`) });
  const byId = new Map(jobs.map((j) => [String(j.id), j]));
  const upcoming = queue.map((j) => ({ id: String(j.id), name: String(j.customerName || j.title || j.projectAddress || "Job"), startIso: String(j.installDate || "") }));
  return nextJobs(upcoming, todayKey).flatMap((job) => {
    const saved = byId.get(job.id);
    const late = tasksFor(toTaskRow(saved?.row, saved?.jobTasks), job.startIso, todayKey).filter((t) => !t.done && t.level === "late");
    return late.length ? [{ job, tasks: late.map((t) => t.label) }] : [];
  });
}

export function urgentMessage(list: ReturnType<typeof urgentTasks>, todayKey: string) {
  const count = list.reduce((n, u) => n + u.tasks.length, 0);
  return {
    id: `tasks-${todayKey}`,
    title: `${count} urgent task${count === 1 ? "" : "s"}`,
    body: list.map((u) => `${u.job.name}, ${whenText(u.job.startIso, todayKey).replace(/^S/, "s")}: ${u.tasks.join(", ")}`).join("\n").slice(0, 400),
    url: "/calendar"
  };
}
