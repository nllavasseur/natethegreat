import { isPastEstimateAppointment } from "@/lib/quotesRange";

// Works out which days each job is on. Install days aren't saved: they come from
// the queue, holds, locks and blocked days, so the office calendar and the crew
// calendar both use this to always agree.

export type DraftEntry = {
  id: string;
  createdAt?: number;
  updatedAt?: number;
  title?: string;
  customerName?: string;
  phoneNumber?: string;
  customerPhone?: string;
  phone?: string;
  projectAddress?: string;
  selectedStyle?: { name: string } | null;
  segments?: Array<{ length: number; removed?: boolean }>;
  contract?: unknown;
  status?: "estimate" | "pending" | "sold" | "complete" | "void";
  scheduledAt?: string;
  estimateAssignee?: "nate" | "cam";
  installDate?: string;
  startDate?: string;
  holdDate?: string;
  laborDays?: number;
  originalLaborDays?: number;
  allowSaturday?: boolean;
  allowSunday?: boolean;
  calendarHidden?: boolean;
  queueRank?: number;
  queueLocked?: boolean;
  queueLockedAt?: number;
};

export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number) {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

export function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function toKey(d: Date) {
  // Use local date parts (not UTC) so the calendar doesn't shift days in different timezones/DST.
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}

export function asBool(v: unknown) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true" || s === "1" || s === "yes" || s === "y" || s === "on") return true;
    if (s === "false" || s === "0" || s === "no" || s === "n" || s === "off" || s === "") return false;
    return true;
  }
  return false;
}

export function localNoonForIsoDate(isoDate: string) {
  const d = String(isoDate || "").slice(0, 10);
  return d ? new Date(d + "T12:00:00") : null;
}

export function computeSpanDays(laborDays: unknown) {
  const n = Number(laborDays);
  const roundedHalf = Number.isFinite(n) && n > 0 ? Math.ceil(n * 2) / 2 : 0.5;
  return Math.max(1, Math.ceil(roundedHalf));
}

// Set by hand, so the calendar doesn't lock it again by itself.
export const UNLOCKED_BY_HAND = -1;
export const isQueueLocked = (d: any) => d?.queueLocked !== false && (d?.queueLocked === true || Number(d?.queueLockedAt) > 0);

export type Workdays = ReturnType<typeof createWorkdays>;

// open: Saturdays and Sundays every job can use, as well as any of its own.
export function createWorkdays(blocked: Set<string>, open: Set<string> = new Set()) {
  const isNonWorkingDayForJob = (d: Date, allowSaturday: boolean, allowSunday: boolean) => {
    const d0 = startOfDay(d);
    if (blocked.has(toKey(d0))) return true;
    const day = d0.getDay();
    if (open.has(toKey(d0))) return false;
    if (day === 6) return !allowSaturday;
    if (day === 0) return !allowSunday;
    return false;
  };

  const nextWorkdayForJob = (d: Date, allowSaturday: boolean, allowSunday: boolean) => {
    let cur = startOfDay(d);
    while (isNonWorkingDayForJob(cur, allowSaturday, allowSunday)) cur = addDays(cur, 1);
    return cur;
  };

  const workdaySequenceForJob = (start: Date, count: number, allowSaturday: boolean, allowSunday: boolean) => {
    const days: Date[] = [];
    let cur = nextWorkdayForJob(start, allowSaturday, allowSunday);
    while (days.length < count) {
      if (!isNonWorkingDayForJob(cur, allowSaturday, allowSunday)) days.push(cur);
      cur = addDays(cur, 1);
    }
    return days;
  };

  return { blocked, isNonWorkingDayForJob, nextWorkdayForJob, workdaySequenceForJob };
}

