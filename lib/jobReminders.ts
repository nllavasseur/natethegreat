import type { CustomJobTask, JobTaskHidden, JobTaskLabels } from "@/lib/jobTasksStore";

// What has to happen before each install, and how many days ahead of it: when it
// starts to show as due, and when it's late enough to turn red.
export const JOB_TASKS = [
  { key: "signedContract", label: "Signed contract", due: 21, late: 10 },
  { key: "collectDeposit", label: "Collect deposit", due: 14, late: 7 },
  { key: "orderMaterials", label: "Order materials", due: 14, late: 7 },
  { key: "call811", label: "Call MISS DIG (811)", due: 10, late: 5 },
  { key: "scheduleDelivery", label: "Schedule delivery", due: 7, late: 3 },
  { key: "notifyCustomer", label: "Notify customer", due: 3, late: 1 }
] as const;

export type JobTaskKey = (typeof JOB_TASKS)[number]["key"];
type DoneBy = { name: string; at: string };
export type JobTaskRow = {
  tasks: Partial<Record<JobTaskKey, boolean>> & { _by?: Partial<Record<string, DoneBy>> };
  labels: JobTaskLabels & Record<string, string | undefined>;
  hidden: JobTaskHidden & Record<string, boolean | undefined>;
  custom: CustomJobTask[];
};

// later: not time yet. late: it should already be done.
export type Level = "later" | "due" | "late";
export type JobTask = { key: string; label: string; done: boolean; custom: boolean; level: Level; by?: DoneBy };

export const daysBetween = (fromKey: string, toKey: string) =>
  Math.round((Date.parse(`${toKey}T12:00:00Z`) - Date.parse(`${fromKey}T12:00:00Z`)) / 86_400_000);

export function tasksFor(row: JobTaskRow | undefined, installIso: string, todayKey: string): JobTask[] {
  const away = daysBetween(todayKey, installIso);
  const level = (due: number, late: number): Level => (away <= late ? "late" : away <= due ? "due" : "later");
  return [
    ...JOB_TASKS.filter((t) => !row?.hidden[t.key]).map((t) => ({
      key: t.key as string,
      label: row?.labels[t.key] || t.label,
      done: Boolean(row?.tasks[t.key]),
      custom: false,
      level: level(t.due, t.late),
      by: row?.tasks._by?.[t.key]
    })),
    // Added by hand, so there's no usual lead time. Due the week of the job.
    ...(row?.custom ?? []).map((t) => ({ key: t.id, label: t.label, done: Boolean(t.done), custom: true, level: level(7, 1), by: row?.tasks._by?.[t.id] }))
  ];
}

// before: what the job itself had, from when tasks were kept there.
export const toTaskRow = (r: any, before?: any): JobTaskRow => ({
  tasks: r?.job_tasks ?? before ?? {},
  labels: r?.job_task_labels ?? {},
  hidden: r?.job_task_hidden ?? {},
  custom: Array.isArray(r?.job_custom_tasks) ? r.job_custom_tasks : []
});

// Only the next jobs to start are worth a reminder.
const REMIND_JOBS = 3;
export const nextJobs = <T extends { startIso: string }>(jobs: T[], todayKey: string) =>
  jobs
    .filter((job) => job.startIso >= todayKey)
    .sort((a, b) => a.startIso.localeCompare(b.startIso))
    .slice(0, REMIND_JOBS);

export function whenText(installIso: string, todayKey: string) {
  const away = daysBetween(todayKey, installIso);
  const date = new Date(`${installIso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  if (away < 0) return `Started ${date}`;
  return `Starts ${date} (${away === 0 ? "today" : away === 1 ? "tomorrow" : `in ${away} days`})`;
}
