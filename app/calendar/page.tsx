"use client";

import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import { DEFAULT_WORKSPACE_ID, fetchCalendarEntries, fetchDraft, fetchDrafts, fetchJobStatuses, fetchQuotesEntries, fetchStarts, patchEntriesStatus, resolveWorkspaceId, upsertDraft } from "@/lib/draftsStore";
import {
  deleteCanonicalJob,
  fetchCanonicalCalendarBlockouts,
  fetchCanonicalJobsWindow,
  fetchCanonicalQuoteSummaries,
  fetchCanonicalQuoteSummariesByIds,
  upsertCanonicalQuote
} from "@/lib/canonicalStore";
import { startChangePolling } from "@/lib/changePolling";
import { customerFirstName } from "@/lib/contractEmail";
import { assignJobColors, readLocalJobColors, syncJobColors } from "@/lib/jobColors";
import { decideTimeOff, fetchTimeOff, isOffOn, timeOffChanged, timeOffDates, type TimeOff } from "@/lib/timeOff";
import { clearCalendarPlace, readCalendarAsk, readCalendarReturn, saveCalendarPlace } from "@/lib/calendarPlace";
import { openInGoogleMaps, openInMaps } from "@/lib/maps";
import { auditorNote, hasAuditorMap, openAuditorMap } from "@/lib/county";
import { CORNER_X_ROOM, CornerX } from "@/components/CloseX";
import { dayCardStyle, useDaySwipe } from "@/lib/useDaySwipe";
import { useSwipe } from "@/lib/useSwipe";
import { keepAligned, pageScroller } from "@/lib/quotesPlace";
import {
  addDays,
  asBool,
  buildMonthJobs,
  buildSoldQueue,
  computeSpanDays,
  createWorkdays,
  isQueueLocked,
  startOfDay,
  toKey,
  UNLOCKED_BY_HAND,
  type DraftEntry
} from "@/lib/schedule";
import { applyClosedJobs, findClosedJobs, isClosedStatus, saveClosedJobs, type ClosedJobs } from "@/lib/closedJobs";
import { ContractsPanel, useContracts } from "@/components/ContractActions";
import DigTickets, { DigSetupLink } from "@/components/DigTickets";
import { fetchDigJob, markDigsSeen } from "@/lib/dig";
import { askedFor, doneAsking } from "@/lib/openFrom";
import { useWarranty, WarrantyBar, WarrantyPanel } from "@/components/WarrantyRequests";
import { needsYou } from "@/lib/warrantyRequests";
import WaitingDigs, { useDigAlerts, useNewDigs, WaitingBar } from "@/components/WaitingDigs";
import { NoteForm, NoteMessage, canFinish, crewTargets, OfficeNote, officeTargets, Panel } from "@/components/CrewNotes";
import CrewTasksPanel from "@/components/CrewTasksPanel";
import TaskLines from "@/components/TaskLines";
import NotePhotos from "@/components/NotePhotos";
import CopyAddress from "@/components/CopyAddress";
import County from "@/components/County";
import AddJobFile from "@/components/AddJobFile";
import { DayField, DayJobNames, useDayJobs } from "@/components/DayPicker";
import { LostDayForm, type Move } from "@/components/LostDays";
import WeekendPicker, { useWeekends, WeekendButton, type WeekendPlan } from "@/components/Weekends";
import { addInstallPhoto } from "@/lib/installPhotos";
import { lostReason } from "@/lib/lostDays";
import { AddPayment } from "@/components/Payments";
import MaterialOrder from "@/components/MaterialOrder";
import type { FileKind } from "@/lib/jobFiles";
import PushCard from "@/components/PushCard";
import { JobTasksPanel, ToDoPanel, toDoSummary, type ToDoJob } from "@/components/ToDo";
import { tasksFor } from "@/lib/jobReminders";
import { clearTaskReturn, readTaskReturn, saveTaskReturn } from "@/lib/taskReturn";
import { readLast, saveLast } from "@/lib/lastSeen";
import { leadScheduled } from "@/lib/leads";
import { addVisit, changeVisit, fetchVisits, removeVisit, visitError, type NewVisit, type SiteVisit } from "@/lib/siteVisits";
import { useJobTasks } from "@/lib/useJobTasks";
import { useNoteTrash } from "@/lib/useNoteTrash";
import { deleteCrewNote, fetchCrewNotes, fetchPeople, noteTo, NOTES_CHANGED, highNotes, notesChanged, taskLines, unreadNotes, type CrewNote, type NoteRead, type Person } from "@/lib/crewNotes";
import { readSavedMe } from "@/lib/staff";
import QuotePicker, { type PickedQuote, type PickerKind } from "@/components/QuotePicker";
import SiteVisitForm from "@/components/SiteVisitForm";
import { useRouter } from "next/navigation";
import { ActionMenu, DotsButton, NewDot, type MenuAction, type OpenMenu } from "@/components/ActionMenu";
import { searchItems } from "@/lib/search";
import { getCalendarDraftsSession, setCalendarDraftsSession } from "@/lib/sessionDraftsCache";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { createPortal } from "react-dom";
import {
  adjustLaborDays as adjustLaborDaysPipeline,
  moveSoldJobRelative as moveSoldJobRelativePipeline,
  moveSoldJobToPosition as moveSoldJobToPositionPipeline,
  resetLaborDays as resetLaborDaysPipeline,
  placeInQueue,
  setHoldDate as setHoldDatePipeline,
  setQueueLocked as setQueueLockedPipeline,
  toggleWeekendAllowed as toggleWeekendAllowedPipeline
} from "@/lib/queuePipeline";

const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const QUEUE_BTN =
  "rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] text-[12px] font-black hover:bg-[rgba(255,255,255,.10)]";
const QUEUE_BTN_GREEN =
  "rounded-xl border border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.18)] text-[12px] font-black hover:bg-[rgba(31,200,120,.24)]";

const formatQueueDay = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

// Space between months in the Move calendar.
const MOVE_GAP_PX = 16;

const ESTIMATE_DOT_COLOR = "hsla(210, 96%, 66%, 0.92)";
const RESERVED_INSTALL_HUE_MIN = 195;
const RESERVED_INSTALL_HUE_MAX = 225;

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

type BlockOut = {
  id: string;
  startIso: string;
  endIso: string;
  description: string;
  createdAt: number;
  unsynced?: boolean;
};

// Space between neighboring days in the day editor while swiping.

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
  return sharedListSaves;
}