// Sold jobs in queue order, each with the days it's on.
export function buildSoldQueue({ drafts, workdays, today0 }: { drafts: DraftEntry[]; workdays: Workdays; today0: Date }) {
  const { blocked, isNonWorkingDayForJob, nextWorkdayForJob, workdaySequenceForJob } = workdays;

  const lockAnchorIso = (d: DraftEntry) => {
    const t = Number((d as any).queueLockedAt);
    if (!Number.isFinite(t) || t <= 0) return "";
    try {
      return toKey(startOfDay(new Date(t)));
    } catch {
      return "";
    }
  };

  const legacyAnchorIso = (d: DraftEntry) => {
    const s = String((d as any).installDate || (d as any).startDate || "");
    return s ? s.slice(0, 10) : "";
  };

  const occupied = new Set<string>();
  const occupiedEndByDay = new Map<string, Date>();
  const occupyRange = (startIso: string, laborDays: unknown, status: DraftEntry["status"], allowSaturday: boolean, allowSunday: boolean) => {
    if (!startIso) return;
    if (status === "estimate" || status === "void" || status === "complete") return;
    const span = computeSpanDays(laborDays);
    const start = new Date(startIso + "T12:00:00");
    const seq = workdaySequenceForJob(start, span, allowSaturday, allowSunday);
    const end = seq[seq.length - 1];
    seq.forEach((d) => {
      const k = toKey(d);
      occupied.add(k);
      const prev = occupiedEndByDay.get(k);
      if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
    });
  };

  const reserveGapDays = (from: Date, toExclusive: Date) => {
    // Mark *all* days in the gap as occupied so other jobs cannot backfill.
    // This intentionally includes weekends to keep the calendar visually "empty".
    let cur = startOfDay(from);
    const end = startOfDay(toExclusive);
    for (let guard = 0; guard < 366; guard++) {
      if (cur.getTime() >= end.getTime()) break;
      const k = toKey(cur);
      occupied.add(k);
      occupiedEndByDay.set(k, cur);
      cur = addDays(cur, 1);
    }
  };

  // Blocked days consume capacity for non-estimate/non-void work.
  blocked.forEach((k) => {
    occupied.add(k);
    const dt = new Date(k + "T12:00:00");
    occupiedEndByDay.set(k, dt);
  });

  // Occupy fixed scheduled jobs (canonical jobs) so the queue never overlaps them.
  drafts
    .filter((d: any) => Boolean((d as any)?.canonicalJob) && !(d as any)?.calendarHidden)
    .forEach((d: any) => {
      const startIso = String((d as any).startDate || (d as any).installDate || "").slice(0, 10);
      if (!startIso) return;
      const allowSat = asBool((d as any).allowSaturday);
      const allowSun = asBool((d as any).allowSunday);
      const dh = Number((d as any).jobDurationHalfDays);
      const spanDays = Number.isFinite(dh) && dh > 0 ? Math.max(1, Math.ceil(dh / 2)) : computeSpanDays((d as any).laborDays);
      occupyRange(startIso, spanDays, (d as any).status as any, allowSat, allowSun);
    });

  const soldJobs = drafts
    .filter((d) => {
      if ((d as any).status !== "sold" || (d as any).calendarHidden) return false;
      // A canonicalJob only counts as fixed work when it actually has a date;
      // otherwise it must flow through the queue or it renders nowhere.
      if ((d as any).canonicalJob && String((d as any).startDate || (d as any).installDate || "").trim()) return false;
      return true;
    })
    .slice()
    .sort((a, b) =>
      Number((a as any).queueRank ?? Number.POSITIVE_INFINITY) -
        Number((b as any).queueRank ?? Number.POSITIVE_INFINITY) ||
      String((a as any).id ?? "").localeCompare(String((b as any).id ?? ""))
    );

  const scheduledStartById = new Map<string, string>();
  const effectiveSpanById = new Map<string, number>();

  const maxDate = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);

  const holdOf = (d: DraftEntry) => {
    const iso = String((d as any).holdDate || "");
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : "";
  };

  // A held job gets its days before the queue is laid out, so a job ahead of it
  // that grows goes around it instead of pushing it off its date. Work already
  // under way comes first.
  const heldDays = new Map<string, Date[]>();
  const daysFrom = (d: DraftEntry, iso: string) =>
    workdaySequenceForJob(new Date(iso + "T12:00:00"), computeSpanDays((d as any).laborDays), asBool((d as any).allowSaturday), asBool((d as any).allowSunday));
  // The day a job started, for ones under way. Its place in line doesn't matter after that:
  // otherwise it would start over each midnight, and land wherever its days next fit.
  // isSure: the calendar saved the day. If not, all there is to go by is a hold that's passed.
  const startOf = (d: DraftEntry): { iso: string; isSure: boolean } | null => {
    const today = toKey(today0);
    const raw = isQueueLocked(d) ? lockAnchorIso(d) || legacyAnchorIso(d) : "";
    // Marked as started on a day that was then lost or blocked: it didn't start after all.
    const lock = /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today && !blocked.has(raw) ? raw : "";
    const hold = holdOf(d);
    if (!hold) return lock ? { iso: lock, isSure: true } : null;
    // Held for later since it started, or for today: the hold decides.
    if (hold >= today) return null;
    const isSure = lock >= hold;
    const iso = isSure ? lock : hold;
    const days = daysFrom(d, iso);
    return toKey(days[days.length - 1]) >= today ? { iso, isSure } : null;
  };
  const startedById = new Map<string, string>();
  const underWay = new Set<string>();
  const underWayIds = new Set<string>();
  const starts = soldJobs.map((d) => ({ d, start: startOf(d) })).filter((x) => x.start);
  // Whoever started first keeps their days. A mark from an earlier day is trusted before a
  // hold that's passed: two can be held for one day, and only one of them started. One made
  // today comes last: if the job before it grew a day, that one's still going.
  const trust = (x: { iso: string; isSure: boolean }) => (!x.isSure ? 1 : x.iso < toKey(today0) ? 0 : 2);
  const taken = new Set<string>();
  starts.sort((a, b) => trust(a.start!) - trust(b.start!) || a.start!.iso.localeCompare(b.start!.iso)).forEach(({ d, start }) => {
    const days = daysFrom(d, start!.iso);
    if (taken.has(toKey(days[0])) || (!start!.isSure && days.some((day) => occupied.has(toKey(day)) || taken.has(toKey(day))))) return;
    days.forEach((day) => taken.add(toKey(day)));
    startedById.set(String((d as any).id), start!.iso);
    const end = days[days.length - 1];
    if (end.getTime() < today0.getTime()) return;
    underWayIds.add(String((d as any).id));
    days.forEach((day) => {
      underWay.add(toKey(day));
      // Taken before the line is laid out, so a job ahead of it can't land on these days.
      occupied.add(toKey(day));
      const prev = occupiedEndByDay.get(toKey(day));
      if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(toKey(day), end);
    });
  });
  soldJobs.forEach((d) => {
    const hold = holdOf(d);
    if (!hold || hold < toKey(today0)) return;
    const [sat, sun] = [asBool((d as any).allowSaturday), asBool((d as any).allowSunday)];
    let start = nextWorkdayForJob(new Date(hold + "T12:00:00"), sat, sun);
    for (let guard = 0; guard < 365; guard++) {
      const days = workdaySequenceForJob(start, computeSpanDays((d as any).laborDays), sat, sun);
      const taken = days.find((day) => occupied.has(toKey(day)) || underWay.has(toKey(day)));
      if (!taken) {
        heldDays.set(String((d as any).id), days);
        days.forEach((day) => {
          occupied.add(toKey(day));
          occupiedEndByDay.set(toKey(day), days[days.length - 1]);
        });
        return;
      }
      start = nextWorkdayForJob(addDays(taken, 1), sat, sun);
    }
  });

  let lastQueuedEnd: Date | null = null;
  soldJobs.forEach((d) => {
    const held = heldDays.get(String((d as any).id));
    if (held) {
      // The jobs behind it don't wait: they fill the open days ahead of it, and
      // one that doesn't fit goes after.
      scheduledStartById.set(String((d as any).id), toKey(held[0]));
      effectiveSpanById.set(String((d as any).id), held.length);
      return;
    }

    const span = computeSpanDays((d as any).laborDays);
    const allowSat = asBool((d as any).allowSaturday);
    const allowSun = asBool((d as any).allowSunday);

    // For SOLD jobs, queue is the control center. Only an explicit hold date
    // is allowed to constrain scheduling; prior estimate scheduling should not.
    const holdRequested = holdOf(d);

    const isLocked = isQueueLocked(d);
    const anchorIsoRaw = isLocked ? (lockAnchorIso(d) || legacyAnchorIso(d)) : "";
    const anchorIso = /^\d{4}-\d{2}-\d{2}$/.test(anchorIsoRaw) ? anchorIsoRaw : "";
    const started = startedById.get(String((d as any).id));
    const requested = holdRequested || (isLocked ? anchorIso : "");

    // If a sold job has started, keep it anchored (start + full span) unless the user explicitly
    // changes it by setting a hold date.
    if (started) {
      const seq = daysFrom(d, started);
      const end = seq[seq.length - 1];
      // If the full anchored job is already fully in the past, keep it rendered
      // on its real days but do not occupy future capacity or advance the queue.
      if (end.getTime() < today0.getTime()) {
        const iso = toKey(seq[0]);
        scheduledStartById.set(String((d as any).id), iso);
        effectiveSpanById.set(String((d as any).id), span);
        lastQueuedEnd = null;
        return;
      }

      const iso = toKey(seq[0]);
      scheduledStartById.set(String((d as any).id), iso);
      effectiveSpanById.set(String((d as any).id), span);
      seq.forEach((day) => {
        const k = toKey(day);
        occupied.add(k);
        const prev = occupiedEndByDay.get(k);
        if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
      });
      lastQueuedEnd = end;
      return;
    }

    const explicitMin = requested
      ? nextWorkdayForJob(new Date(requested + "T12:00:00"), allowSat, allowSun)
      : nextWorkdayForJob(today0, allowSat, allowSun);
    const seqMin = lastQueuedEnd
      ? nextWorkdayForJob(addDays(lastQueuedEnd, 1), allowSat, allowSun)
      : nextWorkdayForJob(today0, allowSat, allowSun);

    let candidate = maxDate(explicitMin, seqMin);

    // If a hold pushes this job later than the natural sequence start, reserve the gap.
    if (requested && explicitMin.getTime() > seqMin.getTime()) {
      reserveGapDays(seqMin, explicitMin);
    }
    for (let guard = 0; guard < 365; guard++) {
      if (isNonWorkingDayForJob(candidate, allowSat, allowSun)) {
        candidate = nextWorkdayForJob(addDays(candidate, 1), allowSat, allowSun);
        continue;
      }
      const seq = workdaySequenceForJob(candidate, span, allowSat, allowSun);
      const firstConflict = seq.find((day) => occupied.has(toKey(day)));
      if (!firstConflict) {
        const iso = toKey(seq[0]);
        scheduledStartById.set(String((d as any).id), iso);
        effectiveSpanById.set(String((d as any).id), span);
        const end = seq[seq.length - 1];
        seq.forEach((day) => {
          const k = toKey(day);
          occupied.add(k);
          const prev = occupiedEndByDay.get(k);
          if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
        });
        lastQueuedEnd = seq[span - 1];
        break;
      }
      const conflictEnd = occupiedEndByDay.get(toKey(firstConflict)) || firstConflict;
      candidate = nextWorkdayForJob(addDays(conflictEnd, 1), allowSat, allowSun);
    }

    if (!scheduledStartById.has(String((d as any).id))) {
      // Never silently drop a sold job: if no conflict-free slot was found
      // within the guard window, place it at the last candidate anyway so it
      // stays visible on the calendar (overlap beats missing).
      const seq = workdaySequenceForJob(candidate, span, allowSat, allowSun);
      const iso = toKey(seq[0]);
      scheduledStartById.set(String((d as any).id), iso);
      effectiveSpanById.set(String((d as any).id), span);
      const end = seq[seq.length - 1];
      seq.forEach((day) => {
        const k = toKey(day);
        occupied.add(k);
        const prev = occupiedEndByDay.get(k);
        if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
      });
      lastQueuedEnd = end;
    }
  });

  const sold = soldJobs
    .map((d) => {
      const iso = scheduledStartById.get(String((d as any).id)) || "";
      const install = iso ? new Date(iso + "T12:00:00") : null;
      const fallbackSpan = computeSpanDays((d as any).laborDays);
      const spanDays = Math.max(1, Number(effectiveSpanById.get(String((d as any).id)) || fallbackSpan) || fallbackSpan);
      const allowSat = asBool((d as any).allowSaturday);
      const allowSun = asBool((d as any).allowSunday);
      const end = install ? workdaySequenceForJob(install, spanDays, allowSat, allowSun)[spanDays - 1] : null;
      return {
        ...d,
        install,
        installDate: iso,
        end,
        spanDays
      };
    })
    .filter((j): j is DraftEntry & { install: Date; installDate: string; end: Date; spanDays: number } => {
      if (!(j as any).install || !(j as any).end) return false;
      return true;
    });

  // Use queue order as primary ordering for display.
  sold.sort((a, b) =>
    Number((a as any).queueRank ?? Number.POSITIVE_INFINITY) -
      Number((b as any).queueRank ?? Number.POSITIVE_INFINITY) ||
    a.install.getTime() - b.install.getTime()
  );

  // Final defensive pass: guarantee sold jobs never share a day.
  // Even if earlier logic drifts, we always push later jobs forward until there is no collision.
  const placedOccupied = new Set<string>();
  const placedEndByDay = new Map<string, Date>();

  // Seed with blocked days so sold jobs cannot overlap blocked capacity.
  blocked.forEach((k) => {
    placedOccupied.add(k);
    const dt = new Date(k + "T12:00:00");
    placedEndByDay.set(k, dt);
  });

  const resolveConflictStart = (start: Date, spanDays: number, allowSat: boolean, allowSun: boolean) => {
    let candidate = start;
    for (let guard = 0; guard < 366; guard++) {
      const seq = workdaySequenceForJob(candidate, Math.max(1, spanDays), allowSat, allowSun);
      const firstConflict = seq.find((day) => placedOccupied.has(toKey(day)));
      if (!firstConflict) return { start: seq[0], end: seq[seq.length - 1], seq };
      const conflictEnd = placedEndByDay.get(toKey(firstConflict)) || firstConflict;
      candidate = nextWorkdayForJob(addDays(conflictEnd, 1), allowSat, allowSun);
    }
    const fallbackSeq = workdaySequenceForJob(candidate, Math.max(1, spanDays), allowSat, allowSun);
    return { start: fallbackSeq[0], end: fallbackSeq[fallbackSeq.length - 1], seq: fallbackSeq };
  };

  const firstServed = (j: { id?: unknown }) => (underWayIds.has(String(j.id)) ? 0 : heldDays.has(String(j.id)) ? 1 : 2);
  [...sold].sort((a, b) => firstServed(a) - firstServed(b)).forEach((j) => {
    const allowSat = asBool((j as any).allowSaturday);
    const allowSun = asBool((j as any).allowSunday);
    const spanDays = Math.max(1, Number((j as any).spanDays) || 1);
    const proposed = (j as any).install instanceof Date ? ((j as any).install as Date) : new Date(String((j as any).installDate || "") + "T12:00:00");
    const start = Number.isFinite(proposed.getTime()) ? proposed : today0;
    const resolved = resolveConflictStart(start, spanDays, allowSat, allowSun);

    (j as any).install = resolved.start;
    (j as any).installDate = toKey(resolved.start);
    (j as any).end = resolved.end;

    resolved.seq.forEach((day) => {
      const k = toKey(day);
      placedOccupied.add(k);
      const prev = placedEndByDay.get(k);
      if (!prev || resolved.end.getTime() > prev.getTime()) placedEndByDay.set(k, resolved.end);
    });
  });

  return sold;
}

