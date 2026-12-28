import { dayOf, msOf, unpaidDrives, weekOf, type TimeEntry, type TimeSettings } from "@/lib/timeMath";

const OVERTIME_PAY = 1.5;
export type JobHours = { user_id: string; name: string; hours: number; overtime: number; cost: number | null; on_now: boolean; tasks: Record<string, number> };

// What a job's hours cost in wages. entries: everything those people did in the same
// weeks, since a job done after someone's 40 hours is the one that costs overtime.
export function jobHours({ jobId, entries, wages, hourly, settings, now }: { jobId: string; entries: TimeEntry[]; wages: Map<string, number>; hourly: Set<string>; settings: TimeSettings; now: number }): JobHours[] {
  const unpaid = unpaidDrives(entries, settings.drive_paid);
  const soFar = new Map<string, number>();
  const rows = new Map<string, JobHours>();
  for (const e of [...entries].sort((a, b) => Date.parse(a.in_at) - Date.parse(b.in_at))) {
    if (unpaid.has(e.id)) continue;
    const week = `${e.user_id} ${weekOf(dayOf(e.in_at), settings.week_start)}`;
    const before = soFar.get(week) ?? 0;
    const hours = msOf(e, now) / 3_600_000;
    soFar.set(week, before + hours);
    if (e.job_id !== jobId) continue;
    const overtime = hourly.has(e.user_id) ? Math.min(hours, Math.max(0, before + hours - settings.overtime_after)) : 0;
    const wage = wages.get(e.user_id);
    const row = rows.get(e.user_id) ?? { user_id: e.user_id, name: e.name, hours: 0, overtime: 0, cost: wage == null ? null : 0, on_now: false, tasks: {} };
    row.hours += hours;
    row.overtime += overtime;
    if (wage != null) row.cost = (row.cost ?? 0) + (hours - overtime + overtime * OVERTIME_PAY) * wage;
    row.on_now ||= !e.out_at;
    row.tasks[e.task ?? ""] = (row.tasks[e.task ?? ""] ?? 0) + hours;
    rows.set(e.user_id, row);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