function saveBlockOutsRemote() {
  return queueSharedListSave(async () => {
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

function totalLfFromDraft(d: DraftEntry) {
  const segments = Array.isArray((d as any).segments) ? ((d as any).segments as Array<{ length: number }>) : [];
  return segments.reduce((sum, s) => sum + (Number(s.length) || 0), 0);
}

function openContractPreview(d: DraftEntry, isSigning = false) {
  try {
    try {
      if (d && (d as any).contract) window.localStorage.setItem("vf_contract_preview_v1", JSON.stringify((d as any).contract));
    } catch {
    }
    const id = String((d as any).id || "").trim();
    window.location.assign(`/estimates/contract${id ? `?draft=${encodeURIComponent(id)}${isSigning ? "&sign=1" : ""}` : ""}`);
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

const DOUBLE_TAP_MS = 450;
const REMINDED_KEY = "vf_reminded_day_v1";
const dayLabel = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "");

export default function CalendarPage() {
  const [cursor, setCursor] = React.useState(() => new Date());
  const [selected, setSelected] = React.useState(() => new Date());
  const [dayPreviewOpen, setDayPreviewOpen] = React.useState(false);
  const suppressDayPreviewOpenUntilRef = React.useRef(0);
  const localMutationEpochRef = React.useRef(0);
  const latestSaveRef = React.useRef<Record<string, number>>({});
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
  const [menu, setMenu] = React.useState<OpenMenu | null>(null);
  // Adding a saved quote to the day that's open.
  const [picking, setPicking] = React.useState<PickerKind | null>(null);
  const [pickBusyId, setPickBusyId] = React.useState("");
  const [pickError, setPickError] = React.useState("");
  const [placing, setPlacing] = React.useState<DraftEntry | null>(null);
  const [placeError, setPlaceError] = React.useState("");
  // The saved quote behind the estimate form, when it came from the list.
  const efSourceRef = React.useRef<any>(null);
  const closeMenu = React.useCallback(() => setMenu(null), []);
  const router = useRouter();
  // An estimate already in Quotes that came in without one, like a website lead.
  const needsAddress = Boolean(efEditId) && !efAddress.trim();
  const lastDayTapRef = React.useRef({ key: "", at: 0 });
  const [holdOpenId, setHoldOpenId] = React.useState<string | null>(null);
  const [holdDraftIso, setHoldDraftIso] = React.useState<string>("");
  const [highlightQueueId, setHighlightQueueId] = React.useState<string | null>(null);
  const highlightTimeoutRef = React.useRef<number | null>(null);
  const queueListRef = React.useRef<HTMLDivElement | null>(null);
  const [changedWeekends, setChangedWeekends] = React.useState<string[]>([]);
  const queueAnchorRef = React.useRef<{ id: string; anchorTop: number; before: Element | null } | null>(null);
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

  const today = new Date();
  const todayKey = toKey(today);
  // Keyed by day: a new identity per render would rerun every queue effect.
  const today0 = React.useMemo(() => startOfDay(new Date(todayKey + "T12:00:00")), [todayKey]);

  const requestOpenDayPreview = React.useCallback(() => {
    if (Date.now() < suppressDayPreviewOpenUntilRef.current) return;
    setDayPreviewOpen(true);
  }, [drafts]);

  const setQueueLocked = React.useCallback((id: string, locked: boolean, startIso?: string, fallback?: DraftEntry, byHand = false) => {
    const sid = String(id);
    localMutationEpochRef.current = Date.now();
    const save = (latestSaveRef.current[sid] = (latestSaveRef.current[sid] ?? 0) + 1);
    setPendingSaveById((prev) => ({ ...(prev as any), [sid]: { startedAt: Date.now(), op: "lock" } }));
    setSaveErrorById((prev) => {
      const next: any = { ...(prev as any) };
      delete next[sid];
      return next;
    });
    return (async () => {
      const res = await setQueueLockedPipeline({ id: sid, locked, startIso, byHand, fallback: fallback as any });
      // Tapped again since: that save has the newest version.
      if (latestSaveRef.current[sid] !== save) return;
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
        // One slow answer must not throw away the others.
        const timedOut = () => ({ ok: false, reason: "timeout" }) as any;
        const draftsBackfillPromise = remoteListOk
          ? withTimeout(fetchDrafts({ limit: 700 }), 4500).catch(() => ({ ok: false, drafts: [] as any[] } as any))
          : Promise.resolve({ ok: false, drafts: [] as any[] } as any);

        const [draftsRes, quotesRes, canonQuotesRes, draftsBackfillRes, blocksRes, tasksRes, canonBlocksRes] = await Promise.all([
          // Limit drafts fetch to keep calendar responsive.
          // Calendar only needs a rolling window of recent drafts + sold queue.
          remoteListOk ? Promise.resolve({ ok: true, drafts: remoteList } as any) : withTimeout(fetchDrafts({ limit: 450 }), 4500).catch(timedOut),
          withTimeout(fetchQuotesEntries({ limit: 900 }) as any, 4500).catch(() => ({ ok: false, drafts: [] as any[] } as any)),
          withTimeout(fetchCanonicalQuoteSummaries({ limit: 900 }) as any, 3500).catch(() => ({ ok: false, quotes: [] as any[] } as any)),
          draftsBackfillPromise,
          withTimeout(fetchDraft({ id: BLOCKOUTS_REMOTE_ID }), 4500).catch(timedOut),
          withTimeout(fetchDraft({ id: TASKS_REMOTE_ID }), 4500).catch(timedOut),
          withTimeout(fetchCanonicalCalendarBlockouts() as any, 2500).catch(timedOut)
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

      // The same marks the crew's calendar goes by, so the two can't disagree.
      try {
        const soldIds = remoteList.filter((d) => d.status === "sold" && !(d as any).calendarHidden).map((d) => String(d.id));
        const starts = await withTimeout(fetchStarts(soldIds), 3000);
        if (starts) remoteList = remoteList.map((d) => {
          const start = starts.get(String(d.id));
          return start && (start.queueLocked != null || start.queueLockedAt != null) ? ({ ...d, ...start } as DraftEntry) : d;
        });
      } catch {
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

      const deletedBlocks = { ...remoteDeletedBlocks, ...readDeletedBlockOuts() };
      // A block that is only on this device never reached the shared list. Ones
      // made before uploads were tracked aren't marked, so mark them here.
      const sharedBlockIds = new Set(remoteBlocks.map((b) => b.id));
      const todayKey = toKey(new Date());
      const latestLocalBlocks = readBlockOutStore().map((b) =>
        remoteBlocksOk && !b.unsynced && !sharedBlockIds.has(b.id) && !deletedBlocks[b.id] && b.endIso >= todayKey ? { ...b, unsynced: true } : b
      );
      const latestLocalTasks = readTaskStore();

      const mergedBlocks = mergeBlockOutLists(latestLocalBlocks, remoteBlocks).filter((b) => !deletedBlocks[b.id]);
      try {
        writeBlockOutStore(mergedBlocks);
      } catch {
      }
      // Retry changes made here whose upload never landed.
      if (remoteBlocksOk && (latestLocalBlocks.some((b) => b.unsynced) || remoteBlocks.some((b) => deletedBlocks[b.id])))
        void saveBlockOutsRemote().then(() => !cancelled && setBlockOuts(readBlockOutStore()));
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

  const weekends = useWeekends();
  const [weekendsOpen, setWeekendsOpen] = React.useState(false);
  const workdays = React.useMemo(() => createWorkdays(blockedDays.set, weekends.days), [blockedDays.set, weekends.days]);
  const { workdaySequenceForJob } = workdays;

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
        queueAnchorRef.current = { id: sid, anchorTop: elRect.top - rootRect.top, before: el.previousElementSibling };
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
      if (!(res as any)?.ok) {
        queueAnchorRef.current = null;
        return res as any;
      }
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
    const save = (latestSaveRef.current[sid] = (latestSaveRef.current[sid] ?? 0) + 1);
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
      // Tapped again since: that save has the newest version.
      if (latestSaveRef.current[sid] !== save) return;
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
    const save = (latestSaveRef.current[sid] = (latestSaveRef.current[sid] ?? 0) + 1);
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
      // Tapped again since: that save has the newest version.
      if (latestSaveRef.current[sid] !== save) return;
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
    const save = (latestSaveRef.current[sid] = (latestSaveRef.current[sid] ?? 0) + 1);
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
      // Tapped again since: that save has the newest version.
      if (latestSaveRef.current[sid] !== save) return;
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
    const save = (latestSaveRef.current[sid] = (latestSaveRef.current[sid] ?? 0) + 1);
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
      // Tapped again since: that save has the newest version.
      if (latestSaveRef.current[sid] !== save) return;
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
  const [timeOff, setTimeOff] = React.useState<TimeOff[]>([]);
  const [timeOffError, setTimeOffError] = React.useState("");
  const [deciding, setDeciding] = React.useState("");
  const loadTimeOff = React.useCallback(async () => {
    const list = await fetchTimeOff();
    if (list) setTimeOff(list);
  }, []);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void loadTimeOff();
    const first = window.setTimeout(again, 0);
    const poll = window.setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
    };
  }, [loadTimeOff]);
  const [crewNotes, setCrewNotes] = React.useState<{ notes: CrewNote[]; reads: NoteRead[] }>({ notes: [], reads: [] });
  const [people, setPeople] = React.useState<Person[]>([]);
  const [visits, setVisits] = React.useState<SiteVisit[]>([]);
  const [visitForm, setVisitForm] = React.useState<{ add: Omit<NewVisit, "at" | "who"> } | { edit: SiteVisit } | null>(null);
  const loadVisits = React.useCallback(async () => {
    const list = await fetchVisits();
    if (list) setVisits(list);
  }, []);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void loadVisits();
    const first = window.setTimeout(() => {
      const last = readLast<SiteVisit[]>("vf_last_visits_v1");
      if (last) setVisits(last);
      again();
    }, 0);
    const poll = window.setInterval(again, 30_000);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
    };
  }, [loadVisits]);
  const visitsOn = (dayKey: string) => visits.filter((v) => toKey(new Date(v.at)) === dayKey);
  // day: null for a general note.
  const [noteForm, setNoteForm] = React.useState<{ day: string | null; isTask?: boolean } | null>(null);
  const [crewTasksOpen, setCrewTasksOpen] = React.useState(false);
  const noteDayJobs = useDayJobs(Boolean(noteForm?.day));
  const [noteMessage, setNoteMessage] = React.useState("");
  const clearNoteMessage = React.useCallback(() => setNoteMessage(""), []);
  const loadCrewNotes = React.useCallback(async () => {
    const [res, staff] = await Promise.all([fetchCrewNotes(), fetchPeople()]);
    if (res) setCrewNotes(res);
    if (staff) setPeople(staff);
    if (res && staff) {
      // Just what still needs something, so it stays small.
      const notes = res.notes.filter((n) => !n.done_at).slice(0, 60);
      const ids = new Set(notes.map((n) => n.id));
      saveLast("vf_last_notes_v1", { notes, reads: res.reads.filter((r) => ids.has(r.note_id)), people: staff });
    }
  }, []);
  React.useEffect(() => {
    const again = () => document.visibilityState === "visible" && void loadCrewNotes();
    const first = window.setTimeout(() => {
      const last = readLast<{ notes: CrewNote[]; reads: NoteRead[]; people: Person[] }>("vf_last_notes_v1");
      if (last) {
        setCrewNotes({ notes: last.notes, reads: last.reads });
        setPeople(last.people);
      }
      again();
    }, 0);
    const poll = window.setInterval(again, 30_000);
    document.addEventListener("visibilitychange", again);
    window.addEventListener(NOTES_CHANGED, again);
    return () => {
      window.removeEventListener(NOTES_CHANGED, again);
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", again);
    };
  }, [loadCrewNotes]);
  const meId = readSavedMe()?.id ?? "";
  // Notes to you, or to the whole office, that no one has checked off.
  const openCrewTasks = crewNotes.notes.filter((n) => n.is_task && !n.done_at).reduce((sum, n) => sum + taskLines(n).filter((l) => !n.checks?.[l]).length, 0);
  const toDo = crewNotes.notes.filter((n) => canFinish(n, people) && (n.audience === "office" || n.to_user === meId) && !n.done_at && (!n.day || n.day <= toKey(new Date())));
  const { hidden: hiddenNotes, load: loadHiddenNotes } = useNoteTrash();
  React.useEffect(() => {
    window.addEventListener(NOTES_CHANGED, loadHiddenNotes);
    return () => window.removeEventListener(NOTES_CHANGED, loadHiddenNotes);
  }, [loadHiddenNotes]);
  const high = meId ? highNotes(crewNotes.notes, crewNotes.reads, people, { id: meId, role: "office" }).filter((n) => !hiddenNotes.has(n.id)) : [];
  // Without the high ones, so a new high note isn't counted twice.
  const unreadCount = meId ? unreadNotes(crewNotes.notes, crewNotes.reads, { id: meId, role: "office" }).filter((n) => !high.includes(n)).length : 0;
  const [toDoOpen, setToDoOpen] = React.useState(false);
  const [toDoFocus, setToDoFocus] = React.useState("");
  const [tasksJob, setTasksJob] = React.useState<ToDoJob | null>(null);
  const [payingJob, setPayingJob] = React.useState<{ id: string; name: string } | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement | null>(null);
  const photoJobRef = React.useRef<{ id: string; name: string } | null>(null);
  const addPhotos = async (job: { id: string; name: string }, files: File[]) => {
    const many = (n: number) => `${n} photo${n === 1 ? "" : "s"}`;
    setNoteMessage(`Adding ${many(files.length)}…`);
    let added = 0;
    try {
      const me = (await supabase.auth.getSession()).data.session?.user.id;
      if (!me) throw new Error("signed_out");
      for (const file of files) {
        await addInstallPhoto(job.id, me, file);
        added++;
      }
      setNoteMessage(`${many(added)} added to ${job.name}.`);
    } catch (e: any) {
      const why = e?.name === "EncodingError" || e?.message === "photo_unreadable" ? "One couldn't be opened. Try taking it again." : "Check your signal and try again.";
      setNoteMessage(`${added ? `${many(added)} added, but ${many(files.length - added)} didn't save.` : "That didn't save."} ${why}`);
    }
  };
  const [digJob, setDigJobOpen] = React.useState<{ id: string; name: string } | null>(null);
  const [digsOpen, setDigsOpen] = React.useState(false);
  const digAlerts = useDigAlerts();
  const newDigs = useNewDigs();
  const contracts = useContracts(null);
  const unsigned = Array.isArray(contracts) ? contracts.filter((c) => !c.signed_at).length : 0;
  const [contractsOpen, setContractsOpen] = React.useState(false);
  const warranty = useWarranty(null);
  const warrantyNews = Array.isArray(warranty) ? warranty.filter(needsYou).length : 0;
  const [warrantyOpen, setWarrantyOpen] = React.useState(false);
  // From a notification.
  const [isAsked] = React.useState(() => ["dig", "warranty", "todo", "day"].some((k) => askedFor(k)));
  React.useEffect(() => {
    const ticket = askedFor("dig");
    const [isWarranty, isToDo] = [askedFor("warranty"), askedFor("todo")];
    if (!isAsked) return;
    let stopped = false;
    const t = window.setTimeout(() => {
      doneAsking();
      if (isWarranty) setWarrantyOpen(true);
      if (isToDo) setToDoOpen(true);
      if (ticket)
        void fetchDigJob(ticket).catch(() => null).then((found) => {
          if (stopped) return;
          if (!found) setNoteMessage(`Couldn't open dig ticket ${ticket}. Check your signal.`);
          else if (found.job) setDigJobOpen(found.job);
          else setDigsOpen(true);
        });
    }, 0);
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
  }, [isAsked]);
  const [losingDay, setLosingDay] = React.useState("");
  const [addingFile, setAddingFile] = React.useState<{ kind: FileKind; job: { id: string; name: string } } | null>(null);
  const [orderJob, setOrderJob] = React.useState<ToDoJob | null>(null);
  const [taskReturn, setTaskReturn] = React.useState(readTaskReturn);
  React.useEffect(() => {
    clearTaskReturn();
    // Back in view with everything still open: nothing to bring back.
    const onShow = () => document.visibilityState === "visible" && clearTaskReturn();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);
  const waitingTimeOff = timeOff.filter((t) => t.status === "pending");
  const decide = async (t: TimeOff, approve: boolean) => {
    setDeciding(t.id);
    setTimeOffError("");
    try {
      await decideTimeOff(t.id, approve);
    } catch (e: any) {
      setTimeOffError(String(e?.message).includes("request_gone") ? `${t.name} canceled that request.` : "That didn't save. Check your signal and try again.");
    }
    timeOffChanged();
    await loadTimeOff();
    setDeciding("");
  };

  const refreshCalendar = async () => {
    void loadTimeOff();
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
    const fallback = (drafts || []).find((d) => String((d as any).id) === sid);
    const name = String(fallback?.customerName || fallback?.title || fallback?.projectAddress || "this job");
    if (!window.confirm(`Mark ${name} complete? It comes off the calendar, and the jobs behind it may move up.`)) return;
    localMutationEpochRef.current = Date.now();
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

  const soldQueue = React.useMemo(
    () => buildSoldQueue({ drafts: draftsPatched, workdays, today0 }),
    [draftsPatched, today0, workdays]
  );

  // A job the other person finishes leaves this calendar too. The full refresh
  // can fail for minutes on a weak signal, so this asks only about the queue.
  const soldIdsRef = React.useRef<string[]>([]);
  React.useEffect(() => {
    soldIdsRef.current = soldQueue.map((j) => String(j.id));
  }, [soldQueue]);
  React.useEffect(() => {
    let checking = false;
    let stopped = false;
    const check = async () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      const rows = await fetchJobStatuses(soldIdsRef.current);
      checking = false;
      const closed = findClosedJobs(rows ?? []);
      if (stopped || !closed.size) return;
      saveClosedJobs(closed);
      // A refresh already under way reads this copy when it finishes.
      writeCalendarDraftsCache(applyClosedJobs(readCalendarDraftsCache(), closed));
      setDrafts((prev) => applyClosedJobs(prev, closed));
    };
    const onCheck = () => void check();
    const first = window.setTimeout(onCheck, 1500);
    const poll = window.setInterval(onCheck, 10_000);
    document.addEventListener("visibilitychange", onCheck);
    window.addEventListener("online", onCheck);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onCheck);
      window.removeEventListener("online", onCheck);
    };
  }, []);

  const jobTasks = useJobTasks(soldQueue);
  const toDoJobs = React.useMemo(
    () => soldQueue.map((j): ToDoJob => ({ id: String(j.id), name: String(j.customerName || j.title || j.projectAddress || "Job"), startIso: j.installDate, address: String(j.projectAddress || ""), phone: String((j as any).customerPhone || (j as any).phone || (j as any).phoneNumber || "") })),
    [soldQueue]
  );
  const toDoNow = toDoSummary({ jobs: toDoJobs, tasks: jobTasks, notes: toDo, todayKey });
  const nextUp = toDoNow.upcoming[0]?.job;
  const isNextUp = (id: string) => toDoNow.upcoming.some((u) => u.job.id === id);
  const lateStarts = new Set(toDoNow.upcoming.filter((u) => u.due.some((t) => t.level === "late")).map((u) => u.job.startIso));

  React.useEffect(() => {
    if (!taskReturn) return;
    const job = toDoJobs.find((j) => j.id === taskReturn.jobId);
    if (!job) return;
    const t = window.setTimeout(() => {
      if (taskReturn.toDo) setToDoOpen(true);
      if (taskReturn.jobTasks) setTasksJob(job);
      setToDoFocus(job.id);
      setTaskReturn(null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [taskReturn, toDoJobs]);

  // The first time the calendar opens each day, if anything is due.
  const shouldRemind = jobTasks.isCurrent && toDoNow.count > 0 && !isAsked;
  React.useEffect(() => {
    if (!shouldRemind) return;
    const t = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem(REMINDED_KEY) === todayKey) return;
        // Not over something that's already open.
        if (document.querySelector("[role=dialog],[role=alertdialog]")) return;
        window.localStorage.setItem(REMINDED_KEY, todayKey);
        setToDoOpen(true);
      } catch {
        // storage is full; the bar still shows
      }
    }, 1200);
    return () => window.clearTimeout(t);
  }, [shouldRemind, todayKey]);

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

    // Someone may have just picked or dropped today.
    if (!weekends.isFresh) return;

    // Once a job is on for today, remember the day it started, wherever it is in line and
    // even if it was moved there. Without that it would start over at midnight.
    const todayIso = toKey(today0);
    (soldQueue || []).forEach((j: any, i) => {
      const markedKey = Number(j.queueLockedAt) > 0 ? toKey(new Date(Number(j.queueLockedAt))) : "";
      // That day was lost, so when it does start it needs a new mark.
      const isLostMark = blockedDays.set.has(markedKey);
      const isOnToday = Boolean(j.installDate) && j.installDate <= todayIso && toKey(j.end) >= todayIso;
      if (isOnToday) {
        if (isLostMark || (!isQueueLocked(j) && Number(j.queueLockedAt) !== UNLOCKED_BY_HAND)) autoSetLocked(j, true, j.installDate);
        return;
      }
      // Older data can have others locked to a day; those go back in line. So does one marked
      // as started today, once the job before it needs today too.
      if ((i || markedKey === todayIso || isLostMark) && j.queueLocked === true) autoSetLocked(j, false);
    });
  }, [blockedDays.set, soldQueue, setQueueLocked, today0, weekends.isFresh]);

  React.useLayoutEffect(() => {
    const snap = queueAnchorRef.current;
    if (!snap) return;
    const root = queueListRef.current;
    if (!root) return;
    const el = root.querySelector(`[data-queue-id="${CSS?.escape ? CSS.escape(snap.id) : snap.id}"]`) as HTMLElement | null;
    if (!el) return;
    // Another update got here first; wait for the one that moves the card.
    if (el.previousElementSibling === snap.before) return;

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

  const moveMonthsAway = calMoveTarget
    ? (calMoveCursor.getFullYear() - monthStart.getFullYear()) * 12 + calMoveCursor.getMonth() - monthStart.getMonth()
    : 0;
  const monthJobs = React.useMemo(
    () => buildMonthJobs({ drafts: draftsPatched, workdays, today0, soldQueue, monthStart, moveMonthsAway }),
    [draftsPatched, monthStart, moveMonthsAway, soldQueue, today0, workdays]
  );

  const [savedJobColors, setSavedJobColors] = React.useState(readLocalJobColors);
  // The month comes and goes as you swipe, so only the queue and jobs on screen
  // count, and a job keeps its color once it has one.
  const installIds = React.useMemo(
    () => [
      ...new Set([...soldQueue, ...monthJobs.filter((j) => (j as any).status !== "estimate")].map((j) => String(j.id)))
    ],
    [monthJobs, soldQueue]
  );
  const installColorMap = React.useMemo(
    () => new Map(Object.entries(assignJobColors(savedJobColors, installIds))),
    [installIds, savedJobColors]
  );
  const colorsSyncedRef = React.useRef(false);
  const uncolored = installIds.filter((id) => !savedJobColors[id]).join(",");
  React.useEffect(() => {
    if (!installIds.length || (!uncolored && colorsSyncedRef.current)) return;
    let cancelled = false;
    // Waits for the job list to finish loading.
    const t = window.setTimeout(async () => {
      const colors = await syncJobColors(installIds).catch(() => null);
      if (!colors || cancelled) return;
      colorsSyncedRef.current = true;
      setSavedJobColors(colors);
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uncolored, installIds.length > 0]);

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
        if (!startIso) return { endIso: "", touches: { sat: false, sun: false } };
        try {
          const start = new Date(startIso + "T12:00:00");
          const seq = workdaySequenceForJob(start, Math.max(1, labor || 0), allowSat, allowSun);
          const last = seq[seq.length - 1];
          const endIso = last instanceof Date && Number.isFinite(last.getTime()) ? toKey(last) : "";
          // Weekend days between the first and last day, worked or skipped.
          let sat = false;
          let sun = false;
          for (let d = seq[0]; d <= last; d = addDays(d, 1)) {
            if (d.getDay() === 6) sat = true;
            if (d.getDay() === 0) sun = true;
          }
          return { endIso, touches: { sat, sun } };
        } catch {
          return { endIso: "", touches: { sat: false, sun: false } };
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
        touches: seqInfo.touches,
        isLastDay,
        canComplete
      };
    });
  }, [installColorMap, soldQueue, today0, workdaySequenceForJob]);

  const [diagOn] = React.useState(() => {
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
      // One that's started can't trade places in line, but it can be put on another day.
      if (isQueueLocked(dragDraft)) return moveJobToDay(dragId, dayKey);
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
        const picked = efSourceRef.current?.id === efEditId ? efSourceRef.current : null;
        const existing = picked || (store as any)[efEditId] || (drafts || []).find((d) => String((d as any).id) === efEditId) || {};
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
        setDrafts((prev) => [...prev.filter((d) => String((d as any).id) !== efEditId), draft]);
        try {
          void upsertDraft({ id: efEditId, data: draft }).then((res) => (res.ok ? leadScheduled(efEditId) : undefined));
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

  // Only takes off the date. The quote stays in Quotes, as an estimate.
  const removeEstimateFromCalendar = async (j: DraftEntry) => {
    const id = String((j as any).id);
    if (!window.confirm(`Take ${j.customerName || j.title || "this estimate"} off the calendar? The estimate stays in Quotes.`)) return;
    const before = (readDraftStore() as any)[id] || (drafts || []).find((d) => String((d as any).id) === id) || j;
    const show = (draft: any) => {
      try {
        window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify({ ...readDraftStore(), [id]: draft }));
      } catch {
        // storage is full; the saved copy still changes
      }
      setDrafts((prev) => prev.map((d) => (String((d as any).id) === id ? draft : d)));
      notifyDraftsChanged();
    };
    // An old start date would otherwise put it back on the calendar.
    const draft = { ...before, id, status: "estimate", scheduledAt: null, startDate: null, installDate: null, updatedAt: Date.now() };
    show(draft);
    const saved = await upsertDraft({ id, data: draft });
    if (!saved.ok) {
      show(before);
      setNoteMessage("That didn't save, so the estimate is still on the calendar. Check your signal and try again.");
      return;
    }
    void upsertCanonicalQuote({ id, data: draft });
  };

  // Always six weeks, so every month is the same height.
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
    for (let day = 1; cells.length < 42; day++) {
      cells.push({ date: new Date(ms.getFullYear(), ms.getMonth() + 1, day), inMonth: false });
    }
    return cells;
  };

  const openEstimateFormForEdit = (j: any, picked = false) => {
    const id = String((j as any).id);
    efSourceRef.current = picked ? j : null;
    // Prefer the full local draft — the day-sheet row may be a skeletal merged
    // entry missing fields like email.
    let full: any = j;
    try {
      const local = (readDraftStore() as any)[id];
      if (local && !picked) full = local;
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
    setEfAssignee(String((full as any).estimateAssignee || "").toLowerCase());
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
        <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
          <WeekendButton count={[...weekends.days].filter((d) => d >= toKey(today0)).length} onOpen={() => setWeekendsOpen(true)} />
          <div className="text-center text-2xl font-black tracking-tight">{lbl}</div>
          <DotsButton
            label="Calendar options"
            title="Calendar"
            onOpen={setMenu}
            actions={[
              { label: "To do", note: "Tasks, notes and upcoming jobs", onSelect: () => setToDoOpen(true) },
              { label: "New note", note: "To one person, the crew or everyone", onSelect: () => setNoteForm({ day: null }) },
              { label: "Crew tasks", note: openCrewTasks ? `${openCrewTasks} not done` : "For a day or any time", onSelect: () => setCrewTasksOpen(true) },
              { label: "All notes", note: "Look back and see who's read them", onSelect: () => router.push("/notes") },
              { label: "Dig tickets", note: digAlerts.waiting.length ? `${digAlerts.waiting.length} need a job picked` : "From your email", onSelect: () => setDigsOpen(true) },
              { label: "Contracts", note: unsigned ? `${unsigned} waiting to be signed` : "Sent, opened and signed", onSelect: () => setContractsOpen(true) },
              { label: "Warranty", note: warrantyNews ? `${warrantyNews} to look at` : "Requests from your email", onSelect: () => setWarrantyOpen(true) }
            ]}
          />
        </div>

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
            const dayVisits = visitsOn(dayKey);
            const isBlocked = blockedDays.set.has(dayKey);
            const off = timeOff.filter((t) => isOffOn(t, dayKey));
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
                  // One tap selects the day and shows it in the card below.
                  // A second quick tap on it opens it.
                  const last = lastDayTapRef.current;
                  const isDouble = last.key === dayKey && Date.now() - last.at < DOUBLE_TAP_MS;
                  lastDayTapRef.current = { key: isDouble ? "" : dayKey, at: Date.now() };
                  setSelected(c.date);
                  if (isDouble) requestOpenDayPreview();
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
                    {lateStarts.has(dayKey) ? <span role="img" aria-label="Tasks to do" className="grid h-4 w-4 place-items-center rounded-full bg-[rgb(255,80,80)] text-[11px] font-black leading-none">!</span> : null}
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
                    const total = jobs.length + dayTasks.length + Math.max(0, dayVisits.length - 4);
                    const showOverflow = total > visibleTotal;
                    const maxEst = 4;
                    const maxStars = 4;
                    const visibleEst = estimates.slice(0, maxEst);
                    const visibleTasks = dayTasks.slice(0, maxStars);

                    return (
                      <>
                        {visibleEst.length || dayVisits.length ? (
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
                              {dayVisits.slice(0, 4).map((v) => (
                                <div key={v.id} className={"h-2.5 w-2.5 rounded-sm border-2 " + (isPastLike ? "border-[rgba(255,255,255,.35)]" : "border-[rgb(255,150,50)]")} title={`Site revisit: ${v.name}`} />
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {visibleTasks.length || off.length || showOverflow ? (
                          <div className="absolute left-0 right-0 bottom-0 flex flex-wrap items-end gap-x-1">
                            <div className={"flex min-w-0 flex-wrap empty:hidden " + (off.length ? "basis-full" : "gap-1")}>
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
                            {off.length ? (
                              <div className="shrink-0 text-[10px] font-extrabold leading-none text-[rgb(255,214,10)]" title={`${off.map((t) => t.name).join(", ")} off`}>Off</div>
                            ) : null}
                            {showOverflow ? <div className="ml-auto shrink-0 text-[10px] leading-none text-[var(--muted)] font-extrabold">+{total - visibleTotal}</div> : null}
                          </div>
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

  const monthTrackRef = React.useRef<HTMLDivElement | null>(null);
  const monthSwipe = useSwipe({
    el: () => monthTrackRef.current,
    width: () => (monthTrackRef.current?.offsetWidth ?? window.innerWidth) + 8,
    has: () => true,
    commit: (side) => setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + side, 1)),
    onRelease: () => {
      dragSuppressClickUntilRef.current = Date.now() + 350;
    }
  });

  const moveTrackRef = React.useRef<HTMLDivElement | null>(null);
  const moveMonthSwipe = useSwipe({
    el: () => moveTrackRef.current,
    width: () => (moveTrackRef.current?.offsetWidth ?? window.innerWidth) + MOVE_GAP_PX,
    has: () => true,
    commit: (side) => setCalMoveCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + side, 1))
  });
  const moveMonthArea = React.useCallback((el: HTMLDivElement | null) => moveMonthSwipe.area(el), [moveMonthSwipe]);

  const { swipe: daySwipe, trackRef: dayTrackRef, cardRef: dayCardRef, area: dayArea, sides: daySides } = useDaySwipe(dayPreviewOpen, (days) =>
    setSelected((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + days);
      return d;
    })
  );

  // Coming back from a job: reopen the same day with that job in the same spot.
  const [placeOnOpen] = React.useState(() => readCalendarAsk() ?? readCalendarReturn());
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
      // From a notification, the calendar can still be loading.
    }, isAsked ? 12_000 : undefined);
    return () => {
      stop();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [isAsked, placeOnOpen]);

  const onGridPointerDown = (e: React.PointerEvent) => {
    if (!jobDragActiveRef.current) monthSwipe.down(e); // a job drag owns this gesture
  };
  const onGridPointerMove = (e: React.PointerEvent) => {
    // A job drag started during this gesture — the swipe must not fight it.
    if (jobDragActiveRef.current) monthSwipe.reset();
    else monthSwipe.move(e);
  };

  const onDayPointerDown = (e: React.PointerEvent) => {
    if (jobDragActiveRef.current) return;
    // Buttons stay pressable — a tap never engages; only real inputs are off-limits.
    if ((e.target as HTMLElement | null)?.closest?.("input,textarea,select,[contenteditable]")) return;
    daySwipe.down(e);
  };
  const onDayPointerMove = (e: React.PointerEvent) => {
    if (jobDragActiveRef.current) daySwipe.reset();
    else daySwipe.move(e);
  };

  const openPicker = (kind: PickerKind) => {
    setPickError("");
    setPickBusyId("");
    setPicking(kind);
  };

  const pickQuote = async (quote: PickedQuote) => {
    if (picking === "visit") {
      setPicking(null);
      setVisitForm({ add: { quote_id: quote.id, name: quote.customerName || quote.estimateTitle, title: quote.customerName ? quote.estimateTitle : "", address: quote.projectAddress, phone: quote.phoneNumber } });
      return;
    }
    setPickBusyId(quote.id);
    setPickError("");
    // The list only has a summary; what gets saved needs the whole quote.
    const res = await fetchDraft({ id: quote.id });
    setPickBusyId("");
    if (!res.ok) return setPickError("Couldn't open that quote. Check your signal and try again.");
    if (!res.draft) return setPickError("That quote was deleted.");
    const full = { ...res.draft, id: quote.id, status: quote.status };
    if (picking === "estimate") {
      setPicking(null);
      openEstimateFormForEdit(full, true);
      return;
    }
    const days = Number(full.laborDays) > 0 ? Number(full.laborDays) : Number(full.laborManualDays);
    setPlaceError("");
    setPlacing({ ...full, laborDays: days > 0 ? days : 1 });
  };

  // Where the job would land each way, worked out by the calendar's own scheduler.
  const placementsFor = React.useCallback((placing: DraftEntry, day: Date) => {
    const id = String(placing.id);
    const dayKey = toKey(day);
    const weekday = day.getDay();
    const others = draftsPatched.filter((d) => String((d as any).id) !== id);
    const queue = buildSoldQueue({ drafts: others, workdays, today0 });
    const started = (j: (typeof queue)[number]) => j.installDate <= toKey(today0);
    const first = queue.reduce((n, j, i) => (started(j) ? i + 1 : n), 0);
    const planAt = (at: number, hold: boolean) => {
      const rankOf = (j?: DraftEntry) => Number((j as any)?.queueRank);
      const before = at ? rankOf(queue[at - 1]) : 0;
      const after = queue[at] ? rankOf(queue[at]) : before + 2;
      const change = {
        queueRank: (before + after) / 2,
        holdDate: hold ? dayKey : undefined,
        // A weekend day picked for everyone doesn't need the job's own button.
        ...(hold && weekday === 6 && !weekends.days.has(dayKey) ? { allowSaturday: true } : {}),
        ...(hold && weekday === 0 && !weekends.days.has(dayKey) ? { allowSunday: true } : {})
      };
      const job = {
        ...placing, ...change, status: "sold", calendarHidden: false, canonicalJob: undefined, queueLocked: false, queueLockedAt: undefined,
        startDate: undefined, installDate: undefined, scheduledAt: undefined
      } as unknown as DraftEntry;
      const next = buildSoldQueue({ drafts: [...others, job], workdays, today0 });
      const spot = next.findIndex((j) => String(j.id) === id);
      const was = new Map(queue.map((j) => [String(j.id), j.installDate]));
      return {
        job,
        change,
        // Two jobs sharing a rank leave no room between them.
        fits: before < change.queueRank && change.queueRank < after,
        startIso: next[spot]?.installDate ?? "",
        after: next[spot - 1] ? String(next[spot - 1].customerName || next[spot - 1].title || "the job before it") : "",
        later: next.filter((j) => String(j.id) !== id && j.installDate > (was.get(String(j.id)) ?? "")).length,
        // Held jobs this would push off the date they were promised.
        bumped: next
          .filter((j) => String(j.id) !== id && (j as any).holdDate && j.installDate > (was.get(String(j.id)) ?? ""))
          .map((j) => `${j.customerName || j.title || "A held job"} off its held date, to ${dayLabel(j.installDate)}`)
      };
    };
    // Held: ahead of any job that would still be going that day. Flexible: the
    // spot that starts soonest from that day on, as late in the queue as it can be.
    const holdAt = queue.findIndex((j, i) => i >= first && toKey(j.end) >= dayKey);
    const flexible = Array.from({ length: queue.length - first + 1 }, (_, i) => planAt(queue.length - i, false));
    return {
      // Every spot in the queue, last one first.
      spots: flexible,
      hold: planAt(holdAt < 0 ? queue.length : holdAt, true),
      flexible: flexible.filter((p) => p.startIso >= dayKey).reduce<(typeof flexible)[number] | null>((best, p) => (best && best.startIso <= p.startIso ? best : p), null) ?? flexible[0]
    };
  }, [draftsPatched, today0, weekends.days, workdays]);
  const placements = React.useMemo(() => (placing ? placementsFor(placing, selected) : null), [placementsFor, placing, selected]);

  const savePlacement = async (draft: DraftEntry, plan: NonNullable<typeof placements>["hold"]) => {
    const id = String(draft.id);
    localMutationEpochRef.current = Date.now();
    setDrafts((prev) => [...prev.filter((d) => String((d as any).id) !== id), { ...plan.job, updatedAt: Date.now() }]);
    setSelected(new Date(`${plan.startIso}T12:00:00`));
    const { remote } = await placeInQueue({ id, draft: draft as any, ...plan.change });
    localMutationEpochRef.current = Date.now();
    if (!remote.ok) setSaveErrorById((prev) => ({ ...(prev as any), [id]: String(remote.draftReason || remote.canonicalReason || "REMOTE_SAVE_FAILED") }));
  };

  const placeJob = (plan: NonNullable<typeof placements>["hold"]) => {
    if (!placing) return;
    if (!plan.fits) return setPlaceError("Move any job in the Job Queue up or down once, then try this again.");
    setPlacing(null);
    setPicking(null);
    void savePlacement(placing, plan);
  };

  // Only changes the job's place in the queue: the spot that starts closest to
  // the day tapped. Nothing is held, so the rest stay back to back. Moved later, or onto a
  // weekend day picked for work, it goes on that very day, held there if its place in line
  // can't do it: the closest opening could be the day it was just moved off of.
  const moveJobToDay = (id: string, dayKey: string) => {
    const job = soldQueue.find((j) => String(j.id) === id);
    const draft = draftsPatched.find((d) => String((d as any).id) === id);
    if (!job || !draft) return;
    const day = new Date(`${dayKey}T12:00:00`);
    const away = (p: { startIso: string }) => Math.abs(new Date(`${p.startIso}T12:00:00`).getTime() - day.getTime());
    const { spots, hold } = placementsFor(draft, day);
    const isPicked = weekends.days.has(dayKey);
    const name = String(job.customerName || job.title || "The job");
    if (isPicked && job.installDate === dayKey) return setNoteMessage(`${name} already starts ${dayLabel(dayKey)}.`);
    const isExact = isPicked || dayKey > job.installDate;
    if (isExact && !spots.some((p) => p.fits && p.startIso === dayKey) && hold.fits && hold.startIso === dayKey) {
      if (hold.bumped.length && !window.confirm(`Putting ${name} on ${dayLabel(dayKey)} pushes ${hold.bumped.join(", and ")}. Move it anyway?`)) return;
      setHighlightQueueId(id);
      void savePlacement(draft, hold);
      return setNoteMessage(`${name} is held for ${dayLabel(dayKey)}.`);
    }
    const best = spots
      .filter((p) => p.fits && p.startIso)
      // As close as another spot but where it already is: they meant the other one.
      .sort((a, b) => away(a) - away(b) || Number(a.startIso === job.installDate) - Number(b.startIso === job.installDate))[0];
    if (!best) return;
    setHighlightQueueId(id);
    void savePlacement(draft, best);
    if (isPicked) setNoteMessage(best.startIso === dayKey ? `${name} now starts ${dayLabel(dayKey)}.` : `${dayLabel(dayKey)} is taken by a job that's held or under way, so ${name} starts ${dayLabel(best.startIso)}.`);
  };

  // From a task's words: the thing you need to get it done.
  const actOnTask = (job: ToDoJob, key: string) => {
    const j = soldQueue.find((q) => String(q.id) === job.id);
    if (!j) return;
    saveTaskReturn({ jobId: job.id, toDo: toDoOpen, jobTasks: Boolean(tasksJob), leftPage: false });
    if (key === "signedContract") return openTaskContract(job, true);
    if (key === "orderMaterials") return setOrderJob(job);
    if (key === "call811") return openInGoogleMaps(job.address);
    if (key === "notifyCustomer" || key === "collectDeposit") {
      const first = customerFirstName(String(j.customerName || ""));
      const start = new Date(`${job.startIso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
      const text = `Hi${first ? ` ${first}` : ""}, this is ${readSavedMe()?.name || "Vasseur Fencing"}${readSavedMe()?.name ? " with Vasseur Fencing" : ""}. ${
        key === "collectDeposit"
          ? "I'd like to set up a time to meet and collect the deposit for your fence. What day and time work best for you?"
          : `Your fence install is scheduled to start ${start}.`
      }`;
      window.location.assign(`sms:${job.phone.replace(/[^0-9+]/g, "")}?&body=${encodeURIComponent(text)}`);
      return;
    }
  };
  const openTaskContract = (job: ToDoJob, isSigning = false) => {
    const j = soldQueue.find((q) => String(q.id) === job.id);
    if (!j) return;
    saveTaskReturn({ jobId: job.id, toDo: toDoOpen, jobTasks: Boolean(tasksJob), leftPage: true });
    // The day only comes back if it was open too.
    if (dayPreviewOpen) saveCalendarPlace({ month: `${toKey(selected).slice(0, 7)}-01`, day: toKey(selected), pageTop: pageScroller()?.scrollTop ?? 0, jobId: job.id, jobTop: 80 });
    else clearCalendarPlace();
    openContractPreview(j, isSigning);
  };

  const addBlockOut = (startIso: string, endIso: string, description: string) => {
    const list = readBlockOutStore();
    list.push({ id: `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, startIso, endIso, description, createdAt: Date.now(), unsynced: true });
    writeBlockOutStore(list);
    setBlockOuts(list);
    void saveBlockOutsRemote().then(() => setBlockOuts(readBlockOutStore()));
  };
  const removeBlockOut = (id: string) => {
    setBlockOuts(deleteBlockOutLocal(id));
    void saveBlockOutsRemote();
  };
  // What losing this day does to the queue.
  const movesWithout = (dayKey: string) => movesTo(buildSoldQueue({ drafts: draftsPatched, workdays: createWorkdays(new Set([...blockedDays.set, dayKey]), weekends.days), today0 }));
  const movesTo = React.useCallback((queue: typeof soldQueue): Move[] => {
    const next = new Map(queue.map((j) => [String(j.id), j]));
    return soldQueue.flatMap((j) => {
      const to = next.get(String(j.id));
      return to && (to.installDate !== j.installDate || toKey(to.end) !== toKey(j.end)) ? [{ id: String(j.id), name: String(j.customerName || j.title || j.projectAddress || "Job"), from: j.installDate, to: to.installDate }] : [];
    });
  }, [soldQueue]);
  const weekendPlan = React.useCallback((days: Set<string>): WeekendPlan => {
    const plan = createWorkdays(blockedDays.set, days);
    const queue = buildSoldQueue({ drafts: draftsPatched, workdays: plan, today0 });
    const byDay: WeekendPlan["byDay"] = new Map();
    for (const j of buildMonthJobs({ drafts: draftsPatched, workdays: plan, today0, soldQueue: queue, monthStart: startOfMonth(today0), moveMonthsAway: 13 }) as any[]) {
      if (j.status === "estimate") continue;
      const id = String(j.id);
      const job = { id, name: String(j.customerName || j.title || j.projectAddress || "Job"), color: installColorMap.get(id) ?? colorForInstallId(id) };
      for (const d of plan.workdaySequenceForJob(j.install, Number(j.spanDays) || computeSpanDays(j.laborDays), asBool(j.allowSaturday), asBool(j.allowSunday))) byDay.set(toKey(d), [...(byDay.get(toKey(d)) ?? []), job]);
    }
    return { byDay, moves: movesTo(queue) };
  }, [blockedDays.set, draftsPatched, installColorMap, movesTo, today0]);

  const dayActions = (day: Date): MenuAction[] => [
    {
      label: "New estimate",
      onSelect: () => {
        setEfEditId(null);
        setEfName("");
        setEfAddress("");
        setEfPhone("");
        setEfEmail("");
        setEfTime("18:00");
        setEfAssignee("");
        setEstimateFormOpen(true);
      }
    },
    {
      label: "Block",
      onSelect: () => {
        const k = toKey(day);
        setBlockStart(k);
        setBlockEnd(k);
        setBlockOpen(true);
      }
    },
    ...((blockedDays.byKey.get(toKey(day)) ?? []).length ? [] : [{ label: "Lost day", note: "Moves the jobs and keeps count", onSelect: () => setLosingDay(toKey(day)) }]),
    {
      label: "Task",
      note: "On the calendar only, no notification",
      onSelect: () => {
        setTaskOpen(true);
        setTaskDate(toKey(day));
        setTaskTime("09:00");
        setTaskDesc("");
      }
    },
    {
      label: "Daily note",
      note: startOfDay(day).getTime() < today0.getTime() ? "Pick today or later" : sameDay(day, today0) && new Date().getHours() >= 7 ? "Notifies them right away" : "Notifies them at 7 AM that day",
      disabled: startOfDay(day).getTime() < today0.getTime(),
      onSelect: () => setNoteForm({ day: toKey(day) })
    },
    {
      label: "Crew tasks",
      note: startOfDay(day).getTime() < today0.getTime() ? "Pick today or later" : "They check them off",
      disabled: startOfDay(day).getTime() < today0.getTime(),
      onSelect: () => setNoteForm({ day: toKey(day), isTask: true })
    },
    {
      label: "Add job",
      note: startOfDay(day).getTime() < today0.getTime() ? "Pick today or later" : "From your quotes",
      disabled: startOfDay(day).getTime() < today0.getTime(),
      divider: true,
      onSelect: () => openPicker("job")
    },
    { label: "Add estimate", note: "From your quotes", onSelect: () => openPicker("estimate") },
    { label: "Site revisit", note: "Any quote, even sold or complete", onSelect: () => openPicker("visit") }
  ];

  // Read when the menu opens, since the county can come in after the day is drawn.
  const auditorAction = (address: string): MenuAction => ({
    label: "Auditor map",
    get note() {
      return address ? auditorNote(address) : undefined;
    },
    get disabled() {
      return !address || !hasAuditorMap(address);
    },
    onSelect: () => openAuditorMap(address)
  });
  const renderDayEditor = (day: Date) => {
    const dayJobs = jobsForDay(day);
    const dayBlocks = blockedDays.byKey.get(toKey(day)) ?? [];
    const dayTasks = tasksByDay.get(toKey(day)) ?? [];
    return (
      <>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-2xl font-black tracking-tight truncate whitespace-nowrap">
                {day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
              </div>
              <DotsButton label="Options for this day" title="This day" actions={dayActions(day)} onOpen={setMenu} />
            </div>

              {dayBlocks.length ? (
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
                  {dayBlocks.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-[rgba(255,80,80,.35)] bg-[rgba(255,80,80,.10)] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[12px] font-black">{lostReason(b.description) ? "Lost day" : "Blocked"}</div>
                        <DotsButton
                          label={`Options for ${b.description || "blocked day"}`}
                          title={lostReason(b.description) ? "Lost day" : "Blocked"}
                          onOpen={setMenu}
                          actions={[
                            {
                              label: lostReason(b.description) ? "Not a lost day" : "Delete block",
                              note: lostReason(b.description) ? "Jobs move back" : undefined,
                              danger: true,
                              onSelect: () => removeBlockOut(b.id)
                            }
                          ]}
                        />
                      </div>
                      <div className="mt-1">
                        <div className="inline-flex max-w-full rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] truncate">
                          {b.description.replace("Lost day: ", "")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {crewNotes.notes.filter((n) => n.day === toKey(day)).map((n) => (
                <div key={n.id} className="mt-3 rounded-2xl border border-[rgba(255,214,10,.45)] bg-[rgba(255,214,10,.10)] px-3 py-2">
                  <div className="mb-1 text-[12px] font-extrabold text-[rgb(255,214,10)]">{n.is_task ? "Tasks" : "Note"} for {noteTo(n)}</div>
                  <OfficeNote note={n} reads={crewNotes.reads} people={people} onError={setNoteMessage}>
                    <DotsButton
                      label="Options for this note"
                      title="Note"
                      onOpen={setMenu}
                      actions={[
                        {
                          label: "Delete note",
                          danger: true,
                          onSelect: () => {
                            void deleteCrewNote(n)
                              .then(notesChanged)
                              .catch(() => setNoteMessage("That note didn't delete. Check your signal and try again."));
                          }
                        }
                      ]}
                    />
                  </OfficeNote>
                </div>
              ))}

              {dayTasks.length ? (
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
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
                          <div className="h-3 w-3 grid place-items-center" style={{ color: "rgba(31,200,120,.95)" }} aria-hidden="true">
                            <span className="text-[14px] leading-none">★</span>
                          </div>
                          <DotsButton
                            label={`Options for ${t.description || "task"}`}
                            title={t.description || "Task"}
                            onOpen={setMenu}
                            actions={[
                              {
                                label: "Delete task",
                                danger: true,
                                onSelect: () => {
                                  const ts = Date.now();
                                  const next = readTaskStore().map((x) =>
                                    x.id === t.id ? ({ ...(x as any), deletedAt: ts, updatedAt: ts } as CalendarTask) : x
                                  );
                                  writeTaskStore(next);
                                  setTasks(next);
                                  saveTasksRemote();
                                }
                              }
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {visitsOn(toKey(day)).length ? (
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
                  {visitsOn(toKey(day)).map((v) => {
                    // What the quote says now, or what it said when this was added.
                    const quote: any = draftsPatched.find((d) => String((d as any).id) === v.quote_id);
                    const name = String(quote?.customerName || v.name || quote?.title || "Site revisit");
                    const address = String(quote?.projectAddress || v.address).trim();
                    const number = String(quote?.phoneNumber || v.phone).replace(/[^0-9+]/g, "");
                    const remember = (jobTop: number) =>
                      saveCalendarPlace({ month: toKey(cursor), day: toKey(day), pageTop: pageScroller()?.scrollTop ?? 0, jobId: v.id, jobTop });
                    const topOf = (el: Element) => el.getBoundingClientRect().top - (dayCardRef.current?.getBoundingClientRect().top ?? 0);
                    const actions: MenuAction[] = [
                      { label: "Call", disabled: !number, onSelect: () => window.location.assign(`tel:${number}`) },
                      {
                        label: "Message",
                        disabled: !number,
                        onSelect: () => {
                          const first = customerFirstName(name);
                          window.location.assign(`sms:${number}?&body=${encodeURIComponent(first ? `Hi ${first}` : "Hi")}`);
                        }
                      },
                      { label: "Navigate", disabled: !address, onSelect: () => openInMaps(address) },
                      auditorAction(address),
                      {
                        label: "Edit quote",
                        divider: true,
                        onSelect: () => {
                          const card = dayCardRef.current?.querySelector(`[data-job-id="${CSS.escape(v.id)}"]`);
                          remember(card ? topOf(card) : 80);
                          window.location.assign(`/estimates?draft=${encodeURIComponent(v.quote_id)}`);
                        }
                      },
                      { label: "Change day or time", onSelect: () => setVisitForm({ edit: v }) },
                      {
                        label: "Remove from calendar",
                        danger: true,
                        onSelect: () => {
                          if (!window.confirm(`Take this site revisit for ${name} off the calendar? The quote isn't changed.`)) return;
                          void removeVisit(v.id).then(loadVisits, (e) => setNoteMessage(visitError(e)));
                        }
                      }
                    ];
                    return (
                      <div
                        key={v.id}
                        data-job-id={v.id}
                        className="rounded-2xl border border-[rgba(255,150,50,.55)] bg-[rgba(255,150,50,.1)] px-3 py-3"
                        onClick={(e) => {
                          e.stopPropagation();
                          remember(topOf(e.currentTarget));
                          openContractPreview({ ...(quote ?? {}), id: v.quote_id });
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[12px] font-extrabold text-[rgb(255,180,110)]">Site revisit</div>
                            <div className="truncate text-sm font-black">{name}</div>
                            {address ? <CopyAddress address={address} /> : null}
                            <County address={address} className="text-[12px]" />
                          </div>
                          <DotsButton label={`Options for ${name}`} title={name} actions={actions} onOpen={setMenu} />
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--muted)]">
                          {[formatTimeLocal(v.at), v.who === "nate" ? "Nate" : v.who === "cam" ? "Cam" : "", String(quote?.title || v.title)].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {dayJobs.length ? (
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
                  {dayJobs.map((j) => {
                    const pos = soldQueue.findIndex((q) => q.id === j.id);
                    const phone = String((j as any).customerPhone || (j as any).phone || (j as any).phoneNumber || "");
                    const address = String((j as any).projectAddress || (j as any).address || "");
                    const jobStatus = String((j as any).status || "");
                    const jobHold = String((j as any).holdDate || "").slice(0, 10);
                    const jobLabor = Number.isFinite(Number((j as any).spanDays)) && Number((j as any).spanDays) > 0
                      ? Number((j as any).spanDays)
                      : computeSpanDays((j as any).laborDays);
                    const number = phone.replace(/[^0-9+]/g, "");
                    const isEstimate = jobStatus === "estimate";
                    const move = (type: "estimate" | "job") => {
                      setCalMoveCursor(new Date(day));
                      setCalMoveTarget({ type, id: String(j.id) });
                    };
                    const toDoJob = jobStatus === "sold" && jobTasks.ready ? toDoJobs.find((t) => t.id === String(j.id)) : undefined;
                    const tasksLeft = toDoJob ? tasksFor(jobTasks.rows.get(toDoJob.id), toDoJob.startIso, todayKey).filter((t) => !t.done) : [];
                    const tasksText = tasksLeft.length ? `${tasksLeft.length} left` : "all done";
                    // Colored only for the jobs that get reminders.
                    const tasksColor = !tasksLeft.length
                      ? "text-[rgb(120,225,170)]"
                      : !toDoJob || !isNextUp(toDoJob.id)
                        ? ""
                        : tasksLeft.some((t) => t.level === "late")
                          ? "text-[rgb(255,140,140)]"
                          : tasksLeft.some((t) => t.level === "due")
                            ? "text-[rgb(255,214,10)]"
                            : "";
                    const actions: MenuAction[] = [
                      ...(toDoJob ? [{ label: `Tasks: ${tasksText}`, onSelect: () => setTasksJob(toDoJob) }] : []),
                      { label: "Call", divider: Boolean(toDoJob), disabled: !number, onSelect: () => window.location.assign(`tel:${number}`) },
                      {
                        label: "Message",
                        disabled: !number,
                        onSelect: () => {
                          const name = customerFirstName(String(j.customerName || ""));
                          window.location.assign(`sms:${number}?&body=${encodeURIComponent(name ? `Hi ${name}` : "Hi")}`);
                        }
                      },
                      { label: "Navigate", disabled: !address, onSelect: () => openInMaps(address) },
                      {
                        label: "Add photo",
                        note: "Swipe the contract to see it",
                        divider: true,
                        onSelect: () => {
                          photoJobRef.current = { id: String(j.id), name: String(j.customerName || (j as any).title || "the job") };
                          photoInputRef.current?.click();
                        }
                      },
                      ...(isEstimate ? [] : [{ label: "Call Ohio 811", note: address.trim(), divider: true, onSelect: () => window.location.assign("tel:+18003622764") }, { label: "Dig tickets", isNew: newDigs.has(String(j.id)), note: digAlerts.warned.has(String(j.id)) ? "High priority line. Read it" : "Answers from your email", onSelect: () => setDigJobOpen({ id: String(j.id), name: String(j.customerName || (j as any).title || "Job") }) }]),
                      {
                        label: "E-sign contract",
                        note: "Sign here or send a link",
                        divider: isEstimate,
                        onSelect: () => {
                          const box = document.querySelector(`.vf-day-track > :not([inert]) [data-job-id="${CSS.escape(String(j.id))}"]`);
                          const card = box?.closest(".vf-day-track > *");
                          saveCalendarPlace({ month: toKey(cursor), day: toKey(day), pageTop: pageScroller()?.scrollTop ?? 0, jobId: String(j.id), jobTop: box && card ? box.getBoundingClientRect().top - card.getBoundingClientRect().top : 80 });
                          openContractPreview(j, true);
                        }
                      },
                      ...(["receipt", "dig", "contract"] as const)
                        .filter((kind) => !isEstimate || kind === "contract")
                        .map((kind): MenuAction => ({ label: kind === "contract" ? "Add signed contract" : kind === "dig" ? "Add dig ticket #" : "Add expense", note: kind === "receipt" ? "Receipt photo is optional" : undefined, onSelect: () => setAddingFile({ kind, job: { id: String(j.id), name: String(j.customerName || (j as any).title || "Job") } }) })),
                      ...(isEstimate ? [] : [{ label: "Add payment", onSelect: () => setPayingJob({ id: String(j.id), name: String(j.customerName || (j as any).title || "Job") }) }]),
                      { label: "Job file", note: isEstimate ? "" : "Receipts, hours and profit", onSelect: () => {
                          const box = document.querySelector(`.vf-day-track > :not([inert]) [data-job-id="${CSS.escape(String(j.id))}"]`);
                          const card = box?.closest(".vf-day-track > *");
                          saveCalendarPlace({ month: toKey(cursor), day: toKey(day), pageTop: pageScroller()?.scrollTop ?? 0, jobId: String(j.id), jobTop: box && card ? box.getBoundingClientRect().top - card.getBoundingClientRect().top : 80 });
                          router.push(`/jobs/${encodeURIComponent(String(j.id))}?from=calendar`);
                        } },
                      ...(isEstimate ? [auditorAction(address.trim())] : []),
                      ...(isEstimate
                        ? [
                            { label: "Edit", divider: true, onSelect: () => openEstimateFormForEdit(j) },
                            { label: "Move", onSelect: () => move("estimate") },
                            { label: "Remove from calendar", danger: true, onSelect: () => void removeEstimateFromCalendar(j) }
                          ]
                        : []),
                      ...(jobStatus === "sold" ? [{ label: "Add-on work", note: "Change the quote and get it signed", divider: true, onSelect: () => window.location.assign(`/estimates?draft=${encodeURIComponent(String(j.id))}&addon=1`) }] : []),
                      ...(jobStatus === "sold" && !(j as any).canonicalJob ? [{ label: "Move", divider: true, onSelect: () => move("job") }] : []),
                      ...(jobStatus === "sold"
                        ? [
                            {
                              label: jobHold ? "Change hold" : "Hold",
                              divider: Boolean((j as any).canonicalJob),
                              onSelect: () => {
                                setHoldOpenId(j.id);
                                setHoldDraftIso(jobHold);
                              }
                            }
                          ]
                        : [])
                    ];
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
                            {digAlerts.warned.has(String(j.id)) ? <div className="mt-1 text-[12px] font-black text-[rgb(255,150,150)]">High priority line. Read the dig ticket.</div> : null}
                            {isEstimate && address.trim() ? (
                              <CopyAddress address={address.trim()} />
                            ) : (
                              <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                                {j.projectAddress || ""}
                              </div>
                            )}
                            <County address={address} className={"text-[12px]" + (isEstimate ? "" : " mt-0.5")} />
                          </div>
                          <div className="flex shrink-0 items-center justify-end gap-2.5">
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
                            <DotsButton
                              label={`Options for ${j.customerName || "this job"}`}
                              title={String(j.customerName || "Job")}
                              actions={actions}
                              onOpen={setMenu}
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

                        {toDoJob ? (
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTasksJob(toDoJob);
                            }}
                            className={"-mb-1 min-h-9 pr-4 text-left text-[13px] font-extrabold underline underline-offset-2 " + tasksColor}
                          >
                            Tasks: {tasksText}
                          </button>
                        ) : null}

                        {jobHold && jobStatus === "sold" ? (
                          <div className="mt-1 text-[12px] font-extrabold text-[rgb(120,225,170)]">Held for {new Date(`${jobHold}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
                        ) : null}

                        {jobStatus === "sold" ? (
                          <div
                            className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                            }}
                          >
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
              ) : visitsOn(toKey(day)).length ? null : (
                <div className="mt-3 text-sm text-[var(--muted)]">No jobs scheduled.</div>
              )}

              {timeOff.filter((t) => isOffOn(t, toKey(day))).map((t) => (
                <div key={t.id} className="mt-3 rounded-2xl border border-[rgba(255,214,10,.45)] bg-[rgba(255,214,10,.12)] px-3 py-2 text-sm font-black">
                  {t.name} is off
                </div>
              ))}

              {/* Stays in the corner of the card while a long day scrolls behind it. */}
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
          className="vf-sharp fixed inset-0 z-[70] overflow-x-clip grid grid-cols-[minmax(0,1fr)] place-items-center p-3"
          role="dialog"
          aria-modal="true"
          ref={dayArea}
          // On the whole screen, not just the card: a fast swipe can start where
          // the card hasn't slid in yet.
          // Capture phase: arm the swipe BEFORE any child can stopPropagation
          // (action rows and editors inside do exactly that on pointerdown).
          onPointerDownCapture={onDayPointerDown}
          onPointerMove={onDayPointerMove}
          onPointerUp={(e) => daySwipe.end(e)}
          onPointerCancel={(e) => daySwipe.end(e, true)}
          style={{ touchAction: "pan-y", paddingTop: "calc(env(safe-area-inset-top) + 12px)", paddingBottom: CORNER_X_ROOM }}
        >
          <div
            className="absolute inset-0 bg-black/40"
            // A tap closes, but not one that lands in the middle of fast swiping.
            onClick={() => {
              if (!daySwipe.justSwiped(700)) requestCloseDayPreview();
            }}
          />
          <div
            ref={dayTrackRef}
            className="vf-swipe-track vf-day-track relative w-full max-w-[520px]"
            onClick={(e) => {
              e.stopPropagation();
            }}
            onClickCapture={(e) => {
              if (daySwipe.justSwiped()) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onPointerDown={(e) => {
              // Allow scroll/zoom inside card.
              e.stopPropagation();
            }}
            style={{
              // pan-y only: horizontal drags are ours — letting the browser
              // claim them as native pans cancels the pointer stream mid-swipe.
              touchAction: "pan-y pinch-zoom",
              WebkitTouchCallout: "none",
              WebkitUserSelect: "none",
              userSelect: "none",
              willChange: "transform"
            }}
          >
            {daySides.map((side) => {
              const day = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() + side, 12);
              return (
                <div
                  key={toKey(day)}
                  ref={side ? undefined : dayCardRef}
                  data-side={side}
                  inert={side !== 0}
                  className={"max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-184px)] overflow-y-auto overflow-x-hidden rounded-3xl border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.92)] shadow-glass backdrop-blur-ios p-4" + (side ? " absolute top-1/2 w-full -translate-y-1/2" : "")}
                  style={dayCardStyle(side)}
                >
                  {renderDayEditor(side ? day : selected)}
                </div>
              );
            })}
          </div>
          <CornerX onClose={requestCloseDayPreview} />
        </div>
      , document.body) : null}

      {menu ? <ActionMenu menu={menu} onClose={closeMenu} /> : null}

      {toDoOpen ? (
        <ToDoPanel summary={toDoNow} tasks={jobTasks} notes={toDo} reads={crewNotes.reads} people={people} todayKey={todayKey} focusJobId={toDoFocus} onAct={actOnTask} onOpenJob={setTasksJob} onClose={() => {
          setToDoOpen(false);
          setToDoFocus("");
        }} />
      ) : null}
      {tasksJob ? <JobTasksPanel job={tasksJob} tasks={jobTasks} todayKey={todayKey} quiet={!isNextUp(tasksJob.id)} onAct={actOnTask} onClose={() => setTasksJob(null)} /> : null}
      {payingJob ? <AddPayment job={payingJob} onClose={() => setPayingJob(null)} onDone={() => setPayingJob(null)} /> : null}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="Add photo"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length && photoJobRef.current) void addPhotos(photoJobRef.current, files);
        }}
      />
      {weekendsOpen ? <WeekendPicker days={weekends.days} today={toKey(today0)} blocked={blockedDays.set} planFor={weekendPlan} onClose={() => setWeekendsOpen(false)} /> : null}
      {losingDay ? <LostDayForm day={losingDay} moves={movesWithout(losingDay)} onClose={() => setLosingDay("")} onSave={(why) => { addBlockOut(losingDay, losingDay, why); setLosingDay(""); }} /> : null}
      {digJob ? (
        <Panel label="Dig tickets" onClose={() => setDigJobOpen(null)}>
          <div className="text-lg font-black">Dig tickets</div>
          <div className="break-words text-sm">{digJob.name}</div>
          <div className="mt-3 min-h-0 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain">
            <DigTickets key={digJob.id} jobId={digJob.id} isOffice onShown={markDigsSeen} empty={<div className="text-sm">None yet. They show up here when a utility emails you or Cam about this address.<div><DigSetupLink /></div></div>} />
          </div>
          <SecondaryButton className="mt-3 min-h-11" onClick={() => setDigJobOpen(null)}>Close</SecondaryButton>
        </Panel>
      ) : null}
      {warrantyOpen ? <WarrantyPanel list={warranty} onClose={() => { setWarrantyOpen(false); void loadVisits(); }} /> : null}
      {contractsOpen ? <ContractsPanel list={contracts} onClose={() => setContractsOpen(false)} /> : null}
      {digsOpen ? <WaitingDigs digs={digAlerts.waiting} known={draftsPatched} onClose={() => setDigsOpen(false)} /> : null}
      {addingFile ? <AddJobFile job={addingFile.job} kind={addingFile.kind} onClose={() => setAddingFile(null)} onDone={() => setAddingFile(null)} /> : null}
      {orderJob ? (
        <MaterialOrder
          job={orderJob}
          isOrdered={Boolean(jobTasks.rows.get(orderJob.id)?.tasks.orderMaterials)}
          onOrdered={() => jobTasks.check(orderJob.id, "orderMaterials", false, true)}
          onContract={() => openTaskContract(orderJob)}
          onClose={() => setOrderJob(null)}
        />
      ) : null}
      {crewTasksOpen ? <CrewTasksPanel notes={crewNotes.notes} reads={crewNotes.reads} people={people} onError={setNoteMessage} onAdd={(day) => setNoteForm({ day, isTask: true })} onClose={() => setCrewTasksOpen(false)} /> : null}
      {noteForm ? (
        <NoteForm
          title={noteForm.isTask ? (noteForm.day ? "Crew tasks for a day" : "Crew tasks, any time") : noteForm.day ? "New daily note" : "New note"}
          isTask={noteForm.isTask}
          day={noteForm.day}
          dayField={noteForm.day ? <DayField day={noteForm.day} jobs={noteDayJobs} onPick={(day) => setNoteForm({ ...noteForm, day })} /> : undefined}
          dayInfo={noteForm.day ? <DayJobNames day={noteForm.day} jobs={noteDayJobs} /> : undefined}
          targets={(noteForm.isTask ? crewTargets : officeTargets)(noteForm.day, meId, people)}
          onClose={() => setNoteForm(null)}
          onPosted={(message) => {
            setNoteMessage(message);
            setNoteForm(null);
          }}
        />
      ) : null}
      {visitForm ? (
        <SiteVisitForm
          name={"edit" in visitForm ? visitForm.edit.name : visitForm.add.name}
          day={toKey(selected)}
          visit={"edit" in visitForm ? visitForm.edit : undefined}
          onClose={() => setVisitForm(null)}
          onSave={async (at, who) => {
            if ("edit" in visitForm) await changeVisit(visitForm.edit.id, { at, who });
            else await addVisit({ ...visitForm.add, at, who });
            setVisitForm(null);
            void loadVisits();
          }}
        />
      ) : null}
      {portalReady && noteMessage ? <NoteMessage text={noteMessage} onClose={clearNoteMessage} /> : null}

      {portalReady && picking ? createPortal(
        <QuotePicker
          kind={picking}
          title={`${picking === "visit" ? "Site revisit" : `Add ${picking}`} · ${dayLabel(toKey(selected))}`}
          known={draftsPatched}
          whenOf={(id) => {
            const j = soldQueue.find((q) => String(q.id) === id);
            return j ? j.install.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
          }}
          busyId={pickBusyId}
          error={pickError}
          onPick={(q) => void pickQuote(q)}
          onClose={() => setPicking(null)}
        />,
        document.body
      ) : null}

      {portalReady && placing && placements ? createPortal(
        <div className="vf-sharp fixed inset-0 z-[88] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Add job" data-no-swipe="true">
          <div className="absolute inset-0 touch-none bg-black/60" onClick={() => setPlacing(null)} />
          <div className="relative w-full max-w-[420px] rounded-3xl border border-[rgba(255,255,255,.2)] bg-[rgb(30,40,34)] p-4">
            <div className="break-words text-lg font-black">{placing.customerName || placing.title || "Add job"}</div>
            <div className="mt-0.5 text-sm text-[var(--muted)]">
              {computeSpanDays(placing.laborDays)} day{computeSpanDays(placing.laborDays) === 1 ? "" : "s"}
              {placing.status === "sold" ? " · Already sold. This moves it." : " · Adding it marks the quote sold."}
            </div>
            <div className="mt-3 grid gap-2">
              {([
                ["hold", `Hold ${dayLabel(toKey(selected))}`],
                ["flexible", "Flexible"]
              ] as const).map(([key, label]) => {
                const plan = placements[key];
                const missed = key === "hold" && plan.startIso !== toKey(selected);
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!plan.startIso}
                    onClick={() => placeJob(plan)}
                    className={"rounded-2xl border px-4 py-3 text-left " + (key === "hold" ? "border-[rgba(31,200,120,.6)] bg-[rgba(31,200,120,.2)]" : "border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.08)]")}
                  >
                    <span className="block text-base font-extrabold">{label}</span>
                    <span className="mt-0.5 block text-[13px] text-[rgba(255,255,255,.85)]">
                      {missed
                        ? `That day isn't open, so it would start ${dayLabel(plan.startIso)}.`
                        : key === "hold"
                          ? "Keeps this date. Other jobs move around it."
                          : `Starts ${dayLabel(plan.startIso)}${plan.after ? `, right after ${plan.after}` : ""}. Moves if that changes.`}
                      {plan.later ? ` ${plan.later} job${plan.later === 1 ? " starts" : "s start"} later.` : " No other jobs move."}
                    </span>
                    {plan.bumped.length ? <span className="mt-1 block text-[13px] font-extrabold text-[rgb(255,214,10)]">Pushes {plan.bumped.join(" and ")}.</span> : null}
                  </button>
                );
              })}
            </div>
            {placeError ? <div role="alert" className="mt-2 text-sm font-extrabold text-[rgb(255,170,170)]">{placeError}</div> : null}
            <SecondaryButton className="mt-3 min-h-11 w-full" onClick={() => setPlacing(null)}>Back</SecondaryButton>
          </div>
        </div>,
        document.body
      ) : null}

      {portalReady && queueOpen ? createPortal(
        <div
          className="vf-sharp fixed inset-0 z-[70] overflow-clip"
          role="dialog"
          aria-modal="true"
          style={{ touchAction: "pan-y" }}
        >
          <div
            className="absolute inset-0 touch-none bg-black/40"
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
            <div className="mx-auto flex max-h-[calc(100dvh-var(--vf-header-h,0px)-24px)] w-full max-w-[520px] flex-col overflow-hidden rounded-3xl border border-[rgba(255,255,255,.14)] bg-[rgb(24,33,27)] p-3 shadow-glass">
              {/* Only the list takes drags. An iPhone otherwise starts dragging the page
                  behind, and the list won't scroll until that settles. */}
              <div className="flex touch-none items-baseline justify-between gap-3 px-1">
                <div className="text-2xl font-black tracking-tight">Job Queue</div>
                <div className="text-[12px] text-[var(--muted)]">
                  {soldQueue.length} job{soldQueue.length === 1 ? "" : "s"}
                </div>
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
                className="mt-3 grid flex-1 min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overflow-x-hidden overscroll-contain pb-1"
                style={{ overflowAnchor: "none", touchAction: "pan-y" }}
              >
                {soldQueue.length === 0 ? (
                  <div className="px-1 text-sm text-[var(--muted)]">No sold jobs in queue.</div>
                ) : null}
                {soldQueueComputed.map((row) => {
                  const { j, idx, allowSat, allowSun, style, lf, labor, hold, startIso, locked, dotColor, endIso, touches } = row;
                  const weekendDays = (
                    [
                      ["sat", "Sat", allowSat],
                      ["sun", "Sun", allowSun]
                    ] as const
                  ).filter(([which]) => touches[which] || changedWeekends.includes(`${j.id}:${which}`));
                  const canMove = !hold && !locked;
                  const originalDays = Math.round(Number((j as any).originalLaborDays) || 0);
                  const details = [style, lf ? `${Math.round(lf)} LF` : "", j.projectAddress].filter(Boolean).join(" · ");
                  return (
                    <div
                      key={j.id}
                      data-queue-id={j.id}
                      className={
                        "rounded-2xl border p-3 transition-colors duration-150 " +
                        (highlightQueueId === j.id
                          ? "border-[rgba(31,200,120,.55)] bg-[rgba(31,200,120,.16)]"
                          : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]")
                      }
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3.5 w-3.5 shrink-0 rounded-full"
                          style={{ background: dotColor, filter: "saturate(1.8) contrast(1.2)", boxShadow: "0 0 0 1px rgba(0,0,0,.25)" }}
                          aria-hidden="true"
                        />
                        <div className="shrink-0 text-[14px] font-black">#{idx + 1}</div>
                        <div className="min-w-0 flex-1 truncate text-[15px] font-black">
                          {j.customerName || j.title || j.projectAddress || style || "Job"}
                        </div>
                        {pendingSaveById[String(j.id)] ? (
                          <div className="shrink-0 text-[11px] text-[var(--muted)]">Saving…</div>
                        ) : saveErrorById[String(j.id)] ? (
                          <div className="shrink-0 text-[11px] font-black text-[rgb(255,130,130)]" title={saveErrorById[String(j.id)]}>
                            Not synced
                          </div>
                        ) : null}
                        {idx === 0 ? (
                          <button
                            type="button"
                            data-no-swipe="true"
                            aria-pressed={locked}
                            onClick={() => {
                              // Unlocking lets it move with today; locking keeps the start date it has now.
                              if (locked) setQueueLocked(j.id, false, undefined, j as any, true);
                              else if (startIso) setQueueLocked(j.id, true, startIso, j as any, true);
                            }}
                            className={"h-8 shrink-0 px-3 " + (locked ? QUEUE_BTN_GREEN : QUEUE_BTN)}
                          >
                            {locked ? "Locked" : "Lock"}
                          </button>
                        ) : locked ? (
                          <div className="shrink-0 text-[11px] text-[var(--muted)]">Locked</div>
                        ) : null}
                      </div>

                      {details ? <div className="mt-1 truncate text-[12px] text-[var(--muted)] first-letter:uppercase">{details}</div> : null}
                      <div className="mt-1 text-[13px] font-extrabold">
                        {startIso ? formatQueueDay(startIso) : "No date yet"}
                        {endIso && endIso !== startIso ? ` – ${formatQueueDay(endIso)}` : ""}
                        {hold ? <span className="text-[rgb(255,206,110)]"> · On hold</span> : null}
                      </div>

                      {/* Arrows on the right edge, one above the other, to reach with a thumb. */}
                      <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_3.5rem] gap-2">
                        <div className="grid min-w-0 gap-2">
                          <div className="flex min-w-0 gap-2">
                            <div className="grid h-11 min-w-0 flex-1 grid-cols-[1fr_auto_1fr] overflow-hidden rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(0,0,0,.18)]">
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={() => adjustLaborDays(j.id, -1, j)}
                                className="bg-[rgba(255,255,255,.06)] text-[16px] font-black hover:bg-[rgba(255,255,255,.10)]"
                                aria-label="Decrease labor days"
                              >
                                -
                              </button>
                              <div className="grid min-w-[52px] place-items-center px-1 text-[13px] font-black">
                                {labor} day{Number(labor) === 1 ? "" : "s"}
                              </div>
                              <button
                                type="button"
                                data-no-swipe="true"
                                onClick={() => adjustLaborDays(j.id, 1, j)}
                                className="bg-[rgba(255,255,255,.06)] text-[16px] font-black hover:bg-[rgba(255,255,255,.10)]"
                                aria-label="Increase labor days"
                              >
                                +
                              </button>
                            </div>
                            {weekendDays.length ? (
                              <div className="flex h-11 shrink-0 divide-x divide-[rgba(255,255,255,.14)] overflow-hidden rounded-xl border border-[rgba(255,255,255,.14)]">
                                {weekendDays.map(([which, label, on]) => (
                                  <button
                                    key={which}
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={on}
                                    onClick={() => {
                                      // Stays up after its day drops off the job, so it can be changed back.
                                      setChangedWeekends((prev) => [...prev, `${j.id}:${which}`]);
                                      toggleWeekendAllowed(j.id, which, j);
                                    }}
                                    className={
                                      "w-11 text-[13px] font-black " +
                                      (on ? "bg-[rgba(255,80,80,.34)]" : "bg-[rgba(255,255,255,.06)] text-[var(--muted)] hover:bg-[rgba(255,255,255,.10)]")
                                    }
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
                            <button type="button" data-no-swipe="true" onClick={() => handleComplete(j.id)} className={"h-11 " + QUEUE_BTN_GREEN}>
                              Complete
                            </button>
                            <button
                              type="button"
                              data-no-swipe="true"
                              aria-expanded={holdOpenId === j.id}
                              onClick={() => {
                                setHoldOpenId(holdOpenId === j.id ? null : j.id);
                                setHoldDraftIso(hold);
                              }}
                              className={"h-11 " + (hold ? QUEUE_BTN_GREEN : QUEUE_BTN)}
                            >
                              Hold
                            </button>
                            <button
                              type="button"
                              data-no-swipe="true"
                              disabled={!canMove}
                              onClick={() => {
                                setMoveOpenId(j.id);
                                setMovePreviewPos(idx + 1);
                                setMoveError("");
                              }}
                              className="h-11 rounded-xl border border-[rgba(255,196,90,.55)] bg-[rgba(255,196,90,.14)] text-[12px] font-black hover:bg-[rgba(255,196,90,.22)]"
                            >
                              Move
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-rows-2 gap-2">
                          <button
                            type="button"
                            data-no-swipe="true"
                            disabled={!canMove || idx <= 0}
                            onClick={() => void moveQueue(j.id, -1)}
                            className={"h-11 " + QUEUE_BTN_GREEN}
                            aria-label="Move up"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            data-no-swipe="true"
                            disabled={!canMove || idx >= soldQueueComputed.length - 1}
                            onClick={() => void moveQueue(j.id, 1)}
                            className={"h-11 " + QUEUE_BTN_GREEN}
                            aria-label="Move down"
                          >
                            ▼
                          </button>
                        </div>
                      </div>

                      {originalDays > 0 && originalDays !== Number(labor) ? (
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => resetLaborDays(j.id, j)}
                          className="mt-2 text-[12px] font-extrabold text-[var(--muted)] underline underline-offset-2"
                        >
                          Reset to {originalDays} day{originalDays === 1 ? "" : "s"}
                        </button>
                      ) : null}

                      {holdOpenId === j.id ? (
                        <div className="mt-2 grid gap-2 border-t border-[rgba(255,255,255,.14)] pt-3">
                          <div className="text-[11px] text-[var(--muted)]">Hold until</div>
                          <input
                            type="date"
                            aria-label="Hold until"
                            value={holdDraftIso}
                            onChange={(e) => setHoldDraftIso(e.currentTarget.value)}
                            className="h-10 w-full min-w-0 max-w-full rounded-xl border px-3 text-[16px] font-extrabold outline-none"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => {
                                setHoldDate(j.id, undefined);
                                setHoldOpenId(null);
                                setHoldDraftIso("");
                              }}
                              className={"h-10 " + QUEUE_BTN}
                            >
                              Clear
                            </button>
                            <button type="button" data-no-swipe="true" onClick={() => setHoldOpenId(null)} className={"h-10 " + QUEUE_BTN}>
                              Cancel
                            </button>
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => {
                                setHoldDate(j.id, holdDraftIso || undefined);
                                setHoldOpenId(null);
                              }}
                              className={"h-10 " + QUEUE_BTN_GREEN}
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="touch-none pt-3">
                <button type="button" data-no-swipe="true" onClick={() => setQueueOpen(false)} className={"px-4 py-2 " + QUEUE_BTN}>
                  Close
                </button>
              </div>
            </div>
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
            <GlassCard className="p-3 overflow-hidden overflow-x-hidden flex flex-col" style={{ background: "rgb(24,33,27)" }}>
              <div className="min-w-0 truncate text-base font-black">
                Move {String(soldQueue.find((q) => q.id === moveOpenId)?.customerName || "job")}
              </div>

              {moveError ? (
                <div className="mt-2 rounded-2xl border border-[rgba(255,80,80,.45)] bg-[rgba(255,80,80,.14)] px-3 py-2 text-[12px] font-black text-[rgba(255,240,240,.95)]">
                  {moveError}
                </div>
              ) : null}

              <div className="mt-2 flex items-center justify-between gap-2">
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
                  className="rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-5 py-4 text-[18px] font-black leading-none"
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
                  className="rounded-2xl border border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.12)] px-5 py-4 text-[18px] font-black leading-none"
                  aria-label="Move down"
                >
                  ▼
                </button>
              </div>

              <PrimaryButton
                data-no-swipe="true"
                className="mt-3 w-full"
                onClick={() => {
                  setMoveOpenId(null);
                  setMovePreviewPos(null);
                  setMoveError("");
                }}
              >
                Done
              </PrimaryButton>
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
                  <div className="mx-auto w-full max-w-[560px] grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      data-no-swipe="true"
                      onClick={() => {
                        setQueueOpen(true);
                        setChangedWeekends([]);
                      }}
                      className="rounded-2xl border min-h-12 px-3 text-[15px] font-black border-[rgba(31,200,120,.45)] bg-[rgba(31,200,120,.14)] hover:bg-[rgba(31,200,120,.20)]"
                      aria-label="Job Queue"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span>Job Queue</span>
                        <span className="rounded-full border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] px-2 py-[2px] text-[11px] font-black leading-none">
                          {soldQueue.length}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/notes")}
                      className="relative rounded-2xl border border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)] min-h-12 px-3 text-[15px] font-black"
                      aria-label={["Notes", high.length ? `${high.length} high priority` : "", unreadCount ? `${unreadCount} unread` : ""].filter(Boolean).join(", ")}
                    >
                      Notes
                      {high.length + unreadCount ? <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[rgb(230,50,50)] px-1 text-[11px] font-black leading-none text-white">{high.length + unreadCount}</span> : null}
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
                      addBlockOut(s, e, desc);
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
                            onClick={() => removeBlockOut(b.id)}
                            className="rounded-xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.10)] px-3 py-2 text-[12px] font-black"
                          >
                            Delete
                          </button>
                        </div>
                        <div className="text-[11px] text-[var(--muted)] mt-1">
                          {b.startIso}{b.endIso !== b.startIso ? ` → ${b.endIso}` : ""}
                        </div>
                        {b.unsynced ? <div className="mt-1 text-[12px] font-extrabold text-[rgb(255,214,10)]">Only on this device so far. Still trying to share it.</div> : null}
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
              <div className="text-sm font-black">{efEditId ? "Edit estimate" : "New estimate"} · {dayLabel(toKey(selected))}</div>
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
                  <div className={"mb-1 " + (needsAddress ? "text-[13px] font-extrabold text-[rgb(255,214,10)]" : "text-[11px] text-[var(--muted)]")}>{needsAddress ? "Address needed" : "Address"}</div>
                  <input
                    type="text"
                    autoFocus={needsAddress}
                    value={efAddress}
                    onChange={(e) => setEfAddress(e.target.value)}
                    placeholder="Project address"
                    className={"block box-border w-full max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border outline-none " + (needsAddress ? "border-[rgb(255,214,10)]" : "border-[rgba(255,255,255,.16)]")}
                    style={{ ...(needsAddress ? { borderColor: "rgb(255,214,10)" } : {}), minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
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
                    {([["nate", "Nate"], ["cam", "Cam"]] as const).map(([who, label]) => (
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
                        {label}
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
          ref={moveMonthArea}
          style={{ touchAction: "pan-y" }}
          onPointerDown={(e) => {
            e.stopPropagation();
            moveMonthSwipe.down(e);
          }}
          onPointerMove={(e) => moveMonthSwipe.move(e)}
          onPointerUp={(e) => moveMonthSwipe.end(e)}
          onPointerCancel={(e) => moveMonthSwipe.end(e, true)}
          // A day moves the job as soon as it's tapped, so a swipe must never count.
          onClickCapture={(e) => {
            if (!moveMonthSwipe.justSwiped()) return;
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <div className="absolute inset-0 bg-black/40" onClick={() => setCalMoveTarget(null)} />
          <div className="relative w-full max-w-[460px]">
            <GlassCard
              className="p-4 select-none"
              style={{ background: "rgb(30, 40, 34)", backdropFilter: "none", WebkitBackdropFilter: "none" }}
            >
              <div className="-mx-1 px-1 pb-1" style={{ overflow: "clip" }}>
                <div ref={moveTrackRef} className="vf-swipe-track relative" style={{ willChange: "transform" }}>
                  {[-1, 0, 1].map((side) => {
                    const month = new Date(calMoveCursor.getFullYear(), calMoveCursor.getMonth() + side, 1);
                    return (
                      <div
                        key={toKey(month)}
                        inert={side !== 0}
                        className={side ? "absolute top-0 w-full" : undefined}
                        style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${MOVE_GAP_PX}px)` } : undefined}
                      >
                        <div className="text-center text-[17px] font-extrabold">
                          {month.toLocaleString(undefined, { month: "long", year: "numeric" })}
                        </div>
                        <div className="mt-3 grid grid-cols-7 gap-1.5">
                          {weekday.map((w) => (
                            <div key={w} className="text-[12px] text-[var(--muted)] font-extrabold text-center">
                              {w.slice(0, 2)}
                            </div>
                          ))}
                        </div>
                        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                          {miniCellsFor(month).map((c) => {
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
                                  if (!disabled) moveJobToDay(t.id, dayKey);
                                }}
                                className={
                                  "relative h-14 rounded-xl border text-[15px] font-black " +
                                  (c.inMonth
                                    ? "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)] hover:bg-[rgba(255,255,255,.12)]"
                                    : "border-transparent text-[rgba(255,255,255,.30)]") +
                                  (!isPast && weekends.days.has(dayKey) && !blockedDays.set.has(dayKey) ? " !border-[rgb(75,229,143)] !bg-[rgb(29,122,64)] !text-white" : "") +
                                  (disabled ? " opacity-40" : "") +
                                  (isCurrent ? " ring-2 ring-[rgba(31,200,120,.75)]" : "")
                                }
                              >
                                {c.date.getDate()}
                                {installs.length ? (
                                  <div className="absolute left-0 right-0 top-1.5 flex justify-center gap-1">
                                    {installs.slice(0, 2).map((j: any) => (
                                      <span key={j.id} className="h-2 w-3 rounded-sm" style={{ background: j.color || "rgba(255,255,255,.4)" }} />
                                    ))}
                                  </div>
                                ) : null}
                                {ests.length ? (
                                  <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                                    {ests.slice(0, 3).map((j: any) => (
                                      <span key={j.id} className="h-2 w-2 rounded-sm" style={{ background: j.color || ESTIMATE_DOT_COLOR }} />
                                    ))}
                                  </div>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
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

      {waitingTimeOff.length ? (
        <GlassCard className="p-4">
          <div className="text-sm font-black">
            {waitingTimeOff.length} day-off request{waitingTimeOff.length === 1 ? "" : "s"}
          </div>
          <div className="mt-2 grid gap-3">
            {waitingTimeOff.map((t) => {
              const busyDays = soldQueue.filter((j) => j.installDate <= t.end_date && toKey(j.end) >= t.start_date);
              return (
                <div key={t.id} className="grid gap-2 border-t border-[rgba(255,255,255,.16)] pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold">{t.name}: {timeOffDates(t)}</div>
                    {t.reason ? <div className="break-words text-[12px] text-[var(--muted)]">{t.reason}</div> : null}
                    <div className="break-words text-[12px] text-[var(--muted)]">
                      {busyDays.length ? `Installs then: ${busyDays.map((j) => j.customerName || j.title || "Job").join(", ")}` : "No installs then"}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <SecondaryButton disabled={Boolean(deciding)} onClick={() => void decide(t, false)}>Deny</SecondaryButton>
                    <PrimaryButton disabled={Boolean(deciding)} onClick={() => void decide(t, true)}>{deciding === t.id ? "Saving…" : "Approve"}</PrimaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      ) : null}
      {timeOffError ? <div role="alert" className="px-1 text-sm font-extrabold">{timeOffError}</div> : null}

      <WarrantyBar count={warrantyNews} onOpen={() => setWarrantyOpen(true)} />
      <WaitingBar count={digAlerts.waiting.length} onOpen={() => setDigsOpen(true)} />
      {toDoNow.count || toDoNow.upcoming.length ? (
        <button
          type="button"
          onClick={() => setToDoOpen(true)}
          className={
            "flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left " +
            (toDoNow.late ? "border-[rgb(255,120,120)] bg-[rgb(110,34,30)]" : toDoNow.count ? "border-[rgba(255,214,10,.6)] bg-[rgb(82,68,18)]" : "border-[var(--stroke)] bg-[var(--card)]")
          }
        >
          <span className="min-w-0">
            <span className="block text-[15px] font-black">{toDoNow.count ? `${toDoNow.count} thing${toDoNow.count === 1 ? "" : "s"} to do` : "Nothing due"}</span>
            <span className="block truncate text-[12px] text-[rgba(255,255,255,.85)]">
              {[toDoNow.late ? `${toDoNow.late} need${toDoNow.late === 1 ? "s" : ""} to be done now` : "", nextUp ? `Next: ${nextUp.name}, ${dayLabel(nextUp.startIso)}` : ""].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span className="shrink-0 text-[13px] font-extrabold underline underline-offset-2">Open</span>
        </button>
      ) : null}

      <div
        ref={monthSwipe.area}
        onPointerDown={onGridPointerDown}
        onPointerMove={onGridPointerMove}
        onPointerUp={(e) => monthSwipe.end(e)}
        onPointerCancel={(e) => monthSwipe.end(e, true)}
        style={{ position: "relative", touchAction: "pan-y", overflowX: "clip" }}
      >
        {/* The months on either side are always there, so a swipe has nothing to wait for. */}
        <div ref={monthTrackRef} className="vf-swipe-track" style={{ willChange: "transform" }}>
          {[-1, 0, 1].map((side) => {
            const month = new Date(cursor.getFullYear(), cursor.getMonth() + side, 1);
            return (
              <div
                key={toKey(month)}
                inert={side !== 0}
                className={side ? "absolute top-0 w-full" : undefined}
                style={side ? { [side === 1 ? "left" : "right"]: "calc(100% + 8px)" } : undefined}
              >
                {renderMonthCard(month)}
              </div>
            );
          })}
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
          {crewNotes.notes.filter((n) => n.day === toKey(selected)).map((n) => (
            <div key={n.id} className="mb-3 rounded-2xl border border-[rgba(255,214,10,.45)] bg-[rgba(255,214,10,.10)] px-3 py-2">
              <div className="text-[12px] font-extrabold text-[rgb(255,214,10)]">{n.posted_by_name}&apos;s {n.is_task ? "tasks" : "note"} for {noteTo(n)}{n.done_at ? " · Done" : ""}</div>
              {n.is_task ? <div onClick={(e) => e.stopPropagation()}><TaskLines note={n} /></div> : <div className="mt-0.5 whitespace-pre-wrap break-words text-sm font-semibold">{n.body}</div>}
              <div onClick={(e) => e.stopPropagation()}><NotePhotos paths={n.photos} /></div>
            </div>
          ))}
          {dayBlocks.length ? (
            <div className="mb-3 grid gap-2">
              {dayBlocks.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[rgba(255,80,80,.35)] bg-[rgba(255,80,80,.10)] px-3 py-2"
                >
                  <div className="text-[12px] font-black">{lostReason(b.description) ? "Lost day" : "Blocked"}</div>
                  <div className="mt-1">
                    <div className="inline-flex max-w-full rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] truncate">
                      {b.description.replace("Lost day: ", "")}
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
          {visitsOn(toKey(selected)).map((v) => (
            <div key={v.id} className="mb-2 rounded-2xl border border-[rgba(255,150,50,.55)] bg-[rgba(255,150,50,.1)] px-3 py-2">
              <div className="truncate text-sm font-black">{v.name || "Site revisit"}</div>
              <div className="mt-1 text-[11px]">{["Site revisit", formatTimeLocal(v.at), v.who === "nate" ? "Nate" : v.who === "cam" ? "Cam" : ""].filter(Boolean).join(" · ")}</div>
            </div>
          ))}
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
                      <div className="flex items-center gap-2 text-sm font-black">
                        <span className="min-w-0 truncate">{j.customerName || j.title || j.projectAddress || j.selectedStyle?.name || "Job"}</span>
                        {(j as any).status !== "estimate" && newDigs.has(String(j.id)) ? <NewDot label="New dig ticket" /> : null}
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

      <PushCard scope="/" about="Get a notification for notes, new leads, day-off requests and tasks that are due." />
    </div>
  );
}
