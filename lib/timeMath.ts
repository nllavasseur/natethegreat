// What time can go toward besides a job.
export const WORK = { shop: "Shop", drive: "Drive", break: "Break", lunch: "Lunch" } as const;
// Time away from a job, to come back from.
export const isPause = (kind: TimeKind) => kind === "break" || kind === "lunch";
// Only for the office, whose time isn't in payroll.
export const OFFICE_WORK = { landfill: "Landfill", estimate: "Estimate", delivery: "Delivery", maintenance: "Maintenance", office: "Office work", app: "App work" } as const;
export const workFor = (isOffice: boolean) => Object.entries({ ...WORK, ...(isOffice ? OFFICE_WORK : {}) }) as Array<[Exclude<TimeKind, "job">, string]>;
export type TimeKind = "job" | keyof typeof WORK | keyof typeof OFFICE_WORK;
export type TimeEntry = {
  id: string;
  user_id: string;
  name: string;
  kind: TimeKind;
  job_id: string | null;
  job_name: string | null;
  // Which part of the job.
  task?: string | null;
  in_at: string;
  out_at: string | null;
  in_lat: number | null;
  in_lng: number | null;
  in_accuracy: number | null;
  out_lat: number | null;
  out_lng: number | null;
  out_accuracy: number | null;
  in_late: boolean;
  out_late: boolean;
  approved_at: string | null;
  approved_by_name: string | null;
};
export type TimeSettings = { pay_frequency: "weekly" | "biweekly" | "semimonthly" | "monthly"; week_start: number; overtime_after: number; drive_paid: "all" | "between"; tasks: string[] };
export const DEFAULT_SETTINGS: TimeSettings = { pay_frequency: "weekly", week_start: 0, overtime_after: 40, drive_paid: "between",
  // Until the office changes them. The same as the database starts with.
  tasks: ["Tear out", "Layout", "Holes", "Posts", "Rails standard", "Rails picture framed", "Framing", "Pickets", "Trim", "Gates", "Clean up"]
};

// The company's days, whatever the phone is set to.
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
export const dayOf = (at: string | number | Date) => DAY.format(new Date(at));

export function shiftDay(day: string, days: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function weekOf(day: string, weekStart: number) {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return shiftDay(day, -((dow - weekStart + 7) % 7));
}

export const placeName = (e: { kind: TimeKind; job_name: string | null; task?: string | null }) => (e.kind === "job" ? `${e.job_name || "Job"}${e.task ? `: ${e.task}` : ""}` : { ...WORK, ...OFFICE_WORK }[e.kind]);
export const msOf = (e: { in_at: string; out_at: string | null }, now: number) => Math.max(0, (e.out_at ? Date.parse(e.out_at) : now) - Date.parse(e.in_at));
export function duration(ms: number) {
  const min = Math.floor(ms / 60_000);
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}
export const clockTime = (at: string | number) => new Date(at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
export const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });

const CLOCK = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
export function timeOf(at: string | number) {
  const p = Object.fromEntries(CLOCK.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}
// The moment a company day and time happened, through daylight saving.
export function momentOf(day: string, time: string) {
  const want = Date.parse(`${day}T${time}:00Z`);
  let at = want;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(CLOCK.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
    at += want - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  }
  return at;
}

// Lunch, and drives to the first stop of a day and home from the last one. A day that was
// only driving isn't a commute, so all of it counts. Breaks are paid.
export function unpaidTime(entries: TimeEntry[], rule: TimeSettings["drive_paid"]) {
  const unpaid = new Set(entries.filter((e) => e.kind === "lunch").map((e) => e.id));
  if (rule === "all") return unpaid;
  const days = new Map<string, TimeEntry[]>();
  for (const e of entries) {
    const key = `${e.user_id} ${dayOf(e.in_at)}`;
    days.set(key, [...(days.get(key) ?? []), e]);
  }
  for (const list of days.values()) {
    list.sort((a, b) => Date.parse(a.in_at) - Date.parse(b.in_at));
    const isStop = (e: TimeEntry) => e.kind !== "drive" && e.kind !== "lunch";
    const first = list.findIndex(isStop);
    if (first < 0) continue;
    const last = list.length - 1 - [...list].reverse().findIndex(isStop);
    list.forEach((e, i) => (i < first || i > last) && unpaid.add(e.id));
  }
  return unpaid;
}

// Hours by day, so a shift past midnight lands on both.
export function byDay(entries: Array<{ in_at: string; out_at: string | null }>, now: number) {
  const days = new Map<string, number>();
  for (const e of entries) {
    const end = e.out_at ? Date.parse(e.out_at) : now;
    for (let at = Date.parse(e.in_at); at < end; ) {
      const day = dayOf(at);
      const next = Math.min(end, momentOf(shiftDay(day, 1), "00:00"));
      days.set(day, (days.get(day) ?? 0) + next - at);
      at = next;
    }
  }
  return days;
}
