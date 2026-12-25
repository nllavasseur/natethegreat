"use client";

import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import { DEFAULT_WORKSPACE_ID, fetchCalendarEntries, fetchDraft, fetchDrafts, fetchQuotesEntries, patchEntriesStatus, resolveWorkspaceId, upsertDraft } from "@/lib/draftsStore";
import {
  deleteCanonicalJob,
  fetchCanonicalCalendarBlockouts,
  fetchCanonicalJobsWindow,
  fetchCanonicalQuoteSummaries,
  fetchCanonicalQuoteSummariesByIds,
  upsertCanonicalQuote
} from "@/lib/canonicalStore";
import { startChangePolling } from "@/lib/changePolling";
import { clearCalendarPlace, readCalendarReturn, saveCalendarPlace } from "@/lib/calendarPlace";
import { openInMaps } from "@/lib/maps";
import { keepAligned, pageScroller } from "@/lib/quotesPlace";
import { isPastEstimateAppointment } from "@/lib/quotesRange";
import { applyClosedJobs, findClosedJobs, isClosedStatus, saveClosedJobs, type ClosedJobs } from "@/lib/closedJobs";
import { searchItems } from "@/lib/search";
import { getCalendarDraftsSession, setCalendarDraftsSession } from "@/lib/sessionDraftsCache";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { createPortal, flushSync } from "react-dom";
import {
  adjustLaborDays as adjustLaborDaysPipeline,
  moveSoldJobRelative as moveSoldJobRelativePipeline,
  moveSoldJobToPosition as moveSoldJobToPositionPipeline,
  resetLaborDays as resetLaborDaysPipeline,
  setHoldDate as setHoldDatePipeline,
  setQueueLocked as setQueueLockedPipeline,
  toggleWeekendAllowed as toggleWeekendAllowedPipeline
} from "@/lib/queuePipeline";

const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const ESTIMATE_DOT_COLOR = "hsla(210, 96%, 66%, 0.92)";
const RESERVED_INSTALL_HUE_MIN = 195;
const RESERVED_INSTALL_HUE_MAX = 225;

const INSTALL_DOT_PALETTE: string[] = [
  "hsla(185, 92%, 50%, 0.80)",
  "hsla(275, 90%, 66%, 0.80)",
  "hsla(105, 78%, 50%, 0.80)",
  "hsla(235, 92%, 66%, 0.80)",
  "hsla(10, 92%, 62%, 0.80)",
  "hsla(255, 92%, 68%, 0.80)",
  "hsla(140, 78%, 48%, 0.80)",
  "hsla(315, 92%, 62%, 0.80)",
  "hsla(70, 84%, 55%, 0.80)",
  "hsla(335, 92%, 60%, 0.80)",
  "hsla(165, 86%, 48%, 0.80)",
  "hsla(45, 92%, 58%, 0.80)",
  "hsla(295, 90%, 64%, 0.80)",
  "hsla(28, 92%, 60%, 0.80)",
  "hsla(350, 92%, 60%, 0.80)"
];

function parseHueFromHsla(hsla: string) {
  const m = String(hsla).match(/hsla\((\s*[-\d.]+)/i);
  const hue = m ? Number(m[1]) : NaN;
  return Number.isFinite(hue) ? ((hue % 360) + 360) % 360 : NaN;
}

function isGreenHue(h: number) {
  return h >= 70 && h <= 170;
}

function isWarmHue(h: number) {
  // red/orange family
  return h >= 0 && h <= 55;
}

function hashInt(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return h;
}

function colorForInstallId(id: string) {
  const abs = Math.abs(hashInt(id));
  let hue = abs % 360;
  if (hue >= RESERVED_INSTALL_HUE_MIN && hue <= RESERVED_INSTALL_HUE_MAX) {
    hue = (hue + 48) % 360;
  }
  const sat = 74 + ((abs >> 8) % 22); // 74-95
  const light = 52 + ((abs >> 16) % 18); // 52-69
  const alpha = 0.62;
  return `hsla(${hue}, ${sat}%, ${light}%, ${alpha})`;
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function daysInMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function asBool(v: unknown) {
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

type BlockOut = {
  id: string;
  startIso: string;
  endIso: string;
  description: string;
  createdAt: number;
  unsynced?: boolean;
};

// Space between neighboring days in the day editor while swiping.
const DAY_GAP_PX = 8;

const BLOCKOUTS_REMOTE_ID = "vf_calendar_blockouts_v1";

const TASKS_REMOTE_ID = "vf_calendar_tasks_v1";

const CALENDAR_ENTRIES_CACHE_KEY = "vf_calendar_entries_cache_v2";

function readCalendarEntriesCache(key: string): DraftEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CALENDAR_ENTRIES_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    if (!parsed || typeof parsed !== "object") return [];
    const list = Array.isArray(parsed?.[key]) ? (parsed[key] as DraftEntry[]) : [];
    return (Array.isArray(list) ? list : []).filter((d) => d && typeof (d as any).id === "string");
  } catch {
    return [];
  }
}

function writeCalendarEntriesCache(key: string, list: DraftEntry[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(CALENDAR_ENTRIES_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : {};
    const next = parsed && typeof parsed === "object" ? { ...(parsed as any) } : {};
    next[key] = (Array.isArray(list) ? list : []).slice(0, 1200).map((d) => toCalendarDraftLite(d));
    next.updatedAt = Date.now();
    window.localStorage.setItem(CALENDAR_ENTRIES_CACHE_KEY, JSON.stringify(next));
  } catch {
  }
}

type CalendarTask = {
  id: string;
  atIso: string;
  description: string;
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number;
};

type DraftEntry = {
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

const CALENDAR_DRAFTS_CACHE_KEY = "vf_calendar_drafts_cache_v2";

function toCalendarDraftLite(d: DraftEntry): DraftEntry {
  // Keep only fields used by calendar calculations/rendering.
  // This avoids repeatedly carrying very large draft payloads (items, photos, etc.) through React state.
  return {
    id: String((d as any)?.id || ""),
    createdAt: Number((d as any)?.createdAt) || undefined,
    updatedAt: Number((d as any)?.updatedAt) || undefined,
    title: (d as any)?.title,
    customerName: (d as any)?.customerName,
    phoneNumber: (d as any)?.phoneNumber,
    customerPhone: (d as any)?.customerPhone,
    phone: (d as any)?.phone,
    projectAddress: (d as any)?.projectAddress,
    selectedStyle: (d as any)?.selectedStyle,
    segments: Array.isArray((d as any)?.segments) ? ((d as any).segments as any) : undefined,
    contract: (d as any)?.contract,
    status: (d as any)?.status,
    scheduledAt: (d as any)?.scheduledAt,
    estimateAssignee: (d as any)?.estimateAssignee,
    installDate: (d as any)?.installDate,
    startDate: (d as any)?.startDate,
    holdDate: (d as any)?.holdDate,
    laborDays: (() => {
      // Manual labor-days is the effective span when the auto field is empty/zero.
      const auto = Number((d as any)?.laborDays);
      const manual = Number((d as any)?.laborManualDays);
      return !(auto > 0) && manual > 0 ? manual : (d as any)?.laborDays;
    })(),
    laborManualDays: (d as any)?.laborManualDays,
    originalLaborDays: (d as any)?.originalLaborDays,
    allowSaturday: (d as any)?.allowSaturday,
    allowSunday: (d as any)?.allowSunday,
    calendarHidden: (d as any)?.calendarHidden,
    queueRank: (d as any)?.queueRank,
    queueLocked: (d as any)?.queueLocked,
    queueLockedAt: (d as any)?.queueLockedAt,
    // Small totals payload — soldQueue's $0 filter needs it or legit sold jobs
    // get silently dropped from the calendar.
    totals: (d as any)?.totals,
    persistedTotal: (d as any)?.persistedTotal
  } as DraftEntry;
}

function readCalendarDraftsCache(): DraftEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CALENDAR_DRAFTS_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const list = Array.isArray(parsed?.drafts) ? (parsed.drafts as DraftEntry[]) : [];
    return (Array.isArray(list) ? list : []).filter((d) => d && typeof (d as any).id === "string");
  } catch {
    return [];
  }
}

function writeCalendarDraftsCache(list: DraftEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CALENDAR_DRAFTS_CACHE_KEY,
      JSON.stringify({ updatedAt: Date.now(), drafts: (Array.isArray(list) ? list : []).map((d) => toCalendarDraftLite(d)) })
    );
  } catch {
    // ignore
  }
}

function patchCalendarDraftsCacheById(id: string, patch: Partial<DraftEntry>) {
  if (typeof window === "undefined") return;
  const sid = String(id || "").trim();
  if (!sid) return;
  try {
    const cached = readCalendarDraftsCache();
    let found = false;
    const next = (Array.isArray(cached) ? cached : []).map((d) => {
      if (String((d as any)?.id || "") !== sid) return d;
      found = true;
      return { ...(d as any), ...(patch as any), id: sid } as any;
    });
    if (!found) next.push({ ...(patch as any), id: sid } as any);
    writeCalendarDraftsCache(next as any);
  } catch {
  }
}

function readDraftStore(): Record<string, DraftEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("vf_estimate_drafts_v1");
    return raw ? (JSON.parse(raw) as Record<string, DraftEntry>) : {};
  } catch {
    return {};
  }
}

function readBlockOutStore(): BlockOut[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("vf_calendar_blockouts_v1");
    return raw ? (JSON.parse(raw) as BlockOut[]) : [];
  } catch {
    return [];
  }
}

function writeBlockOutStore(list: BlockOut[]) {
  try {
    window.localStorage.setItem("vf_calendar_blockouts_v1", JSON.stringify(list));
  } catch {
    // ignore
  }
}

function mergeBlockOutLists(localList: BlockOut[], remoteList: BlockOut[]) {
  const byId = new Map<string, BlockOut>();
  for (const b of Array.isArray(remoteList) ? remoteList : []) {
    const id = String((b as any)?.id || "");
    if (!id) continue;
    byId.set(id, b);
  }
  for (const b of Array.isArray(localList) ? localList : []) {
    const id = String((b as any)?.id || "");
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, b);
      continue;
    }
    const p = Number((prev as any)?.createdAt) || 0;
    const n = Number((b as any)?.createdAt) || 0;
    if (n >= p) byId.set(id, b);
  }
  return Array.from(byId.values());
}

const BLOCKOUTS_DELETED_KEY = "vf_calendar_blockouts_deleted_v1";

function readDeletedBlockOuts(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(BLOCKOUTS_DELETED_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function deleteBlockOutLocal(id: string) {
  const next = readBlockOutStore().filter((b) => b.id !== id);
  writeBlockOutStore(next);
  try {
    window.localStorage.setItem(BLOCKOUTS_DELETED_KEY, JSON.stringify({ ...readDeletedBlockOuts(), [id]: Date.now() }));
  } catch {
    // ignore
  }
  return next;
}

// Blockouts and tasks are each one shared document. Every save re-reads it and
// applies only this device's changes, so it can't erase the other person's.
let sharedListSaves: Promise<void> = Promise.resolve();
function queueSharedListSave(save: () => Promise<void>) {
  sharedListSaves = sharedListSaves.then(save).catch(() => {});
}

function saveBlockOutsRemote() {
  queueSharedListSave(async () => {
    const res = await fetchDraft({ id: BLOCKOUTS_REMOTE_ID });
    if (!res.ok) return;
    const deletedIds = { ...((res.draft as any)?.deletedIds ?? {}), ...readDeletedBlockOuts() };
    const unsynced = readBlockOutStore().filter((b) => b.unsynced);
    const blockOuts = mergeBlockOutLists(unsynced, (res.draft as any)?.blockOuts ?? [])
      .filter((b) => !deletedIds[b.id])
      .map(({ unsynced: _unsynced, ...b }) => b);
    const saved = await upsertDraft({
      id: BLOCKOUTS_REMOTE_ID,
      data: { id: BLOCKOUTS_REMOTE_ID, kind: "calendar_blockouts", blockOuts, deletedIds, updatedAt: Date.now() }
    });
    if (!saved.ok) return;
    const sent = new Set(unsynced.map((b) => b.id));
    writeBlockOutStore(readBlockOutStore().map((b) => (sent.has(b.id) ? { ...b, unsynced: undefined } : b)));
  });
}

function readTaskStore(): CalendarTask[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("vf_calendar_tasks_v1");
    const parsed = raw ? (JSON.parse(raw) as any) : [];
    const list = Array.isArray(parsed) ? (parsed as any[]) : [];
    return list
      .filter((t) => t && typeof t === "object")
      .map((t) => ({
        id: String((t as any).id || ""),
        atIso: String((t as any).atIso || ""),
        description: String((t as any).description || ""),
        createdAt: Number((t as any).createdAt) || 0,
        updatedAt: Number((t as any).updatedAt) || undefined,
        deletedAt: Number((t as any).deletedAt) || undefined
      }))
      .filter((t) => Boolean(t.id));
  } catch {
    return [];
  }
}

function writeTaskStore(list: CalendarTask[]) {
  try {
    window.localStorage.setItem("vf_calendar_tasks_v1", JSON.stringify(list));
  } catch {
    // ignore
  }
}

function saveTasksRemote() {
  queueSharedListSave(async () => {
    const res = await fetchDraft({ id: TASKS_REMOTE_ID });
    if (!res.ok) return;
    const tasks = mergeTaskLists(readTaskStore(), (res.draft as any)?.tasks ?? []);
    await upsertDraft({
      id: TASKS_REMOTE_ID,
      data: { id: TASKS_REMOTE_ID, kind: "calendar_tasks", tasks, updatedAt: Date.now() }
    });
  });
}

function hasUnsharedTasks(localList: CalendarTask[], remoteList: CalendarTask[]) {
  const ts = (t: CalendarTask) => Number(t.updatedAt ?? t.createdAt) || 0;
  const remoteTs = new Map(remoteList.map((t) => [String(t.id), ts(t)]));
  return localList.some((t) => ts(t) > (remoteTs.get(t.id) ?? -1));
}

function mergeTaskLists(localList: CalendarTask[], remoteList: CalendarTask[]) {
  const ts = (t: any) => Number((t as any)?.updatedAt ?? (t as any)?.createdAt ?? 0) || 0;
  const byId = new Map<string, CalendarTask>();
  for (const t of Array.isArray(remoteList) ? remoteList : []) {
    const id = String((t as any)?.id || "");
    if (!id) continue;
    byId.set(id, t);
  }
  for (const t of Array.isArray(localList) ? localList : []) {
    const id = String((t as any)?.id || "");
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, t);
      continue;
    }
    const p = ts(prev);
    const n = ts(t);
    if (n >= p) byId.set(id, t);
  }
  return Array.from(byId.values());
}

function notifyDraftsChanged() {
  try {
    window.dispatchEvent(new Event("vf-drafts-changed"));
  } catch {
    // ignore
  }
}

// List projections carry no lock columns, so absent lock fields mean "unknown",
// not "unlocked" (an explicit unlock is stored as queueLocked: false).
function pickQueueLock(preferred: DraftEntry, fallback: DraftEntry) {
  const known = preferred.queueLocked != null || preferred.queueLockedAt != null;
  const { queueLocked, queueLockedAt } = known ? preferred : fallback;
  return { queueLocked, queueLockedAt };
}

// Combines two remote copies of one job. The older copy only fills in fields the
// newer source doesn't carry; a date the newer one lists as empty was cleared.
function overlayNewer(older: DraftEntry, newer: DraftEntry): DraftEntry {
  const out: any = { ...older };
  for (const [k, v] of Object.entries(newer)) {
    const clearsDate =
      k === "holdDate" || k === "scheduledAt" || (!(older as any).canonicalJob && (k === "startDate" || k === "installDate"));
    if (v !== undefined || clearsDate) out[k] = v;
  }
  return { ...out, ...pickQueueLock(newer, older) };
}

function mergeDraftLists(local: DraftEntry[], remote: DraftEntry[]) {
  const byId = new Map<string, DraftEntry>();
  local.forEach((d) => {
    if (!d || !d.id) return;
    byId.set(String(d.id), { ...d });
  });
  remote.forEach((d) => {
    if (!d || !d.id) return;
    const id = String(d.id);
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, { ...d });
      return;
    }

    const prevTs = Number((prev as any).updatedAt ?? (prev as any).createdAt ?? 0) || 0;
    const nextTs = Number((d as any).updatedAt ?? (d as any).createdAt ?? 0) || 0;

    // Queue is the control center for SOLD jobs.
    // If local says a job is sold, always keep local queue-control fields so remote refresh cannot
    // reorder/snap-back position or duration.
    const localIsSold = (prev as any).status === "sold" && !(prev as any).calendarHidden;
    if (localIsSold && (nextTs <= prevTs || nextTs <= 0)) {
      const merged: any = { ...(prev as any) };

      // Prefer incoming display fields only when meaningful so local-lite copies
      // can't wipe remote-enriched UI fields (causes flicker).
      const setIfMeaningful = (key: string) => {
        const v = (d as any)[key];
        if (v == null) return;
        if (typeof v === "string") {
          if (!String(v).trim()) return;
          merged[key] = v;
          return;
        }
        if (typeof v === "object") {
          if (key === "selectedStyle") {
            const name = String((v as any)?.name || "").trim();
            if (!name) return;
          } else {
            if (Object.keys(v as any).length === 0) return;
          }
          merged[key] = v;
          return;
        }
        merged[key] = v;
      };

      setIfMeaningful("customerName");
      setIfMeaningful("title");
      setIfMeaningful("projectAddress");
      setIfMeaningful("phoneNumber");
      setIfMeaningful("selectedStyle");
      setIfMeaningful("scheduledAt");
      setIfMeaningful("estimateAssignee");

      // Carry over any other incoming keys (non-display) that are defined.
      try {
        Object.keys(d as any).forEach((k) => {
          if (merged[k] !== undefined) return;
          const v = (d as any)[k];
          if (v !== undefined) merged[k] = v;
        });
      } catch {
      }

      merged.status = (prev as any).status;
      merged.calendarHidden = (prev as any).calendarHidden;
      merged.queueRank = (prev as any).queueRank;
      merged.laborDays = (prev as any).laborDays;
      merged.originalLaborDays = (prev as any).originalLaborDays;
      merged.holdDate = (prev as any).holdDate;
      merged.allowSaturday = (prev as any).allowSaturday;
      merged.allowSunday = (prev as any).allowSunday;
      Object.assign(merged, pickQueueLock(prev, d));
      byId.set(id, merged as DraftEntry);
      return;
    }

    // Prefer whichever copy is newer; fall back to local if equal.
    if (nextTs > prevTs) byId.set(id, { ...prev, ...d, ...pickQueueLock(d, prev) });
  });
  return Array.from(byId.values());
}

const QUOTES_STATUS_CACHE_KEY = "vf_quotes_status_cache_v1";

function readQuotesStatusCache(): Record<string, { status?: DraftEntry["status"]; ts?: number }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QUOTES_STATUS_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, { status?: DraftEntry["status"]; ts?: number }>;
  } catch {
    return {};
  }
}

// The quotes page writes an authoritative local status cache on every status
// change. The draft store / remote rows can lag (silent write failures, stale
// merges), so the calendar must honor the same cache or a freshly-sold job can
// merge back to "pending" and drop out of the queue entirely.
function applyQuotesStatusCache(list: DraftEntry[]): DraftEntry[] {
  const cache = readQuotesStatusCache();
  return (Array.isArray(list) ? list : []).map((d) => {
    const id = String((d as any)?.id || "");
    if (!id) return d;
    const cached = cache[id];
    if (!cached || !cached.status) return d;
    const ts = Number((d as any)?.updatedAt ?? (d as any)?.createdAt ?? 0) || 0;
    if (!(Number(cached.ts) > ts)) return d;
    return {
      ...(d as any),
      status: cached.status,
      calendarHidden: cached.status === "sold" ? false : (d as any).calendarHidden,
      updatedAt: Math.max(ts, Number(cached.ts) || 0)
    } as DraftEntry;
  });
}

async function publishScheduledEstimates(params: { localList: DraftEntry[]; remoteList: DraftEntry[] }) {
  try {
    if (!supabaseConfigured) return;

    const remoteById = new Map<string, DraftEntry>();
    for (const d of Array.isArray(params.remoteList) ? params.remoteList : []) {
      const id = String((d as any)?.id || "");
      if (!id) continue;
      remoteById.set(id, d);
    }

    const pending: DraftEntry[] = [];
    for (const d of Array.isArray(params.localList) ? params.localList : []) {
      const id = String((d as any)?.id || "");
      if (!id) continue;
      const status = (d as any).status as DraftEntry["status"];
      if (status !== "estimate") continue;
      const scheduledAt = String((d as any).scheduledAt || "");
      if (!scheduledAt) continue;

      const remote = remoteById.get(id);
      const localTs = Number((d as any).updatedAt ?? (d as any).createdAt ?? 0) || 0;
      const remoteTs = Number((remote as any)?.updatedAt ?? (remote as any)?.createdAt ?? 0) || 0;
      if (!remote || localTs > remoteTs) pending.push(d);
    }

    // Publish in small batches to avoid tying up the main thread/network.
    for (let i = 0; i < pending.length; i += 6) {
      const batch = pending.slice(i, i + 6);
      await Promise.all(
        batch.map(async (d) => {
          try {
            const id = String((d as any)?.id || "");
            if (!id) return;
            await upsertDraft({ id, data: d });
          } catch {
          }
        })
      );
    }
  } catch {
  }
}

