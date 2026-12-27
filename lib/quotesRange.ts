export const QUOTES_RANGES = [
  { key: "30d", label: "30 days", days: 30 },
  { key: "60d", label: "60 days", days: 60 },
  { key: "3m", label: "3 months", months: 3 },
  { key: "6m", label: "6 months", months: 6 },
  { key: "1y", label: "1 year", months: 12 },
  { key: "2y", label: "2 years", months: 24 },
  { key: "all", label: "All dates" }
] as const;

export type QuotesRangeKey = (typeof QUOTES_RANGES)[number]["key"];

export const DEFAULT_QUOTES_RANGE: QuotesRangeKey = "60d";

const QUOTES_RANGE_KEY = "vf_quotes_date_range_v1";

export function readQuotesRange(): QuotesRangeKey {
  if (typeof window === "undefined") return DEFAULT_QUOTES_RANGE;
  try {
    const raw = window.localStorage.getItem(QUOTES_RANGE_KEY);
    return QUOTES_RANGES.find((r) => r.key === raw)?.key ?? DEFAULT_QUOTES_RANGE;
  } catch {
    return DEFAULT_QUOTES_RANGE;
  }
}

export function writeQuotesRange(key: QuotesRangeKey) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTES_RANGE_KEY, key);
  } catch {
  }
}

export function isWiderQuotesRange(next: QuotesRangeKey, prev: QuotesRangeKey) {
  const indexOf = (key: QuotesRangeKey) => QUOTES_RANGES.findIndex((r) => r.key === key);
  return indexOf(next) > indexOf(prev);
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function rangeCutoffMs(key: QuotesRangeKey): number | null {
  const range = QUOTES_RANGES.find((r) => r.key === key);
  if (!range) return null;
  const d = startOfToday();
  if ("days" in range) d.setDate(d.getDate() - range.days);
  else if ("months" in range) d.setMonth(d.getMonth() - range.months);
  else return null;
  return d.getTime();
}

export function upcomingScheduledFilter() {
  return `scheduled_at.gte.${startOfToday().toISOString().slice(0, 10)}`;
}

export function isInQuotesRange(draft: any, cutoffMs: number | null) {
  if (cutoffMs == null) return true;
  if (String(draft?.status ?? "").trim().toLowerCase() === "sold") return true;
  if (Number(draft?.updatedAt) >= cutoffMs || Number(draft?.createdAt) >= cutoffMs) return true;
  return scheduledAtMs(draft) >= startOfToday().getTime();
}

function scheduledAtMs(draft: any) {
  const scheduled = String(draft?.scheduledAt ?? "").trim();
  return Date.parse(scheduled.length === 10 ? `${scheduled}T12:00:00` : scheduled);
}

// On 2026-12-24 a bulk clear of past appointments stamped old estimates as
// updated at this moment. The remote dates were reset to each estimate's created
// date; do the same for copies on this device so they don't outrank the remote.
const BULK_CLEAR_START_MS = Date.parse("2026-12-24T19:00:21Z");
const BULK_CLEAR_END_MS = Date.parse("2026-12-24T19:00:24Z");

export function withoutBulkClearDate<T extends { status?: string; scheduledAt?: any; createdAt?: number; updatedAt?: number }>(d: T): T {
  const ts = Number(d?.updatedAt);
  const isAffected = d?.status === "estimate" && !d.scheduledAt && Number(d.createdAt) > 0 && ts >= BULK_CLEAR_START_MS && ts <= BULK_CLEAR_END_MS;
  return isAffected ? { ...d, updatedAt: d.createdAt } : d;
}

export function isPastEstimateAppointment(draft: any) {
  return draft?.status === "estimate" && scheduledAtMs(draft) < startOfToday().getTime();
}