export type QueuedJob = ReturnType<typeof buildSoldQueue>[number];

// Everything on the calendar around one month.
export function buildMonthJobs({
  drafts,
  workdays,
  today0,
  soldQueue,
  monthStart,
  moveMonthsAway = 0
}: {
  drafts: DraftEntry[];
  workdays: Workdays;
  today0: Date;
  soldQueue: QueuedJob[];
  monthStart: Date;
  // How far the Move calendar has been swiped from this month.
  moveMonthsAway?: number;
}) {
  const { blocked, nextWorkdayForJob, workdaySequenceForJob } = workdays;

  const y = monthStart.getFullYear();
  const m = monthStart.getMonth();

  const scheduledAtLocalDayKey = (scheduledAt: string) => {
    const raw = String(scheduledAt || "").trim();
    if (!raw) return "";
    if (raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    try {
      const dt = new Date(raw);
      if (!Number.isFinite(dt.getTime())) return raw.slice(0, 10);
      return toKey(dt);
    } catch {
      return raw.slice(0, 10);
    }
  };

  const scheduledAtToLocalDate = (scheduledAt: string) => {
    const raw = String(scheduledAt || "").trim();
    if (!raw) return null;
    // If we only have a date-only value (yyyy-mm-dd), parse as local noon to avoid UTC day shifts.
    if (raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return localNoonForIsoDate(raw);
    try {
      const dt = new Date(raw);
      return Number.isFinite(dt.getTime()) ? dt : null;
    } catch {
      return null;
    }
  };

  const explicitStartIso = (d: DraftEntry) => {
    const s = String((d as any).scheduledAt || "");
    if (s) return scheduledAtLocalDayKey(s) || s.slice(0, 10);
    return String((d as any).startDate || d.installDate || "");
  };

  // Build occupied set from explicitly scheduled jobs first.
  const occupied = new Set<string>();
  const occupiedEndByDay = new Map<string, Date>();
  const occupyRange = (
    startIso: string,
    laborDays: unknown,
    status: DraftEntry["status"],
    allowSaturday: boolean,
    allowSunday: boolean
  ) => {
    if (!startIso) return;
    if (status === "estimate" || status === "void" || status === "complete") return;
    const span = computeSpanDays(laborDays);
    const start = new Date(startIso + "T12:00:00");
    const seq = workdaySequenceForJob(start, span, allowSaturday, allowSunday);
    const end = seq[seq.length - 1];
    seq.forEach((d) => {
      const k = toKey(d);
      occupied.add(k);
      const prev = occupiedEndByDay.get(k);
      if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
    });
  };

  // Blocked days consume capacity for non-estimate/non-void work.
  blocked.forEach((k) => {
    occupied.add(k);
    const dt = new Date(k + "T12:00:00");
    occupiedEndByDay.set(k, dt);
  });

  const scheduledStartById = new Map<string, string>();

  // Fixed scheduled jobs (canonical jobs) occupy capacity first and never move.
  drafts
    .filter((d: any) => Boolean((d as any)?.canonicalJob) && !(d as any)?.calendarHidden)
    .forEach((d: any) => {
      const iso = String(explicitStartIso(d) || "").slice(0, 10);
      if (!iso) return;
      scheduledStartById.set(String((d as any).id), iso);
      const dh = Number((d as any).jobDurationHalfDays);
      const spanDays = Number.isFinite(dh) && dh > 0 ? Math.max(1, Math.ceil(dh / 2)) : computeSpanDays((d as any).laborDays);
      const allowSat = asBool((d as any).allowSaturday);
      const allowSun = asBool((d as any).allowSunday);
      occupyRange(iso, spanDays, (d as any).status as any, allowSat, allowSun);
    });

  // Sold jobs: take schedule directly from soldQueue (single source of truth).
  // This prevents month view from drifting from the queue schedule.
  const soldJobs = (Array.isArray(soldQueue) ? soldQueue : [])
    .filter((d) => d && !(d as any).calendarHidden)
    .slice();

  const soldQueueById = new Map<string, any>();

  soldJobs.forEach((d) => {
    soldQueueById.set(String((d as any).id), d as any);
    const iso = String((d as any).installDate || (d as any).startDate || "").slice(0, 10);
    if (!iso) return;
    scheduledStartById.set(String((d as any).id), iso);

    // IMPORTANT: soldQueue already computed a collision-free schedule and an effective spanDays.
    // Month view must use that spanDays instead of recomputing from laborDays, otherwise jobs can
    // appear to overlap.
    const span = Number((d as any).spanDays);
    const spanDays = Number.isFinite(span) && span > 0 ? span : computeSpanDays((d as any).laborDays);
    const allowSat = asBool((d as any).allowSaturday);
    const allowSun = asBool((d as any).allowSunday);
    const start = new Date(iso + "T12:00:00");
    const seq = workdaySequenceForJob(start, spanDays, allowSat, allowSun);
    const end = seq[seq.length - 1];
    seq.forEach((day) => {
      const k = toKey(day);
      occupied.add(k);
      const prev = occupiedEndByDay.get(k);
      if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
    });
  });

  // Schedule non-sold capacity jobs AFTER sold queue so they can't backfill hold gaps.
  const nonSoldCapacity = drafts
    .filter(
      (d) =>
        !(d as any).calendarHidden &&
        (d as any).status !== "sold" &&
        (d as any).status !== "complete" &&
        (d as any).status !== "estimate" &&
        (d as any).status !== "void" &&
        Boolean(explicitStartIso(d))
    )
    .slice()
    .sort((a, b) => String(explicitStartIso(a)).localeCompare(String(explicitStartIso(b))));

  nonSoldCapacity.forEach((d) => {
    const span = computeSpanDays((d as any).laborDays);
    const allowSat = asBool((d as any).allowSaturday);
    const allowSun = asBool((d as any).allowSunday);
    let candidate = nextWorkdayForJob(new Date(explicitStartIso(d) + "T12:00:00"), allowSat, allowSun);
    for (let guard = 0; guard < 365; guard++) {
      const seq = workdaySequenceForJob(candidate, span, allowSat, allowSun);
      const firstConflict = seq.find((day) => occupied.has(toKey(day)));
      if (!firstConflict) {
        const iso = toKey(seq[0]);
        scheduledStartById.set(d.id, iso);
        const end = seq[seq.length - 1];
        seq.forEach((day) => {
          const k = toKey(day);
          occupied.add(k);
          const prev = occupiedEndByDay.get(k);
          if (!prev || end.getTime() > prev.getTime()) occupiedEndByDay.set(k, end);
        });
        break;
      }
      const conflictEnd = occupiedEndByDay.get(toKey(firstConflict)) || firstConflict;
      candidate = nextWorkdayForJob(addDays(conflictEnd, 1), allowSat, allowSun);
    }
  });

  const allScheduled = drafts.map((d) => {
    if ((d as any).calendarHidden || isPastEstimateAppointment(d)) {
      return {
        ...d,
        startDate: "",
        installDate: "",
        status: (d as any).status as DraftEntry["status"],
        install: null,
        end: null,
        spanDays: 0
      } as any;
    }

    const status = (d as any).status as DraftEntry["status"];
    const sid = String((d as any).id);
    const soldSnap = status === "sold" ? soldQueueById.get(sid) : null;
    const explicit = explicitStartIso(d);
    const sched = String((d as any).scheduledAt || "");
    const iso =
      status === "sold"
        ? scheduledStartById.get(sid) || String((soldSnap as any)?.installDate || (soldSnap as any)?.startDate || "").slice(0, 10) || ""
        : scheduledStartById.get(sid) || explicit;

    const hasSched = Boolean(sched) && status !== "sold" && status !== "void";

    const schedDayIso = hasSched ? (scheduledAtLocalDayKey(sched) || sched.slice(0, 10)) : "";

    const dt =
      hasSched
        ? scheduledAtToLocalDate(sched) || localNoonForIsoDate(sched)
        : status === "sold" && soldSnap && (soldSnap as any).install instanceof Date && Number.isFinite(((soldSnap as any).install as Date).getTime())
          ? ((soldSnap as any).install as Date)
          : iso
            ? new Date(iso + "T12:00:00")
            : null;
    const spanDays = (() => {
      if (hasSched || status === "estimate") return 1;
      if (status === "sold") {
        const s = Number((soldSnap as any)?.spanDays);
        if (Number.isFinite(s) && s > 0) return Math.max(1, Math.round(s));
        return computeSpanDays((d as any).laborDays);
      }
      const dh = Number((d as any).jobDurationHalfDays);
      if (Number.isFinite(dh) && dh > 0) return Math.max(1, Math.ceil(dh / 2));
      const explicitSpan = Number((d as any).spanDays);
      if (Number.isFinite(explicitSpan) && explicitSpan > 0) return explicitSpan;
      return computeSpanDays((d as any).laborDays);
    })();
    const allowSat = status === "sold" && soldSnap ? asBool((soldSnap as any).allowSaturday) : asBool((d as any).allowSaturday);
    const allowSun = status === "sold" && soldSnap ? asBool((soldSnap as any).allowSunday) : asBool((d as any).allowSunday);
    const end = dt
      ? status === "estimate"
        ? dt
        : status === "sold" && soldSnap && (soldSnap as any).end instanceof Date && Number.isFinite(((soldSnap as any).end as Date).getTime())
          ? ((soldSnap as any).end as Date)
          : workdaySequenceForJob(dt, spanDays, allowSat, allowSun)[spanDays - 1]
      : null;
    return {
      ...d,
      startDate: hasSched ? schedDayIso : iso,
      installDate: hasSched ? schedDayIso : iso,
      status,
      install: dt,
      end,
      spanDays
    };
  });

  // Final defensive pass (global): guarantee that non-estimate jobs never share a day.
  // This matches the workflow expectation that installs have capacity=1.
  const placed = new Set<string>();
  const placedEndByDay = new Map<string, Date>();
  blocked.forEach((k) => {
    placed.add(k);
    const dt = new Date(k + "T12:00:00");
    placedEndByDay.set(k, dt);
  });

  // Seed occupancy with fixed scheduled jobs so we only move non-fixed work.
  allScheduled
    .filter((j: any) => Boolean((j as any)?.canonicalJob) && (j as any).install instanceof Date)
    .forEach((j: any) => {
      const allowSat = asBool((j as any).allowSaturday);
      const allowSun = asBool((j as any).allowSunday);
      const span = Math.max(1, Number((j as any).spanDays) || 1);
      const start = (j as any).install as Date;
      const seq = workdaySequenceForJob(start, span, allowSat, allowSun);
      const end = seq[seq.length - 1];
      seq.forEach((day) => {
        const k = toKey(day);
        placed.add(k);
        const prev = placedEndByDay.get(k);
        if (!prev || end.getTime() > prev.getTime()) placedEndByDay.set(k, end);
      });
    });

  const resolveNoOverlap = (start: Date, span: number, allowSat: boolean, allowSun: boolean) => {
    let candidate = start;
    for (let guard = 0; guard < 366; guard++) {
      const seq = workdaySequenceForJob(candidate, Math.max(1, span), allowSat, allowSun);
      const firstConflict = seq.find((day) => placed.has(toKey(day)));
      if (!firstConflict) return { seq, start: seq[0], end: seq[seq.length - 1] };
      const conflictEnd = placedEndByDay.get(toKey(firstConflict)) || firstConflict;
      candidate = nextWorkdayForJob(addDays(conflictEnd, 1), allowSat, allowSun);
    }
    const fallback = workdaySequenceForJob(candidate, Math.max(1, span), allowSat, allowSun);
    return { seq: fallback, start: fallback[0], end: fallback[fallback.length - 1] };
  };

  // Place installs in deterministic order: sold queue order first, then by current start date.
  const installs = allScheduled
    .filter((j: any) => {
      if ((j as any).calendarHidden) return false;
      const st = (j as any).status as DraftEntry["status"];
      if (st === "estimate" || st === "void" || st === "complete" || st === "pending") return false;
      if (Boolean((j as any)?.canonicalJob)) return false;
      return (j as any).install instanceof Date && Number.isFinite(((j as any).install as Date).getTime());
    })
    .slice()
    .sort((a: any, b: any) => {
      const as = String((a as any).status);
      const bs = String((b as any).status);
      const aSold = as === "sold";
      const bSold = bs === "sold";
      if (aSold !== bSold) return aSold ? -1 : 1;
      if (aSold && bSold) {
        const ar = Number((a as any).queueRank ?? Number.POSITIVE_INFINITY);
        const br = Number((b as any).queueRank ?? Number.POSITIVE_INFINITY);
        if (ar !== br) return ar - br;
      }
      const at = ((a as any).install as Date).getTime();
      const bt = ((b as any).install as Date).getTime();
      if (at !== bt) return at - bt;
      return String((a as any).id || "").localeCompare(String((b as any).id || ""));
    });

  installs.forEach((j: any) => {
    const allowSat = asBool((j as any).allowSaturday);
    const allowSun = asBool((j as any).allowSunday);
    const span = Math.max(1, Number((j as any).spanDays) || 1);
    const start = (j as any).install as Date;
    const resolved = resolveNoOverlap(start, span, allowSat, allowSun);

    (j as any).install = resolved.start;
    (j as any).installDate = toKey(resolved.start);
    (j as any).startDate = toKey(resolved.start);
    (j as any).end = resolved.end;
    (j as any).spanDays = span;

    resolved.seq.forEach((day) => {
      const k = toKey(day);
      placed.add(k);
      const prev = placedEndByDay.get(k);
      if (!prev || resolved.end.getTime() > prev.getTime()) placedEndByDay.set(k, resolved.end);
    });
  });

  const scheduled = allScheduled.filter(
    (d): d is DraftEntry & { install: Date; installDate: string; end: Date; spanDays: number } => {
      if ((d as any).calendarHidden) return false;
      if (!(d as any).install || !(d as any).end) return false;
      if ((d as any).status === "void") return false;
      if ((d as any).status === "pending") return false;
      return true;
    }
  );

  let lastCompletedId: string | null = null;
  let lastCompletedEnd: Date | null = null;
  scheduled.forEach((j) => {
    if (j.end.getTime() < today0.getTime()) {
      if (!lastCompletedEnd || j.end.getTime() > lastCompletedEnd.getTime()) {
        lastCompletedEnd = j.end;
        lastCompletedId = j.id;
      }
    }
  });

  const parsed = scheduled.filter((j) => {
    const isFutureOrOngoing = j.end.getTime() >= today0.getTime();
    const isLastCompleted = lastCompletedId && j.id === lastCompletedId;
    if (!isFutureOrOngoing && !isLastCompleted) return false;

    if (lastCompletedEnd && j.end.getTime() < lastCompletedEnd.getTime() && !isLastCompleted) return false;

    // Cover the previous and next months too so adjacent pages render
    // during month swipes, and as far as the Move calendar has been swiped.
    return (
      j.install.getTime() < new Date(y, m + 2 + Math.max(0, moveMonthsAway), 1).getTime() &&
      j.end.getTime() >= new Date(y, m - 1 + Math.min(0, moveMonthsAway), 1).getTime()
    );
  });

  parsed.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return parsed;
}
