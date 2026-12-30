import { recordStatusChange } from "@/lib/closedJobs";
import { fetchClosedStatus, fetchDraft, patchEntriesStatus, upsertDraft, type ClosedStatus } from "@/lib/draftsStore";
import { deleteCanonicalJob, upsertCanonicalQuote } from "@/lib/canonicalStore";
import { DEFAULT_WORKSPACE_ID, resolveWorkspaceId } from "@/lib/draftsStore";
import { isQueueLocked, UNLOCKED_BY_HAND } from "@/lib/schedule";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

// Single source of truth for queue mutations.
// - SOLD can only be authored via setStatusFromQuotes
// - Queue rank is assigned once: max+1 when entering sold or when sold but missing a valid rank
// - Labor +/- is exactly 1 day per click

export type QueueDraft = {
  id: string;
  createdAt?: number;
  status?: "estimate" | "pending" | "sold" | "complete" | "void";
  title?: string;
  customerName?: string;
  projectAddress?: string;
  laborDays?: number;
  originalLaborDays?: number;
  allowSaturday?: boolean;
  allowSunday?: boolean;
  calendarHidden?: boolean;
  queueRank?: number;
  holdDate?: string;
  startDate?: string;
  installDate?: string;
  scheduledAt?: string;
  queueLocked?: boolean;
  queueLockedAt?: number;
  [k: string]: any;
};

const STORE_KEY = "vf_estimate_drafts_v1";

function now() {
  return Date.now();
}

function notifyDraftsChanged() {
  try {
    window.dispatchEvent(new Event("vf-drafts-changed"));
  } catch {
    // ignore
  }
}

