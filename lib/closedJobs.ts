// A job someone completed or voided stays that way on every device. Timestamps
// can't decide this: moving, locking or resizing a job stamps this device's old
// "sold" copy as newer than the other person's "complete". Only an explicit
// status change made here afterwards, recorded below, may reopen it.
const REOPENED_KEY = "vf_reopened_jobs_v1";
const STORE_KEY = "vf_estimate_drafts_v1";
const STATUS_CACHE_KEY = "vf_quotes_status_cache_v1";

type Closed = { status: "complete" | "void"; calendarHidden: true; updatedAt: number };
export type ClosedJobs = Map<string, Closed>;

function readMap(key: string): Record<string, any> {
  try {
    return JSON.parse(window.localStorage.getItem(key) || "{}") || {};
  } catch {
    return {};
  }
}

function writeMap(key: string, value: Record<string, any>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function isClosedStatus(status: unknown): status is "complete" | "void" {
  return status === "complete" || status === "void";
}

export function recordStatusChange(id: string, status: unknown, ts: number) {
  const reopened = readMap(REOPENED_KEY);
  if (isClosedStatus(status)) delete reopened[id];
  else reopened[id] = ts;
  writeMap(REOPENED_KEY, reopened);
}

const tsOf = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;

// remoteRows: rows from quotes_entries and vf_quotes, which every status change
// writes. The newest row for each job says whether it is closed.
export function findClosedJobs(remoteRows: any[]): ClosedJobs {
  const newest = new Map<string, any>();
  for (const d of remoteRows) {
    const id = String(d?.id || "");
    if (!id) continue;
    const prev = newest.get(id);
    if (!prev || tsOf(d) > tsOf(prev)) newest.set(id, d);
  }
  const reopened = readMap(REOPENED_KEY);
  const closed: ClosedJobs = new Map();
  newest.forEach((d, id) => {
    if (!isClosedStatus(d.status) || Number(reopened[id]) > tsOf(d)) return;
    closed.set(id, { status: d.status, calendarHidden: true, updatedAt: tsOf(d) });
  });
  return closed;
}

export function applyClosedJobs<T>(list: T[], closed: ClosedJobs): T[] {
  return list.map((d: any) => {
    const c = closed.get(String(d?.id || ""));
    return c && !isClosedStatus(d.status) ? { ...d, ...c } : d;
  });
}

// Corrects this device's saved copies so an old "sold" can't come back later.
export function saveClosedJobs(closed: ClosedJobs) {
  const store = readMap(STORE_KEY);
  const statuses = readMap(STATUS_CACHE_KEY);
  let storeChanged = false;
  let statusesChanged = false;
  closed.forEach((c, id) => {
    if (store[id] && !isClosedStatus(store[id].status)) {
      store[id] = { ...store[id], ...c };
      storeChanged = true;
    }
    if (statuses[id] && !isClosedStatus(statuses[id].status)) {
      statuses[id] = { status: c.status, ts: c.updatedAt };
      statusesChanged = true;
    }
  });
  if (storeChanged) writeMap(STORE_KEY, store);
  if (statusesChanged) writeMap(STATUS_CACHE_KEY, statuses);
}