function toKey(d: Date) {
  // Use local date parts (not UTC) so the calendar doesn't shift days in different timezones/DST.
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatTimeLocal(iso: string) {
  try {
    const raw = String(iso || "").trim();
    // If we only have a date-only value (yyyy-mm-dd), do not render a time.
    // JS parses date-only as UTC midnight which shows the wrong local time (e.g. ~8pm).
    if (raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return "";
    const dt = new Date(raw);
    if (!Number.isFinite(dt.getTime())) return "";
    return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
  } catch {
    return "";
  }
}

function localNoonForIsoDate(isoDate: string) {
  const d = String(isoDate || "").slice(0, 10);
  return d ? new Date(d + "T12:00:00") : null;
}

function totalLfFromDraft(d: DraftEntry) {
  const segments = Array.isArray((d as any).segments) ? ((d as any).segments as Array<{ length: number }>) : [];
  return segments.reduce((sum, s) => sum + (Number(s.length) || 0), 0);
}

function openContractPreview(d: DraftEntry) {
  try {
    try {
      if (d && (d as any).contract) window.localStorage.setItem("vf_contract_preview_v1", JSON.stringify((d as any).contract));
    } catch {
    }
    const id = String((d as any).id || "").trim();
    window.location.assign(`/estimates/contract${id ? `?draft=${encodeURIComponent(id)}` : ""}`);
  } catch {
    // ignore
  }
}

function markDraftComplete(id: string, fallback?: DraftEntry) {
  try {
    const store = readDraftStore();
    if (!(store as any)[id]) {
      if (!fallback) return;
      (store as any)[id] = { ...(fallback as any), id };
    }
    (store as any)[id] = {
      ...(store as any)[id],
      status: "complete",
      calendarHidden: true,
      updatedAt: Date.now()
    };
    window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
    try {
      void upsertCanonicalQuote({ id, data: (store as any)[id] });
    } catch {
    }
    try {
      void upsertDraft({ id, data: (store as any)[id] });
    } catch {
    }
    // The fat drafts upsert can fail — write the tiny status projections
    // directly or other devices keep seeing this job as sold.
    try {
      void patchEntriesStatus({ id, status: "complete", calendarHidden: true });
    } catch {
    }
    // A leftover canonical job row forces the job to keep rendering as
    // scheduled on every device — remove it when completing.
    try {
      void deleteCanonicalJob({ quoteId: id });
    } catch {
    }
    notifyDraftsChanged();
  } catch {
  }
}

function computeSpanDays(laborDays: unknown) {
  const n = Number(laborDays);
  const roundedHalf = Number.isFinite(n) && n > 0 ? Math.ceil(n * 2) / 2 : 0.5;
  return Math.max(1, Math.ceil(roundedHalf));
}

function addDays(d: Date, days: number) {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

function isWeekend(d: Date) {
  const day = d.getDay();
  return day === 0 || day === 6;
}

function nextWorkday(d: Date) {
  let cur = startOfDay(d);
  while (isWeekend(cur)) cur = addDays(cur, 1);
  return cur;
}

function workdaySequence(start: Date, count: number) {
  const days: Date[] = [];
  let cur = nextWorkday(start);
  while (days.length < count) {
    if (!isWeekend(cur)) days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

function intersectsMonth(start: Date, end: Date, monthStart: Date) {
  const monthEndExclusive = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  return start.getTime() < monthEndExclusive.getTime() && end.getTime() >= monthStart.getTime();
}

export default function CalendarPage() {
  const [cursor, setCursor] = React.useState(() => new Date());
  const [selected, setSelected] = React.useState(() => new Date());
  const [dayPreviewOpen, setDayPreviewOpen] = React.useState(false);
  const suppressDayPreviewOpenUntilRef = React.useRef(0);
  const localMutationEpochRef = React.useRef(0);
  const [pendingSaveById, setPendingSaveById] = React.useState<Record<string, { startedAt: number; op: string }>>({});
  const [saveErrorById, setSaveErrorById] = React.useState<Record<string, string>>({});
  const [drafts, setDrafts] = React.useState<DraftEntry[]>(() => getCalendarDraftsSession<DraftEntry[]>() ?? []);

  // Status-cache-patched view of drafts for queue/scheduling math so a
  // locally-authoritative status (e.g. just marked sold) cannot be reverted
  // by a stale remote row before the draft store catches up.
  // Finished jobs never belong on the calendar, even if a copy still has a date.
  const draftsPatched = React.useMemo(
    () => applyQuotesStatusCache(drafts).map((d) => (isClosedStatus(d.status) ? { ...d, calendarHidden: true } : d)),
    [drafts]
  );
  const [blockOuts, setBlockOuts] = React.useState<BlockOut[]>([]);
  const [portalReady, setPortalReady] = React.useState(false);
  const [blockOpen, setBlockOpen] = React.useState(false);
  const [blockStart, setBlockStart] = React.useState("");
  const [blockEnd, setBlockEnd] = React.useState("");
  const [blockDesc, setBlockDesc] = React.useState("");
  const [tasks, setTasks] = React.useState<CalendarTask[]>([]);
  const [taskOpen, setTaskOpen] = React.useState(false);
  const [taskDate, setTaskDate] = React.useState("");
  const [taskTime, setTaskTime] = React.useState("");
  const [taskDesc, setTaskDesc] = React.useState("");
  const [estimateFormOpen, setEstimateFormOpen] = React.useState(false);
  const [efEditId, setEfEditId] = React.useState<string | null>(null);
  const [efName, setEfName] = React.useState("");
  const [efAddress, setEfAddress] = React.useState("");
  const [efPhone, setEfPhone] = React.useState("");
  const [efEmail, setEfEmail] = React.useState("");
  const [efTime, setEfTime] = React.useState("18:00");
  const [efAssignee, setEfAssignee] = React.useState("");
  const [calMoveTarget, setCalMoveTarget] = React.useState<{ type: "estimate" | "job"; id: string } | null>(null);
  const [calMoveCursor, setCalMoveCursor] = React.useState<Date>(() => new Date());
  const [syncDiag, setSyncDiag] = React.useState(() => ({
    supabaseConfigured,
    blockouts: { ok: false as boolean, count: 0 as number, error: "" as string },
    tasks: { ok: false as boolean, count: 0 as number, error: "" as string }
  }));
  const blockStartInputRef = React.useRef<HTMLInputElement | null>(null);
  const blockEndInputRef = React.useRef<HTMLInputElement | null>(null);
  const blockDescInputRef = React.useRef<HTMLInputElement | null>(null);
  const [queueOpen, setQueueOpen] = React.useState(false);
  const [moveOpenId, setMoveOpenId] = React.useState<string | null>(null);
  const [movePreviewPos, setMovePreviewPos] = React.useState<number | null>(null);
  const [moveError, setMoveError] = React.useState<string>("");
  const [moveSaving, setMoveSaving] = React.useState(false);
  const [holdOpenId, setHoldOpenId] = React.useState<string | null>(null);
  const [holdDraftIso, setHoldDraftIso] = React.useState<string>("");
  const [highlightQueueId, setHighlightQueueId] = React.useState<string | null>(null);
  const highlightTimeoutRef = React.useRef<number | null>(null);
  const queueListRef = React.useRef<HTMLDivElement | null>(null);
  const queueAnchorRef = React.useRef<{ id: string; anchorTop: number } | null>(null);
  const completesBackfillAtRef = React.useRef(0);
  const debouncedRefreshFnRef = React.useRef<(() => void) | null>(null);
  const remoteRefreshInFlightRef = React.useRef(false);
  const remoteRetryCountRef = React.useRef(0);
  const remoteRefreshQueuedRef = React.useRef(false);

  React.useEffect(() => {
    try {
      if (Array.isArray(drafts) && drafts.length) setCalendarDraftsSession(drafts);
    } catch {
    }
  }, [drafts]);

  const withTimeout = React.useCallback(async <T,>(p: Promise<T>, ms: number) => {
    return await Promise.race([
      p,
      new Promise<T>((_resolve, reject) => {
        window.setTimeout(() => reject(new Error("timeout")), ms);
      })
    ]);
  }, [cursor]);

  const monthStart = React.useMemo(() => startOfMonth(cursor), [cursor]);
  const monthDays = React.useMemo(() => daysInMonth(cursor), [cursor]);
  const firstDow = monthStart.getDay();

  const label = monthStart.toLocaleString(undefined, { month: "long", year: "numeric" });
  const today = new Date();
  const todayKey = toKey(today);
  // Keyed by day: a new identity per render would rerun every queue effect.
  const today0 = React.useMemo(() => startOfDay(new Date(todayKey + "T12:00:00")), [todayKey]);

  const requestOpenDayPreview = React.useCallback(() => {
    if (Date.now() < suppressDayPreviewOpenUntilRef.current) return;
    setDayPreviewOpen(true);
  }, [drafts]);

  const setQueueLocked = React.useCallback((id: string, locked: boolean, startIso?: string, fallback?: DraftEntry) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "lock" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });
    return (async () => {
      const res = await setQueueLockedPipeline({ id: sid, locked, startIso, fallback: fallback as any });
      setPendingSaveById((prev) => {
        const next: any = { ...(prev as any) };
        delete next[sid];
        return next;
      });
      if (!res.ok) return;
      if ((res as any).remoteOk === false) {
        const r = (res as any).remote;
        const reason = String(r?.draftReason || r?.canonicalReason || "REMOTE_SAVE_FAILED");
        setSaveErrorById((prev) => ({ ...(prev as any), [sid]: reason }));
      } else {
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          delete next[sid];
          return next;
        });
      }
      setDrafts((prev) => {
        const nextOne = { ...(res.draft as any) };
        const idx = prev.findIndex((d) => String(d.id) === sid);
        if (idx >= 0) return prev.map((d) => (String(d.id) === sid ? { ...(d as any), ...(nextOne as any) } : d));
        return [...prev, nextOne as any];
      });
    })();
  }, [drafts]);

  const requestCloseDayPreview = React.useCallback(() => {
    suppressDayPreviewOpenUntilRef.current = Date.now() + 450;
    setDayPreviewOpen(false);
  }, [cursor]);

  React.useEffect(() => {
    let cancelled = false;

    const cursorMonthStart = startOfMonth(cursor);
    const windowStart = new Date(cursorMonthStart);
    windowStart.setDate(windowStart.getDate() - 45);
    const windowEnd = new Date(cursorMonthStart);
    windowEnd.setMonth(windowEnd.getMonth() + 1);
    windowEnd.setDate(windowEnd.getDate() + 45);
    const windowStartIso = toKey(windowStart);
    const windowEndIso = toKey(windowEnd);
    const windowKey = `${windowStartIso}_${windowEndIso}`;

    const readLocalLiteList = () => {
      try {
        const cachedDrafts = readCalendarDraftsCache();
        const cachedEntries = readCalendarEntriesCache(windowKey);

        const draftsOk = Array.isArray(cachedDrafts) && cachedDrafts.length;
        const entriesOk = Array.isArray(cachedEntries) && cachedEntries.length;

        if (draftsOk && entriesOk) {
          return mergeDraftLists(
            cachedDrafts.map((d) => ({ ...(d as any) })),
            cachedEntries.map((d) => ({ ...(d as any) }))
          );
        }
        if (draftsOk) return cachedDrafts.map((d) => ({ ...(d as any) }));
        if (entriesOk) return cachedEntries.map((d) => ({ ...(d as any) }));
      } catch {
      }
      return [] as DraftEntry[];
    };

    const refreshLocal = () => {
      try {
        // Fast path: seed UI from lightweight cache so the calendar can render immediately.
        const cached = readCalendarDraftsCache();
        if (!cancelled && Array.isArray(cached) && cached.length)
          setDrafts((prev) => {
            const prevList = Array.isArray(prev) ? prev : [];
            if (prevList.length > 0) return prevList;
            return cached;
          });
      } catch {
      }

      try {
        // Extra-fast path: if available, seed the visible window from a smaller calendar-specific cache.
        const cachedEntries = readCalendarEntriesCache(windowKey);
        if (!cancelled && Array.isArray(cachedEntries) && cachedEntries.length) setDrafts((prev) => {
          if (Array.isArray(prev) && prev.length > 0) return prev;
          return cachedEntries;
        });
      } catch {
      }
      try {
        const localBlocks = readBlockOutStore();
        if (!cancelled) setBlockOuts(localBlocks);
      } catch {
      }
      try {
        const localTasks = readTaskStore();
        if (!cancelled) setTasks(localTasks);
      } catch {
      }
    };

    const hydrateLocalFull = () => {
      // Heavy path: parse the full drafts store after initial paint.
      try {
        const store = readDraftStore();
        const localDrafts = Object.values(store).map((d) => toCalendarDraftLite(d));
        if (!cancelled)
          setDrafts((prev) => {
            const prevList = Array.isArray(prev) ? prev : [];
            if (prevList.length === 0) return localDrafts;
            const merged = mergeDraftLists(localDrafts as any, prevList as any);
            return (Array.isArray(merged) ? merged : []) as any;
          });
        try {
          writeCalendarDraftsCache(localDrafts);
        } catch {
        }
      } catch {
      }
    };

    const refreshRemote = async () => {
      if (remoteRefreshInFlightRef.current) {
        remoteRefreshQueuedRef.current = true;
        return;
      }
      remoteRefreshInFlightRef.current = true;

      const refreshStartedAt = Date.now();

      // Do remote fetch/merge in the background. On poor service this can take a while,
      // but the UI should already be populated from localStorage.
      const localList = readLocalLiteList();
      const localBlocks = readBlockOutStore();
      const localTasks = readTaskStore();

      let remoteList: DraftEntry[] = [];
      let remoteListOk = false;
      let remoteBlocks: BlockOut[] = [];
      let remoteDeletedBlocks: Record<string, number> = {};
      let remoteTasks: CalendarTask[] = [];
      let remoteBlocksOk = false;
      let remoteTasksOk = false;
      let remoteBlocksErr = "";
      let remoteTasksErr = "";
      let remoteQuotesOk = false;
      let remoteCanonOk = false;
      let closedJobs: ClosedJobs = new Map();

      // Prefer fast calendar snapshot if available; it fetches only the visible window + sold queue.
      try {
        const snapshot = await withTimeout(fetchCalendarEntries({ windowStartIso, windowEndIso }), 3500);
        if ((snapshot as any)?.ok && Array.isArray((snapshot as any)?.drafts)) {
          remoteList = ((snapshot as any).drafts as DraftEntry[]) || [];
          remoteListOk = true;
        }
      } catch {
      }

      // Canonical scheduling path: jobs is the only source of truth for scheduled work.
      // Merge these into remoteList so scheduled installs always render even if legacy snapshots are stale.
      try {
        const jobsRes = await withTimeout(fetchCanonicalJobsWindow({ windowStartIso, windowEndIso }) as any, 3000);
        if ((jobsRes as any)?.ok && Array.isArray((jobsRes as any)?.jobs) && (jobsRes as any).jobs.length > 0) {
          const jobs = (jobsRes as any).jobs as Array<{ quote_id: string; start_date: string; duration_half_days: number }>;
          const jobQuoteIds = jobs.map((j) => String((j as any)?.quote_id || "").trim()).filter(Boolean);

          let canonQuotes: any[] = [];
          try {
            const qRes = await withTimeout(fetchCanonicalQuoteSummariesByIds({ quoteIds: jobQuoteIds }) as any, 3000);
            if ((qRes as any)?.ok && Array.isArray((qRes as any)?.quotes)) canonQuotes = (qRes as any).quotes as any[];
          } catch {
            canonQuotes = [];
          }

          const byId = new Map<string, any>();
          for (const q of canonQuotes) {
            const id = String((q as any)?.id || "");
            if (!id) continue;
            byId.set(id, q);
          }

          // For any job whose quote isn't returned by canonical quotes yet, fall back to legacy drafts.
          const missing = jobQuoteIds.filter((id) => !byId.has(id));
          for (const id of missing) {
            try {
              const dr = await withTimeout(fetchDraft({ id }), 2500);
              if ((dr as any)?.ok && (dr as any)?.draft) byId.set(id, (dr as any).draft);
            } catch {
            }
          }

          const scheduledDrafts: DraftEntry[] = jobs
            .map((j) => {
              const qid = String((j as any)?.quote_id || "").trim();
              if (!qid) return null;
              const base = byId.get(qid);
              if (!base) return null;
              const sd = String((j as any)?.start_date || "").slice(0, 10);
              const dh = Number((j as any)?.duration_half_days);
              return toCalendarDraftLite({
                ...(base as any),
                id: qid,
                status: (base as any)?.status ?? "sold",
                calendarHidden: isClosedStatus((base as any)?.status) ? (base as any)?.calendarHidden : false,
                startDate: sd,
                installDate: sd,
                canonicalJob: true,
                jobDurationHalfDays: Number.isFinite(dh) && dh > 0 ? Math.round(dh) : undefined,
                // Preserve laborDays for span computation.
                laborDays: (base as any)?.laborDays
              } as any);
            })
            .filter(Boolean) as any;

          if (scheduledDrafts.length > 0) {
            remoteList = mergeDraftLists(remoteList, scheduledDrafts as any);
            remoteListOk = true;
          }
        }
      } catch {
      }

      // Backfill completes/older drafts on a slower path so they still appear eventually.
      // This is intentionally not awaited; it updates drafts in-place when it finishes.
      const backfillCompletes = () => {
        void (async () => {
          try {
            try {
              if (document.visibilityState !== "visible") return;
            } catch {
            }

            const now = Date.now();
            const cooldownMs = 10 * 60 * 1000;
            if (now - completesBackfillAtRef.current < cooldownMs) return;
            completesBackfillAtRef.current = now;

            const res = await withTimeout(fetchDrafts({ limit: 700 }), 12000);
            if (!(res as any)?.ok) return;

            const latestStore = readDraftStore();
            const latestLocalList = Object.values(latestStore).map((d) => ({ ...d }));
            const mergedAll = mergeDraftLists(latestLocalList, ((res as any).drafts as DraftEntry[]) || []);
            const mergedAllLite = (Array.isArray(mergedAll) ? mergedAll : []).map((d) => toCalendarDraftLite(d));
            if (!cancelled) {
              setDrafts((prev) => {
                const prevList = Array.isArray(prev) ? prev : [];
                const merged = mergeDraftLists(mergedAllLite as any, prevList as any);
                return (Array.isArray(merged) ? merged : []) as any;
              });
            }
          } catch {
          }
        })();
      };

      try {
        const draftsBackfillPromise = remoteListOk
          ? withTimeout(fetchDrafts({ limit: 700 }), 4500).catch(() => ({ ok: false, drafts: [] as any[] } as any))
          : Promise.resolve({ ok: false, drafts: [] as any[] } as any);

        const [draftsRes, quotesRes, canonQuotesRes, draftsBackfillRes, blocksRes, tasksRes, canonBlocksRes] = await Promise.all([
          // Limit drafts fetch to keep calendar responsive.
          // Calendar only needs a rolling window of recent drafts + sold queue.
          remoteListOk ? Promise.resolve({ ok: true, drafts: remoteList } as any) : withTimeout(fetchDrafts({ limit: 450 }), 4500),
          withTimeout(fetchQuotesEntries({ limit: 900 }) as any, 4500).catch(() => ({ ok: false, drafts: [] as any[] } as any)),
          withTimeout(fetchCanonicalQuoteSummaries({ limit: 900 }) as any, 3500).catch(() => ({ ok: false, quotes: [] as any[] } as any)),
          draftsBackfillPromise,
          withTimeout(fetchDraft({ id: BLOCKOUTS_REMOTE_ID }), 4500),
          withTimeout(fetchDraft({ id: TASKS_REMOTE_ID }), 4500),
          withTimeout(fetchCanonicalCalendarBlockouts() as any, 2500)
        ]);

        remoteList = (draftsRes as any)?.ok ? ((draftsRes as any)?.drafts as DraftEntry[]) : remoteList;

        const draftsBackfillList: DraftEntry[] =
          Boolean((draftsBackfillRes as any)?.ok) && Array.isArray((draftsBackfillRes as any)?.drafts)
            ? (((draftsBackfillRes as any).drafts as DraftEntry[]) || [])
            : [];

        // Ensure the remote draft list incorporates newer status changes that may not be present
        // in calendar snapshots (e.g. completion / status toggles).
        if (draftsBackfillList.length > 0) {
          try {
            remoteList = mergeDraftLists(remoteList, draftsBackfillList as any);
            remoteListOk = true;
          } catch {
          }
        }

        try {
          // Every source can lag, so for each job the newest copy decides its
          // status. Looking only at "sold" rows would let a stale one hide a
          // newer "complete" and bring finished jobs back.
          const ts = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
          remoteQuotesOk = Boolean((quotesRes as any)?.ok) && Array.isArray((quotesRes as any)?.drafts);
          remoteCanonOk = Boolean((canonQuotesRes as any)?.ok) && Array.isArray((canonQuotesRes as any)?.quotes);

          closedJobs = findClosedJobs([
            ...(remoteQuotesOk ? (quotesRes as any).drafts : []),
            ...(remoteCanonOk ? (canonQuotesRes as any).quotes : [])
          ]);

          const newestById = new Map<string, DraftEntry>();
          for (const d of [
            ...(Array.isArray(remoteList) ? remoteList : []),
            ...(remoteQuotesOk ? ((quotesRes as any).drafts as DraftEntry[]) : []),
            ...(remoteCanonOk ? ((canonQuotesRes as any).quotes as DraftEntry[]) : [])
          ]) {
            const id = String(d?.id || "");
            if (!id) continue;
            const prev = newestById.get(id);
            newestById.set(id, !prev ? d : ts(d) > ts(prev) ? overlayNewer(prev, d) : overlayNewer(d, prev));
          }
          if (newestById.size > 0) {
            remoteList = applyClosedJobs(Array.from(newestById.values()), closedJobs);
            remoteListOk = true;
          }
        } catch {
        }

        remoteBlocksOk = Boolean((blocksRes as any)?.ok);
        if (!remoteBlocksOk) remoteBlocksErr = String((blocksRes as any)?.reason || "");
        remoteBlocks = Array.isArray((blocksRes as any)?.draft?.blockOuts) ? ((blocksRes as any).draft.blockOuts as BlockOut[]) : [];

        remoteDeletedBlocks = (blocksRes as any)?.draft?.deletedIds ?? {};

        remoteTasksOk = Boolean((tasksRes as any)?.ok);
        if (!remoteTasksOk) remoteTasksErr = String((tasksRes as any)?.reason || "");
        remoteTasks = Array.isArray((tasksRes as any)?.draft?.tasks) ? ((tasksRes as any).draft.tasks as CalendarTask[]) : [];

        // Canonical blockouts overrides legacy reserved-draft list when available.
        if ((canonBlocksRes as any)?.ok && Array.isArray((canonBlocksRes as any)?.blockouts)) {
          try {
            const canon = (canonBlocksRes as any).blockouts as any[];
            const mapped = canon
              .map((b) => {
                const id = String((b as any)?.id || "");
                const s = String((b as any)?.start_date || "").slice(0, 10);
                const e = String((b as any)?.end_date || "").slice(0, 10);
                if (!id || !s || !e) return null;
                return {
                  id,
                  startIso: s,
                  endIso: e,
                  description: String((b as any)?.description || ""),
                  createdAt: Date.now()
                } as BlockOut;
              })
              .filter(Boolean) as BlockOut[];
            if (mapped.length > 0) {
              remoteBlocks = mapped;
              remoteBlocksOk = true;
              remoteBlocksErr = "";
            }
          } catch {
          }
        }
      } catch (e) {
        // ignore (offline/slow). Keep local data.
        const msg = String((e as any)?.message || e || "");
        if (msg === "timeout") {
          remoteBlocksErr = remoteBlocksErr || "timeout";
          remoteTasksErr = remoteTasksErr || "timeout";
        } else {
          remoteBlocksErr = remoteBlocksErr || msg;
          remoteTasksErr = remoteTasksErr || msg;
        }
      }

      // Re-read local store right before merge so recent local mutations (toggles, locks, moves)
      // can't be overwritten by a stale snapshot captured before the remote fetch finished.
      saveClosedJobs(closedJobs);
      const latestLocalList = applyClosedJobs((() => {
        try {
          // If there was a recent local mutation, prefer the authoritative local draft store.
          // Calendar-specific caches can lag behind queuePipeline writes and cause UI to bounce.
          if (Date.now() - localMutationEpochRef.current < 8000) {
            const store = readDraftStore();
            return Object.values(store).map((d) => toCalendarDraftLite(d));
          }
        } catch {
        }
        return readLocalLiteList();
      })(), closedJobs);

      const merged = mergeDraftLists(latestLocalList, remoteList);

      const mergedLite = (Array.isArray(merged) ? merged : []).map((d) => toCalendarDraftLite(d));

      if (refreshStartedAt < localMutationEpochRef.current) {
        remoteRefreshInFlightRef.current = false;
        remoteRefreshQueuedRef.current = false;
        window.setTimeout(() => void refreshRemote(), 0);
        return;
      }

      if (!cancelled) setDrafts(mergedLite);

      // If remote has a newer authoritative copy of queue/status metadata, patch it back into the
      // local draft store so stale local SOLD entries don't keep reasserting on future loads.
      try {
        if (Date.now() - localMutationEpochRef.current > 9000) {
          const store = readDraftStore();
          const ts = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
          let changed = false;

          (Array.isArray(remoteList) ? remoteList : []).forEach((r: any) => {
            const id = String(r?.id || "");
            if (!id) return;
            const l = (store as any)[id];
            if (!l) return;
            const rTs = ts(r);
            const lTs = ts(l);
            if (!(rTs > 0 && rTs > lTs)) return;

            const next: any = { ...(l as any) };
            const setIfDefined = (k: string) => {
              if ((r as any)[k] !== undefined) next[k] = (r as any)[k];
            };

            setIfDefined("status");
            setIfDefined("calendarHidden");
            setIfDefined("queueRank");
            setIfDefined("laborDays");
            setIfDefined("originalLaborDays");
            if ("holdDate" in r) next.holdDate = r.holdDate;
            setIfDefined("allowSaturday");
            setIfDefined("allowSunday");
            setIfDefined("queueLocked");
            setIfDefined("queueLockedAt");
            setIfDefined("updatedAt");

            (store as any)[id] = next;
            changed = true;
          });

          if (changed) {
            try {
              window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
            } catch {
            }
          }
        }
      } catch {
      }

      // Local→remote reconcile: rows this device changed locally (cleared,
      // completed, re-hidden) whose fat drafts upsert never landed still say
      // "sold" remotely — every other device keeps resurrecting them. Push the
      // slim status projection where the local store is strictly newer.
      try {
        if (remoteListOk && Date.now() - localMutationEpochRef.current > 9000) {
          const store = readDraftStore();
          const remoteByIdPush = new Map<string, any>();
          (Array.isArray(remoteList) ? remoteList : []).forEach((r: any) => {
            const id = String(r?.id || "");
            if (id) remoteByIdPush.set(id, r);
          });
          let pushed = 0;
          for (const l of Object.values(store)) {
            if (pushed >= 12) break;
            const id = String((l as any)?.id || "");
            if (!id || id.startsWith("vf_calendar_")) continue;
            const r = remoteByIdPush.get(id);
            if (!r) continue;
            const lTs = Number((l as any)?.updatedAt ?? (l as any)?.createdAt ?? 0) || 0;
            const rTs = Number((r as any)?.updatedAt ?? (r as any)?.createdAt ?? 0) || 0;
            if (!(lTs > rTs && lTs > 0)) continue;
            const lStatus = String((l as any)?.status || "").trim();
            const rStatus = String((r as any)?.status || "").trim();
            const lHidden = Boolean((l as any)?.calendarHidden);
            const rHidden = Boolean((r as any)?.calendarHidden);
            if (lStatus === rStatus && lHidden === rHidden) continue;
            // Reopening only happens on the Quotes page, which saves it there.
            if (lStatus === "sold" && isClosedStatus(rStatus)) continue;
            pushed += 1;
            try {
              void patchEntriesStatus({ id, status: lStatus || rStatus || "estimate", calendarHidden: lHidden });
            } catch {
            }
            // A locally-cleared/complete job must not stay scheduled via canonical jobs.
            if (lHidden || lStatus === "complete" || lStatus === "void") {
              try {
                void deleteCanonicalJob({ quoteId: id });
              } catch {
              }
            }
          }
        }
      } catch {
      }

      try {
        const remoteById = new Map<string, any>();
        (Array.isArray(remoteList) ? remoteList : []).forEach((d: any) => {
          const id = String(d?.id || "");
          if (!id) return;
          remoteById.set(id, d);
        });
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          Object.keys(next).forEach((id) => {
            const r = remoteById.get(String(id));
            if (!r) return;
            const l = (Array.isArray(latestLocalList) ? latestLocalList : []).find((d: any) => String(d?.id || "") === String(id));
            const rTs = Number((r as any)?.updatedAt ?? (r as any)?.createdAt ?? 0) || 0;
            const lTs = Number((l as any)?.updatedAt ?? (l as any)?.createdAt ?? 0) || 0;
            if (rTs >= lTs && rTs > 0) delete next[id];
          });
          return next;
        });
      } catch {
      }
      try {
        writeCalendarDraftsCache(mergedLite);
      } catch {
      }

      try {
        if (remoteListOk && Array.isArray(remoteList) && remoteList.length > 0) {
          writeCalendarEntriesCache(windowKey, remoteList);
        }
      } catch {
      }

      // After the fast path sets the calendar, kick off a slower backfill for completes.
      backfillCompletes();

      const latestLocalBlocks = readBlockOutStore();
      const latestLocalTasks = readTaskStore();

      const deletedBlocks = { ...remoteDeletedBlocks, ...readDeletedBlockOuts() };
      const mergedBlocks = mergeBlockOutLists(latestLocalBlocks, remoteBlocks).filter((b) => !deletedBlocks[b.id]);
      // Retry changes made here whose upload never landed.
      if (remoteBlocksOk && (latestLocalBlocks.some((b) => b.unsynced) || remoteBlocks.some((b) => deletedBlocks[b.id])))
        saveBlockOutsRemote();
      try {
        writeBlockOutStore(mergedBlocks);
      } catch {
      }
      if (!cancelled) setBlockOuts(mergedBlocks);

      const mergedTasks = mergeTaskLists(latestLocalTasks, remoteTasks);
      if (remoteTasksOk && hasUnsharedTasks(latestLocalTasks, remoteTasks)) saveTasksRemote();
      try {
        writeTaskStore(mergedTasks);
      } catch {
      }
      if (!cancelled) setTasks(mergedTasks);

      try {
        if (!cancelled) {
          setSyncDiag({
            supabaseConfigured,
            blockouts: { ok: remoteBlocksOk, count: remoteBlocks.length, error: remoteBlocksErr },
            tasks: { ok: remoteTasksOk, count: remoteTasks.length, error: remoteTasksErr }
          });
        }
      } catch {
      }

      remoteRefreshInFlightRef.current = false;

      // Any remote source that timed out left the calendar on the stale local
      // snapshot. Retry with backoff instead of staying stale until a manual
      // refresh — critical on phones with slow connections.
      const remoteIncomplete =
        !(remoteListOk && remoteQuotesOk && remoteCanonOk && remoteBlocksOk && remoteTasksOk);
      if (remoteIncomplete && !cancelled) {
        const attempt = (remoteRetryCountRef.current += 1);
        if (attempt <= 6) {
          window.setTimeout(() => void refreshRemote(), Math.min(20000, 4000 * attempt));
        }
      } else {
        remoteRetryCountRef.current = 0;
      }

      if (remoteRefreshQueuedRef.current) {
        remoteRefreshQueuedRef.current = false;
        window.setTimeout(() => void refreshRemote(), 0);
      }
    };

    const refresh = () => {
      refreshLocal();
      window.setTimeout(() => void refreshRemote(), 0);
    };

    refresh();

    // Defer full local parse until after first paint, and only when calendar caches are empty.
    try {
      const cached = readCalendarDraftsCache();
      const cachedEntries = readCalendarEntriesCache(windowKey);
      const shouldHydrate = !(Array.isArray(cached) && cached.length) && !(Array.isArray(cachedEntries) && cachedEntries.length);
      if (shouldHydrate) window.setTimeout(() => hydrateLocalFull(), 0);
    } catch {
      window.setTimeout(() => hydrateLocalFull(), 0);
    }

    const requestRefresh = (() => {
      const cooldownMs = 4000;
      let lastAt = 0;
      let t: any = null;
      let pending = false;

      const run = () => {
        if (cancelled) return;
        lastAt = Date.now();
        pending = false;
        refresh();
      };

      return () => {
        if (cancelled) return;
        pending = true;
        const now = Date.now();
        const dt = now - lastAt;
        if (dt >= cooldownMs && !remoteRefreshInFlightRef.current) {
          if (t) {
            window.clearTimeout(t);
            t = null;
          }
          run();
          return;
        }
        if (t) return;
        const wait = Math.max(150, cooldownMs - Math.max(0, dt));
        t = window.setTimeout(() => {
          t = null;
          if (cancelled) return;
          if (!pending) return;
          run();
        }, wait);
      };
    })();

    debouncedRefreshFnRef.current = requestRefresh;

    let realtimeChannel: any = null;
    try {
      if (supabaseConfigured) {
        const workspaceId = resolveWorkspaceId();
        realtimeChannel = supabase
          .channel(`vf-calendar-${windowKey}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "vf_jobs",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestRefresh()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "vf_quotes",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestRefresh()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "drafts",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestRefresh()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "vf_calendar_blockouts",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestRefresh()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "calendar_entries",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestRefresh()
          )
          .subscribe();
      }
    } catch {
      realtimeChannel = null;
    }

    const onVisibility = () => {
      try {
        if (document.visibilityState === "visible") requestRefresh();
      } catch {
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    const pollId = !supabaseConfigured
      ? window.setInterval(() => {
          try {
            if (document.visibilityState === "visible") requestRefresh();
          } catch {
          }
        }, 120000)
      : null;

    const stopPolling = startChangePolling(() => requestRefresh());

    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== "vf_estimate_drafts_v1" && e.key !== "vf_calendar_blockouts_v1" && e.key !== "vf_calendar_tasks_v1") return;
      try {
        hydrateLocalFull();
      } catch {
      }
      requestRefresh();
    };
    const onDraftsChanged = () => {
      try {
        if (Date.now() - localMutationEpochRef.current > 1200) hydrateLocalFull();
      } catch {
      }
      requestRefresh();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("vf-drafts-changed", onDraftsChanged as any);
    return () => {
      cancelled = true;
      if (pollId) window.clearInterval(pollId);
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        if (realtimeChannel) supabase.removeChannel(realtimeChannel);
      } catch {
      }
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("vf-drafts-changed", onDraftsChanged as any);
    };
  }, []);

  React.useEffect(() => {
    if (!blockOpen) return;

    return;
  }, [blockOpen]);

  React.useEffect(() => {
    setPortalReady(true);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!queueOpen) return;

    const body = document.body;
    const prev = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width
    };
    const scrollY = window.scrollY;

    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";

    return () => {
      body.style.overflow = prev.overflow;
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.width = prev.width;
      window.scrollTo(0, scrollY);
    };
  }, [queueOpen]);

  const blockedDays = React.useMemo(() => {
    const set = new Set<string>();
    const byKey = new Map<string, BlockOut[]>();
    blockOuts.forEach((b) => {
      const start = new Date(b.startIso + "T12:00:00");
      const end = new Date(b.endIso + "T12:00:00");
      let cur = startOfDay(start);
      const end0 = startOfDay(end);
      for (let guard = 0; guard < 366; guard++) {
        const k = toKey(cur);
        set.add(k);
        const arr = byKey.get(k) ?? [];
        arr.push(b);
        byKey.set(k, arr);
        if (cur.getTime() >= end0.getTime()) break;
        cur = addDays(cur, 1);
      }
    });
    return { set, byKey };
  }, [blockOuts]);

  const isNonWorkingDay = React.useCallback(
    (d: Date) => {
      const d0 = startOfDay(d);
      return isWeekend(d0) || blockedDays.set.has(toKey(d0));
    },
    [blockedDays.set]
  );

  const nextWorkdayNW = React.useCallback(
    (d: Date) => {
      let cur = startOfDay(d);
      while (isNonWorkingDay(cur)) cur = addDays(cur, 1);
      return cur;
    },
    [isNonWorkingDay]
  );

  const workdaySequenceNW = React.useCallback(
    (start: Date, count: number) => {
      const days: Date[] = [];
      let cur = nextWorkdayNW(start);
      while (days.length < count) {
        if (!isNonWorkingDay(cur)) days.push(cur);
        cur = addDays(cur, 1);
      }
      return days;
    },
    [isNonWorkingDay, nextWorkdayNW]
  );

  const isNonWorkingDayForJob = React.useCallback(
    (d: Date, allowSaturday: boolean, allowSunday: boolean) => {
      const d0 = startOfDay(d);
      if (blockedDays.set.has(toKey(d0))) return true;
      const day = d0.getDay();
      if (day === 6) return !allowSaturday;
      if (day === 0) return !allowSunday;
      return false;
    },
    [blockedDays.set]
  );

  const nextWorkdayForJob = React.useCallback(
    (d: Date, allowSaturday: boolean, allowSunday: boolean) => {
      let cur = startOfDay(d);
      while (isNonWorkingDayForJob(cur, allowSaturday, allowSunday)) cur = addDays(cur, 1);
      return cur;
    },
    [isNonWorkingDayForJob]
  );

  const workdaySequenceForJob = React.useCallback(
    (start: Date, count: number, allowSaturday: boolean, allowSunday: boolean) => {
      const days: Date[] = [];
      let cur = nextWorkdayForJob(start, allowSaturday, allowSunday);
      while (days.length < count) {
        if (!isNonWorkingDayForJob(cur, allowSaturday, allowSunday)) days.push(cur);
        cur = addDays(cur, 1);
      }
      return days;
    },
    [isNonWorkingDayForJob, nextWorkdayForJob]
  );

  const moveQueue = React.useCallback(async (id: string, dir: -1 | 1) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    // Capture the row's current top offset within the scroll container so we can keep it
    // visually anchored after the reorder + re-render.
    try {
      const root = queueListRef.current;
      const el = root?.querySelector(`[data-queue-id="${CSS?.escape ? CSS.escape(sid) : sid}"]`) as HTMLElement | null;
      if (root && el) {
        const rootRect = root.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        queueAnchorRef.current = { id: sid, anchorTop: elRect.top - rootRect.top };
      } else {
        queueAnchorRef.current = null;
      }
    } catch {
      queueAnchorRef.current = null;
    }

    const res = await (async () => {
      const soldSnapshot = (draftsPatched || [])
        .filter((d) => (d as any).status === "sold" && !(d as any).calendarHidden)
        .slice()
        .sort((a, b) =>
          Number((a as any).queueRank ?? Number.POSITIVE_INFINITY) -
            Number((b as any).queueRank ?? Number.POSITIVE_INFINITY) ||
          String((a as any).id ?? "").localeCompare(String((b as any).id ?? ""))
        );
      const res = await moveSoldJobRelativePipeline({ id: sid, dir, soldSnapshot: soldSnapshot as any });
      if (!(res as any)?.ok) return res as any;
      const store = readDraftStore();
      setDrafts((prev) => {
        const byId = new Map<string, any>();
        prev.forEach((d) => {
          const id = String((d as any)?.id || "");
          if (id) byId.set(id, d);
        });
        Object.entries(store).forEach(([k, v]) => {
          const id = String((v as any)?.id || k);
          if (!id) return;
          const prevOne = byId.get(id);
          byId.set(id, prevOne ? { ...(prevOne as any), ...(v as any) } : (v as any));
        });
        return Array.from(byId.values());
      });
      return res as any;
    })();

    setHighlightQueueId(sid);
    if (highlightTimeoutRef.current != null) window.clearTimeout(highlightTimeoutRef.current ?? undefined);
    highlightTimeoutRef.current = window.setTimeout(() => setHighlightQueueId(null), 1200);
    return res as any;
  }, [draftsPatched]);

  const applyMoveToPosition = React.useCallback(async (id: string, targetPos: number) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    const res = await (async () => {
      const soldSnapshot = (draftsPatched || [])
        .filter((d) => (d as any).status === "sold" && !(d as any).calendarHidden)
        .slice()
        .sort((a, b) =>
          Number((a as any).queueRank ?? Number.POSITIVE_INFINITY) -
            Number((b as any).queueRank ?? Number.POSITIVE_INFINITY) ||
          String((a as any).id ?? "").localeCompare(String((b as any).id ?? ""))
        );
      const res = await moveSoldJobToPositionPipeline({ id: sid, targetPos, soldSnapshot: soldSnapshot as any });
      if (!(res as any)?.ok) return res as any;
      const store = readDraftStore();
      setDrafts((prev) => {
        const byId = new Map<string, any>();
        prev.forEach((d) => {
          const id = String((d as any)?.id || "");
          if (id) byId.set(id, d);
        });
        Object.entries(store).forEach(([k, v]) => {
          const id = String((v as any)?.id || k);
          if (!id) return;
          const prevOne = byId.get(id);
          byId.set(id, prevOne ? { ...(prevOne as any), ...(v as any) } : (v as any));
        });
        return Array.from(byId.values());
      });
      return res as any;
    })();
    setHighlightQueueId(sid);
    if (highlightTimeoutRef.current != null) window.clearTimeout(highlightTimeoutRef.current ?? undefined);
    highlightTimeoutRef.current = window.setTimeout(() => setHighlightQueueId(null), 1200);
    return res as any;
  }, [draftsPatched]);

  const toggleWeekendAllowed = React.useCallback((id: string, which: "sat" | "sun", fallback?: DraftEntry) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "weekend" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });

    // Optimistic UI: immediately toggle weekend flag in local state.
    setDrafts((prev) =>
      prev.map((d) => {
        if (String((d as any).id) !== sid) return d;
        const curSat = asBool((d as any).allowSaturday);
        const curSun = asBool((d as any).allowSunday);
        const nextFlags =
          which === "sat"
            ? { allowSaturday: !curSat, allowSunday: curSun }
            : { allowSaturday: curSat, allowSunday: !curSun };
        return { ...(d as any), ...nextFlags } as any;
      })
    );

    void (async () => {
      const res = await toggleWeekendAllowedPipeline({ id: sid, which, fallback: fallback as any });
      setPendingSaveById((prev) => {
        const next: any = { ...(prev as any) };
        delete next[sid];
        return next;
      });
      if (!res.ok) return;
      if ((res as any).remoteOk === false) {
        const r = (res as any).remote;
        const reason = String(r?.draftReason || r?.canonicalReason || "REMOTE_SAVE_FAILED");
        setSaveErrorById((prev) => ({ ...(prev as any), [sid]: reason }));
      } else {
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          delete next[sid];
          return next;
        });
      }
      setDrafts((prev) => {
        const nextOne = { ...(res.draft as any) };
        const idx = prev.findIndex((d) => String(d.id) === sid);
        if (idx >= 0) return prev.map((d) => (String(d.id) === sid ? { ...(d as any), ...(nextOne as any) } : d));
        return [...prev, nextOne as any];
      });
    })();

  }, [drafts]);

  const resetLaborDays = React.useCallback((id: string, fallback?: DraftEntry) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "labor" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });

    try {
      const curOriginal = Number((fallback as any)?.originalLaborDays);
      const curLabor = Number((fallback as any)?.laborDays);
      const nextDays =
        Number.isFinite(curOriginal) && curOriginal > 0
          ? Math.round(curOriginal)
          : Number.isFinite(curLabor) && curLabor > 0
            ? Math.round(curLabor)
            : 1;
      patchCalendarDraftsCacheById(sid, { laborDays: nextDays, updatedAt: Date.now() });
    } catch {
    }

    // Optimistic UI: immediately reset days in local state.
    setDrafts((prev) =>
      prev.map((d) => {
        if (String((d as any).id) !== sid) return d;
        const curOriginal = Number((d as any).originalLaborDays);
        const curLabor = Number((d as any).laborDays);
        const nextDays = Number.isFinite(curOriginal) && curOriginal > 0 ? Math.round(curOriginal) : Number.isFinite(curLabor) && curLabor > 0 ? Math.round(curLabor) : 1;
        return { ...(d as any), laborDays: nextDays } as any;
      })
    );

    void (async () => {
      const res = await resetLaborDaysPipeline({ id: sid, fallback: fallback as any });
      setPendingSaveById((prev) => {
        const next: any = { ...(prev as any) };
        delete next[sid];
        return next;
      });
      if (!res.ok) return;
      if ((res as any).remoteOk === false) {
        const r = (res as any).remote;
        const reason = String(r?.draftReason || r?.canonicalReason || "REMOTE_SAVE_FAILED");
        setSaveErrorById((prev) => ({ ...(prev as any), [sid]: reason }));
      } else {
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          delete next[sid];
          return next;
        });
      }
      setDrafts((prev) => {
        const nextOne = { ...((res as any).draft as any) };
        const idx = prev.findIndex((d) => String(d.id) === sid);
        if (idx >= 0) return prev.map((d) => (String(d.id) === sid ? { ...(d as any), ...(nextOne as any) } : d));
        return [...prev, nextOne as any];
      });
    })();
  }, [drafts]);

  const setHoldDate = React.useCallback((id: string, iso: string | undefined) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "hold" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });

    // Optimistic UI: immediately reflect the hold date in local state.
    setDrafts((prev) =>
      prev.map((d) => {
        if (String((d as any).id) !== sid) return d;
        return { ...(d as any), holdDate: iso } as any;
      })
    );
    void (async () => {
      const res = await setHoldDatePipeline({ id: sid, iso, fallback: (drafts.find((d) => String(d.id) === sid) as any) });
      setPendingSaveById((prev) => {
        const next: any = { ...(prev as any) };
        delete next[sid];
        return next;
      });
      if (!res.ok) return;
      if ((res as any).remoteOk === false) {
        const r = (res as any).remote;
        const reason = String(r?.draftReason || r?.canonicalReason || "REMOTE_SAVE_FAILED");
        setSaveErrorById((prev) => ({ ...(prev as any), [sid]: reason }));
      } else {
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          delete next[sid];
          return next;
        });
      }
      setDrafts((prev) => {
        const nextOne = { ...(res.draft as any) };
        const idx = prev.findIndex((d) => String(d.id) === sid);
        if (idx >= 0) return prev.map((d) => (String(d.id) === sid ? { ...(d as any), ...(nextOne as any) } : d));
        return [...prev, nextOne as any];
      });
    })();

  }, [drafts]);

  const adjustLaborDays = React.useCallback((id: string, delta: number, fallback?: DraftEntry) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "labor" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });

    try {
      const cur = Number((fallback as any)?.laborDays);
      const base = Number.isFinite(cur) && cur > 0 ? Math.round(cur) : 1;
      const nextDays = Math.max(1, base + Math.sign(delta || 0));
      patchCalendarDraftsCacheById(sid, { laborDays: nextDays, updatedAt: Date.now() });
    } catch {
    }

    // Optimistic UI: immediately reflect the +/- in local state.
    setDrafts((prev) =>
      prev.map((d) => {
        if (String((d as any).id) !== sid) return d;
        const cur = Number((d as any).laborDays);
        const base = Number.isFinite(cur) && cur > 0 ? Math.round(cur) : 1;
        const nextDays = Math.max(1, base + Math.sign(delta || 0));
        return { ...(d as any), laborDays: nextDays } as any;
      })
    );

    void (async () => {
      const res = await adjustLaborDaysPipeline({ id: sid, delta, fallback: fallback as any });
      setPendingSaveById((prev) => {
        const next: any = { ...(prev as any) };
        delete next[sid];
        return next;
      });
      if (!res.ok) return;
      if ((res as any).remoteOk === false) {
        const r = (res as any).remote;
        const reason = String(r?.draftReason || r?.canonicalReason || "REMOTE_SAVE_FAILED");
        setSaveErrorById((prev) => ({ ...(prev as any), [sid]: reason }));
      } else {
        setSaveErrorById((prev) => {
          const next: any = { ...(prev as any) };
          delete next[sid];
          return next;
        });
      }
      setDrafts((prev) => {
        const nextOne = { ...(res.draft as any) };
        const idx = prev.findIndex((d) => String(d.id) === sid);
        if (idx >= 0) return prev.map((d) => (String(d.id) === sid ? { ...(d as any), ...(nextOne as any) } : d));
        return [...prev, nextOne as any];
      });
    })();
  }, [drafts]);

  const [dragJob, setDragJob] = React.useState<{ id: string; title: string; color: string } | null>(null);
  const [dragOver, setDragOver] = React.useState<{ key: string; kind: "move" | "hold" | "invalid" } | null>(null);
  const dragSuppressClickUntilRef = React.useRef(0);
  const dragGhostElRef = React.useRef<HTMLDivElement | null>(null);
  const lastGhostPosRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const jobDragActiveRef = React.useRef(false);
  const edgeFlipLastRef = React.useRef(0);
  const refreshCalendar = async () => {
    window.dispatchEvent(new Event("vf-drafts-changed"));
    do await new Promise((resolve) => window.setTimeout(resolve, 300));
    while (remoteRefreshInFlightRef.current);
  };

  // While a job is being dragged, hovering a screen edge flips the month so
  // jobs can be carried across months. Steps once per ~650ms while held.
  const maybeFlipMonth = (x: number) => {
    const w = window.innerWidth;
    const zone = 56;
    let dir = 0;
    if (x < zone) dir = -1;
    else if (x > w - zone) dir = 1;
    if (!dir) return;
    const now = Date.now();
    if (now - edgeFlipLastRef.current < 650) return;
    edgeFlipLastRef.current = now;
    setCursor((prev) => {
      const d = new Date(prev);
      d.setMonth(d.getMonth() + dir);
      return d;
    });
  };

  const handleComplete = React.useCallback((id: string) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    const fallback = (drafts || []).find((d) => String((d as any).id) === sid);
    // Optimistic UI: hide the job immediately; persistence happens in markDraftComplete.
    setDrafts((prev) =>
      prev.map((d) =>
        String((d as any).id) === sid
          ? ({ ...(d as any), status: "complete", calendarHidden: true, updatedAt: Date.now() } as any)
          : d
      )
    );
    markDraftComplete(sid, fallback as any);
  }, [drafts]);

  const soldQueue = React.useMemo(() => {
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
    blockedDays.set.forEach((k) => {
      occupied.add(k);
      const dt = new Date(k + "T12:00:00");
      occupiedEndByDay.set(k, dt);
    });

    // Occupy fixed scheduled jobs (canonical jobs) so the queue never overlaps them.
    draftsPatched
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

    const soldJobs = draftsPatched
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

    let lastQueuedEnd: Date | null = null;
    soldJobs.forEach((d) => {
      const span = computeSpanDays((d as any).laborDays);
      const allowSat = asBool((d as any).allowSaturday);
      const allowSun = asBool((d as any).allowSunday);

      // For SOLD jobs, queue is the control center. Only an explicit hold date
      // is allowed to constrain scheduling; prior estimate scheduling should not.
      const holdRequestedRaw = String((d as any).holdDate || "");
      const holdRequested = /^\d{4}-\d{2}-\d{2}$/.test(holdRequestedRaw) ? holdRequestedRaw : "";

      const lockTs = Number((d as any).queueLockedAt);
      const hasLockTs = Number.isFinite(lockTs) && lockTs > 0;
      const isLocked = (d as any).queueLocked === false ? false : (d as any).queueLocked === true || hasLockTs;

      const anchorIsoRaw = isLocked ? (lockAnchorIso(d) || legacyAnchorIso(d)) : "";
      const anchorIso = /^\d{4}-\d{2}-\d{2}$/.test(anchorIsoRaw) ? anchorIsoRaw : "";
      const anchorStart = anchorIso ? new Date(anchorIso + "T12:00:00") : null;
      const anchorStarted = Boolean(anchorStart) && startOfDay(anchorStart as Date).getTime() <= today0.getTime();
      const requested = holdRequested || (isLocked ? anchorIso : "");

      // If a sold job has started, keep it anchored (start + full span) unless the user explicitly
      // changes it by setting a hold date.
      if (isLocked && anchorStarted && anchorIso && anchorStart && !holdRequested) {
        const seq = workdaySequenceForJob(anchorStart as Date, span, allowSat, allowSun);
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
    blockedDays.set.forEach((k) => {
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

    sold.forEach((j) => {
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
  }, [blockedDays.set, draftsPatched, isNonWorkingDayForJob, nextWorkdayForJob, today0, workdaySequenceForJob]);

  const autoLockInFlightRef = React.useRef(new Set<string>());
  React.useEffect(() => {
    // The drafts only reflect a lock change once its save resolves, so skip
    // jobs that are still saving or each rerender would save them again.
    const autoSetLocked = (job: any, locked: boolean, startIso?: string) => {
      const id = String(job.id);
      const inFlight = autoLockInFlightRef.current;
      if (inFlight.has(id)) return;
      inFlight.add(id);
      void setQueueLocked(id, locked, startIso, job).finally(() => inFlight.delete(id));
    };

    // Auto-lock only when the #1 job is active today (unless explicitly unlocked).
    // This prevents future jobs from being anchored prematurely.
    const first = (soldQueue || [])[0] as any;
    if (!first) return;

    // Only #1 may be locked. If older data has other rows locked, unlock them.
    (soldQueue || []).slice(1).forEach((j: any) => {
      if (!j) return;
      if ((j as any).queueLocked === true) autoSetLocked(j, false);
    });

    const todayIso = toKey(today0);
    const startIso = String((first as any).installDate || (first as any).startDate || "").slice(0, 10);
    const endIso = (() => {
      if (!startIso) return "";
      try {
        const explicitEnd = (first as any).end;
        if (explicitEnd instanceof Date && Number.isFinite(explicitEnd.getTime())) return toKey(explicitEnd);

        const allowSat = asBool((first as any).allowSaturday);
        const allowSun = asBool((first as any).allowSunday);
        const spanDays = (() => {
          const s = Number((first as any).spanDays);
          if (Number.isFinite(s) && s > 0) return Math.max(1, Math.round(s));
          return computeSpanDays((first as any).laborDays);
        })();
        const start = new Date(startIso + "T12:00:00");
        const seq = workdaySequenceForJob(start, Math.max(1, spanDays), allowSat, allowSun);
        const last = seq[seq.length - 1];
        return last instanceof Date && Number.isFinite(last.getTime()) ? toKey(last) : "";
      } catch {
        return "";
      }
    })();

    const isActiveToday = Boolean(startIso && endIso && startIso <= todayIso && endIso >= todayIso);
    if (!isActiveToday) return;

    if ((first as any).queueLocked === false) return;
    const lockTs = Number((first as any).queueLockedAt);
    const hasLockTs = Number.isFinite(lockTs) && lockTs > 0;
    const isLocked = (first as any).queueLocked === true || hasLockTs;
    if (isLocked) return;

    autoSetLocked(first, true, startIso || undefined);
  }, [soldQueue, setQueueLocked, today0]);

  React.useLayoutEffect(() => {
    const snap = queueAnchorRef.current;
    if (!snap) return;
    const root = queueListRef.current;
    if (!root) return;
    const el = root.querySelector(`[data-queue-id="${CSS?.escape ? CSS.escape(snap.id) : snap.id}"]`) as HTMLElement | null;
    if (!el) return;

    try {
      const rootRect = root.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const nextTop = elRect.top - rootRect.top;
      const delta = nextTop - snap.anchorTop;
      if (Math.abs(delta) > 0.5) root.scrollTop += delta;
    } catch {
      // ignore
    } finally {
      queueAnchorRef.current = null;
    }
  }, [soldQueue, queueOpen]);

  const monthJobs = React.useMemo(() => {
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
    blockedDays.set.forEach((k) => {
      occupied.add(k);
      const dt = new Date(k + "T12:00:00");
      occupiedEndByDay.set(k, dt);
    });

    const scheduledStartById = new Map<string, string>();

    // Fixed scheduled jobs (canonical jobs) occupy capacity first and never move.
    draftsPatched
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
    const nonSoldCapacity = draftsPatched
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

    const allScheduled = draftsPatched.map((d) => {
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
    blockedDays.set.forEach((k) => {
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
      // during month swipes.
      return (
        j.install.getTime() < new Date(y, m + 2, 1).getTime() &&
        j.end.getTime() >= new Date(y, m - 1, 1).getTime()
      );
    });

    parsed.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return parsed;
  }, [blockedDays.set, draftsPatched, isNonWorkingDayForJob, monthStart, nextWorkdayForJob, soldQueue, today0, workdaySequenceForJob]);

  const jobColors = React.useMemo(() => {
    const map = new Map<string, string>();
    monthJobs.forEach((j) => {
      const status = (j as any).status as DraftEntry["status"];
      map.set(j.id, status === "estimate" ? ESTIMATE_DOT_COLOR : colorForInstallId(j.id));
    });
    return map;
  }, [monthJobs]);

  const installColorMap = React.useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();

    // 1) Preserve sold queue order so adjacent queue items avoid similar hues.
    soldQueue.forEach((j) => {
      const id = String(j.id);
      if (seen.has(id)) return;
      seen.add(id);
      ordered.push(id);
    });

    // 2) Then append other non-estimate jobs in chronological order.
    const other = monthJobs
      .filter((j) => {
        const status = (j as any).status as DraftEntry["status"];
        if (status === "estimate") return false;
        const id = String(j.id);
        return !seen.has(id);
      })
      .slice()
      .sort((a, b) => {
        const ad = String((a as any).installDate || (a as any).startDate || (a as any).scheduledAt || "");
        const bd = String((b as any).installDate || (b as any).startDate || (b as any).scheduledAt || "");
        if (ad !== bd) return ad.localeCompare(bd);
        return String(a.id).localeCompare(String(b.id));
      })
      .map((j) => String(j.id));

    other.forEach((id) => {
      if (seen.has(id)) return;
      seen.add(id);
      ordered.push(id);
    });

    const out = new Map<string, string>();
    let paletteCursor = 0;
    let prevHue: number | null = null;
    ordered.forEach((id) => {
      for (let guard = 0; guard < INSTALL_DOT_PALETTE.length; guard++) {
        const candidate = INSTALL_DOT_PALETTE[paletteCursor % INSTALL_DOT_PALETTE.length];
        paletteCursor += 1;
        const h = parseHueFromHsla(candidate);
        const ok = prevHue == null
          ? true
          : (!((isGreenHue(prevHue) && isGreenHue(h)) || (isWarmHue(prevHue) && (isWarmHue(h) || (h >= 20 && h <= 85)))));
        if (ok) {
          out.set(id, candidate);
          prevHue = h;
          return;
        }
      }
      // Fallback if we somehow couldn't find a good candidate.
      const fallback = INSTALL_DOT_PALETTE[Math.abs(hashInt(id)) % INSTALL_DOT_PALETTE.length];
      out.set(id, fallback);
      prevHue = parseHueFromHsla(fallback);
    });
    return out;
  }, [monthJobs, soldQueue]);

  const soldQueueComputed = React.useMemo(() => {
    return soldQueue.map((j, idx) => {
      const allowSat = asBool((j as any).allowSaturday);
      const allowSun = asBool((j as any).allowSunday);
      const style = String(j.selectedStyle?.name || "");
      const lf = totalLfFromDraft(j);
      const labor = Number.isFinite(Number((j as any).spanDays)) && Number((j as any).spanDays) > 0
        ? Number((j as any).spanDays)
        : (computeSpanDays((j as any).laborDays) || 0);
      const hold = String((j as any).holdDate || "").slice(0, 10);
      const startDt = (j as any).install instanceof Date && Number.isFinite(((j as any).install as Date).getTime())
        ? ((j as any).install as Date)
        : null;
      const startIsoRaw = String((j as any).installDate || (j as any).startDate || "");
      const startIso = startIsoRaw ? startIsoRaw.slice(0, 10) : "";
      const hasStarted = (() => {
        try {
          if (startDt) return startOfDay(startDt).getTime() <= today0.getTime();
          if (!startIso) return false;
          return startOfDay(new Date(startIso + "T12:00:00")).getTime() <= today0.getTime();
        } catch {
          return false;
        }
      })();
      const lockTs = Number((j as any).queueLockedAt);
      const hasLockTs = Number.isFinite(lockTs) && lockTs > 0;
      const locked = (j as any).queueLocked === false ? false : (j as any).queueLocked === true || hasLockTs;
      const dotColor = installColorMap.get(j.id) ?? colorForInstallId(j.id);

      const seqInfo = (() => {
        if (!startIso) return { endIso: "", usedWeekend: { sat: false, sun: false } };
        try {
          const start = new Date(startIso + "T12:00:00");
          const seq = workdaySequenceForJob(start, Math.max(1, labor || 0), allowSat, allowSun);
          const last = seq[seq.length - 1];
          const endIso = last instanceof Date && Number.isFinite(last.getTime()) ? toKey(last) : "";
          let sat = false;
          let sun = false;
          seq.forEach((d) => {
            const day = d.getDay();
            if (day === 6) sat = true;
            if (day === 0) sun = true;
          });
          return { endIso, usedWeekend: { sat, sun } };
        } catch {
          return { endIso: "", usedWeekend: { sat: false, sun: false } };
        }
      })();

      const isLastDay = Boolean(seqInfo.endIso) && seqInfo.endIso === toKey(today0);
      const canComplete = (() => {
        if (!seqInfo.endIso) return false;
        try {
          const end = new Date(seqInfo.endIso + "T00:00:00");
          return today0.getTime() >= end.getTime();
        } catch {
          return false;
        }
      })();

      return {
        j,
        idx,
        allowSat,
        allowSun,
        style,
        lf,
        labor,
        hold,
        startIso,
        hasStarted,
        locked,
        dotColor,
        endIso: seqInfo.endIso,
        usedWeekend: seqInfo.usedWeekend,
        isLastDay,
        canComplete
      };
    });
  }, [installColorMap, soldQueue, today0, workdaySequenceForJob]);

  const [diagOn, setDiagOn] = React.useState(() => {
    try {
      return typeof window !== "undefined" && new URLSearchParams(window.location.search).has("diag");
    } catch {
      return false;
    }
  });

  const [diagQuery, setDiagQuery] = React.useState("");

  const diagRows = React.useMemo(() => {
    if (!diagOn) return [] as any[];
    const cache = readQuotesStatusCache();
    const inQueue = new Set((soldQueue || []).map((j: any) => String((j as any).id || "")));
    const rawById = new Map<string, any>((Array.isArray(drafts) ? drafts : []).map((d: any) => [String((d as any)?.id || ""), d]));
    const rows = (Array.isArray(draftsPatched) ? draftsPatched : []).map((d: any) => {
      const id = String((d as any)?.id || "");
      const raw = rawById.get(id);
      const cached = cache[id];
      const hidden = Boolean((d as any)?.calendarHidden);
      const cj = Boolean((d as any)?.canonicalJob);
      const sd = String((d as any)?.startDate || (d as any)?.installDate || "").slice(0, 10);
      const inQ = inQueue.has(id);
      const status = String((d as any)?.status || "");
      const rawStatus = String((raw as any)?.status || "");
      const name = String((d as any)?.customerName || (d as any)?.title || "");
      const reason = inQ
        ? "in queue"
        : status !== "sold"
          ? `status=${status || "?"}${rawStatus !== status ? ` (raw ${rawStatus || "?"})` : ""}`
          : hidden
            ? "calendarHidden"
            : cj && sd
              ? `canonicalJob@${sd}`
              : "no slot";
      return { id, name, status, rawStatus, cached: cached?.status || "", hidden, cj, sd, rank: (d as any)?.queueRank, inQ, reason };
    });
    const interesting = diagQuery.trim()
      ? searchItems(rows, diagQuery, (r) => [r.name, r.id])
      : rows.filter((r) => r.inQ || r.cached || r.status === "sold" || r.rawStatus === "sold" || r.cj);
    return interesting.slice(0, 80);
  }, [diagOn, diagQuery, drafts, draftsPatched, soldQueue]);

  const effectiveJobColors = React.useMemo(() => {
    const map = new Map<string, string>();
    monthJobs.forEach((j) => {
      const status = (j as any).status as DraftEntry["status"];
      if (status === "estimate") {
        const who = String((j as any).estimateAssignee || "").trim().toLowerCase();
        if (who === "nate") {
          map.set(j.id, "hsla(210, 96%, 66%, 0.92)");
        } else if (who === "cam") {
          map.set(j.id, "hsla(50, 96%, 60%, 0.92)");
        } else {
          map.set(j.id, ESTIMATE_DOT_COLOR);
        }
      } else {
        map.set(j.id, installColorMap.get(j.id) ?? colorForInstallId(j.id));
      }
    });
    return map;
  }, [installColorMap, monthJobs]);

  const jobsByDay = React.useMemo(() => {
    const map = new Map<string, Array<DraftEntry & { color: string }>>();
    monthJobs.forEach((j) => {
      const color = effectiveJobColors.get(j.id) ?? "rgba(255,255,255,.25)";
      const start = (j as any).install instanceof Date ? ((j as any).install as Date) : new Date(j.installDate + "T12:00:00");
      const status = (j as any).status as DraftEntry["status"];
      const span = status === "estimate"
        ? 1
        : (Number.isFinite(Number((j as any).spanDays)) && Number((j as any).spanDays) > 0
          ? Number((j as any).spanDays)
          : computeSpanDays((j as any).laborDays));
      const allowSat = asBool((j as any).allowSaturday);
      const allowSun = asBool((j as any).allowSunday);
      const seqRaw = status === "estimate" ? [start] : workdaySequenceForJob(start, span, allowSat, allowSun);
      const seq = seqRaw;
      seq.forEach((day) => {
        const key = toKey(day);
        const arr = map.get(key) ?? [];
        arr.push({ ...j, color } as any);
        map.set(key, arr);
      });
    });
    return map;
  }, [effectiveJobColors, monthJobs, workdaySequenceForJob]);

  const grid = React.useMemo(() => {
    const prevMonthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth(), 0);
    const prevDays = prevMonthEnd.getDate();

    const cells: Array<{ date: Date; inMonth: boolean }> = [];

    for (let i = 0; i < firstDow; i++) {
      const day = prevDays - (firstDow - 1 - i);
      cells.push({ date: new Date(prevMonthEnd.getFullYear(), prevMonthEnd.getMonth(), day), inMonth: false });
    }

    for (let day = 1; day <= monthDays; day++) {
      cells.push({ date: new Date(monthStart.getFullYear(), monthStart.getMonth(), day), inMonth: true });
    }

    const nextCount = 35 - cells.length;
    for (let day = 1; day <= nextCount; day++) {
      cells.push({ date: new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, day), inMonth: false });
    }

    return cells;
  }, [firstDow, monthDays, monthStart]);

  const estimateAssigneeRank = React.useCallback((j: any) => {
    const who = String((j as any)?.estimateAssignee || "").trim().toLowerCase();
    if (who === "nate") return 0;
    if (who === "cam") return 1;
    return 2;
  }, []);

  const jobsForDay = React.useCallback((day: Date) => {
    const key = toKey(day);
    const list = (jobsByDay.get(key) ?? []).slice();
    list.sort((a: any, b: any) => {
      const aEst = (a as any).status === "estimate";
      const bEst = (b as any).status === "estimate";
      if (aEst !== bEst) return aEst ? -1 : 1;

       if (aEst && bEst) {
         const ar = estimateAssigneeRank(a);
         const br = estimateAssigneeRank(b);
         if (ar !== br) return ar - br;
         const at = new Date(String((a as any).scheduledAt || (a as any).installDate || "") || "").getTime();
         const bt = new Date(String((b as any).scheduledAt || (b as any).installDate || "") || "").getTime();
         if (Number.isFinite(at) && Number.isFinite(bt) && at !== bt) return at - bt;
         return String((a as any).id || "").localeCompare(String((b as any).id || ""));
       }

      const at = a?.install instanceof Date ? a.install.getTime() : new Date(String(a?.installDate || "") + "T12:00:00").getTime();
      const bt = b?.install instanceof Date ? b.install.getTime() : new Date(String(b?.installDate || "") + "T12:00:00").getTime();
      return at - bt;
    });
    return list;
  }, [estimateAssigneeRank, jobsByDay]);
  const dayJobs = React.useMemo(() => jobsForDay(selected), [jobsForDay, selected]);

  const dayBlocks = React.useMemo(() => {
    const key = toKey(selected);
    return blockedDays.byKey.get(key) ?? [];
  }, [blockedDays.byKey, selected]);

  const tasksByDay = React.useMemo(() => {
    const map = new Map<string, CalendarTask[]>();
    (tasks || []).filter((t) => !Number((t as any).deletedAt)).forEach((t) => {
      const iso = String((t as any).atIso || "");
      if (!iso) return;
      const dt = new Date(iso);
      const key = Number.isFinite(dt.getTime()) ? toKey(dt) : iso.slice(0, 10);
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    });
    map.forEach((arr, k) => {
      arr.sort((a, b) => {
        const at = new Date(String((a as any).atIso || "")).getTime();
        const bt = new Date(String((b as any).atIso || "")).getTime();
        if (Number.isFinite(at) && Number.isFinite(bt) && at !== bt) return at - bt;
        return String((a as any).atIso || "").localeCompare(String((b as any).atIso || ""));
      });
      map.set(k, arr);
    });
    return map;
  }, [tasks]);

  const dayTasks = React.useMemo(() => {
    const key = toKey(selected);
    return (tasksByDay.get(key) ?? []).slice();
  }, [selected, tasksByDay]);

  const dragTargetKind = (dragId: string, dayKey: string): "move" | "hold" | "invalid" => {
    if (!dragId || !dayKey) return "invalid";
    const targetJobs = (jobsByDay.get(dayKey) ?? []) as any[];
    // The job's own day(s) are invalid drop targets.
    if (targetJobs.some((j) => String((j as any).id) === dragId)) return "invalid";
    const targetSold = targetJobs.find((j) => String((j as any).status) === "sold" && !(j as any).canonicalJob);
    if (targetSold) return "move";
    const dt = new Date(dayKey + "T12:00:00");
    if (Number.isFinite(dt.getTime()) && dt.getTime() >= today0.getTime()) return "hold";
    return "invalid";
  };

  const dropDraggedJob = (dragId: string, dayKey: string) => {
    if (!dragId || !dayKey) return;
    const kind = dragTargetKind(dragId, dayKey);
    if (kind === "invalid") return;
    const dragDraft = (drafts || []).find((d) => String((d as any).id) === dragId);
    if (!dragDraft) return;

    if (kind === "move") {
      const targetJobs = (jobsByDay.get(dayKey) ?? []) as any[];
      const targetSold = targetJobs.find((j) => String((j as any).status) === "sold" && !(j as any).canonicalJob);
      const tIdx = soldQueue.findIndex((j) => String((j as any).id) === String((targetSold as any)?.id));
      if (tIdx < 0) return;
      // Clear any hold so the queue move can take effect.
      if (String((dragDraft as any).holdDate || "")) setHoldDate(dragId, undefined);
      void applyMoveToPosition(dragId, tIdx + 1);
      setHighlightQueueId(dragId);
      return;
    }

    // Empty future day → hold the job until that date.
    setHoldDate(dragId, dayKey);
    setHighlightQueueId(dragId);
  };

  const saveNewEstimate = () => {
    try {
      const now = Date.now();
      const dayKey = toKey(selected);
      const scheduledAt = new Date(`${dayKey}T${/^[0-2]?\d:[0-5]\d$/.test(efTime) ? efTime : "18:00"}:00`).toISOString();
      const store = readDraftStore();

      if (efEditId) {
        // Editing an existing estimate: merge the form fields into it.
        const existing = (store as any)[efEditId] || (drafts || []).find((d) => String((d as any).id) === efEditId) || {};
        const draft = {
          ...(existing as any),
          id: efEditId,
          status: "estimate",
          customerName: efName.trim(),
          projectAddress: efAddress.trim(),
          phoneNumber: efPhone.trim(),
          email: efEmail.trim(),
          scheduledAt,
          estimateAssignee: efAssignee || undefined,
          updatedAt: now
        } as any;
        try {
          (store as any)[efEditId] = draft;
          window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
        } catch {
        }
        setDrafts((prev) => (Array.isArray(prev) ? prev.map((d) => (String((d as any).id) === efEditId ? draft : d)) : [draft]));
        try {
          void upsertDraft({ id: efEditId, data: draft });
        } catch {
        }
        try {
          void upsertCanonicalQuote({ id: efEditId, data: draft });
        } catch {
        }
        notifyDraftsChanged();
        setEstimateFormOpen(false);
        setEfEditId(null);
        setEfName("");
        setEfAddress("");
        setEfPhone("");
        setEfEmail("");
        setEfTime("18:00");
        setEfAssignee("");
        return;
      }

      const id =
        typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
          ? (crypto as any).randomUUID()
          : `d-${now}-${Math.random().toString(16).slice(2)}`;
      const draft = {
        id,
        status: "estimate",
        customerName: efName.trim(),
        projectAddress: efAddress.trim(),
        phoneNumber: efPhone.trim(),
        email: efEmail.trim(),
        scheduledAt,
        estimateAssignee: efAssignee || undefined,
        createdAt: now,
        updatedAt: now
      } as any;
      try {
        (store as any)[id] = draft;
        window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
      } catch {
      }
      setDrafts((prev) => [...(Array.isArray(prev) ? prev : []), draft]);
      try {
        void upsertDraft({ id, data: draft });
      } catch {
      }
      try {
        void upsertCanonicalQuote({ id, data: draft });
      } catch {
      }
      notifyDraftsChanged();
      setEstimateFormOpen(false);
      setEfEditId(null);
      setEfName("");
      setEfAddress("");
      setEfPhone("");
      setEfEmail("");
      setEfTime("18:00");
      setEfAssignee("");
    } catch {
    }
  };

  const rescheduleEstimate = (id: string, dayKey: string) => {
    try {
      const now = Date.now();
      const store = readDraftStore();
      const existing = (store as any)[id] || (drafts || []).find((d) => String((d as any).id) === id) || {};
      // Keep the same time-of-day the estimate already had.
      const prev = new Date(String((existing as any).scheduledAt || ""));
      const hh = Number.isFinite(prev.getTime()) ? prev.getHours() : 9;
      const mm = Number.isFinite(prev.getTime()) ? prev.getMinutes() : 0;
      const scheduledAt = new Date(
        `${dayKey}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`
      ).toISOString();
      const draft = { ...(existing as any), id, status: "estimate", scheduledAt, updatedAt: now } as any;
      try {
        (store as any)[id] = draft;
        window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
      } catch {
      }
      setDrafts((prevList) =>
        Array.isArray(prevList) ? prevList.map((d) => (String((d as any).id) === id ? draft : d)) : [draft]
      );
      try {
        void upsertDraft({ id, data: draft });
      } catch {
      }
      try {
        void upsertCanonicalQuote({ id, data: draft });
      } catch {
      }
      notifyDraftsChanged();
      setCalMoveTarget(null);
      setEstimateFormOpen(false);
      setEfEditId(null);
    } catch {
    }
  };

  const miniCellsFor = (mc: Date) => {
    const ms = startOfMonth(mc);
    const md = daysInMonth(mc);
    const fd = ms.getDay();
    const prevMonthEnd = new Date(ms.getFullYear(), ms.getMonth(), 0);
    const prevDays = prevMonthEnd.getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < fd; i++) {
      const day = prevDays - (fd - 1 - i);
      cells.push({ date: new Date(prevMonthEnd.getFullYear(), prevMonthEnd.getMonth(), day), inMonth: false });
    }
    for (let day = 1; day <= md; day++) {
      cells.push({ date: new Date(ms.getFullYear(), ms.getMonth(), day), inMonth: true });
    }
    for (let day = 1; cells.length < 35; day++) {
      cells.push({ date: new Date(ms.getFullYear(), ms.getMonth() + 1, day), inMonth: false });
    }
    return cells;
  };

  const openEstimateFormForEdit = (j: any) => {
    const id = String((j as any).id);
    // Prefer the full local draft — the day-sheet row may be a skeletal merged
    // entry missing fields like email.
    let full: any = j;
    try {
      const local = (readDraftStore() as any)[id];
      if (local) full = local;
    } catch {
    }
    const sched = new Date(String((full as any).scheduledAt || ""));
    const hh = Number.isFinite(sched.getTime()) ? sched.getHours() : 18;
    const mm = Number.isFinite(sched.getTime()) ? sched.getMinutes() : 0;
    setEfEditId(id);
    setEfName(String((full as any).customerName || ""));
    setEfAddress(String((full as any).projectAddress || ""));
    setEfPhone(String((full as any).phoneNumber || (full as any).customerPhone || (full as any).phone || ""));
    setEfEmail(String((full as any).email || (full as any).customerEmail || ""));
    setEfTime(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
    setEfAssignee(String((full as any).estimateAssignee || ""));
    setEstimateFormOpen(true);
  };

  const beginCellPress = (e: React.PointerEvent, dayJobsList: any[]) => {
    // Long-press (~450ms) a day containing a sold job to drag it to another day.
    const job = (dayJobsList || []).find(
      (j: any) => String((j as any).status) === "sold" && !(j as any).canonicalJob
    );
    if (!job) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let started = false;
    const title = String(job.customerName || job.title || job.projectAddress || "Job");
    const color = String((job as any).color || "rgba(255,255,255,.4)");
    let prevBodyOverflow = "";

    const listenerOpts: AddEventListenerOptions = { capture: true, passive: false };
    let finished = false;
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove, listenerOpts as any);
      window.removeEventListener("pointerup", onUp, listenerOpts as any);
      window.removeEventListener("pointercancel", onCancel, listenerOpts as any);
      window.removeEventListener("touchmove", onTouchMove, listenerOpts as any);
      window.removeEventListener("touchend", onTouchEnd, listenerOpts as any);
      window.removeEventListener("touchcancel", onTouchCancel, listenerOpts as any);
    };
    const hitTestDayKey = (x: number, y: number) => {
      try {
        const el = document.elementFromPoint(x, y) as HTMLElement | null;
        return String(el?.closest?.("[data-day-key]")?.getAttribute("data-day-key") || "");
      } catch {
        return "";
      }
    };
    // Position the ghost by mutating the DOM directly — no React re-render per move.
    const updateGhost = (x: number, y: number) => {
      lastGhostPosRef.current = { x, y };
      const el = dragGhostElRef.current;
      if (el) el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      maybeFlipMonth(x);
    };
    const updateOver = (x: number, y: number) => {
      const key = hitTestDayKey(x, y);
      const kind = key ? dragTargetKind(String(job.id), key) : null;
      setDragOver((prev) => {
        if (!key || !kind) return prev ? null : prev;
        if (prev && prev.key === key && prev.kind === kind) return prev;
        return { key, kind };
      });
    };
    const timer = window.setTimeout(() => {
      started = true;
      try {
        (navigator as any)?.vibrate?.(15);
      } catch {
      }
      // Lock background scrolling while the drag is active.
      try {
        prevBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
      } catch {
      }
      lastGhostPosRef.current = { x: startX, y: startY };
      jobDragActiveRef.current = true;
      setDragJob({ id: String(job.id), title, color });
    }, 450);

    // iOS: only preventDefault on touchmove reliably blocks native scrolling.
    const onTouchMove = (ev: TouchEvent) => {
      if (!started) return;
      try {
        ev.preventDefault();
      } catch {
      }
      const t = ev.touches && ev.touches[0];
      if (t) {
        updateGhost(t.clientX, t.clientY);
        updateOver(t.clientX, t.clientY);
      }
    };
    const onTouchEnd = (ev: TouchEvent) => {
      if (!started || finished) return;
      const t = ev.changedTouches && ev.changedTouches[0];
      finish(t ? ({ clientX: t.clientX, clientY: t.clientY } as any) : undefined);
    };
    const onTouchCancel = (ev: TouchEvent) => onTouchEnd(ev);

    const onMove = (ev: PointerEvent) => {
      if (!started) {
        // Any movement before the long-press fires cancels it (scrolling stays free).
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 12) {
          window.clearTimeout(timer);
          cleanup();
        }
        return;
      }
      try {
        ev.preventDefault();
      } catch {
      }
      updateGhost(ev.clientX, ev.clientY);
      updateOver(ev.clientX, ev.clientY);
    };
    const finish = (ev?: { clientX: number; clientY: number }) => {
      window.clearTimeout(timer);
      cleanup();
      if (!started || finished) return;
      finished = true;
      dragSuppressClickUntilRef.current = Date.now() + 400;
      const x = ev ? ev.clientX : lastGhostPosRef.current.x;
      const y = ev ? ev.clientY : lastGhostPosRef.current.y;
      try {
        document.body.style.overflow = prevBodyOverflow;
      } catch {
      }
      setDragJob(null);
      setDragOver(null);
      jobDragActiveRef.current = false;
      const key = hitTestDayKey(x, y);
      if (key) dropDraggedJob(String(job.id), key);
    };
    const onUp = (ev: PointerEvent) => finish(ev);
    const onCancel = () => finish(undefined);
    window.addEventListener("pointermove", onMove, listenerOpts);
    window.addEventListener("pointerup", onUp, listenerOpts);
    window.addEventListener("pointercancel", onCancel, listenerOpts);
    window.addEventListener("touchmove", onTouchMove, listenerOpts);
    window.addEventListener("touchend", onTouchEnd, listenerOpts);
    window.addEventListener("touchcancel", onTouchCancel, listenerOpts);
  };

  const renderMonthCard = (mc: Date) => {
    const ms = startOfMonth(mc);
    const md = daysInMonth(mc);
    const fd = ms.getDay();
    const lbl = ms.toLocaleString(undefined, { month: "long", year: "numeric" });
    const prevMonthEnd = new Date(ms.getFullYear(), ms.getMonth(), 0);
    const prevDays = prevMonthEnd.getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < fd; i++) {
      const day = prevDays - (fd - 1 - i);
      cells.push({ date: new Date(prevMonthEnd.getFullYear(), prevMonthEnd.getMonth(), day), inMonth: false });
    }
    for (let day = 1; day <= md; day++) {
      cells.push({ date: new Date(ms.getFullYear(), ms.getMonth(), day), inMonth: true });
    }
    const nextCount = 35 - cells.length;
    for (let day = 1; day <= nextCount; day++) {
      cells.push({ date: new Date(ms.getFullYear(), ms.getMonth() + 1, day), inMonth: false });
    }
    return (
      <GlassCard className="p-4">
        <div className="text-center text-2xl font-black tracking-tight">{lbl}</div>

        <div className="mt-3 grid grid-cols-7 gap-1">
          {weekday.map((w) => (
            <div key={w} className="text-[11px] text-[var(--muted)] font-extrabold text-center">
              {w}
            </div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1">
          {cells.map((c) => {
            const isToday = sameDay(c.date, today);
            const isSelected = sameDay(c.date, selected);
            const isPast = startOfDay(c.date).getTime() < today0.getTime();
            const isPastLike = isPast || !c.inMonth;
            const dayKey = toKey(c.date);
            const jobs = jobsByDay.get(dayKey) ?? [];
            const dayTasks = tasksByDay.get(dayKey) ?? [];
            const isBlocked = blockedDays.set.has(dayKey);
            return (
              <button
                key={c.date.toISOString()}
                type="button"
                data-no-swipe="true"
                data-day-key={dayKey}
                onPointerDown={(e) => beginCellPress(e, jobs)}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => {
                  if (Date.now() < dragSuppressClickUntilRef.current) return;
                  // Tapping a day only selects it — details render in the
                  // card below; the editor opens from that card instead.
                  setSelected(c.date);
                }}
                className={
                  "select-none rounded-2xl border p-1 text-left h-[clamp(44px,calc((100dvh-320px)/5),96px)] transition " +
                  (isBlocked
                    ? "border-[rgba(255,80,80,.55)] bg-[rgba(180,20,20,.36)]"
                    : "border-[rgba(255,255,255,.22)] bg-[rgba(0,0,0,.22)]") +
                  (isPastLike ? " opacity-50 grayscale" : "") +
                  (isSelected
                    ? " ring-4 ring-[rgba(255,255,255,.45)] border-[rgba(255,255,255,.45)] shadow-[0_0_0_2px_rgba(0,0,0,.25)]"
                    : "") +
                  (isToday && !isSelected
                    ? " ring-4 ring-[rgba(31,200,120,.70)] shadow-[0_0_0_2px_rgba(31,200,120,.18)]"
                    : "") +
                  (dragOver?.key === dayKey
                    ? dragOver.kind === "invalid"
                      ? " ring-4 ring-[rgba(255,80,80,.60)]"
                      : " ring-4 ring-[rgba(31,200,120,.85)] shadow-[0_0_0_2px_rgba(31,200,120,.25)]"
                    : "")
                }
              >
                <div className="relative h-full">
                  <div className="flex items-start justify-between">
                    <div
                      className={
                        "text-sm font-black leading-none " +
                        (isToday ? "text-white" : "") +
                        (isPast && !isToday ? " text-[rgba(255,255,255,.55)]" : "")
                      }
                    >
                      {c.date.getDate()}
                    </div>
                  </div>

                  {jobs.length ? (
                    <div className="mt-1 w-full h-2 rounded-xl overflow-hidden bg-[rgba(255,255,255,.06)]">
                      {(() => {
                        const isEstimate = (j: any) => (j as any).status === "estimate";
                        const installs = jobs.filter((j: any) => !isEstimate(j));
                        const maxBands = 4;
                        const visibleInstalls = installs.slice(0, maxBands);
                        return visibleInstalls.length ? (
                          <div className="h-full w-full flex">
                            {visibleInstalls.map((j: any) => (
                              <div
                                key={j.id}
                                className="h-full flex-1"
                                style={{ background: isPastLike ? "rgba(255,255,255,.18)" : (j as any).color, filter: isPastLike ? "none" : "saturate(1.8) contrast(1.2)" }}
                                title={j.title || j.customerName || j.projectAddress || j.selectedStyle?.name || "Job"}
                              />
                            ))}
                          </div>
                        ) : null;
                      })()}
                    </div>
                  ) : null}

                  {(() => {
                    const isEstimate = (j: any) => (j as any).status === "estimate";
                    const installs = jobs.filter((j: any) => !isEstimate(j));
                    const estimates = jobs
                      .filter((j: any) => isEstimate(j))
                      .slice()
                      .sort((a: any, b: any) => {
                        const ar = estimateAssigneeRank(a);
                        const br = estimateAssigneeRank(b);
                        if (ar !== br) return ar - br;
                        const at = new Date(String((a as any).scheduledAt || (a as any).installDate || "") || "").getTime();
                        const bt = new Date(String((b as any).scheduledAt || (b as any).installDate || "") || "").getTime();
                        if (Number.isFinite(at) && Number.isFinite(bt) && at !== bt) return at - bt;
                        return String((a as any).id || "").localeCompare(String((b as any).id || ""));
                      });
                    const visibleInstallCount = Math.min(installs.length, 4);
                    const visibleEstimateCount = Math.min(estimates.length, 4);
                    const visibleTaskCount = Math.min(dayTasks.length, 4);
                    const visibleTotal = visibleInstallCount + visibleEstimateCount + visibleTaskCount;
                    const total = jobs.length + dayTasks.length;
                    const showOverflow = total > visibleTotal;
                    const maxEst = 4;
                    const maxStars = 4;
                    const visibleEst = estimates.slice(0, maxEst);
                    const visibleTasks = dayTasks.slice(0, maxStars);

                    return (
                      <>
                        {visibleEst.length ? (
                          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                            <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:justify-center">
                              {visibleEst.map((j: any) => (
                                <div
                                  key={j.id}
                                  className="h-2.5 w-2.5 rounded-sm"
                                  style={{ background: isPastLike ? "rgba(255,255,255,.20)" : (j as any).color, filter: isPastLike ? "none" : "saturate(1.8) contrast(1.2)", boxShadow: "0 0 0 1px rgba(0,0,0,.25), 0 0 10px rgba(0,0,0,.12)" }}
                                  title={j.title || j.customerName || j.projectAddress || j.selectedStyle?.name || "Estimate"}
                                />
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {visibleTasks.length ? (
                          <div className="absolute left-0 right-0 bottom-0 flex items-end justify-start gap-1">
                            <div className="flex flex-wrap gap-1">
                              {visibleTasks.map((t) => (
                                <div
                                  key={t.id}
                                  className="h-3 w-3 grid place-items-center"
                                  title={t.description || "Task"}
                                  style={{ color: isPastLike ? "rgba(255,255,255,.35)" : "rgba(31,200,120,.95)", textShadow: "0 0 8px rgba(0,0,0,.30)" }}
                                >
                                  <span className="text-[10px] leading-none">★</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {showOverflow ? (
                          <div className="absolute bottom-0 right-0 text-[10px] text-[var(--muted)] font-extrabold">+{total - visibleTotal}</div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </button>
            );
          })}
        </div>
      </GlassCard>
    );
  };

  const monthSwipeRef = React.useRef<{ x: number; y: number; dx: number; engaged: boolean; w: number } | null>(null);
  const monthSwipeTimerRef = React.useRef(0);
  const [swipeDx, setSwipeDx] = React.useState(0);
  const [swipeAnimating, setSwipeAnimating] = React.useState(false);

  // Which neighboring day is on screen beside the current one while swiping.
  const [daySwipePeek, setDaySwipePeek] = React.useState<-1 | 0 | 1>(0);
  const dayTrackRef = React.useRef<HTMLDivElement | null>(null);
  const dayCardRef = React.useRef<HTMLDivElement | null>(null);
  const daySwipeRef = React.useRef<{ x: number; y: number; dx: number; engaged: boolean; w: number } | null>(null);
  const daySwipeTimerRef = React.useRef(0);
  const daySwipeSuppressClickUntilRef = React.useRef(0);

  // Coming back from a job: reopen the same day with that job in the same spot.
  const [placeOnOpen] = React.useState(readCalendarReturn);
  React.useEffect(() => {
    clearCalendarPlace();
    // The browser brought the page back as it was, so there's nothing to restore.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) clearCalendarPlace();
    };
    window.addEventListener("pageshow", onPageShow);
    if (!placeOnOpen) return () => window.removeEventListener("pageshow", onPageShow);

    setCursor(new Date(placeOnOpen.month + "T12:00:00"));
    setSelected(new Date(placeOnOpen.day + "T12:00:00"));
    setDayPreviewOpen(true);
    const stop = keepAligned(() => {
      const scroller = pageScroller();
      if (scroller && Math.abs(scroller.scrollTop - placeOnOpen.pageTop) > 1) scroller.scrollTop = placeOnOpen.pageTop;
      const card = dayCardRef.current;
      const job = card?.querySelector(`[data-job-id="${CSS.escape(placeOnOpen.jobId)}"]`);
      if (!card || !job) return;
      const off = job.getBoundingClientRect().top - card.getBoundingClientRect().top - placeOnOpen.jobTop;
      if (Math.abs(off) > 1) card.scrollTop += off;
    });
    return () => {
      stop();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [placeOnOpen]);

  const onGridPointerDown = (e: React.PointerEvent) => {
    if (jobDragActiveRef.current) return; // job drag owns this gesture
    if (monthSwipeTimerRef.current) return; // mid-animation; ignore new presses
    monthSwipeRef.current = { x: e.clientX, y: e.clientY, dx: 0, engaged: false, w: (e.currentTarget as HTMLElement).clientWidth || 0 };
  };
  const onGridPointerMove = (e: React.PointerEvent) => {
    if (jobDragActiveRef.current) {
      // A job drag started during this gesture — the swipe must not fight it.
      monthSwipeRef.current = null;
      setSwipeDx(0);
      return;
    }
    const s = monthSwipeRef.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.engaged) {
      // Engage only on a clearly horizontal gesture; vertical scroll stays native.
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) s.engaged = true;
      else return;
    }
    s.dx = dx;
    setSwipeDx(dx);
  };
  const onGridPointerEnd = () => {
    if (jobDragActiveRef.current) {
      monthSwipeRef.current = null;
      setSwipeDx(0);
      return;
    }
    const s = monthSwipeRef.current;
    monthSwipeRef.current = null;
    if (!s || !s.engaged) return;
    const dx = s.dx;
    dragSuppressClickUntilRef.current = Date.now() + 350;
    const threshold = Math.min(90, Math.max(56, window.innerWidth * 0.22));
    if (Math.abs(dx) < threshold) {
      // Snap back to place.
      setSwipeAnimating(true);
      setSwipeDx(0);
      window.setTimeout(() => setSwipeAnimating(false), 240);
      return;
    }
    const dir = dx < 0 ? 1 : -1;
    const w = (s.w || Math.max(320, window.innerWidth)) + 8;
    // Slide the adjacent month fully into place, then swap cursor — the
    // neighbor card is already at offset 0 so the handoff is seamless.
    setSwipeAnimating(true);
    setSwipeDx(dir === 1 ? -w : w);
    monthSwipeTimerRef.current = window.setTimeout(() => {
      const d = new Date(cursor);
      d.setMonth(d.getMonth() + dir);
      setCursor(d);
      setSwipeAnimating(false);
      setSwipeDx(0);
      monthSwipeTimerRef.current = 0;
    }, 220);
  };

  // Moved directly on the element so a drag doesn't re-render the whole page.
  const moveDayTrack = (dx: number, animate: boolean) => {
    const track = dayTrackRef.current;
    if (!track) return;
    track.style.transition = animate ? "transform 220ms ease-out" : "none";
    track.style.transform = `translateX(${dx}px)`;
  };

  const cancelDaySwipe = () => {
    daySwipeRef.current = null;
    moveDayTrack(0, false);
    setDaySwipePeek(0);
  };

  const onDayPointerDown = (e: React.PointerEvent) => {
    if (jobDragActiveRef.current) return; // job drag owns this gesture
    if (daySwipeTimerRef.current) return; // mid-animation; ignore new presses
    const t = e.target as HTMLElement | null;
    // Buttons stay pressable — a tap never engages; only real inputs are off-limits.
    if (t?.closest?.("input,textarea,select,[contenteditable]")) return;
    daySwipeRef.current = { x: e.clientX, y: e.clientY, dx: 0, engaged: false, w: (e.currentTarget as HTMLElement).clientWidth || 0 };
  };
  const onDayPointerMove = (e: React.PointerEvent) => {
    const s = daySwipeRef.current;
    if (!s) return;
    // A job drag started during this gesture — the swipe must not fight it.
    if (jobDragActiveRef.current) return cancelDaySwipe();
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.engaged) {
      // Engage only on a clearly horizontal gesture; vertical scroll stays native.
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) s.engaged = true;
      else return;
    }
    s.dx = dx;
    setDaySwipePeek(dx < 0 ? 1 : -1);
    moveDayTrack(dx, false);
  };
  const onDayPointerEnd = () => {
    const s = daySwipeRef.current;
    daySwipeRef.current = null;
    if (!s || !s.engaged) return;
    // The gesture was a swipe — swallow the click so a drag that began on a
    // button doesn't also fire that button.
    daySwipeSuppressClickUntilRef.current = Date.now() + 350;
    const w = s.w || 360;
    const threshold = Math.min(90, Math.max(48, w * 0.22));
    const dir = Math.abs(s.dx) < threshold ? 0 : s.dx < 0 ? 1 : -1;
    moveDayTrack(-dir * (w + DAY_GAP_PX), true);
    daySwipeTimerRef.current = window.setTimeout(() => {
      daySwipeTimerRef.current = 0;
      // Swap the day and reset the track before the next paint; the neighbor is
      // already in place, so the handoff is seamless.
      flushSync(() => {
        if (dir)
          setSelected((prev) => {
            const d = new Date(prev);
            d.setDate(d.getDate() + dir);
            return d;
          });
        setDaySwipePeek(0);
      });
      moveDayTrack(0, false);
      if (dir && dayCardRef.current) dayCardRef.current.scrollTop = 0;
    }, 220);
  };

  const renderDayEditor = (day: Date) => {
    const dayJobs = jobsForDay(day);
    const dayBlocks = blockedDays.byKey.get(toKey(day)) ?? [];
    const dayTasks = tasksByDay.get(toKey(day)) ?? [];
    return (
      <>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="min-w-0 text-2xl font-black tracking-tight truncate whitespace-nowrap">
                {day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => {
                    setTaskOpen(true);
                    setTaskDate(toKey(day));
                    setTaskTime("09:00");
                    setTaskDesc("");
                  }}
                  className="rounded-2xl border px-3 py-2 text-[12px] font-black border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.12)] hover:bg-[rgba(31,200,120,.18)]"
                >
                  Task
                </button>
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => {
                    const k = toKey(day);
                    setBlockStart(k);
                    setBlockEnd(k);
                    setBlockOpen(true);
                  }}
                  className="rounded-2xl border px-3 py-2 text-[12px] font-black border-[rgba(255,80,80,.55)] bg-[rgba(255,80,80,.18)] hover:bg-[rgba(255,80,80,.24)]"
                >
                  Block
                </button>
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => {
                    setEfEditId(null);
                    setEfName("");
                    setEfAddress("");
                    setEfPhone("");
                    setEfEmail("");
                    setEfTime("18:00");
                    setEfAssignee("");
                    setEstimateFormOpen(true);
                  }}
                  className="rounded-2xl border px-3 py-2 text-[12px] font-black border-[rgba(90,160,255,.55)] bg-[rgba(90,160,255,.14)] hover:bg-[rgba(90,160,255,.22)]"
                >
                  Estimate
                </button>
              </div>
            </div>

              {dayBlocks.length ? (
                <div className="mt-3 grid gap-2">
                  {dayBlocks.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-[rgba(255,80,80,.35)] bg-[rgba(255,80,80,.10)] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[12px] font-black">Blocked</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setBlockOuts(deleteBlockOutLocal(b.id));
                            saveBlockOutsRemote();
                          }}
                          className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2.5 py-1 text-[11px] font-black"
                        >
                          Delete
                        </button>
                      </div>
                      <div className="mt-1">
                        <div className="inline-flex max-w-full rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] truncate">
                          {b.description}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {dayTasks.length ? (
                <div className="mt-3 grid gap-2">
                  {dayTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-[rgba(31,200,120,.35)] bg-[rgba(31,200,120,.10)] px-3 py-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-black truncate">{t.description || "Task"}</div>
                          <div className="text-[11px] text-[var(--muted)] mt-1">
                            {formatTimeLocal(String((t as any).atIso || ""))}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const ts = Date.now();
                              const next = readTaskStore().map((x) =>
                                x.id === t.id ? ({ ...(x as any), deletedAt: ts, updatedAt: ts } as CalendarTask) : x
                              );
                              writeTaskStore(next);
                              setTasks(next);
                              saveTasksRemote();
                            }}
                            className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2.5 py-1 text-[11px] font-black"
                          >
                            Delete
                          </button>
                          <div className="h-3 w-3 grid place-items-center" style={{ color: "rgba(31,200,120,.95)" }} aria-hidden="true">
                            <span className="text-[14px] leading-none">★</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {dayJobs.length ? (
                <div className="mt-3 grid gap-2">
                  {dayJobs.map((j) => {
                    const pos = soldQueue.findIndex((q) => q.id === j.id);
                    const phone = String((j as any).customerPhone || (j as any).phone || (j as any).phoneNumber || "");
                    const address = String((j as any).projectAddress || (j as any).address || "");
                    const canCall = Boolean(phone);
                    const canNav = Boolean(address);
                    const openNav = () => openInMaps(address);
                    const openCall = () => {
                      if (!phone) return;
                      const p = phone.replace(/[^0-9+]/g, "");
                      window.location.assign(`tel:${p}`);
                    };
                    const jobStatus = String((j as any).status || "");
                    const jobHold = String((j as any).holdDate || "").slice(0, 10);
                    const jobLockTs = Number((j as any).queueLockedAt);
                    const jobLocked = (j as any).queueLocked === false
                      ? false
                      : ((j as any).queueLocked === true || (Number.isFinite(jobLockTs) && jobLockTs > 0));
                    const jobLabor = Number.isFinite(Number((j as any).spanDays)) && Number((j as any).spanDays) > 0
                      ? Number((j as any).spanDays)
                      : computeSpanDays((j as any).laborDays);
                    return (
                      <div
                        key={j.id}
                        data-job-id={j.id}
                        className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-3 py-3"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          saveCalendarPlace({
                            month: toKey(cursor),
                            day: toKey(day),
                            pageTop: pageScroller()?.scrollTop ?? 0,
                            jobId: String(j.id),
                            jobTop: e.currentTarget.getBoundingClientRect().top - (dayCardRef.current?.getBoundingClientRect().top ?? 0)
                          });
                          if (jobStatus === "estimate") {
                            const eid = String((j as any).id || "").trim();
                            if (eid) window.location.assign(`/estimates?draft=${encodeURIComponent(eid)}`);
                            return;
                          }
                          openContractPreview(j);
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-black truncate">
                              {j.customerName || j.title || j.projectAddress || j.selectedStyle?.name || "Job"}
                            </div>
                            <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                              {j.title && j.customerName ? j.title : ""}
                            </div>
                            <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                              {j.projectAddress || ""}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2 min-w-0">
                            {String((j as any).status) === "estimate" ? (
                              <>
                                <button
                                  type="button"
                                  data-no-swipe="true"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openEstimateFormForEdit(j);
                                  }}
                                  className="rounded-xl border border-[rgba(90,160,255,.55)] bg-[rgba(90,160,255,.14)] hover:bg-[rgba(90,160,255,.22)] px-2.5 py-1.5 text-[11px] font-black"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  data-no-swipe="true"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setCalMoveCursor(new Date(day));
                                    setCalMoveTarget({ type: "estimate", id: String((j as any).id) });
                                  }}
                                  className="rounded-xl border border-[rgba(255,196,90,.55)] bg-[rgba(255,196,90,.14)] hover:bg-[rgba(255,196,90,.22)] px-2.5 py-1.5 text-[11px] font-black"
                                >
                                  Move
                                </button>
                              </>
                            ) : null}
                            {String((j as any).status) === "sold" && !(j as any).canonicalJob ? (
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setCalMoveCursor(new Date(day));
                                  setCalMoveTarget({ type: "job", id: String((j as any).id) });
                                }}
                                className="rounded-xl border border-[rgba(255,196,90,.55)] bg-[rgba(255,196,90,.14)] hover:bg-[rgba(255,196,90,.22)] px-2.5 py-1.5 text-[11px] font-black"
                              >
                                Move
                              </button>
                            ) : null}
                            {pos >= 0 ? <div className="text-[14px] font-black text-white">#{pos + 1}</div> : null}
                            <div
                              className={"h-3 w-3 " + ((j as any).status === "estimate" ? "rounded-none" : "rounded-full")}
                              style={{
                                background: (j as any).color ?? "rgba(255,255,255,.25)",
                                filter: "saturate(1.8) contrast(1.2)",
                                boxShadow: "0 0 0 1px rgba(0,0,0,.25), 0 0 10px rgba(0,0,0,.15)"
                              }}
                              aria-hidden="true"
                            />
                          </div>
                        </div>

                        <div className="text-[11px] text-[var(--muted)] mt-1">
                          {(j as any).status === "estimate" && String((j as any).scheduledAt || "")
                            ? `Scheduled ${formatTimeLocal(String((j as any).scheduledAt))}`
                            : (j as any).installDate
                              ? `Start ${(j as any).installDate}`
                              : ""}
                          {(j as any).status === "estimate" ? "" : (j as any).end ? ` · End ${toKey((j as any).end)}` : ""}
                        </div>

                        <div className="text-[11px] text-[var(--muted)] mt-1">
                          {(j.selectedStyle?.name || "").trim()}
                          {totalLfFromDraft(j) ? ` · ${Math.round(totalLfFromDraft(j))} LF` : ""}
                        </div>

                        {(canCall || canNav) ? (
                          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                            <button
                              type="button"
                              data-no-swipe="true"
                              disabled={!canCall}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openCall();
                              }}
                              className={
                                "rounded-xl border px-3 py-2 text-[12px] font-black " +
                                (canCall
                                  ? "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] hover:bg-[rgba(31,200,120,.18)]"
                                  : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50")
                              }
                            >
                              Call
                            </button>
                            <button
                              type="button"
                              data-no-swipe="true"
                              disabled={!canNav}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openNav();
                              }}
                              className={
                                "rounded-xl border px-3 py-2 text-[12px] font-black " +
                                (canNav
                                  ? "border-[rgba(80,160,255,.45)] bg-[rgba(80,160,255,.12)] hover:bg-[rgba(80,160,255,.18)]"
                                  : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50")
                              }
                            >
                              Navigate
                            </button>
                          </div>
                        ) : null}

                        {jobStatus === "sold" ? (
                          <div
                            className="mt-2 grid gap-2"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                              <button
                                type="button"
                                data-no-swipe="true"
                                disabled={Boolean(jobHold) || jobLocked || pos < 0}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (pos < 0) return;
                                  setMoveOpenId(j.id);
                                  setMovePreviewPos(pos + 1);
                                  setMoveError("");
                                  setMoveSaving(false);
                                }}
                                className={
                                  "rounded-xl border px-3 py-2 text-[12px] font-black " +
                                  (jobHold || jobLocked || pos < 0
                                    ? "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50"
                                    : "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] hover:bg-[rgba(31,200,120,.18)]")
                                }
                              >
                                Move
                              </button>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (holdOpenId === j.id) {
                                    setHoldOpenId(null);
                                    return;
                                  }
                                  setHoldOpenId(j.id);
                                  setHoldDraftIso(jobHold);
                                }}
                                className={
                                  "rounded-xl border px-3 py-2 text-[12px] font-black truncate " +
                                  (jobHold
                                    ? "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.14)] hover:bg-[rgba(31,200,120,.20)]"
                                    : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]")
                                }
                              >
                                {jobHold ? `Hold ${jobHold}` : "Hold"}
                              </button>
                            </div>
                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                              <div className="inline-flex w-full min-w-0 items-stretch justify-center rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(0,0,0,.18)] overflow-hidden">
                                <button
                                  type="button"
                                  data-no-swipe="true"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    adjustLaborDays(j.id, -1, j);
                                  }}
                                  className="px-4 py-2 text-[15px] font-black bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]"
                                  aria-label="Decrease labor days"
                                >
                                  -
                                </button>
                                <div className="px-4 py-2 text-[15px] font-black leading-none flex items-center">
                                  {jobLabor}
                                </div>
                                <button
                                  type="button"
                                  data-no-swipe="true"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    adjustLaborDays(j.id, 1, j);
                                  }}
                                  className="px-4 py-2 text-[15px] font-black bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]"
                                  aria-label="Increase labor days"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleComplete(j.id);
                                }}
                                className="rounded-xl border px-3 py-2 text-[12px] font-black border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.18)] hover:bg-[rgba(31,200,120,.24)]"
                                title="Mark job complete"
                              >
                                Complete
                              </button>
                            </div>
                            {holdOpenId === j.id ? (
                              <div
                                className="grid gap-2 min-w-0"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                }}
                              >
                                <input
                                  type="date"
                                  value={holdDraftIso}
                                  onChange={(e) => setHoldDraftIso(e.currentTarget.value)}
                                  className="w-full max-w-full min-w-0 rounded-xl px-2 py-1.5 text-[11px] font-black bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.14)] outline-none"
                                />
                                <div className="grid grid-cols-3 gap-2">
                                  <button
                                    type="button"
                                    data-no-swipe="true"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setHoldDate(j.id, undefined);
                                      setHoldOpenId(null);
                                      setHoldDraftIso("");
                                    }}
                                    className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2 py-1.5 text-[11px] font-black"
                                  >
                                    Clear
                                  </button>
                                  <button
                                    type="button"
                                    data-no-swipe="true"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setHoldOpenId(null);
                                    }}
                                    className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2 py-1.5 text-[11px] font-black"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    data-no-swipe="true"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setHoldDate(j.id, holdDraftIso || undefined);
                                      setHoldOpenId(null);
                                    }}
                                    className="w-full rounded-xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-2 py-1.5 text-[11px] font-black"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-3 text-sm text-[var(--muted)]">No jobs scheduled.</div>
              )}

              <div className="mt-4 flex items-center justify-start">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => requestCloseDayPreview()}
                  className="rounded-2xl border px-4 py-2 text-[12px] font-black border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]"
                >
                  Close
                </button>
              </div>
      </>
    );
  };

  return (
    <div
      className="vf-sharp space-y-4"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 136px)" }}
    >
      <PullToRefresh onRefresh={refreshCalendar} isBlocked={() => jobDragActiveRef.current} />
      {portalReady && dayPreviewOpen ? createPortal(
        <div
          className="vf-sharp fixed inset-0 z-[70] overflow-x-clip grid place-items-center p-3"
          role="dialog"
          aria-modal="true"
          style={{ touchAction: "pan-y" }}
        >
          <div
            className="absolute inset-0 bg-black/40"
            onPointerDown={(e) => {
              if (e.target !== e.currentTarget) return;
              e.preventDefault();
              e.stopPropagation();
              window.setTimeout(() => requestCloseDayPreview(), 0);
            }}
          />
          <div
            ref={dayTrackRef}
            className="relative w-full max-w-[520px]"
            onClick={(e) => {
              e.stopPropagation();
            }}
            onClickCapture={(e) => {
              if (Date.now() < daySwipeSuppressClickUntilRef.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            // Capture phase: arm the swipe BEFORE any child can stopPropagation
            // (action rows and editors inside do exactly that on pointerdown).
            onPointerDownCapture={onDayPointerDown}
            onPointerDown={(e) => {
              // Allow scroll/zoom inside card; still block bubbling to overlay close.
              e.stopPropagation();
            }}
            onPointerMove={onDayPointerMove}
            onPointerUp={onDayPointerEnd}
            onPointerCancel={onDayPointerEnd}
            style={{
              // pan-y only: horizontal drags are ours — letting the browser
              // claim them as native pans cancels the pointer stream mid-swipe.
              touchAction: daySwipePeek ? "none" : "pan-y pinch-zoom",
              WebkitTouchCallout: "none",
              WebkitUserSelect: "none",
              userSelect: "none",
              willChange: "transform"
            }}
          >
            <div ref={dayCardRef} className="max-h-[85dvh] overflow-y-auto overflow-x-hidden rounded-3xl border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.92)] shadow-glass backdrop-blur-ios p-4 pb-24">
              {renderDayEditor(selected)}
            </div>
            {daySwipePeek ? (
              <div
                aria-hidden="true"
                className="absolute top-1/2 w-full -translate-y-1/2 pointer-events-none max-h-[85dvh] overflow-y-auto overflow-x-hidden rounded-3xl border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.92)] shadow-glass backdrop-blur-ios p-4 pb-24"
                style={{ [daySwipePeek === 1 ? "left" : "right"]: `calc(100% + ${DAY_GAP_PX}px)` }}
              >
                {renderDayEditor(new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() + daySwipePeek, 12))}
              </div>
            ) : null}
          </div>
        </div>
      , document.body) : null}

      {portalReady && queueOpen ? createPortal(
        <div
          className="vf-sharp fixed inset-0 z-[70] overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          style={{ touchAction: "pan-y" }}
        >
          <div
            className="absolute inset-0 bg-black/40"
            onPointerDown={(e) => {
              if (e.target !== e.currentTarget) return;
              e.preventDefault();
              e.stopPropagation();
              window.setTimeout(() => setQueueOpen(false), 0);
            }}
          />

          <div
            className="absolute inset-0 p-2 flex"
            style={{ paddingTop: "calc(var(--vf-header-h, 0px) + 8px)" }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
          >
            <GlassCard
              className="w-full max-w-[440px] mx-auto p-2 overflow-hidden overflow-x-hidden flex flex-col max-h-[calc(100dvh-var(--vf-header-h,0px)-24px)] bg-[rgba(78,91,49,1)]"
              style={{ background: "rgb(78,91,49)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-black">Job Queue</div>
                <button
                  type="button"
                  onClick={() => setDiagOn((v) => !v)}
                  className="text-[10px] font-bold text-white/40 px-2 py-1"
                  aria-label="Toggle diagnostics"
                >
                  diag
                </button>
              </div>

              {diagOn ? (
                <div className="mt-2 rounded-xl border border-[var(--stroke)] bg-[rgba(0,0,0,.35)] p-2 text-[10px] font-mono whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                  <div className="font-black">diag — drafts {drafts.length} · queue {soldQueue.length}</div>
                  <input
                    type="text"
                    value={diagQuery}
                    onChange={(e) => setDiagQuery(e.target.value)}
                    placeholder="search name/id…"
                    className="my-1 w-full rounded-md border border-[var(--stroke)] bg-black/30 px-2 py-1 text-[11px]"
                  />
                  {diagRows.map((r) => (
                    <div key={r.id}>
                      {r.name ? `${r.name} · ` : ""}…{r.id.slice(-8)} · {r.status || "?"}{r.cached ? ` (cache ${r.cached})` : ""} · rank {String(r.rank ?? "?")}{r.hidden ? " hidden" : ""}{r.cj ? ` job@${r.sd}` : ""} — {r.reason}
                    </div>
                  ))}
                </div>
              ) : null}

              <div
                ref={queueListRef}
                className="mt-2 grid content-start gap-2.5 flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-3 transform-gpu will-change-transform"
                style={{ overflowAnchor: "none", WebkitOverflowScrolling: "touch", touchAction: "pan-y", transform: "translateZ(0)" }}
              >
                {soldQueue.length === 0 ? (
                  <div className="text-sm text-[var(--muted)]">No sold jobs in queue.</div>
                ) : null}
                {soldQueueComputed.map((row) => {
                  const { j, idx, allowSat, allowSun, style, lf, labor, hold, startIso, hasStarted, locked, dotColor, endIso, usedWeekend } = row;
                  const isHi = highlightQueueId === j.id;
                  const isCurrentQueueJob = idx === 0;
                  const isActiveForUi = isCurrentQueueJob && hasStarted;
                  const canInteractLock = isCurrentQueueJob;
                  const savePending = pendingSaveById[String(j.id)];
                  const saveErr = saveErrorById[String(j.id)] || "";
                  return (
                    <div
                      key={j.id}
                      data-queue-id={j.id}
                      className={
                        "rounded-2xl border px-2 py-2 transition-colors duration-150 transform-gpu will-change-transform " +
                        (isHi
                          ? "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.16)]"
                          : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]")
                      }
                    >
                      <div className="flex flex-col gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-black truncate min-w-0">
                            {j.customerName || j.title || j.projectAddress || j.selectedStyle?.name || "Job"}
                          </div>
                          <div className="text-[10px] text-[var(--muted)] mt-0.5 truncate">
                            {style ? style : ""}
                            {lf ? ` · ${Math.round(lf)} LF` : ""}
                            {j.projectAddress ? ` · ${j.projectAddress}` : ""}
                          </div>
                          <div className="text-[10px] text-[var(--muted)] mt-0.5 break-words">
                            {startIso ? `Start ${startIso}` : ""}
                            {endIso ? ` · End ${endIso}` : ""}
                            {hold ? ` · Hold ${hold}` : ""}
                          </div>
                        </div>
                        <div className="w-full grid grid-cols-[auto,1fr,auto] items-center gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className="h-3.5 w-3.5 rounded-full shrink-0"
                              style={{
                                background: dotColor,
                                filter: "saturate(1.8) contrast(1.2)",
                                boxShadow: "0 0 0 1px rgba(0,0,0,.25), 0 0 10px rgba(0,0,0,.15)"
                              }}
                              aria-hidden="true"
                            />
                            <div className="text-[14px] font-black text-white">#{idx + 1}</div>
                            {savePending ? (
                              <div
                                className="rounded-full border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] px-2 py-[2px] text-[10px] font-black leading-none text-white/90"
                                title="Saving…"
                              >
                                Sync…
                              </div>
                            ) : saveErr ? (
                              <div
                                className="rounded-full border border-[rgba(255,80,80,.55)] bg-[rgba(255,80,80,.18)] px-2 py-[2px] text-[10px] font-black leading-none text-white"
                                title={saveErr}
                              >
                                Unsynced
                              </div>
                            ) : null}
                          </div>

                          <div className="flex justify-center">
                            <div className="inline-flex rounded-2xl border border-[rgba(255,255,255,.14)] bg-[rgba(0,0,0,.18)] overflow-hidden">
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  adjustLaborDays(j.id, -1, j);
                                }}
                                className="px-5 py-3 text-[18px] font-black bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]"
                                aria-label="Decrease labor days"
                              >
                                -
                              </button>
                              <div className="px-5 py-3 text-[18px] font-black leading-none min-w-[56px] text-center">
                                {labor}
                              </div>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  adjustLaborDays(j.id, 1, j);
                                }}
                                className="px-5 py-3 text-[18px] font-black bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]"
                                aria-label="Increase labor days"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-no-swipe="true"
                              disabled={!canInteractLock}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();

                                if (!canInteractLock) return;

                                if (locked) {
                                  // Unlock = clear explicit start so it rebases from today.
                                  setQueueLocked(j.id, false, undefined, j as any);
                                } else {
                                  // Lock = pin whatever the queue currently has scheduled.
                                  if (!startIso) return;
                                  setQueueLocked(j.id, true, startIso, j as any);
                                }
                              }}
                              className={
                                "rounded-full border px-3 py-2 text-[11px] font-black leading-none transition " +
                                (canInteractLock
                                  ? locked
                                    ? "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.18)] hover:bg-[rgba(31,200,120,.24)]"
                                    : "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.14)] hover:bg-[rgba(31,200,120,.18)]"
                                  : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50")
                              }
                              title={
                                isCurrentQueueJob
                                  ? locked
                                    ? "Locked (anchored)"
                                    : "Unlocked (can slide)"
                                  : "Only the #1 job can be locked"
                              }
                            >
                              {locked ? "Locked" : "Unlock"}
                            </button>

                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                data-no-swipe="true"
                                disabled={Boolean(hold) || locked || idx <= 0}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  void moveQueue(j.id, -1);
                                }}
                                className={
                                  "rounded-lg border px-2 py-1 text-[11px] font-black leading-none " +
                                  (Boolean(hold) || locked || idx <= 0
                                    ? "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50"
                                    : "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] hover:bg-[rgba(31,200,120,.18)]")
                                }
                                aria-label="Move up"
                                title="Move up"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                data-no-swipe="true"
                                disabled={Boolean(hold) || locked || idx >= soldQueueComputed.length - 1}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  void moveQueue(j.id, 1);
                                }}
                                className={
                                  "rounded-lg border px-2 py-1 text-[11px] font-black leading-none " +
                                  (Boolean(hold) || locked || idx >= soldQueueComputed.length - 1
                                    ? "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50"
                                    : "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] hover:bg-[rgba(31,200,120,.18)]")
                                }
                                aria-label="Move down"
                                title="Move down"
                              >
                                ▼
                              </button>
                            </div>

                            <button
                              type="button"
                              data-no-swipe="true"
                              disabled={Boolean(hold) || locked}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (locked) return;
                                setMoveOpenId(j.id);
                                setMovePreviewPos(idx + 1);
                                setMoveError("");
                                setMoveSaving(false);
                              }}
                              className={
                                "rounded-2xl border px-4 py-2 text-[14px] font-black leading-none " +
                                (hold || locked
                                  ? "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] opacity-50"
                                  : "border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)]")
                              }
                              aria-label="Move"
                              title="Move"
                            >
                              Move
                            </button>
                          </div>
                        </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (holdOpenId === j.id) {
                              setHoldOpenId(null);
                              return;
                            }
                            setHoldOpenId(j.id);
                            setHoldDraftIso(hold);
                          }}
                          className={
                            "rounded-full border px-3 py-1 text-[10px] font-black leading-none transition max-w-[120px] truncate " +
                            (hold
                              ? "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.14)] hover:bg-[rgba(31,200,120,.20)]"
                              : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]")
                          }
                          title={hold ? `Hold ${hold}` : "Hold"}
                        >
                          {hold ? `Hold ${hold}` : "Hold"}
                        </button>

                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleComplete(j.id);
                          }}
                          className="rounded-full border px-3 py-1 text-[10px] font-black leading-none transition border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.18)] hover:bg-[rgba(31,200,120,.24)]"
                          title="Mark job complete"
                        >
                          Complete
                        </button>

                        <div className="inline-flex rounded-2xl border border-[rgba(255,255,255,.14)] overflow-hidden">
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleWeekendAllowed(j.id, "sat", j);
                            }}
                            className={
                              "px-5 py-3 text-[16px] font-black transition-colors " +
                              (allowSat
                                ? "border-r border-[rgba(255,255,255,.14)] bg-[rgba(255,80,80,.18)] hover:bg-[rgba(255,80,80,.24)]"
                                : "border-r border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] opacity-80")
                            }
                            aria-pressed={allowSat}
                          >
                            Sat
                          </button>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleWeekendAllowed(j.id, "sun", j);
                            }}
                            className={
                              "px-5 py-3 text-[16px] font-black transition-colors " +
                              (allowSun
                                ? "bg-[rgba(255,80,80,.18)] hover:bg-[rgba(255,80,80,.24)]"
                                : "bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] opacity-80")
                            }
                            aria-pressed={allowSun}
                          >
                            Sun
                          </button>
                        </div>

                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            resetLaborDays(j.id);
                          }}
                          className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2 py-1.5 text-[11px] font-black"
                        >
                          Reset
                        </button>
                      </div>

                        {holdOpenId === j.id ? (
                          <div
                            className="mt-1 grid gap-2 min-w-0"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <input
                              type="date"
                              value={holdDraftIso}
                              onChange={(e) => setHoldDraftIso(e.currentTarget.value)}
                              className="w-full max-w-full min-w-0 rounded-xl px-2 py-1.5 text-[11px] font-black bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.14)] outline-none"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setHoldDate(j.id, undefined);
                                  setHoldOpenId(null);
                                  setHoldDraftIso("");
                                }}
                                className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2 py-1.5 text-[11px] font-black"
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setHoldOpenId(null);
                                }}
                                className="w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-2 py-1.5 text-[11px] font-black"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setHoldDate(j.id, holdDraftIso || undefined);
                                  setHoldOpenId(null);
                                }}
                                className="w-full rounded-xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-2 py-1.5 text-[11px] font-black"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="sticky bottom-0 -mx-2 mt-2 px-2 pb-[calc(env(safe-area-inset-bottom)+8px)]">
                <div className="backdrop-blur-ios bg-[rgba(20,30,24,.55)] border border-[var(--stroke)] shadow-glass rounded-2xl p-2">
                  <div className="flex items-center justify-start px-1">
                    <SecondaryButton
                      data-no-swipe="true"
                      onClick={() => setQueueOpen(false)}
                    >
                      Close
                    </SecondaryButton>
                  </div>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>,
        document.body
      ) : null}

      {portalReady && moveOpenId ? createPortal(
        <div
          className="vf-sharp fixed inset-0 z-[80] grid place-items-center p-2"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMoveOpenId(null);
            setMovePreviewPos(null);
            setMoveError("");
            setMoveSaving(false);
          }}
        >
          <div
            className="w-full max-w-[420px]"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
          >
            <GlassCard className="p-3 overflow-hidden overflow-x-hidden flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black">Move job</div>
                <SecondaryButton
                  data-no-swipe="true"
                  type="button"
                  onClick={() => {
                    setMoveOpenId(null);
                    setMovePreviewPos(null);
                    setMoveError("");
                    setMoveSaving(false);
                  }}
                >
                  Close
                </SecondaryButton>
              </div>

              {moveError ? (
                <div className="mt-2 rounded-2xl border border-[rgba(255,80,80,.45)] bg-[rgba(255,80,80,.14)] px-3 py-2 text-[12px] font-black text-[rgba(255,240,240,.95)]">
                  {moveError}
                </div>
              ) : null}

              <div className="mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={async () => {
                    if (!moveOpenId) return;
                    const cur = typeof movePreviewPos === "number" ? movePreviewPos : 1;
                    const fixed = soldQueue.map((j) => {
                      const hold = Boolean(String((j as any).holdDate || "").slice(0, 10));
                      const lockTs = Number((j as any).queueLockedAt);
                      const hasLockTs = Number.isFinite(lockTs) && lockTs > 0;
                      const locked = (j as any).queueLocked === false ? false : (j as any).queueLocked === true || hasLockTs;
                      return Boolean(hold || locked);
                    });
                    let next = cur - 1;
                    while (next >= 1 && fixed[next - 1]) next -= 1;
                    if (next >= 1) {
                      const res: any = await moveQueue(moveOpenId, -1);
                      if (!res?.ok) {
                        setMoveError(String(res?.reason || "MOVE_FAILED"));
                        return;
                      }
                      setMoveError("");
                      setMovePreviewPos(next);
                    }
                  }}
                  className="w-full sm:w-auto rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-5 py-4 text-[18px] font-black leading-none"
                  aria-label="Move up"
                >
                  ▲
                </button>

                <div className="flex-1 text-center min-w-0">
                  <div className="text-[11px] text-[var(--muted)]">Position</div>
                  <div className="text-3xl font-black leading-none">
                    {typeof movePreviewPos === "number" ? movePreviewPos : "—"}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] mt-1 break-words">Holds keep their slot</div>
                </div>

                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={async () => {
                    if (!moveOpenId) return;
                    const cur = typeof movePreviewPos === "number" ? movePreviewPos : 1;
                    const fixed = soldQueue.map((j) => {
                      const hold = Boolean(String((j as any).holdDate || "").slice(0, 10));
                      const lockTs = Number((j as any).queueLockedAt);
                      const hasLockTs = Number.isFinite(lockTs) && lockTs > 0;
                      const locked = (j as any).queueLocked === false ? false : (j as any).queueLocked === true || hasLockTs;
                      return Boolean(hold || locked);
                    });
                    let next = cur + 1;
                    while (next <= fixed.length && fixed[next - 1]) next += 1;
                    if (next <= fixed.length) {
                      const res: any = await moveQueue(moveOpenId, 1);
                      if (!res?.ok) {
                        setMoveError(String(res?.reason || "MOVE_FAILED"));
                        return;
                      }
                      setMoveError("");
                      setMovePreviewPos(next);
                    }
                  }}
                  className="w-full sm:w-auto rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-5 py-4 text-[18px] font-black leading-none"
                  aria-label="Move down"
                >
                  ▼
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <SecondaryButton
                  data-no-swipe="true"
                  onClick={() => {
                    setMoveOpenId(null);
                    setMovePreviewPos(null);
                    setMoveError("");
                    setMoveSaving(false);
                  }}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  data-no-swipe="true"
                  type="button"
                  disabled={moveSaving}
                  onClick={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!moveOpenId) return;
                    const pos = typeof movePreviewPos === "number" ? movePreviewPos : null;
                    if (!pos) return;
                    if (moveSaving) return;
                    setMoveSaving(true);
                    setMoveError("");
                    try {
                      const res: any = await applyMoveToPosition(moveOpenId, pos);
                      if (!res?.ok) {
                        const reason = String(res?.reason || "MOVE_FAILED");
                        setMoveError(reason);
                        setMoveSaving(false);
                        return;
                      }
                      setMoveOpenId(null);
                      setMovePreviewPos(null);
                      setMoveSaving(false);
                    } catch {
                      setMoveError("MOVE_EXCEPTION");
                      setMoveSaving(false);
                    }
                  }}
                >
                  {moveSaving ? "Saving…" : "Save"}
                </PrimaryButton>
              </div>
            </GlassCard>
          </div>
        </div>,
        document.body
      ) : null}

      {portalReady
        ? createPortal(
            <div className="vf-sharp fixed left-0 right-0 z-50 px-4" style={{ bottom: "calc(env(safe-area-inset-bottom) + 24px)" }}>
              <div className="mx-auto max-w-[980px]">
                <SwipeBar page="/calendar">
                  <div className="mx-auto w-full max-w-[560px] flex items-center justify-center">
                    <button
                      type="button"
                      data-no-swipe="true"
                      onClick={() => {
                        setQueueOpen(true);
                      }}
                      className="rounded-2xl border px-4 py-3 text-[13px] font-black border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.14)] hover:bg-[rgba(31,200,120,.20)]"
                      aria-label="Job Queue"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span>Job Queue</span>
                        <span className="rounded-full border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] px-2 py-[2px] text-[11px] font-black leading-none">
                          {soldQueue.length}
                        </span>
                      </span>
                    </button>
                  </div>
                </SwipeBar>
              </div>
            </div>,
            document.body
          )
        : null}

      {blockOpen ? (
        <div
          className="vf-sharp fixed inset-0 z-[80] grid place-items-center p-3"
          role="dialog"
          aria-modal="true"
          data-no-swipe="true"
          onPointerDownCapture={(e) => {
            e.stopPropagation();
          }}
        >
          <div
            className="absolute inset-0 bg-black/40"
            data-no-swipe="true"
            onPointerDownCapture={(e) => {
              e.stopPropagation();
            }}
          />
          <div
            className="relative w-full max-w-[520px]"
            data-no-swipe="true"
            onClick={(e) => {
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            onPointerDownCapture={(e) => {
              e.stopPropagation();
            }}
          >
            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-black">Block Out Dates</div>
                <SecondaryButton onClick={() => setBlockOpen(false)}>Close</SecondaryButton>
              </div>
              <div className="mt-3 grid gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => {
                      const el = blockStartInputRef.current;
                      if (!el) return;
                      try {
                        el.showPicker?.();
                        el.focus();
                      } catch {
                        // ignore
                      }
                    }}
                    className="w-full min-w-0 truncate rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] px-3 py-2 text-[12px] font-black text-left"
                  >
                    {blockStart || "Start"}
                  </button>
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => {
                      const el = blockEndInputRef.current;
                      if (!el) return;
                      try {
                        el.showPicker?.();
                        el.focus();
                      } catch {
                        // ignore
                      }
                    }}
                    className="w-full min-w-0 truncate rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] px-3 py-2 text-[12px] font-black text-left"
                  >
                    {blockEnd || "Stop"}
                  </button>

                  <input
                    ref={blockStartInputRef}
                    type="date"
                    value={blockStart}
                    onChange={(e) => {
                      setBlockStart(e.currentTarget.value);
                      if (!blockEnd) setBlockEnd(e.currentTarget.value);
                    }}
                    className="sr-only"
                  />
                  <input
                    ref={blockEndInputRef}
                    type="date"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.currentTarget.value)}
                    className="sr-only"
                  />
                </div>

                <input
                  ref={blockDescInputRef}
                  data-no-swipe="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  value={blockDesc}
                  onChange={(e) => setBlockDesc(e.currentTarget.value)}
                  className="w-full rounded-xl px-3 py-2 text-[12px] font-black bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.14)] outline-none"
                  placeholder="Description"
                />

                <div className="flex items-center justify-end gap-2">
                  <SecondaryButton
                    onClick={() => {
                      setBlockStart("");
                      setBlockEnd("");
                      setBlockDesc("");
                    }}
                  >
                    Clear
                  </SecondaryButton>
                  <SecondaryButton
                    onClick={() => {
                      const s = blockStart;
                      const e = blockEnd || blockStart;
                      if (!s || !e) return;
                      const desc = (blockDesc || "Blocked").slice(0, 120);
                      const list = readBlockOutStore();
                      const id = `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
                      list.push({ id, startIso: s, endIso: e, description: desc, createdAt: Date.now(), unsynced: true });
                      writeBlockOutStore(list);
                      setBlockOuts(list);
                      saveBlockOutsRemote();
                      setBlockStart("");
                      setBlockEnd("");
                      setBlockDesc("");
                    }}
                  >
                    Add
                  </SecondaryButton>
                </div>
              </div>

              {blockOuts.length ? (
                <div className="mt-3 grid gap-2">
                  {blockOuts
                    .slice()
                    .sort((a, b) => a.startIso.localeCompare(b.startIso))
                    .map((b) => (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-[rgba(255,80,80,.35)] bg-[rgba(255,80,80,.10)] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex min-w-0 max-w-full rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] truncate">
                            {b.description}
                          </div>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() => {
                              setBlockOuts(deleteBlockOutLocal(b.id));
                              saveBlockOutsRemote();
                            }}
                            className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-3 py-2 text-[12px] font-black"
                          >
                            Delete
                          </button>
                        </div>
                        <div className="text-[11px] text-[var(--muted)] mt-1">
                          {b.startIso}{b.endIso !== b.startIso ? ` → ${b.endIso}` : ""}
                        </div>
                      </div>
                    ))}
                </div>
              ) : null}
            </GlassCard>
          </div>
        </div>
      ) : null}

      {estimateFormOpen ? (
        <div
          className="vf-sharp fixed inset-0 z-[85] grid place-items-center p-4"
          data-no-swipe="true"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setEstimateFormOpen(false)}
          />
          <div className="relative w-full max-w-[420px]" onPointerDown={(e) => e.stopPropagation()}>
            <GlassCard
              className="p-4"
              style={{ background: "rgb(30,40,34)", backdropFilter: "none", WebkitBackdropFilter: "none" }}
            >
              <div className="text-sm font-black">{efEditId ? "Edit estimate" : "New estimate"}</div>
              <div className="mt-3 grid gap-2">
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Name</div>
                  <input
                    type="text"
                    value={efName}
                    onChange={(e) => setEfName(e.target.value)}
                    placeholder="Customer name"
                    className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                    style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Address</div>
                  <input
                    type="text"
                    value={efAddress}
                    onChange={(e) => setEfAddress(e.target.value)}
                    placeholder="Project address"
                    className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                    style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Phone</div>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={efPhone}
                    onChange={(e) => setEfPhone(e.target.value)}
                    placeholder="Phone number"
                    className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                    style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Email</div>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={efEmail}
                    onChange={(e) => setEfEmail(e.target.value)}
                    placeholder="Email"
                    className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                    style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Time</div>
                  <input
                    type="time"
                    value={efTime}
                    onChange={(e) => setEfTime(e.target.value)}
                    className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                    style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)] mb-1">Estimator</div>
                  <div className="flex gap-2">
                    {["Nate", "Cam"].map((who) => (
                      <button
                        key={who}
                        type="button"
                        data-no-swipe="true"
                        onClick={() => setEfAssignee((prev) => (prev === who ? "" : who))}
                        className={
                          "flex-1 rounded-2xl border px-3 py-2 text-[12px] font-black " +
                          (efAssignee === who
                            ? "border-[rgba(31,200,120,.60)] bg-[rgba(31,200,120,.18)]"
                            : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)]")
                        }
                      >
                        {who}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => {
                      setEstimateFormOpen(false);
                      setEfEditId(null);
                    }}
                    className="flex-1 rounded-2xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-4 py-2.5 text-[12px] font-black"
                  >
                    Cancel
                  </button>
                  {efEditId ? (
                    <button
                      type="button"
                      data-no-swipe="true"
                      onClick={() => {
                        setCalMoveCursor(new Date(selected));
                        setCalMoveTarget({ type: "estimate", id: efEditId });
                      }}
                      className="flex-1 rounded-2xl border border-[rgba(90,160,255,.55)] bg-[rgba(90,160,255,.14)] hover:bg-[rgba(90,160,255,.22)] px-4 py-2.5 text-[12px] font-black"
                    >
                      Move
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-no-swipe="true"
                    disabled={!efName.trim() && !efAddress.trim() && !efPhone.trim()}
                    onClick={saveNewEstimate}
                    className="flex-1 rounded-2xl border border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.18)] hover:bg-[rgba(31,200,120,.26)] px-4 py-2.5 text-[12px] font-black disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}

      {calMoveTarget ? (
        <div
          className="vf-sharp fixed inset-0 z-[90] grid place-items-center p-4"
          data-no-swipe="true"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <div className="absolute inset-0 bg-black/40" onClick={() => setCalMoveTarget(null)} />
          <div className="relative w-full max-w-[460px]" onPointerDown={(e) => e.stopPropagation()}>
            <GlassCard
              className="p-4"
              style={{ background: "rgb(30, 40, 34)", backdropFilter: "none", WebkitBackdropFilter: "none" }}
            >
              <div className="flex items-center justify-between gap-2">
                <SecondaryButton
                  onClick={() => {
                    const d = new Date(calMoveCursor);
                    d.setMonth(d.getMonth() - 1);
                    setCalMoveCursor(d);
                  }}
                >
                  ‹
                </SecondaryButton>
                <div className="text-[17px] font-extrabold">
                  {startOfMonth(calMoveCursor).toLocaleString(undefined, { month: "long", year: "numeric" })}
                </div>
                <SecondaryButton
                  onClick={() => {
                    const d = new Date(calMoveCursor);
                    d.setMonth(d.getMonth() + 1);
                    setCalMoveCursor(d);
                  }}
                >
                  ›
                </SecondaryButton>
              </div>

              <div className="mt-3 grid grid-cols-7 gap-1.5">
                {weekday.map((w) => (
                  <div key={w} className="text-[12px] text-[var(--muted)] font-extrabold text-center">
                    {w.slice(0, 2)}
                  </div>
                ))}
              </div>

              <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                {miniCellsFor(calMoveCursor).map((c) => {
                  const dayKey = toKey(c.date);
                  const dayJobs = jobsByDay.get(dayKey) ?? [];
                  const ests = dayJobs.filter((j: any) => String((j as any).status) === "estimate");
                  const installs = dayJobs.filter((j: any) => String((j as any).status) !== "estimate");
                  const isCurrent = dayJobs.some((j: any) => String((j as any).id) === String(calMoveTarget.id));
                  const isPast = startOfDay(c.date).getTime() < today0.getTime();
                  const disabled = calMoveTarget.type === "job" && isPast;
                  return (
                    <button
                      key={c.date.toISOString()}
                      type="button"
                      data-no-swipe="true"
                      disabled={disabled}
                      onClick={() => {
                        const t = calMoveTarget;
                        if (!t) return;
                        setCalMoveTarget(null);
                        if (t.type === "estimate") {
                          rescheduleEstimate(t.id, dayKey);
                          return;
                        }
                        // Queue-managed sold job: hold until that day (same as
                        // dropping on an empty day during a drag).
                        if (disabled) return;
                        setHoldDate(t.id, dayKey);
                        setHighlightQueueId(t.id);
                      }}
                      className={
                        "relative h-14 rounded-xl border text-[15px] font-black " +
                        (c.inMonth
                          ? "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.12)]"
                          : "border-transparent text-[rgba(255,255,255,.30)]") +
                        (disabled ? " opacity-40" : "") +
                        (isCurrent ? " ring-2 ring-[rgba(31,200,120,.75)]" : "")
                      }
                    >
                      {c.date.getDate()}
                      {(ests.length || installs.length) ? (
                        <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                          {ests.slice(0, 3).map((j: any, i: number) => (
                            <span
                              key={`e${i}`}
                              className="h-2 w-2 rounded-sm"
                              style={{ background: (j as any).color || ESTIMATE_DOT_COLOR }}
                            />
                          ))}
                          {installs.slice(0, 2).map((j: any, i: number) => (
                            <span
                              key={`i${i}`}
                              className="h-2 w-3 rounded-sm"
                              style={{ background: (j as any).color || "rgba(255,255,255,.4)" }}
                            />
                          ))}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex justify-start">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => setCalMoveTarget(null)}
                  className="rounded-2xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-5 py-2.5 text-[14px] font-black"
                >
                  Close
                </button>
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}

      <div
        onPointerDown={onGridPointerDown}
        onPointerMove={onGridPointerMove}
        onPointerUp={onGridPointerEnd}
        onPointerCancel={onGridPointerEnd}
        style={{ position: "relative", touchAction: "pan-y", overflowX: "clip" }}
      >
        <div
          style={{
            transform: `translateX(${swipeDx}px)`,
            transition: swipeAnimating ? "transform 220ms ease-out" : "none",
            willChange: "transform"
          }}
        >
      <GlassCard className="p-4">
        <div className="text-center text-2xl font-black tracking-tight">{label}</div>

        <div className="mt-3 grid grid-cols-7 gap-1">
          {weekday.map((w) => (
            <div key={w} className="text-[11px] text-[var(--muted)] font-extrabold text-center">
              {w}
            </div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1">
          {grid.map((c) => {
            const isToday = sameDay(c.date, today);
            const isSelected = sameDay(c.date, selected);
            const isPast = startOfDay(c.date).getTime() < today0.getTime();
            const isPastLike = isPast || !c.inMonth;
            const dayKey = toKey(c.date);
            const jobs = jobsByDay.get(dayKey) ?? [];
            const dayTasks = tasksByDay.get(dayKey) ?? [];
            const isBlocked = blockedDays.set.has(dayKey);
            return (
              <button
                key={c.date.toISOString()}
                type="button"
                data-no-swipe="true"
                data-day-key={dayKey}
                onPointerDown={(e) => beginCellPress(e, jobs)}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => {
                  if (Date.now() < dragSuppressClickUntilRef.current) return;
                  // Tapping a day only selects it — details render in the
                  // card below; the editor opens from that card instead.
                  setSelected(c.date);
                }}
                className={
                  "select-none rounded-2xl border p-1 text-left h-[clamp(44px,calc((100dvh-320px)/5),96px)] transition " +
                  (isBlocked
                    ? "border-[rgba(255,80,80,.55)] bg-[rgba(180,20,20,.36)]"
                    : "border-[rgba(255,255,255,.22)] bg-[rgba(0,0,0,.22)]") +
                  (isPastLike ? " opacity-50 grayscale" : "") +
                  (isSelected
                    ? " ring-4 ring-[rgba(255,255,255,.45)] border-[rgba(255,255,255,.45)] shadow-[0_0_0_2px_rgba(0,0,0,.25)]"
                    : "") +
                  (isToday && !isSelected
                    ? " ring-4 ring-[rgba(31,200,120,.70)] shadow-[0_0_0_2px_rgba(31,200,120,.18)]"
                    : "") +
                  (dragOver?.key === dayKey
                    ? dragOver.kind === "invalid"
                      ? " ring-4 ring-[rgba(255,80,80,.60)]"
                      : " ring-4 ring-[rgba(31,200,120,.85)] shadow-[0_0_0_2px_rgba(31,200,120,.25)]"
                    : "")
                }
              >
                <div className="relative h-full">
                  <div className="flex items-start justify-between">
                    <div
                      className={
                        "text-sm font-black leading-none " +
                        (isToday ? "text-white" : "") +
                        (isPast && !isToday ? " text-[rgba(255,255,255,.55)]" : "")
                      }
                    >
                      {c.date.getDate()}
                    </div>
                  </div>

                  {jobs.length ? (
                    <div className="mt-1 w-full h-2 rounded-xl overflow-hidden bg-[rgba(255,255,255,.06)]">
                      {(() => {
                        const isEstimate = (j: any) => (j as any).status === "estimate";
                        const installs = jobs.filter((j: any) => !isEstimate(j));
                        const maxBands = 4;
                        const visibleInstalls = installs.slice(0, maxBands);
                        return visibleInstalls.length ? (
                          <div className="h-full w-full flex">
                            {visibleInstalls.map((j: any) => (
                              <div
                                key={j.id}
                                className="h-full flex-1"
                                style={{ background: isPastLike ? "rgba(255,255,255,.18)" : (j as any).color, filter: isPastLike ? "none" : "saturate(1.8) contrast(1.2)" }}
                                title={j.title || j.customerName || j.projectAddress || j.selectedStyle?.name || "Job"}
                              />
                            ))}
                          </div>
                        ) : null;
                      })()}
                    </div>
                  ) : null}

                  {(() => {
                    const isEstimate = (j: any) => (j as any).status === "estimate";
                    const installs = jobs.filter((j: any) => !isEstimate(j));
                    const estimates = jobs
                      .filter((j: any) => isEstimate(j))
                      .slice()
                      .sort((a: any, b: any) => {
                        const ar = estimateAssigneeRank(a);
                        const br = estimateAssigneeRank(b);
                        if (ar !== br) return ar - br;
                        const at = new Date(String((a as any).scheduledAt || (a as any).installDate || "") || "").getTime();
                        const bt = new Date(String((b as any).scheduledAt || (b as any).installDate || "") || "").getTime();
                        if (Number.isFinite(at) && Number.isFinite(bt) && at !== bt) return at - bt;
                        return String((a as any).id || "").localeCompare(String((b as any).id || ""));
                      });
                    const visibleInstallCount = Math.min(installs.length, 4);
                    const visibleEstimateCount = Math.min(estimates.length, 4);
                    const visibleTaskCount = Math.min(dayTasks.length, 4);
                    const visibleTotal = visibleInstallCount + visibleEstimateCount + visibleTaskCount;
                    const total = jobs.length + dayTasks.length;
                    const showOverflow = total > visibleTotal;
                    const maxEst = 4;
                    const maxStars = 4;
                    const visibleEst = estimates.slice(0, maxEst);
                    const visibleTasks = dayTasks.slice(0, maxStars);

                    return (
                      <>
                        {visibleEst.length ? (
                          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                            <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:justify-center">
                              {visibleEst.map((j: any) => (
                                <div
                                  key={j.id}
                                  className="h-2.5 w-2.5 rounded-sm"
                                  style={{ background: isPastLike ? "rgba(255,255,255,.20)" : (j as any).color, filter: isPastLike ? "none" : "saturate(1.8) contrast(1.2)", boxShadow: "0 0 0 1px rgba(0,0,0,.25), 0 0 10px rgba(0,0,0,.12)" }}
                                  title={j.title || j.customerName || j.projectAddress || j.selectedStyle?.name || "Estimate"}
                                />
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {visibleTasks.length ? (
                          <div className="absolute left-0 right-0 bottom-0 flex items-end justify-start gap-1">
                            <div className="flex flex-wrap gap-1">
                              {visibleTasks.map((t) => (
                                <div
                                  key={t.id}
                                  className="h-3 w-3 grid place-items-center"
                                  title={t.description || "Task"}
                                  style={{ color: isPastLike ? "rgba(255,255,255,.35)" : "rgba(31,200,120,.95)", textShadow: "0 0 8px rgba(0,0,0,.30)" }}
                                >
                                  <span className="text-[10px] leading-none">★</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {showOverflow ? (
                          <div className="absolute bottom-0 right-0 text-[10px] text-[var(--muted)] font-extrabold">+{total - visibleTotal}</div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </button>
            );
          })}
        </div>
      </GlassCard>
          {swipeDx < 0 ? (
            <div className="absolute top-0 w-full" style={{ left: "calc(100% + 8px)" }}>
              {renderMonthCard(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            </div>
          ) : null}
          {swipeDx > 0 ? (
            <div className="absolute top-0 w-full" style={{ right: "calc(100% + 8px)" }}>
              {renderMonthCard(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            </div>
          ) : null}
        </div>
      </div>

      {taskOpen ? (
        <div
          className="vf-sharp fixed inset-0 z-[80] grid place-items-center p-4"
          data-no-swipe="true"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <div
            className="absolute inset-0 bg-[rgba(0,0,0,.45)]"
            onClick={() => {
              setTaskOpen(false);
              setTaskDate("");
              setTaskTime("");
              setTaskDesc("");
            }}
          />
          <div
            className="relative w-full max-w-[420px]"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <GlassCard className="p-4 overflow-hidden">
              <div className="text-sm font-black">Add task</div>

              {(tasksByDay.get(String(taskDate || "").slice(0, 10)) ?? []).length ? (
                <div className="mt-3 grid gap-2">
                  <div className="text-[11px] text-[var(--muted)]">Tasks on this day</div>
                  {(tasksByDay.get(String(taskDate || "").slice(0, 10)) ?? []).map((t) => (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-[rgba(31,200,120,.28)] bg-[rgba(31,200,120,.08)] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12px] font-black truncate">{t.description || "Task"}</div>
                          <div className="text-[11px] text-[var(--muted)] mt-1">
                            {formatTimeLocal(String((t as any).atIso || ""))}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const now = Date.now();
                            const prev = readTaskStore();
                            const next = prev.map((x) => {
                              if (x.id !== t.id) return x;
                              return { ...(x as any), deletedAt: now, updatedAt: now } as CalendarTask;
                            });
                            writeTaskStore(next);
                            setTasks(next);
                            saveTasksRemote();
                          }}
                          className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-3 py-2 text-[12px] font-black"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="mt-3 grid gap-2">
                <div className="text-[11px] text-[var(--muted)]">Date &amp; time</div>
                <div className="grid gap-2 sm:grid-cols-2 items-end">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--muted)] mb-1">Date</div>
                    <input
                      type="date"
                      value={taskDate}
                      onChange={(e) => setTaskDate(e.target.value)}
                      className="block box-border w-full max-w-full min-w-0 rounded-full px-2.5 py-1.5 text-[12px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                      style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--muted)] mb-1">Time</div>
                    <input
                      type="time"
                      value={taskTime}
                      onChange={(e) => setTaskTime(e.target.value)}
                      className="block box-border w-full max-w-full min-w-0 rounded-full px-2.5 py-1.5 text-[12px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                      style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2">
                <div className="text-[11px] text-[var(--muted)]">Description</div>
                <input
                  type="text"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Task description"
                  className="block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                  style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                />
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <SecondaryButton
                  onClick={() => {
                    setTaskOpen(false);
                    setTaskDate("");
                    setTaskTime("");
                    setTaskDesc("");
                  }}
                >
                  Close
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => {
                    const d = String(taskDate || "").trim();
                    const t = String(taskTime || "").trim();
                    const desc = String(taskDesc || "").trim().slice(0, 120);
                    if (!d || !t || !desc) return;
                    const dt = new Date(`${d}T${t}`);
                    if (!Number.isFinite(dt.getTime())) return;
                    const atIso = dt.toISOString();
                    const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
                    const now = Date.now();
                    const next: CalendarTask = { id, atIso, description: desc, createdAt: now, updatedAt: now };
                    const list = [...readTaskStore(), next];
                    writeTaskStore(list);
                    setTasks(list);
                    saveTasksRemote();
                    setTaskOpen(false);
                    setTaskDate("");
                    setTaskTime("");
                    setTaskDesc("");
                  }}
                >
                  Add
                </SecondaryButton>
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}

      <div
        onClick={() => requestOpenDayPreview()}
        className="cursor-pointer"
        role="button"
        tabIndex={0}
        onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            requestOpenDayPreview();
          }
        }}
      >
        <SectionTitle title={"Installs • " + selected.toLocaleDateString()} />
      </div>
      <div
        className="cursor-pointer"
        onClick={() => requestOpenDayPreview()}
        role="button"
        tabIndex={0}
        onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            requestOpenDayPreview();
          }
        }}
      >
        <GlassCard className="p-4">
          {dayBlocks.length ? (
            <div className="mb-3 grid gap-2">
              {dayBlocks.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[rgba(255,80,80,.35)] bg-[rgba(255,80,80,.10)] px-3 py-2"
                >
                  <div className="text-[12px] font-black">Blocked</div>
                  <div className="mt-1">
                    <div className="inline-flex max-w-full rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] truncate">
                      {b.description}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {dayTasks.length ? (
            <div className="mb-3 grid gap-2">
              {dayTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[rgba(31,200,120,.35)] bg-[rgba(31,200,120,.10)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black truncate">{t.description || "Task"}</div>
                    <div className="text-[11px] text-[var(--muted)] mt-1">
                      {formatTimeLocal(String((t as any).atIso || ""))}
                    </div>
                  </div>
                  <div className="h-3 w-3 grid place-items-center" style={{ color: "rgba(31,200,120,.95)" }} aria-hidden="true">
                    <span className="text-[14px] leading-none">★</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {dayJobs.length === 0 ? (
            <div className="text-sm text-[var(--muted)]">No installs scheduled.</div>
          ) : (
            <div className="grid gap-2">
              {dayJobs.map((j) => (
                <div
                  key={j.id}
                  className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-black truncate">
                        {j.customerName || j.title || j.projectAddress || j.selectedStyle?.name || "Job"}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                        {j.title && j.customerName ? j.title : ""}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                        {j.projectAddress || ""}
                      </div>
                    </div>
                    <div
                      className={"h-3 w-3 " + ((j as any).status === "estimate" ? "rounded-none" : "rounded-full")}
                      style={{
                        background: (j as any).color ?? "rgba(255,255,255,.25)",
                        filter: "saturate(1.8) contrast(1.2)",
                        boxShadow: "0 0 0 1px rgba(0,0,0,.25), 0 0 10px rgba(0,0,0,.15)"
                      }}
                    />
                  </div>
                  {(j as any).status === "estimate" && String((j as any).scheduledAt || "") ? (
                    <div className="text-[11px] text-[var(--muted)] mt-1">Scheduled {formatTimeLocal(String((j as any).scheduledAt))}</div>
                  ) : null}
                  <div className="text-[11px] text-[var(--muted)] mt-1">
                    {(j.selectedStyle?.name || "").trim()}
                    {totalLfFromDraft(j) ? ` · ${Math.round(totalLfFromDraft(j))} LF` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {dragJob ? (
        <>
          <div className="vf-sharp fixed left-0 right-0 z-[90] flex justify-center pointer-events-none px-4" style={{ top: "calc(var(--vf-header-h,0px) + 8px)" }}>
            <div className="rounded-full border border-[rgba(31,200,120,.55)] bg-[rgba(20,30,24,.85)] px-4 py-2 text-[11px] font-black shadow-glass">
              Moving {dragJob.title} — drop on a day (empty day = hold until then)
            </div>
          </div>
          <div
            ref={(el) => {
              dragGhostElRef.current = el;
              if (el) el.style.transform = `translate3d(${lastGhostPosRef.current.x}px, ${lastGhostPosRef.current.y}px, 0)`;
            }}
            className="vf-sharp fixed left-0 top-0 z-[95] pointer-events-none select-none"
          >
            <div style={{ transform: "translate(-50%,-115%)" }}>
              <div className="w-40 rounded-2xl border border-[rgba(255,255,255,.25)] bg-[rgba(20,30,24,.92)] shadow-glass px-2.5 py-2">
                <div className="w-full h-2 rounded-xl overflow-hidden bg-[rgba(255,255,255,.06)]">
                  <div
                    className="h-full w-full"
                    style={{ background: dragJob.color, filter: "saturate(1.8) contrast(1.2)" }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] font-black text-white truncate">{dragJob.title}</div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
