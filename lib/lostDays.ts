import { addDays, toKey } from "@/lib/schedule";

// A lost day is saved as a blocked day whose description says why, so jobs move around
// it on every phone, the crew's too.
export const LOST_REASONS = ["Rain", "Weather", "Oops", "Delivery", "Customer", "Other"] as const;
export type LostReason = (typeof LOST_REASONS)[number];
const PREFIX = "Lost day: ";

export const lostText = (reason: LostReason, note: string) => `${PREFIX}${reason}${note.trim() ? `, ${note.trim()}` : ""}`.slice(0, 120);
export function lostReason(description: string): { reason: LostReason; note: string } | null {
  if (!description.startsWith(PREFIX)) return null;
  const [first, ...rest] = description.slice(PREFIX.length).split(", ");
  const reason = LOST_REASONS.find((r) => r === first);
  return { reason: reason ?? "Other", note: rest.join(", ") };
}

type Block = { startIso: string; endIso: string; description: string };
export type LostDay = { day: string; reason: LostReason; note: string };
export type LostYear = { lost: LostDay[]; available: number; soFar: number; off: number };
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00`).getDay());

function daysOf(b: Block) {
  const out: string[] = [];
  for (let d = new Date(`${b.startIso}T12:00:00`), n = 0; toKey(d) <= b.endIso && n < 366; d = addDays(d, 1), n++) out.push(toKey(d));
  return out;
}

// available: Monday to Friday, less the days blocked off on purpose, like holidays. A
// weekend day counts only when it was picked to work, or got lost. soFar: up to today.
export function lostInYear(blocks: Block[], year: string, today: string, open: Set<string> = new Set()): LostYear {
  const lost = new Map<string, LostDay>();
  const off = new Set<string>();
  for (const b of blocks) {
    const why = lostReason(b.description);
    for (const day of daysOf(b)) {
      if (!day.startsWith(year)) continue;
      if (why) lost.set(day, { day, ...why });
      else if (!isWeekend(day) || open.has(day)) off.add(day);
    }
  }
  for (const day of lost.keys()) off.delete(day);
  let available = 0;
  let soFar = 0;
  for (let d = new Date(`${year}-01-01T12:00:00`); toKey(d).startsWith(year); d = addDays(d, 1)) {
    const day = toKey(d);
    if (off.has(day) || (isWeekend(day) && !lost.has(day) && !open.has(day))) continue;
    available++;
    if (day <= today) soFar++;
  }
  return { lost: [...lost.values()].sort((a, b) => b.day.localeCompare(a.day)), available, soFar, off: off.size };
}