function writeQuotesStatusCache(id: string, status: QueueDraft["status"], ts: number) {
  if (typeof window === "undefined") return;
  try {
    const key = "vf_quotes_status_cache_v1";
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const map = parsed && typeof parsed === "object" ? parsed : {};
    const sid = String(id);
    const prev = map[sid];
    const prevTs = Number(prev?.ts || 0);
    if (!prev || ts >= prevTs) {
      map[sid] = { status, ts };
      window.localStorage.setItem(key, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

function readStore(): Record<string, QueueDraft> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, QueueDraft>) : {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, QueueDraft>) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

function hasValidRank(d: any) {
  const n = Number(d?.queueRank);
  return Number.isFinite(n) && n > 0;
}

function ensureStoreEntry(store: Record<string, QueueDraft>, id: string, fallback?: QueueDraft): QueueDraft {
  const sid = String(id);
  const existing = store[sid];
  if (existing) return existing;
  const base = fallback ?? ({ id: sid } as any);
  const createdAt = Number((base as any)?.createdAt) || now();
  const entry: QueueDraft = { ...(base as any), id: sid, createdAt, updatedAt: now() };
  store[sid] = entry;
  return entry;
}

function maxSoldRank(store: Record<string, QueueDraft>) {
  let max = 0;
  for (const d of Object.values(store)) {
    if (!d) continue;
    if (d.status !== "sold") continue;
    if ((d as any).calendarHidden) continue;
    const r = Number((d as any).queueRank);
    if (Number.isFinite(r) && r > max) max = r;
  }
  return max;
}

async function fetchRemoteMaxSoldRank() {
  if (!supabaseConfigured) return null;
  const workspaceId = resolveWorkspaceId();
  const wid = workspaceId || DEFAULT_WORKSPACE_ID;
  if (!wid) return null;

  const parse = (v: any) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  };

  try {
    const res: any = await supabase
      .from("vf_quotes")
      .select("queue_rank")
      .eq("workspace_id", wid)
      .eq("status", "sold")
      .eq("calendar_hidden", false)
      .order("queue_rank", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (res?.error) throw res.error;
    return parse((res as any)?.data?.queue_rank);
  } catch {
  }

  try {
    const res2: any = await supabase
      .from("calendar_entries")
      .select("queue_rank")
      .eq("workspace_id", wid)
      .eq("status", "sold")
      .eq("calendar_hidden", false)
      .order("queue_rank", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (res2?.error) throw res2.error;
    return parse((res2 as any)?.data?.queue_rank);
  } catch {
    return null;
  }
}

type RemoteUpsertResult = {
  ok: boolean;
  canonicalOk: boolean;
  draftOk: boolean;
  canonicalReason?: string;
  draftReason?: string;
  closed?: ClosedStatus;
};

const upserts = new Map<string, { latest: number; done: Promise<unknown> }>();

// Saves for one job go in order, so an older one can't land last. One that is
// still waiting when a newer one arrives is skipped: each carries the whole job.
function safeUpsert(id: string, data: any, statusChange = false): Promise<RemoteUpsertResult> {
  const sid = String(id);
  const before = upserts.get(sid);
  const mine = (before?.latest ?? 0) + 1;
  const result = (before?.done ?? Promise.resolve()).then((): Promise<RemoteUpsertResult> | RemoteUpsertResult => {
    if (!statusChange && upserts.get(sid)?.latest !== mine) return { ok: true, canonicalOk: true, draftOk: true };
    return upsertNow(sid, data, statusChange);
  });
  upserts.set(sid, { latest: mine, done: result.catch(() => null) });
  return result;
}

async function upsertNow(id: string, data: any, statusChange = false): Promise<RemoteUpsertResult> {
  const sid = String(id);

  // A queue edit carries the whole job, including "sold". If another device has
  // completed or voided it, take that status instead of reopening the job.
  if (data?.status === "sold" && !statusChange) {
    const closed = await fetchClosedStatus({ id: sid });
    if (closed) {
      const store = readStore();
      if (store[sid]) {
        store[sid] = { ...store[sid], ...closed };
        writeStore(store);
      }
      writeQuotesStatusCache(sid, closed.status, now());
      return { ok: true, canonicalOk: true, draftOk: true, closed };
    }
  }

  let canonicalOk = false;
  let draftOk = false;
  let canonicalReason = "";
  let draftReason = "";

  try {
    const res = await upsertCanonicalQuote({ id: sid, data });
    canonicalOk = Boolean((res as any)?.ok);
    if (!canonicalOk) canonicalReason = String((res as any)?.reason || "canonical_upsert_failed");
  } catch (e: any) {
    canonicalOk = false;
    canonicalReason = String(e?.message || e || "canonical_upsert_exception");
  }

  try {
    let res = await upsertDraft({ id: sid, data, statusChange });
    if (!(res as any)?.ok) {
      // The full draft payload can be large enough to drop on a slow network;
      // one retry catches transient failures before falling back to the
      // lightweight projection write below.
      try {
        await new Promise((r) => setTimeout(r, 600));
        res = await upsertDraft({ id: sid, data, statusChange });
      } catch {
      }
    }
    draftOk = Boolean((res as any)?.ok);
    if (!draftOk) draftReason = String((res as any)?.reason || "draft_upsert_failed");
  } catch (e: any) {
    draftOk = false;
    draftReason = String(e?.message || e || "draft_upsert_exception");
  }

  // The calendar/quotes pages merge from the projection tables, which are
  // normally synced by a trigger on `drafts`. If the fat drafts write failed,
  // patch the projections directly so the status still sticks.
  const patchStatus = String((data as any)?.status || "").trim();
  if (patchStatus) {
    try {
      await patchEntriesStatus({
        id: sid,
        status: patchStatus,
        calendarHidden: (data as any)?.calendarHidden,
        queueRank: (data as any)?.queueRank
      });
    } catch {
    }
  }

  const ok = Boolean(canonicalOk || draftOk);
  return {
    ok,
    canonicalOk,
    draftOk,
    ...(canonicalReason ? { canonicalReason } : {}),
    ...(draftReason ? { draftReason } : {})
  };
}

// Where a job is on the calendar. This device's copy can be from before someone else, or
// the same person on another device, moved, held or started it.
const PLACE_FIELDS = ["calendarHidden", "queueRank", "holdDate", "allowSaturday", "allowSunday", "queueLocked", "queueLockedAt", "laborDays", "originalLaborDays"] as const;
const FRESH_WAIT_MS = 2500;
const RECENT_MS = 120_000;
// What was just changed here, until it's saved. The database doesn't have it yet.
const recent = new Map<string, { draft: QueueDraft; at: number }>();
const edits = new Map<string, Promise<unknown>>();

async function latestCopy(sid: string, shown?: QueueDraft): Promise<{ draft: QueueDraft; isSure: boolean }> {
  const mine = recent.get(sid);
  if (mine && now() - mine.at < RECENT_MS) return { draft: mine.draft, isSure: true };
  const saved = await Promise.race([
    fetchDraft({ id: sid }).then((r) => (r.ok ? (r.draft as QueueDraft | null) : null), () => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), FRESH_WAIT_MS))
  ]);
  const next: QueueDraft = { ...ensureStoreEntry(readStore(), sid, saved ?? shown) };
  for (const f of PLACE_FIELDS) {
    if (saved) {
      if (saved[f] == null) delete next[f];
      else (next as any)[f] = saved[f];
    } else if (shown?.[f] != null) (next as any)[f] = shown[f];
  }
  return { draft: next, isSure: Boolean(saved) };
}

// One change to where a job is, made to the newest copy. They take turns, so tapping
// twice counts twice. change gives back null for nothing at all, or the same copy to only
// catch this device up. isSure: it was read from the database just now.
async function editPlace(id: string, shown: QueueDraft | undefined, change: (prev: QueueDraft, isSure: boolean) => QueueDraft | null) {
  const sid = String(id);
  const turn = (edits.get(sid) ?? Promise.resolve()).then(async () => {
    const { draft: prev, isSure } = await latestCopy(sid, shown);
    const next = change(prev, isSure);
    if (!next) return null;
    if (next === prev) {
      const store = readStore();
      store[sid] = prev;
      writeStore(store);
      return { next, saving: Promise.resolve<RemoteUpsertResult>({ ok: true, canonicalOk: true, draftOk: true }) };
    }
    const mine = { draft: next, at: now() };
    recent.set(sid, mine);
    const store = readStore();
    store[sid] = next;
    writeStore(store);
    const saving = safeUpsert(sid, next).then((remote) => {
      if (remote.ok && recent.get(sid) === mine) recent.delete(sid);
      return remote;
    });
    return { next, saving };
  });
  edits.set(sid, turn.catch(() => null));
  const made = await turn;
  if (!made) return null;
  const remote = await made.saving;
  notifyDraftsChanged();
  return { draft: { ...made.next, ...remote.closed } as QueueDraft, remote };
}

function isLockedSlot(d: QueueDraft) {
  try {
    if ((d as any).queueLocked === false) return false;
    const ts = Number((d as any).queueLockedAt);
    const hasTs = Number.isFinite(ts) && ts > 0;
    return Boolean((d as any).queueLocked === true || hasTs);
  } catch {
    return false;
  }
}

export async function setStatusFromQuotes(params: {
  id: string;
  status: QueueDraft["status"];
  draftSnapshot?: QueueDraft;
  // draftSnapshot was just read from the database, so it wins over this phone's copy.
  isNewest?: boolean;
}) {
  const sid = String(params.id);
  const status = params.status;
  const store = readStore();
  const mine = store[sid];
  const prev = params.isNewest && params.draftSnapshot ? params.draftSnapshot : ensureStoreEntry(store, sid, params.draftSnapshot);
  const prevStatus = String((prev as any)?.status || "") as any;

  const ts = now();

  const next: QueueDraft = {
    ...prev,
    id: sid,
    createdAt: Number((prev as any)?.createdAt) || now(),
    status,
    calendarHidden: status === "sold" ? false : status === "void" ? true : (prev as any).calendarHidden,
    // Sold job calendar placement is computed from queue order, not persisted start dates.
    startDate: status === "sold" || status === "void" ? undefined : (prev as any).startDate,
    installDate: status === "sold" || status === "void" ? undefined : (prev as any).installDate,
    queueLockedAt: status === "sold" ? (prev as any).queueLockedAt : undefined,
    updatedAt: ts
  };

  // Scheduled estimates are a special UI affordance and should not bleed into other statuses.
  // If the quote is not an estimate anymore, clear scheduling metadata so stale values never leak into UI.
  if (status !== "estimate") {
    (next as any).scheduledAt = null;
    (next as any).estimateAssignee = null;
  }

  // Quotes is the only author of SOLD + enqueue.
  if (status === "sold") {
    const needsRank = prevStatus !== "sold" || !hasValidRank(prev);
    if (needsRank) {
      let maxRank = maxSoldRank(store);
      try {
        const remoteMax = await fetchRemoteMaxSoldRank();
        if (Number.isFinite(Number(remoteMax)) && Number(remoteMax) > maxRank) maxRank = Number(remoteMax);
      } catch {
      }
      next.queueRank = maxRank + 1;
    }
  }

  // Changes on this phone that haven't been saved yet stay, with the new status.
  const hasUnsaved = params.isNewest && Number(mine?.updatedAt) > Number((prev as any).updatedAt || 0);
  store[sid] = hasUnsaved ? { ...mine, status, calendarHidden: next.calendarHidden, queueRank: next.queueRank } : next;
  writeStore(store);
  writeQuotesStatusCache(sid, status, ts);
  recordStatusChange(sid, status, ts);
  const remote = await safeUpsert(sid, next, true);
  try {
    // A status change re-derives placement (sold -> queue order, others -> none).
    // Any lingering vf_jobs row would pin the quote to a stale fixed date,
    // exclude it from the sold queue, and possibly render it nowhere at all.
    await deleteCanonicalJob({ quoteId: sid });
  } catch {
  }
  notifyDraftsChanged();
  return { ok: true as const, draft: { ...next, ...remote.closed }, remoteOk: remote.ok, remote };
}

// Puts a quote on the install calendar at one spot in the queue, selling it first
// if it isn't sold yet. The rank can fall between two jobs, so only this one is saved.
export async function placeInQueue(params: {
  id: string;
  draft: QueueDraft;
  queueRank: number;
  // Held for this day, or undefined to follow the job ahead of it.
  holdDate?: string;
  allowSaturday?: boolean;
  allowSunday?: boolean;
}) {
  const sid = String(params.id);
  if (params.draft.status !== "sold") await setStatusFromQuotes({ id: sid, status: "sold", draftSnapshot: params.draft });
  const res = await editPlace(sid, params.draft, (prev) => ({
    ...prev,
    id: sid,
    status: "sold",
    calendarHidden: false,
    queueRank: params.queueRank,
    holdDate: params.holdDate,
    ...(params.allowSaturday ? { allowSaturday: true } : {}),
    ...(params.allowSunday ? { allowSunday: true } : {}),
    queueLocked: false,
    queueLockedAt: undefined,
    startDate: undefined,
    installDate: undefined,
    updatedAt: now()
  }));
  return { draft: res!.draft, remote: res!.remote };
}

export async function adjustLaborDays(params: { id: string; delta: number; fallback?: QueueDraft }) {
  const res = await editPlace(params.id, params.fallback, (prev) => {
    const cur = Number(prev.laborDays);
    const base = Number.isFinite(cur) && cur > 0 ? Math.round(cur) : 1;
    const original = Number(prev.originalLaborDays);
    return { ...prev, id: String(params.id), laborDays: Math.max(1, base + Math.sign(params.delta || 0)), originalLaborDays: Number.isFinite(original) && original > 0 ? original : base, updatedAt: now() };
  });
  return { ok: true as const, draft: res!.draft, remoteOk: res!.remote.ok, remote: res!.remote };
}

export async function resetLaborDays(params: { id: string; fallback?: QueueDraft }) {
  const res = await editPlace(params.id, params.fallback, (prev) => {
    const orig = Number(prev.originalLaborDays);
    return Number.isFinite(orig) && orig > 0 ? { ...prev, id: String(params.id), laborDays: Math.max(1, Math.round(orig)), updatedAt: now() } : null;
  });
  if (!res) return { ok: false as const };
  return { ok: true as const, draft: res.draft, remoteOk: res.remote.ok, remote: res.remote };
}

export async function setHoldDate(params: { id: string; iso?: string; fallback?: QueueDraft }) {
  const res = await editPlace(params.id, params.fallback, (prev) => ({ ...prev, id: String(params.id), holdDate: params.iso, updatedAt: now() }));
  return { ok: true as const, draft: res!.draft, remoteOk: res!.remote.ok, remote: res!.remote };
}

export async function setQueueLocked(params: {
  id: string;
  locked: boolean;
  startIso?: string;
  // Someone tapped it, rather than the calendar tidying up.
  byHand?: boolean;
  fallback?: QueueDraft;
}) {
  const lock = Boolean(params.locked);
  const startIso = String(params.startIso || "").slice(0, 10);

  // The calendar tidies up from what this device had. If the job has been held, moved or
  // started since, that would undo it, so it only catches up.
  const place = (d?: QueueDraft) => [isQueueLocked(d), Number(d?.queueLockedAt) || 0, String(d?.holdDate || "").slice(0, 10), Number(d?.laborDays) > 0 ? Number(d?.laborDays) : Number((d as any)?.laborManualDays) || 0].join();
  const res = await editPlace(params.id, params.fallback, (prev, isSure) => !params.byHand && !isSure ? null : !params.byHand && place(prev) !== place(params.fallback) ? prev : ({
    ...prev,
    id: String(params.id),
    queueLocked: lock,
    // Locking a sold job anchors it via queueLockedAt; we do not persist calendar start dates.
    queueLockedAt: lock
      ? startIso
        ? new Date(startIso + "T12:00:00").getTime()
        : now()
      : params.byHand ? UNLOCKED_BY_HAND : undefined,
    startDate: undefined,
    installDate: undefined,
    updatedAt: now()
  }));
  if (!res) return { ok: false as const };
  return { ok: true as const, draft: res.draft, remoteOk: res.remote.ok, remote: res.remote };
}

export async function toggleWeekendAllowed(params: { id: string; which: "sat" | "sun"; fallback?: QueueDraft }) {
  const res = await editPlace(params.id, params.fallback, (prev) => {
    const [sat, sun] = [Boolean(prev.allowSaturday), Boolean(prev.allowSunday)];
    return { ...prev, id: String(params.id), allowSaturday: params.which === "sat" ? !sat : sat, allowSunday: params.which === "sun" ? !sun : sun, updatedAt: now() };
  });
  return { ok: true as const, draft: res!.draft, remoteOk: res!.remote.ok, remote: res!.remote };
}

function isHold(d: QueueDraft) {
  return Boolean(String((d as any).holdDate || "").slice(0, 10));
}

function soldQueueFromStore(store: Record<string, QueueDraft>) {
  return Object.values(store)
    .filter((d) => (d as any)?.status === "sold" && !(d as any)?.calendarHidden)
    .slice()
    .sort((a, b) =>
      Number((a as any).queueRank ?? Number.POSITIVE_INFINITY) -
      Number((b as any).queueRank ?? Number.POSITIVE_INFINITY) ||
      String((a as any).id ?? "").localeCompare(String((b as any).id ?? ""))
    );
}

function normalizeSoldRanksFromSnapshot(store: Record<string, QueueDraft>, soldSnapshot: QueueDraft[]) {
  soldSnapshot
    .filter((d) => d && (d as any).status === "sold" && !(d as any).calendarHidden)
    .forEach((d, idx) => {
      const id = String((d as any).id || "");
      if (!id) return;
      const next: QueueDraft = { ...ensureStoreEntry(store, id, d as any) };
      // Moving one job saves every job, so each goes by what's on screen, not an older copy here.
      for (const f of PLACE_FIELDS) if ((d as any)[f] != null) (next as any)[f] = (d as any)[f];
      if (!(d as any).holdDate) delete next.holdDate;
      store[id] = { ...next, queueRank: idx + 1, updatedAt: now() };
    });
}

export async function moveSoldJobRelative(params: { id: string; dir: -1 | 1; soldSnapshot?: QueueDraft[] }) {
  const sid = String(params.id);
  const store = readStore();

  // If the UI has a merged/remote-enriched view of sold jobs, seed them into the local store so
  // reorder operations can't accidentally drop remote-only entries.
  if (Array.isArray(params.soldSnapshot)) {
    normalizeSoldRanksFromSnapshot(store, params.soldSnapshot);
  }

  const sold = soldQueueFromStore(store);
  const full = sold.map((d) => ({ ...d }));

  const lockedSlots = new Set<number>();
  const locked: QueueDraft[] = [];

  const holdSlots = new Set<number>();
  const holds: QueueDraft[] = [];
  const movable: QueueDraft[] = [];
  full.forEach((d, idx) => {
    if (isHold(d)) {
      holdSlots.add(idx);
      holds.push(d);
    } else if (isLockedSlot(d)) {
      lockedSlots.add(idx);
      locked.push(d);
    } else {
      movable.push(d);
    }
  });

  const movableSlots = full.map((_, idx) => idx).filter((idx) => !holdSlots.has(idx) && !lockedSlots.has(idx));
  const curFullIdx = full.findIndex((d) => String(d.id) === sid);
  if (curFullIdx === -1) return { ok: false as const, reason: "NOT_FOUND" as const };
  if (holdSlots.has(curFullIdx)) return { ok: false as const, reason: "IS_HOLD" as const };
  if (lockedSlots.has(curFullIdx)) return { ok: false as const, reason: "IS_LOCKED" as const };

  const curMovIdx = movableSlots.indexOf(curFullIdx);
  if (curMovIdx === -1) return { ok: false as const, reason: "NOT_MOVABLE" as const };
  const nextMovIdx = curMovIdx + params.dir;
  if (nextMovIdx < 0 || nextMovIdx >= movableSlots.length) return { ok: false as const, reason: "OUT_OF_RANGE" as const };

  const nextFullIdx = movableSlots[nextMovIdx];
  try {
    const min = Math.min(curFullIdx, nextFullIdx);
    const max = Math.max(curFullIdx, nextFullIdx);
    for (let i = min + 1; i <= max - 1; i++) {
      if (lockedSlots.has(i)) return { ok: false as const, reason: "LOCKED_BARRIER" as const };
    }
  } catch {
  }

  const from = movable.findIndex((d) => String(d.id) === sid);
  if (from === -1) return { ok: false as const, reason: "NOT_FOUND_MOVABLE" as const };

  const [picked] = movable.splice(from, 1);
  movable.splice(nextMovIdx, 0, picked);

  const rebuilt: QueueDraft[] = new Array(full.length);
  let h = 0;
  let l = 0;
  let m = 0;
  for (let i = 0; i < rebuilt.length; i++) {
    rebuilt[i] = holdSlots.has(i) ? holds[h++] : lockedSlots.has(i) ? locked[l++] : movable[m++];
  }

  // Persist new ranks (1..N)
  rebuilt.forEach((d, idx) => {
    const rid = String((d as any).id);
    ensureStoreEntry(store, rid, d as any);
    store[rid] = { ...(store as any)[rid], queueRank: idx + 1, updatedAt: now() };
  });

  writeStore(store);
  notifyDraftsChanged();
  try {
    void Promise.all(rebuilt.map((d) => safeUpsert(String((d as any).id), (store as any)[String((d as any).id)] ?? d))).then(
      (results) => {
        if (results.some((r) => r.closed)) notifyDraftsChanged();
      }
    );
  } catch {
  }
  return { ok: true as const };
}

export async function moveSoldJobToPosition(params: { id: string; targetPos: number; soldSnapshot?: QueueDraft[] }) {
  const sid = String(params.id);
  const store = readStore();

  if (Array.isArray(params.soldSnapshot)) {
    normalizeSoldRanksFromSnapshot(store, params.soldSnapshot);
  }

  const sold = soldQueueFromStore(store);
  const full = sold.map((d) => ({ ...d }));

  const lockedSlots = new Set<number>();
  const locked: QueueDraft[] = [];

  const holdSlots = new Set<number>();
  const holds: QueueDraft[] = [];
  const movable: QueueDraft[] = [];
  full.forEach((d, idx) => {
    if (isHold(d)) {
      holdSlots.add(idx);
      holds.push(d);
    } else if (isLockedSlot(d)) {
      lockedSlots.add(idx);
      locked.push(d);
    } else {
      movable.push(d);
    }
  });

  const movableSlots = full.map((_, idx) => idx).filter((idx) => !holdSlots.has(idx) && !lockedSlots.has(idx));
  const curFullIdx = full.findIndex((d) => String(d.id) === sid);
  if (curFullIdx === -1) return { ok: false as const, reason: "NOT_FOUND" as const };
  if (holdSlots.has(curFullIdx)) return { ok: false as const, reason: "IS_HOLD" as const };
  if (lockedSlots.has(curFullIdx)) return { ok: false as const, reason: "IS_LOCKED" as const };

  const desiredFullIdx = Math.max(0, Math.min(full.length - 1, Math.round(params.targetPos) - 1));
  if (lockedSlots.has(desiredFullIdx)) return { ok: false as const, reason: "TARGET_IS_LOCKED" as const };
  const desiredMovIdx = movableSlots.findIndex((idx) => idx === desiredFullIdx);
  if (desiredMovIdx === -1) return { ok: false as const, reason: "TARGET_IS_HOLD" as const };

  try {
    const min = Math.min(curFullIdx, desiredFullIdx);
    const max = Math.max(curFullIdx, desiredFullIdx);
    for (let i = min + 1; i <= max - 1; i++) {
      if (lockedSlots.has(i)) return { ok: false as const, reason: "LOCKED_BARRIER" as const };
    }
  } catch {
  }

  const from = movable.findIndex((d) => String(d.id) === sid);
  if (from === -1) return { ok: false as const, reason: "NOT_FOUND_MOVABLE" as const };

  const [picked] = movable.splice(from, 1);
  movable.splice(desiredMovIdx, 0, picked);

  const rebuilt: QueueDraft[] = new Array(full.length);
  let h = 0;
  let l = 0;
  let m = 0;
  for (let i = 0; i < rebuilt.length; i++) {
    rebuilt[i] = holdSlots.has(i) ? holds[h++] : lockedSlots.has(i) ? locked[l++] : movable[m++];
  }

  rebuilt.forEach((d, idx) => {
    const rid = String((d as any).id);
    ensureStoreEntry(store, rid, d as any);
    store[rid] = { ...(store as any)[rid], queueRank: idx + 1, updatedAt: now() };
  });

  writeStore(store);
  notifyDraftsChanged();
  try {
    void Promise.all(rebuilt.map((d) => safeUpsert(String((d as any).id), (store as any)[String((d as any).id)] ?? d))).then(
      (results) => {
        if (results.some((r) => r.closed)) notifyDraftsChanged();
      }
    );
  } catch {
  }
  return { ok: true as const };
}
