import { nextJobs, tasksFor, toTaskRow } from "@/lib/jobReminders";
import { addDays, buildSoldQueue, createWorkdays, toKey, type DraftEntry } from "@/lib/schedule";
import { dayOf } from "@/lib/timeMath";

export type AlertInputs = { jobs: Array<DraftEntry & { jobTasks?: any; row?: any }>; blocked: Array<{ startIso: string; endIso: string }>; open?: string[] };

// What's red or yellow on the office's To do list, worked out the same way.
export function dueTasks({ jobs, blocked, open }: AlertInputs, todayKey: string) {
  const days = new Set<string>();
  for (const b of blocked) for (let d = new Date(`${b.startIso}T12:00:00`), n = 0; toKey(d) <= b.endIso && n < 366; d = addDays(d, 1), n++) days.add(toKey(d));
  // The server's clock is on UTC, where an evening lock would land on the next day.
  const drafts = jobs.map((j) => (Number(j.queueLockedAt) > 0 ? { ...j, queueLockedAt: new Date(`${dayOf(Number(j.queueLockedAt))}T12:00:00`).getTime() } : j));
  const queue = buildSoldQueue({ drafts, workdays: createWorkdays(days, new Set(open)), today0: new Date(`${todayKey}T00:00:00`) });
  const byId = new Map(jobs.map((j) => [String(j.id), j]));
  const upcoming = queue.map((j) => ({ id: String(j.id), name: String(j.customerName || j.title || j.projectAddress || "Job"), startIso: String(j.installDate || "") }));
  return nextJobs(upcoming, todayKey).flatMap((job) => {
    const saved = byId.get(job.id);
    const open = tasksFor(toTaskRow(saved?.row, saved?.jobTasks), job.startIso, todayKey).filter((t) => !t.done && t.level !== "later");
    const labels = (isLate: boolean) => open.filter((t) => (t.level === "late") === isLate).map((t) => t.label);
    return open.length ? [{ job, now: labels(true), soon: labels(false) }] : [];
  });
}

const startDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export function taskMessage(list: ReturnType<typeof dueTasks>, todayKey: string) {
  const count = (key: "now" | "soon") => list.reduce((n, u) => n + u[key].length, 0);
  const lines = (key: "now" | "soon", label: string) => list.filter((u) => u[key].length).map((u) => `${label}: ${u.job.name} (${startDay(u.job.startIso)}): ${u[key].join(", ")}`);
  const [now, soon] = [count("now"), count("soon")];
  return {
    id: `tasks-${todayKey}`,
    title: [now ? `${now} urgent task${now === 1 ? "" : "s"}` : "", soon ? (now ? `${soon} coming up` : `${soon} task${soon === 1 ? "" : "s"} coming up`) : ""].filter(Boolean).join(", "),
    // Urgent first, since a phone only shows the first few lines.
    body: [...lines("now", "Now"), ...lines("soon", "Coming up")].join("\n").slice(0, 600),
    url: "/calendar?todo=1"
  };
}
