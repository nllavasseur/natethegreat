"use client";

import Link from "next/link";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import { money } from "@/lib/money";
import { computeMaterialsAndExpensesTotal, computeTotals } from "@/lib/totals";
import { DEFAULT_WORKSPACE_ID, fetchDraftIndex, fetchDrafts, fetchDraftsByIds, fetchQuotesEntries, fetchQuotesEntryIds, patchEntriesStatus, resolveWorkspaceId, upsertDraft } from "@/lib/draftsStore";
import {
  deleteCanonicalJob,
  fetchCanonicalJobsByQuoteIds,
  fetchCanonicalQuoteSummaries,
  upsertCanonicalQuote,
  upsertCanonicalJob
} from "@/lib/canonicalStore";
import { startChangePolling } from "@/lib/changePolling";
import { fetchJobTasks } from "@/lib/jobTasksStore";
import { setStatusFromQuotes } from "@/lib/queuePipeline";
import { applyClosedJobs, findClosedJobs, saveClosedJobs } from "@/lib/closedJobs";
import { useSwipe } from "@/lib/useSwipe";
import { pageScroller, readQuotesPlace, saveQuotesPlace } from "@/lib/quotesPlace";
import {
  DEFAULT_QUOTES_RANGE,
  QUOTES_RANGES,
  isInQuotesRange,
  isPastEstimateAppointment,
  isWiderQuotesRange,
  rangeCutoffMs,
  readQuotesRange,
  writeQuotesRange,
  type QuotesRangeKey
} from "@/lib/quotesRange";
import { searchItems } from "@/lib/search";
import { getQuotesDraftsSession, setQuotesDraftsSession } from "@/lib/sessionDraftsCache";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import type { QuoteItem } from "@/lib/types";

type DraftEntry = {
  id: string;
  createdAt: number;
  updatedAt?: number;
  title?: string;
  customerName?: string;
  phoneNumber?: string;
  projectAddress?: string;
  selectedStyle?: { name: string } | null;
  estimateAssignee?: "nate" | "cam";
  projectPhotoUrl?: string | null;
  projectPhotoDataUrl?: string | null;
  preInstallCount?: number;
  materialsDetails?: {
    woodType?: string;
    horizontalCedarBoardMaterial?: string;
  };
  segments?: Array<{ length: number; removed: boolean }>;
  items?: QuoteItem[];
  status?: "estimate" | "pending" | "sold" | "complete" | "void";
  scheduledAt?: string;
  installDate?: string;
  startDate?: string;
  laborDays?: number;
  calendarHidden?: boolean;
  deletedAt?: number;
  preInstallPhotos?: unknown;
  jobTasks?: {
    collectDeposit?: boolean;
    orderMaterials?: boolean;
    scheduleDelivery?: boolean;
    call811?: boolean;
  };
  jobTaskSnooze?: {
    collectDeposit?: number;
    orderMaterials?: number;
    scheduleDelivery?: number;
    call811?: number;
  };
  jobTaskLabels?: Record<string, string>;
  jobTaskHidden?: Record<string, boolean>;
  jobCustomTasks?: Array<{ id: string; label: string; done?: boolean; createdAt?: number }>;
};

type StatusPage = NonNullable<DraftEntry["status"]> | "all";
const STATUS_PAGES: StatusPage[] = ["all", "estimate", "pending", "sold", "complete", "void"];
// Matches the list card's horizontal padding (p-4) on both sides, so the next
// page starts exactly at the card edge.
// Each page also has 8px of room on both sides, so cards end up 32px apart.
const PAGE_GAP_PX = 16;
// Pages next to the current one only draw this many customers, and hold space
// for the rest so they're the right length from the start.
const NEIGHBOR_STACKS = 20;
const STACK_PX = 70;

const QUOTES_DRAFTS_CACHE_KEY = "vf_quotes_drafts_cache_v1";
const QUOTES_DELETED_TOMBSTONES_KEY = "vf_quotes_deleted_tombstones_v1";
const QUOTES_STATUS_CACHE_KEY = "vf_quotes_status_cache_v1";
const QUOTES_REMOTE_IDS_CACHE_KEY = "vf_quotes_remote_ids_cache_v1";

function readQuotesStatusCache(): Record<string, { status: DraftEntry["status"]; ts: number }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QUOTES_STATUS_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, { status: DraftEntry["status"]; ts: number }>;
  } catch {
    return {};
  }
}

function writeQuotesStatusCache(next: Record<string, { status: DraftEntry["status"]; ts: number }>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTES_STATUS_CACHE_KEY, JSON.stringify(next || {}));
  } catch {
  }
}

function readQuotesRemoteIdsCache(): { ids: string[]; updatedAt: number } {
  if (typeof window === "undefined") return { ids: [], updatedAt: 0 };
  try {
    const raw = window.localStorage.getItem(QUOTES_REMOTE_IDS_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const ids = Array.isArray(parsed?.ids) ? (parsed.ids as any[]).map((x) => String(x || "").trim()).filter(Boolean) : [];
    const updatedAt = Number(parsed?.updatedAt) || 0;
    return { ids, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 };
  } catch {
    return { ids: [], updatedAt: 0 };
  }
}

function writeQuotesRemoteIdsCache(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const cleaned = (Array.isArray(ids) ? ids : []).map((x) => String(x || "").trim()).filter(Boolean);
    window.localStorage.setItem(QUOTES_REMOTE_IDS_CACHE_KEY, JSON.stringify({ updatedAt: Date.now(), ids: cleaned }));
  } catch {
  }
}

function readDeletedQuoteTombstones(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QUOTES_DELETED_TOMBSTONES_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

function writeDeletedQuoteTombstones(next: Record<string, number>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTES_DELETED_TOMBSTONES_KEY, JSON.stringify(next || {}));
  } catch {
  }
}

function normalizePreInstallPhotos(input: unknown) {
  if (!Array.isArray(input)) return [] as Array<{ src: string; note: string; createdAt: number }>;

  const out: Array<{ src: string; note: string; createdAt: number }> = [];
  for (const v of input) {
    if (typeof v === "string") {
      const src = String(v || "");
      if (!src) continue;
      out.push({ src: v, note: "", createdAt: Date.now() });
      continue;
    }
    if (v && typeof v === "object") {
      const src = typeof (v as any).src === "string" ? (v as any).src : "";
      if (!src) continue;
      out.push({
        src,
        note: typeof (v as any).note === "string" ? (v as any).note : "",
        createdAt: Number((v as any).createdAt) || Date.now()
      });
    }
  }
  return out;
}

function stripDataUrlsFromPreInstall(input: unknown) {
  if (!Array.isArray(input)) return [] as Array<{ src: string; note: string; createdAt: number }>;
  const out: Array<{ src: string; note: string; createdAt: number }> = [];
  for (const v of input as any[]) {
    if (typeof v === "string") {
      const src = String(v || "");
      if (!src) continue;
      if (src.startsWith("data:")) continue;
      out.push({ src, note: "", createdAt: Date.now() });
      continue;
    }
    if (v && typeof v === "object") {
      const src = typeof (v as any).src === "string" ? String((v as any).src || "") : "";
      if (!src) continue;
      if (src.startsWith("data:")) continue;
      out.push({
        src,
        note: typeof (v as any).note === "string" ? (v as any).note : "",
        createdAt: Number((v as any).createdAt) || Date.now()
      });
    }
  }
  return out;
}

function toQuotesDraftLite(d: DraftEntry): DraftEntry {
  return {
    ...(d as any),
    id: String((d as any)?.id || ""),
    projectPhotoDataUrl: null,
    projectPhotoInk: undefined,
    // Counted before trimming, so the card still shows how many there are.
    preInstallCount: normalizePreInstallPhotos((d as any)?.preInstallPhotos).length || (d as any)?.preInstallCount,
    preInstallPhotos: stripDataUrlsFromPreInstall((d as any)?.preInstallPhotos),
    // The contract payload is large and unused by the list view; the detail
    // page re-reads it from the draft store / remote.
    contract: null
  } as DraftEntry;
}

function readQuotesDraftsCache(): DraftEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUOTES_DRAFTS_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const list = Array.isArray(parsed?.drafts) ? (parsed.drafts as DraftEntry[]) : [];
    return (Array.isArray(list) ? list : []).filter((d) => d && typeof (d as any).id === "string");
  } catch {
    return [];
  }
}

function writeQuotesDraftsCache(list: DraftEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      QUOTES_DRAFTS_CACHE_KEY,
      JSON.stringify({ updatedAt: Date.now(), drafts: (Array.isArray(list) ? list : []).map((d) => toQuotesDraftLite(d)) })
    );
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

// On 2026-12-24 a bulk clear of past appointments stamped old estimates as
// updated at this moment. The remote dates were reset to each estimate's created
// date; do the same for copies on this device so they don't outrank the remote.
const BULK_CLEAR_START_MS = Date.parse("2026-12-24T19:00:21Z");
const BULK_CLEAR_END_MS = Date.parse("2026-12-24T19:00:24Z");

function withoutBulkClearDates(store: Record<string, DraftEntry>) {
  return Object.fromEntries(
    Object.entries(store).map(([id, d]) => {
      const ts = Number(d?.updatedAt);
      const affected =
        d?.status === "estimate" && !d.scheduledAt && d.createdAt > 0 && ts >= BULK_CLEAR_START_MS && ts <= BULK_CLEAR_END_MS;
      return [id, affected ? { ...d, updatedAt: d.createdAt } : d];
    })
  );
}

 function writeDraftStore(store: Record<string, DraftEntry>) {
   if (typeof window === "undefined") return;
   try {
     window.localStorage.setItem("vf_estimate_drafts_v1", JSON.stringify(store));
   } catch {
   }
 }

export default function QuotesPage() {
  const [drafts, setDrafts] = useState<DraftEntry[]>(() => getQuotesDraftsSession<DraftEntry[]>() ?? []);
  const draftsRef = useRef<DraftEntry[]>(getQuotesDraftsSession<DraftEntry[]>() ?? []);
  const [tapReady, setTapReady] = useState(false);
  const [placeOnOpen] = useState(readQuotesPlace);
  const [statusFilter, setStatusFilter] = useState<StatusPage>(
    () => STATUS_PAGES.find((page) => page === placeOnOpen.tab) ?? "all"
  );
  const [searchQuery, setSearchQuery] = useState(() => placeOnOpen.search ?? "");
  const [quotesLoading, setQuotesLoading] = useState(false);
  const loadNowRef = useRef<(() => Promise<void>) | null>(null);
  const [activeRange, setActiveRange] = useState<QuotesRangeKey>(DEFAULT_QUOTES_RANGE);
  const activeRangeRef = useRef<QuotesRangeKey>(DEFAULT_QUOTES_RANGE);
  const savedRangeRef = useRef<QuotesRangeKey>(DEFAULT_QUOTES_RANGE);
  const [searchAllDates, setSearchAllDates] = useState(() => Boolean(placeOnOpen.search && placeOnOpen.searchAllDates));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openStatusId, setOpenStatusId] = useState<string | null>(null);
  const suppressNavUntilRef = useRef(0);
  const [scheduleForId, setScheduleForId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>("");
  const [scheduleTime, setScheduleTime] = useState<string>("");
  const [scheduleAssignee, setScheduleAssignee] = useState<DraftEntry["estimateAssignee"] | "">("");
  const [portalReady, setPortalReady] = useState(false);
  const [expandedCustomerStacks, setExpandedCustomerStacks] = useState<Record<string, boolean>>(() => placeOnOpen.expanded ?? {});

  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf1 = 0;
    let raf2 = 0;
    let t: any = null;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        t = window.setTimeout(() => setTapReady(true), 140);
      });
    });
    return () => {
      try {
        if (raf1) window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
        if (t) window.clearTimeout(t);
      } catch {
      }
    };
  }, []);

  const diagEnabled = useMemo(() => {
    if (typeof window === "undefined") return false;
    try {
      return new URLSearchParams(window.location.search).has("diag");
    } catch {
      return false;
    }
  }, []);

  const [remoteDiag, setRemoteDiag] = useState<
    | {
        at: number;
        supabaseConfigured: boolean;
        workspaceId: string;
        canonicalQuotes?: { ok: boolean; reason?: string; count: number; error?: string };
        quotesEntries?: { ok: boolean; reason?: string; count: number; error?: string };
        draftsIndex?: { ok: boolean; reason?: string; count: number; gapFilled?: number; error?: string };
        draftsFallback?: { ok: boolean; reason?: string; count: number; error?: string };
        jobTasks?: { ok: boolean; reason?: string; count: number; error?: string };
      }
    | null
  >(null);

  const loadInFlightRef = useRef(false);
  const loadQueuedRef = useRef(false);

  const hasSeededFromCacheRef = useRef(false);

  const orderRef = useRef<Record<string, number>>({});
  const orderMaxRef = useRef(0);

  const applyStableOrder = (list: DraftEntry[]) => {
    const arr = Array.isArray(list) ? list : [];

    if (typeof window !== "undefined" && Object.keys(orderRef.current || {}).length === 0) {
      try {
        const raw = window.sessionStorage.getItem("vf_quotes_order_v1");
        const ids = raw ? (JSON.parse(raw) as any) : null;
        if (Array.isArray(ids)) {
          const nextMap: Record<string, number> = {};
          let max = 0;
          for (const idRaw of ids) {
            const id = String(idRaw || "").trim();
            if (!id) continue;
            nextMap[id] = max;
            max++;
          }
          orderRef.current = nextMap;
          orderMaxRef.current = max;
        }
      } catch {
        // ignore
      }
    }

    const map = orderRef.current || {};
    let max = orderMaxRef.current || 0;
    let changed = false;

    for (const d of arr) {
      const id = String((d as any)?.id || "");
      if (!id) continue;
      if (map[id] == null) {
        map[id] = max;
        max++;
        changed = true;
      }
    }

    orderRef.current = map;
    orderMaxRef.current = max;

    if (changed && typeof window !== "undefined") {
      try {
        const ids = Object.entries(map)
          .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))
          .map(([id]) => id);
        window.sessionStorage.setItem("vf_quotes_order_v1", JSON.stringify(ids));
      } catch {
        // ignore
      }
    }

    return [...arr].sort((a, b) => {
      const ai = map[String((a as any)?.id || "")] ?? Number.MAX_SAFE_INTEGER;
      const bi = map[String((b as any)?.id || "")] ?? Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
  };

  const setDraftsStable = (list: DraftEntry[]) => {
    const next = applyStableOrder(list);
    draftsRef.current = next;
    setDrafts(next);
    try {
      if (Array.isArray(next) && next.length) setQuotesDraftsSession(next);
    } catch {
    }
  };

  useEffect(() => {
    try {
      if (Array.isArray(drafts) && drafts.length) setQuotesDraftsSession(drafts);
    } catch {
    }
  }, [drafts]);

  function setDraftScheduledAt(id: string, scheduledAt: string | null, estimateAssignee?: DraftEntry["estimateAssignee"] | null) {
    try {
      const sid = String(id);
      void (async () => {
        const store = readDraftStore();
        const existingFromStore: any = store[sid];
        const existingFromList: any = drafts.find((d) => String((d as any)?.id || "") === sid);
        const existing: any = existingFromStore ?? existingFromList;
        if (!existing) return;

        const now = Date.now();

        const nextScheduledAt = scheduledAt && String(scheduledAt).trim() !== "" ? scheduledAt : null;

        const nextEstimateAssignee =
          nextScheduledAt
            ? estimateAssignee !== undefined
              ? estimateAssignee
              : (existing as any)?.estimateAssignee
            : null;

        const nextStatus =
          nextScheduledAt && String(nextScheduledAt).trim() !== ""
            ? "estimate"
            : (existing as any)?.status;

        const nextDraft = {
          ...(existingFromList ? { ...(existingFromList as any) } : {}),
          ...(existingFromStore ? { ...(existingFromStore as any) } : {}),
          scheduledAt: nextScheduledAt,
          estimateAssignee: nextEstimateAssignee,
          updatedAt: now,
          calendarHidden: false,
          ...(nextStatus ? { status: nextStatus } : {})
        };

        try {
          store[sid] = nextDraft as any;
          writeDraftStore(store as any);
        } catch {
        }
        setDrafts((prev) => {
          const updated = (Array.isArray(prev) ? prev : []).map((d) =>
            String((d as any)?.id || "") === sid
              ? {
                  ...d,
                  scheduledAt: nextScheduledAt,
                  estimateAssignee: nextEstimateAssignee,
                  updatedAt: now,
                  calendarHidden: false,
                  ...(nextStatus ? { status: nextStatus as any } : {})
                }
              : d
          ) as any;
          try {
            writeQuotesDraftsCache(updated as any);
          } catch {
          }
          return applyStableOrder(updated as any) as any;
        });
        notifyDraftsChanged();

        try {
          await upsertDraft({ id: sid, data: nextDraft });
        } catch {
        }

        try {
          await upsertCanonicalQuote({ id: sid, data: nextDraft });
        } catch {
        }
      })();
    } catch {
      // ignore
    }
  }

  function setDraftEstimateAssignee(id: string, assignee: DraftEntry["estimateAssignee"] | null) {
    try {
      const sid = String(id);
      void (async () => {
        const store = readDraftStore();
        const existingFromStore: any = store[sid];
        const existingFromList: any = drafts.find((d) => String((d as any)?.id || "") === sid);
        const existing: any = existingFromStore ?? existingFromList;
        if (!existing) return;

        const now = Date.now();

        const nextDraft = {
          ...(existingFromList ? { ...(existingFromList as any) } : {}),
          ...(existingFromStore ? { ...(existingFromStore as any) } : {}),
          estimateAssignee: assignee ?? null,
          updatedAt: now
        };

        try {
          store[sid] = nextDraft as any;
          writeDraftStore(store as any);
        } catch {
        }
        setDrafts((prev) => {
          const updated = (Array.isArray(prev) ? prev : []).map((d) =>
            String((d as any)?.id || "") === sid
              ? {
                  ...d,
                  estimateAssignee: assignee ?? null,
                  updatedAt: now
                }
              : d
          ) as any;
          try {
            writeQuotesDraftsCache(updated as any);
          } catch {
          }
          return applyStableOrder(updated as any) as any;
        });
        notifyDraftsChanged();

        try {
          await upsertDraft({ id: sid, data: nextDraft });
        } catch {
        }

        try {
          await upsertCanonicalQuote({ id: sid, data: nextDraft });
        } catch {
        }
      })();
    } catch {
      // ignore
    }
  }

  function toDateTimeLocalValue(iso: string) {
    try {
      const dt = new Date(iso);
      if (!Number.isFinite(dt.getTime())) return "";
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    } catch {
      return "";
    }
  }

  function toDateLocalValue(iso: string) {
    try {
      const dt = new Date(iso);
      if (!Number.isFinite(dt.getTime())) return "";
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    } catch {
      return "";
    }
  }

  function toTimeLocalValue(iso: string) {
    try {
      const dt = new Date(iso);
      if (!Number.isFinite(dt.getTime())) return "";
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    } catch {
      return "";
    }
  }

  function defaultScheduleLocalValue() {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    // Default to today at 5:30 PM local time.
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T17:30`;
  }

  function defaultScheduleDateValue() {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function defaultScheduleTimeValue() {
    return "17:30";
  }

  function scheduledAtToPrefill(iso: string) {
    try {
      const raw = String(iso || "").trim();
      if (!raw) return null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return { date: raw, time: defaultScheduleTimeValue() };
      }
      const date = toDateLocalValue(raw);
      const time = toTimeLocalValue(raw);
      if (!date) return null;
      return { date, time: time || defaultScheduleTimeValue() };
    } catch {
      return null;
    }
  }

  function computeSpanDays(laborDays: unknown) {
    const n = Number(laborDays);
    if (!Number.isFinite(n) || n <= 0) return 0;
    const roundedHalf = Math.ceil(n * 2) / 2;
    return Math.max(1, Math.ceil(roundedHalf));
  }

  function computeRoundedHalfDays(laborDays: unknown) {
    const n = Number(laborDays);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.ceil(n * 2) / 2;
  }

  function addDaysIso(iso: string, days: number) {
    const d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function normalizePhone(raw: string) {
    const s = String(raw || "").trim();
    const hasPlus = s.startsWith("+");
    const digits = s.replace(/[^0-9]/g, "");
    if (digits.length < 7) return "";
    return hasPlus ? `+${digits}` : digits;
  }

  function isWeekend(d: Date) {
    const day = d.getDay();
    return day === 0 || day === 6;
  }

  function workdayIsoSequence(startIso: string, count: number) {
    const out: string[] = [];
    let cur = new Date(startIso + "T12:00:00");
    while (out.length < count) {
      if (!isWeekend(cur)) out.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }

  const tasksNeedAttention = useMemo(() => {
    const now = Date.now();
    const hours36 = 36 * 60 * 60 * 1000;
    const days7 = 7 * 24 * 60 * 60 * 1000;

    return drafts
      .filter((d) => (d.status ?? "estimate") === "sold")
      .filter((d) => !d.calendarHidden)
      .some((d) => {
        const iso = String((d as any).scheduledAt || "");
        if (!iso) return false;
        const ms = new Date(iso).getTime();
        if (!Number.isFinite(ms)) return false;

        const dt = ms - now;
        if (dt < 0) return false;

        const tasks = (d as any).jobTasks || {};
        const snooze = (d as any).jobTaskSnooze || {};
        const snoozed = (k: "call811" | "orderMaterials" | "scheduleDelivery") => {
          const until = Number((snooze as any)[k]) || 0;
          return until > 0 && now < until;
        };

        if (dt <= hours36 && !tasks.call811 && !snoozed("call811")) return true;
        if (dt <= days7 && !tasks.orderMaterials && !snoozed("orderMaterials")) return true;
        if (dt <= days7 && !tasks.scheduleDelivery && !snoozed("scheduleDelivery")) return true;
        return false;
      });
  }, [drafts]);

  function notifyDraftsChanged() {
    try {
      window.dispatchEvent(new Event("vf-drafts-changed"));
    } catch {
      // ignore
    }
  }

  const applyRange = (next: QuotesRangeKey) => {
    const widened = isWiderQuotesRange(next, activeRangeRef.current);
    activeRangeRef.current = next;
    setActiveRange(next);
    if (widened) void loadNowRef.current?.();
  };

  const chooseRange = (next: QuotesRangeKey) => {
    savedRangeRef.current = next;
    writeQuotesRange(next);
    setSearchAllDates(false);
    applyRange(next);
  };

  const changeSearch = (next: string) => {
    setSearchQuery(next);
    if (searchAllDates && !next.trim()) {
      setSearchAllDates(false);
      applyRange(savedRangeRef.current);
    }
  };

  // Must stay above the load effect so the first fetch uses the saved range.
  useEffect(() => {
    const saved = readQuotesRange();
    const active = searchAllDates ? "all" : saved;
    savedRangeRef.current = saved;
    activeRangeRef.current = active;
    setActiveRange(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on open
  }, []);

  useEffect(() => {
    saveQuotesPlace({ tab: statusFilter, expanded: expandedCustomerStacks, search: searchQuery, searchAllDates });
  }, [statusFilter, expandedCustomerStacks, searchQuery, searchAllDates]);

  const rememberQuote = (id: string) => {
    const card = document.querySelector(`[data-side="0"] [data-quote-id="${CSS.escape(id)}"]`);
    saveQuotesPlace({
      scrollTop: pageScroller()?.scrollTop ?? 0,
      anchor: card ? { id, top: card.getBoundingClientRect().top } : null
    });
  };

  // Put the page back where it was. The list fills in over a few moments, so
  // keep lining it up until it settles or the user takes over.
  useEffect(() => {
    const { anchor, scrollTop = 0 } = placeOnOpen;
    let raf = 0;
    let saveTimer = 0;
    const deadline = Date.now() + 3000;

    const stop = () => {
      window.cancelAnimationFrame(raf);
      raf = 0;
    };
    const align = () => {
      const scroller = pageScroller();
      const card = anchor ? document.querySelector(`[data-side="0"] [data-quote-id="${CSS.escape(anchor.id)}"]`) : null;
      if (scroller && card && anchor) {
        const off = card.getBoundingClientRect().top - anchor.top;
        if (Math.abs(off) > 1) scroller.scrollTop += off;
      } else if (scroller && Math.abs(scroller.scrollTop - scrollTop) > 1) {
        scroller.scrollTop = scrollTop;
      }
      raf = Date.now() < deadline ? window.requestAnimationFrame(align) : 0;
    };
    if (anchor || scrollTop > 0) raf = window.requestAnimationFrame(align);

    const onScroll = () => {
      if (raf) return;
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => saveQuotesPlace({ scrollTop: pageScroller()?.scrollTop ?? 0, anchor: null }), 150);
    };
    const takeOver = ["touchstart", "pointerdown", "wheel", "keydown"] as const;
    takeOver.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: true }));
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      stop();
      window.clearTimeout(saveTimer);
      takeOver.forEach((type) => window.removeEventListener(type, stop, { capture: true }));
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [placeOnOpen]);

  useEffect(() => {
    let cancelled = false;
    const getTs = (d: any) => Number(d?.updatedAt ?? d?.createdAt) || 0;
    const remoteLimit = 4000;
    const withTimeout = async <T,>(p: Promise<T>, ms: number) => {
      let t: any;
      try {
        return await Promise.race([
          p,
          new Promise<T>((_, reject) => {
            t = window.setTimeout(() => reject(new Error("timeout")), ms);
          })
        ]);
      } finally {
        if (t) window.clearTimeout(t);
      }
    };

    const load = async () => {
      if (loadInFlightRef.current) {
        loadQueuedRef.current = true;
        return;
      }
      loadInFlightRef.current = true;
      setQuotesLoading(true);
      const range = activeRangeRef.current;
      const sinceMs = rangeCutoffMs(range);
      const rangeChanged = () => {
        if (activeRangeRef.current === range) return false;
        loadQueuedRef.current = true;
        return true;
      };

      try {
      try {
        const session = getQuotesDraftsSession<DraftEntry[]>();
        if (!hasSeededFromCacheRef.current && Array.isArray(session) && session.length) {
          setDraftsStable(session);
          hasSeededFromCacheRef.current = true;
        }
      } catch {
      }

      const tombstones = readDeletedQuoteTombstones();
      const statusCache = readQuotesStatusCache();

      const filterGhosts = (list: DraftEntry[]) => {
        const arr = Array.isArray(list) ? list : [];
        return arr;
      };

      const applyStatusCache = (list: DraftEntry[]) => {
        const arr = Array.isArray(list) ? list : [];
        return arr.map((d) => {
          const id = String((d as any)?.id || "");
          if (!id) return d;
          const cached = statusCache[id];
          if (!cached || !cached.status || cached.status === d.status) return d;
          const ts = getTs(d);
          if (Number(cached.ts) > ts)
            return {
              ...(d as any),
              status: cached.status,
              calendarHidden: cached.status === "sold" ? false : (d as any).calendarHidden,
              updatedAt: Math.max(ts, Number(cached.ts) || 0)
            } as any;
          return d;
        });
      };
      try {
        const cached = readQuotesDraftsCache();
        if (!cancelled && !hasSeededFromCacheRef.current && Array.isArray(cached) && cached.length) {
          setDraftsStable(filterGhosts(applyStatusCache(cached.filter((d) => !tombstones[String((d as any)?.id || "")]))));
          hasSeededFromCacheRef.current = true;
        }
      } catch {
      }

      // Parse the local draft store once per load and share it across the
      // early-seed path, the merge, and the latest-store patch below.
      const localStore = withoutBulkClearDates(readDraftStore());

      window.setTimeout(() => {
        if (cancelled) return;
        if (hasSeededFromCacheRef.current) return;
        try {
          const localList = Object.values(localStore)
            .map((d) => toQuotesDraftLite({ ...(d as any) } as any))
            .filter((d) => !tombstones[String((d as any)?.id || "")]);
          if (!cancelled) setDraftsStable(filterGhosts(applyStatusCache(localList)));
          hasSeededFromCacheRef.current = true;
          try {
            writeQuotesDraftsCache(localList);
          } catch {
          }
        } catch {
        }
      }, 0);

      const localList = Object.values(localStore)
        .map((d) => ({ ...d }))
        .filter((d) => !tombstones[String((d as any)?.id || "")]);

      let remoteListRaw: DraftEntry[] = [];
      const remoteTs = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
      const mergeRemote = (a: DraftEntry[], b: DraftEntry[]) => {
        const out = [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])];
        const byId = new Map<string, DraftEntry>();
        for (const d of out) {
          const id = String((d as any)?.id || "");
          if (!id) continue;
          const prev = byId.get(id);
          if (!prev) {
            byId.set(id, d);
            continue;
          }
          if (remoteTs(d) > remoteTs(prev)) byId.set(id, d);
        }
        return Array.from(byId.values());
      };

      let snapshotList: DraftEntry[] = [];
      let draftsList: DraftEntry[] = [];

      // Kick off the scheduled-jobs lookup early with locally known ids so it
      // runs in parallel with the remote quote fetches.
      const localQuoteIds = (Array.isArray(localList) ? localList : [])
        .map((d) => String((d as any)?.id || "").trim())
        .filter(Boolean);
      const localQuoteIdSet = new Set(localQuoteIds);
      const jobsByQuoteEarlyPromise: Promise<any> = (async () => {
        try {
          return await withTimeout(fetchCanonicalJobsByQuoteIds({ quoteIds: localQuoteIds }) as any, 2500);
        } catch {
          return null;
        }
      })();

      // Fetch the light remote sources in parallel; merge dedupes by id + newest ts.
      // The drafts table holds full payloads (contract/items/photos) so it is
      // only fetched as a fallback when the canonical summary fetch fails.
      const [canonRes, snapRes, draftIdxRes, entryIdxRes] = await Promise.allSettled([
        withTimeout(fetchCanonicalQuoteSummaries({ limit: remoteLimit, sinceMs }) as any, 20000),
        withTimeout(fetchQuotesEntries({ limit: remoteLimit, sinceMs }) as any, 20000),
        withTimeout(fetchDraftIndex({ limit: remoteLimit + 1000 }) as any, 15000),
        sinceMs == null ? Promise.resolve(null) : withTimeout(fetchQuotesEntryIds() as any, 15000)
      ]);
      if (rangeChanged()) return;

      const canon = canonRes.status === "fulfilled" ? (canonRes.value as any) : null;
      const snap = snapRes.status === "fulfilled" ? (snapRes.value as any) : null;
      const draftIdx = draftIdxRes.status === "fulfilled" ? (draftIdxRes.value as any) : null;
      const draftIndexIds: string[] = draftIdx?.ok && Array.isArray(draftIdx?.ids) ? (draftIdx.ids as string[]) : [];

      const entryIdx = entryIdxRes.status === "fulfilled" ? (entryIdxRes.value as any) : null;
      const entryIds: Set<string> | null = entryIdx?.ok ? new Set<string>(entryIdx.ids as string[]) : null;

      const canonicalOk = Boolean(canon?.ok && Array.isArray(canon?.quotes) && (canon.quotes.length > 0 || sinceMs != null));
      if (canonicalOk) {
        snapshotList = (canon.quotes as DraftEntry[]) || [];
      }
      const entriesList: DraftEntry[] = snap?.ok && Array.isArray(snap?.drafts) ? ((snap.drafts as DraftEntry[]) || []) : [];

      let remote: any = null;
      let draftsFetchError: any = null;
      if (!canonicalOk) {
        try {
          remote = await withTimeout(fetchDrafts({ limit: remoteLimit }) as any, 12000);
        } catch (e: any) {
          draftsFetchError = e;
        }
      }
      draftsList = remote?.ok ? ((((remote as any).drafts as DraftEntry[]) || [])) : [];

      if (diagEnabled) {
        const errOf = (res: PromiseSettledResult<any>, val: any) =>
          val?.error
            ? String((val.error as any)?.message || val.error || "")
            : res.status === "rejected"
              ? String((res as any).reason?.message || (res as any).reason || "")
              : undefined;
        setRemoteDiag((prev) => ({
          ...(prev || { at: Date.now(), supabaseConfigured, workspaceId: resolveWorkspaceId() }),
          at: Date.now(),
          supabaseConfigured,
          workspaceId: resolveWorkspaceId(),
          canonicalQuotes: {
            ok: canonicalOk,
            reason: canonicalOk ? "" : String(canon?.reason || (canonRes.status === "rejected" ? "error" : "")),
            count: snapshotList.length,
            error: errOf(canonRes, canon)
          },
          quotesEntries: {
            ok: Boolean(snap?.ok && Array.isArray(snap?.drafts)),
            reason: String(snap?.reason || (snapRes.status === "rejected" ? "error" : "")),
            count: entriesList.length,
            error: errOf(snapRes, snap)
          },
          draftsIndex: {
            ok: Boolean(draftIdx?.ok),
            reason: String(draftIdx?.reason || (draftIdxRes.status === "rejected" ? "error" : "")),
            count: draftIndexIds.length,
            error: errOf(draftIdxRes, draftIdx)
          },
          draftsFallback: {
            ok: canonicalOk ? true : Boolean(remote?.ok),
            reason: canonicalOk ? "skipped" : String(remote?.reason || (draftsFetchError ? "error" : "")),
            count: draftsList.length,
            error: remote?.error
              ? String((remote.error as any)?.message || remote.error || "")
              : draftsFetchError
                ? String(draftsFetchError?.message || draftsFetchError || "")
                : undefined
          }
        }));
      }

      const createdAtById = new Map(entriesList.filter((d) => d.createdAt).map((d) => [d.id, d.createdAt]));
      remoteListRaw = mergeRemote(mergeRemote(snapshotList, entriesList), draftsList).map((d) => ({
        ...d,
        createdAt: createdAtById.get(d.id) ?? d.createdAt
      }));

      // Gap-fill: vf_quotes / quotes_entries are trigger-fed snapshots and can
      // miss drafts written before the sync existed. The drafts table is the
      // source of truth, so fetch its (light) id index unconditionally and pull
      // full payloads only for ids missing from the snapshot sources. With a
      // date range, ids outside it are known through entryIds, not missing.
      try {
        if (draftIndexIds.length && (sinceMs == null || entryIds)) {
          const known = new Set(remoteListRaw.map((d) => String((d as any)?.id || "")));
          const missingIds = draftIndexIds.filter((id) => id && !known.has(id) && !entryIds?.has(id));
          if (missingIds.length) {
            const extra = (await withTimeout(fetchDraftsByIds({ ids: missingIds }) as any, 20000).catch(() => null)) as any;
            if (extra?.ok && Array.isArray(extra?.drafts) && extra.drafts.length) {
              remoteListRaw = mergeRemote(remoteListRaw, extra.drafts as DraftEntry[]);
            }
            if (diagEnabled) {
              setRemoteDiag((prev) =>
                prev
                  ? {
                      ...prev,
                      draftsIndex: {
                        ...(prev.draftsIndex || { ok: Boolean(draftIdx?.ok), count: draftIndexIds.length }),
                        gapFilled: Array.isArray(extra?.drafts) ? extra.drafts.length : 0
                      }
                    }
                  : prev
              );
            }
          }
        }
      } catch {
      }

      const closedJobs = findClosedJobs([...snapshotList, ...entriesList]);
      saveClosedJobs(closedJobs);

      const remoteList = applyClosedJobs(remoteListRaw, closedJobs).filter((d) => !tombstones[String((d as any)?.id || "")]);

      const remoteIds = new Set(remoteList.map((d) => String((d as any)?.id || "")));
      const byId = new Map<string, DraftEntry>();
      for (const d of applyClosedJobs(localList, closedJobs)) {
        const id = String((d as any)?.id || "");
        if (!id) continue;
        // The remote copy is outside the range, so an older local copy (e.g.
        // still marked sold) is stale and must not stand in for it.
        if (sinceMs != null && canonicalOk && entryIds?.has(id) && !remoteIds.has(id) && getTs(d) < sinceMs) continue;
        byId.set(id, d as any);
      }
      for (const d of Array.isArray(remoteList) ? remoteList : []) {
        const id = String((d as any)?.id || "");
        if (!id) continue;
        const prev = byId.get(id);
        if (!prev) {
          byId.set(id, d as any);
          continue;
        }

        if (getTs(d) > getTs(prev)) {
          const mergedNext: DraftEntry = { ...(prev as any), ...(d as any) } as any;
          // The newer copy's count, not this device's older list.
          if ((d as any).preInstallCount != null && (d as any).preInstallPhotos == null) (mergedNext as any).preInstallPhotos = undefined;
          if ((d as any).items == null && (prev as any).items != null) (mergedNext as any).items = (prev as any).items;
          if ((d as any).takeoffMaterials == null && (prev as any).takeoffMaterials != null)
            (mergedNext as any).takeoffMaterials = (prev as any).takeoffMaterials;
          if ((d as any).takeoffManualItems == null && (prev as any).takeoffManualItems != null)
            (mergedNext as any).takeoffManualItems = (prev as any).takeoffManualItems;
          if ((d as any).totals == null && (prev as any).totals != null) (mergedNext as any).totals = (prev as any).totals;
          if ((d as any).jobTasks == null && (prev as any).jobTasks != null) (mergedNext as any).jobTasks = (prev as any).jobTasks;
          if ((d as any).jobTaskSnooze == null && (prev as any).jobTaskSnooze != null) (mergedNext as any).jobTaskSnooze = (prev as any).jobTaskSnooze;
          if ((d as any).jobTaskLabels == null && (prev as any).jobTaskLabels != null) (mergedNext as any).jobTaskLabels = (prev as any).jobTaskLabels;
          if ((d as any).jobTaskHidden == null && (prev as any).jobTaskHidden != null) (mergedNext as any).jobTaskHidden = (prev as any).jobTaskHidden;
          if ((d as any).jobCustomTasks == null && (prev as any).jobCustomTasks != null) (mergedNext as any).jobCustomTasks = (prev as any).jobCustomTasks;
          byId.set(id, mergedNext);
        }
      }

      const merged = Array.from(byId.values()).sort((a, b) => getTs(b) - getTs(a));
      const mergedLite = (Array.isArray(merged) ? merged : [])
        .filter((d) => !tombstones[String((d as any)?.id || "")])
        .map((d) => toQuotesDraftLite({ ...(d as any) } as any));
      const mergedLitePatched = applyClosedJobs(applyStatusCache(mergedLite), closedJobs);

      let scheduledPatched = mergedLitePatched;
      try {
        const ids = mergedLitePatched.map((d: any) => String((d as any)?.id || "").trim()).filter(Boolean);
        // The early jobs fetch covered locally known ids; fetch any remote-only
        // ids that were not in the local store.
        const missingIds = ids.filter((id) => !localQuoteIdSet.has(id));
        const [earlyJobsRes, extraJobsRes] = await Promise.all([
          jobsByQuoteEarlyPromise,
          missingIds.length
            ? withTimeout(fetchCanonicalJobsByQuoteIds({ quoteIds: missingIds }) as any, 2500).catch(() => null)
            : Promise.resolve(null)
        ]);
        const byIdJob = new Map<string, any>();
        for (const jobsRes of [earlyJobsRes, extraJobsRes]) {
          if (!(jobsRes as any)?.ok || !Array.isArray((jobsRes as any)?.jobs)) continue;
          for (const j of (jobsRes as any).jobs as any[]) {
            const qid = String((j as any)?.quote_id || "").trim();
            const sd = String((j as any)?.start_date || "").slice(0, 10);
            if (!qid || !sd) continue;
            byIdJob.set(qid, j);
          }
        }
        if (byIdJob.size > 0) {
            scheduledPatched = mergedLitePatched.map((d: any) => {
              const j = byIdJob.get(String((d as any)?.id || ""));
              if (!j) return d;
              const sd = String((j as any)?.start_date || "").slice(0, 10);
              return {
                ...(d as any),
                startDate: sd,
                installDate: sd,
                calendarHidden: false
              };
            }) as any;
        }
      } catch {
      }

      try {
        const latestStore = localStore;
        scheduledPatched = (Array.isArray(scheduledPatched) ? scheduledPatched : []).map((d: any) => {
          const id = String((d as any)?.id || "");
          if (!id) return d;
          const latest: any = (latestStore as any)[id];
          if (!latest) return d;
          const latestTs = getTs(latest);
          const curTs = getTs(d);
          const now = Date.now();
          const isRecentLocal = latestTs > 0 && now - latestTs < 5 * 60 * 1000;
          if (!(latestTs > curTs || isRecentLocal)) return d;
          const latestScheduledAt = (() => {
            const s = String((latest as any).scheduledAt || "").trim();
            if (!s || s === "null" || s === "undefined") return "";
            return s;
          })();
          const latestAssignee = (latest as any).estimateAssignee;
          return {
            ...(d as any),
            scheduledAt: latestScheduledAt,
            ...(latestAssignee !== undefined ? { estimateAssignee: latestAssignee } : {}),
            updatedAt: Math.max(Number((d as any).updatedAt) || 0, latestTs)
          };
        }) as any;
      } catch {
      }

      if (rangeChanged()) return;

      // Show estimates whose scheduled day has passed as unscheduled. Never save
      // this: any draft write restamps updated_at, which made months-old
      // estimates count as recently updated.
      scheduledPatched = scheduledPatched.map((d) =>
        isPastEstimateAppointment(d) ? ({ ...d, scheduledAt: null, estimateAssignee: null } as any) : d
      );

      // Never blank a populated list on a suspiciously empty merge — keep
      // the current data visible instead of flashing empty mid-interaction.
      if (!cancelled && (scheduledPatched.length || !(draftsRef.current || []).length)) {
        setDraftsStable(scheduledPatched);
      }
      try {
        writeQuotesDraftsCache(scheduledPatched);
      } catch {
      }

      try {
        writeQuotesRemoteIdsCache(scheduledPatched.map((d: any) => String(d?.id || "")).filter(Boolean));
      } catch {
      }

      try {
        const nextStatusCache = { ...(statusCache as any) } as Record<string, { status: DraftEntry["status"]; ts: number }>;
        for (const d of scheduledPatched as any[]) {
          const id = String((d as any)?.id || "");
          if (!id) continue;
          const s = (d as any)?.status as any;
          if (!s) continue;
          const ts = getTs(d);
          const prev = nextStatusCache[id];
          if (!prev || closedJobs.has(id) || ts >= Number(prev.ts || 0)) nextStatusCache[id] = { status: s, ts };
        }
        writeQuotesStatusCache(nextStatusCache);
      } catch {
      }

      try {
        const now = Date.now();
        const days7 = 7 * 24 * 60 * 60 * 1000;
        const idsNeedingTasks = (Array.isArray(scheduledPatched) ? scheduledPatched : [])
          .filter((d: any) => {
            const status = String(d?.status || "");
            if (status === "sold") return true;
            const iso = String(d?.scheduledAt || "");
            if (!iso) return false;
            const ms = new Date(iso).getTime();
            if (!Number.isFinite(ms)) return false;
            const dt = ms - now;
            return dt >= 0 && dt <= days7;
          })
          .map((d: any) => String(d?.id || "").trim())
          .filter(Boolean);

        const chunkSize = 120;
        const chunks: string[][] = [];
        for (let i = 0; i < idsNeedingTasks.length; i += chunkSize) chunks.push(idsNeedingTasks.slice(i, i + chunkSize));

        const byIdTasks = new Map<string, any>();
        const taskResults = await Promise.all(
          chunks.map((chunk) => withTimeout(fetchJobTasks({ draftIds: chunk }) as any, 3500).catch(() => null))
        );
        for (const tasksRes of taskResults) {
          if (!(tasksRes as any)?.ok || !Array.isArray((tasksRes as any)?.rows)) continue;
          for (const r of (tasksRes as any).rows as any[]) {
            const rid = String((r as any)?.draft_id || "");
            if (!rid) continue;
            byIdTasks.set(rid, r);
          }
        }

        if (!cancelled) {
          if (diagEnabled) {
            setRemoteDiag((prev) => ({
              ...(prev || { at: Date.now(), supabaseConfigured, workspaceId: resolveWorkspaceId() }),
              at: Date.now(),
              supabaseConfigured,
              workspaceId: resolveWorkspaceId(),
              jobTasks: { ok: true, count: byIdTasks.size }
            }));
          }

          setDrafts((prev) => {
            const next = (Array.isArray(prev) ? prev : []).map((d: any) => {
              const r = byIdTasks.get(String(d?.id || ""));
              if (!r) return d;
              const jt = (r as any).job_tasks;
              const js = (r as any).job_task_snooze;
              const jl = (r as any).job_task_labels;
              const jh = (r as any).job_task_hidden;
              const jc = (r as any).job_custom_tasks;
              return {
                ...d,
                ...(jt != null ? { jobTasks: jt } : {}),
                ...(js != null ? { jobTaskSnooze: js } : {}),
                ...(jl != null ? { jobTaskLabels: jl } : {}),
                ...(jh != null ? { jobTaskHidden: jh } : {}),
                ...(jc != null ? { jobCustomTasks: jc } : {})
              };
            });

            try {
              writeQuotesDraftsCache(next as any);
            } catch {
            }

            return applyStableOrder(next as any) as any;
          });
        }
      } catch {
        if (diagEnabled) {
          setRemoteDiag((prev) => ({
            ...(prev || { at: Date.now(), supabaseConfigured, workspaceId: resolveWorkspaceId() }),
            at: Date.now(),
            supabaseConfigured,
            workspaceId: resolveWorkspaceId(),
            jobTasks: { ok: false, reason: "error", count: 0 }
          }));
        }
      }

      } finally {
        loadInFlightRef.current = false;
        if (!cancelled) setQuotesLoading(false);
        if (loadQueuedRef.current && !cancelled) {
          loadQueuedRef.current = false;
          window.setTimeout(() => {
            if (cancelled) return;
            void load();
          }, 0);
        }
      }
    };

    const requestLoad = (() => {
      const cooldownMs = 4000;
      let lastAt = 0;
      let t: any = null;
      let pending = false;

      const run = () => {
        if (cancelled) return;
        lastAt = Date.now();
        pending = false;
        void load();
      };

      return () => {
        if (cancelled) return;
        pending = true;
        const now = Date.now();
        const dt = now - lastAt;
        if (dt >= cooldownMs && !loadInFlightRef.current) {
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
          if (!pending) return;
          run();
        }, wait);
      };
    })();

    loadNowRef.current = load;
    void load();

    let realtimeChannel: any = null;
    try {
      if (supabaseConfigured) {
        const workspaceId = resolveWorkspaceId();
        realtimeChannel = supabase
          .channel("vf-quotes")
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "vf_quotes",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestLoad()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "vf_jobs",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestLoad()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "quotes_entries",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestLoad()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "calendar_entries",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            () => requestLoad()
          )
          .subscribe();
      }
    } catch {
      realtimeChannel = null;
    }

    const onVisibility = () => {
      try {
        if (document.visibilityState === "visible") requestLoad();
      } catch {
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const pollId = !supabaseConfigured
      ? window.setInterval(() => {
          try {
            if (document.visibilityState === "visible") requestLoad();
          } catch {
          }
        }, 120000)
      : null;

    const stopPolling = startChangePolling(() => requestLoad());

    const onChanged = () => {
      requestLoad();
    };
    window.addEventListener("vf-drafts-changed", onChanged);

    return () => {
      cancelled = true;
      if (pollId) window.clearInterval(pollId);
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        if (realtimeChannel) supabase.removeChannel(realtimeChannel);
      } catch {
      }
      window.removeEventListener("vf-drafts-changed", onChanged);
    };
  }, []);

  useEffect(() => {
    if (!openStatusId && !confirmDeleteId) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof (t as any).closest === "function" && t.closest("[data-keep-open='true']")) return;
      setOpenStatusId(null);
      setConfirmDeleteId(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [confirmDeleteId, openStatusId]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  function setDraftStatus(id: string, status: DraftEntry["status"]) {
    try {
      const sid = String(id);
      const existing = readDraftStore()[sid] ?? drafts.find((d) => String((d as any)?.id || "") === sid);
      if (!existing) return;

      try {
        const now = Date.now();
        const cache = readQuotesStatusCache();
        const prev = cache[sid];
        if (!prev || now >= Number(prev.ts || 0)) {
          cache[sid] = { status, ts: now };
          writeQuotesStatusCache(cache);
        }
      } catch {
      }

      void setStatusFromQuotes({ id: sid, status, draftSnapshot: existing as any });
      setDrafts((prev) =>
        applyStableOrder(
          prev.map((d) =>
            String((d as any)?.id || "") === sid
              ? {
                  ...d,
                  status,
                  updatedAt: Date.now(),
                  calendarHidden: status === "sold" ? false : status === "void" ? true : d.calendarHidden,
                  scheduledAt: status === "estimate" ? (d as any).scheduledAt : null,
                  estimateAssignee: status === "estimate" ? (d as any).estimateAssignee : null,
                  startDate: status === "void" ? undefined : (d as any).startDate,
                  installDate: status === "void" ? undefined : d.installDate
                }
              : d
          )
        )
      );
    } catch {
      // ignore
    }
  }

  function deleteDraft(id: string) {
    try {
      const now = Date.now();

      try {
        const cache = readQuotesStatusCache();
        const prev = cache[id];
        if (!prev || now >= Number(prev.ts || 0)) {
          cache[id] = { status: "void", ts: now };
          writeQuotesStatusCache(cache);
        }
      } catch {
      }

      const store = readDraftStore();
      const existing: any = drafts.find((d) => d.id === id) ?? store[id];
      if (!existing) return;

      const nextDraft = {
        ...existing,
        status: "void",
        deletedAt: now,
        updatedAt: now,
        calendarHidden: true,
        startDate: undefined,
        installDate: undefined
      };

      void upsertDraft({ id, data: nextDraft });
      void patchEntriesStatus({ id, status: "void", calendarHidden: true });
      void deleteCanonicalJob({ quoteId: id });

      setDrafts((prev) => {
        const updated = (Array.isArray(prev) ? prev : []).map((d) => (d.id === id ? toQuotesDraftLite(nextDraft as any) : d));
        const next = statusFilter === "void" ? updated : updated.filter((d) => d.id !== id);
        try {
          writeQuotesDraftsCache(next as any);
        } catch {
        }
        return applyStableOrder(next as any) as any;
      });
      setConfirmDeleteId(null);
      setDeletingId(null);
      notifyDraftsChanged();
    } catch {
      // ignore
    }
  }

  function setDraftStartDate(id: string, startDate: string | undefined) {
    try {
      const store = readDraftStore();
      const existing: any = drafts.find((d) => d.id === id) ?? store[id];
      if (!existing) return;

      const durationHalfDays = (() => {
        const n = Number((existing as any)?.laborDays);
        if (!Number.isFinite(n) || n <= 0) return 2;
        return Math.max(1, Math.ceil(n * 2));
      })();

      const sid = String(id);
      const iso = String(startDate || "").slice(0, 10);

      void (async () => {
        let wroteJob = false;
        try {
          const res = await upsertCanonicalJob({ quoteId: sid, startDate: iso, durationHalfDays });
          wroteJob = Boolean((res as any)?.ok);
        } catch {
          wroteJob = false;
        }

        const nextDraft = { ...existing, startDate, installDate: startDate, calendarHidden: false, updatedAt: Date.now() };
        if (!wroteJob) {
          try {
            void upsertDraft({ id: sid, data: nextDraft });
          } catch {
          }
        }

        setDrafts((prev) =>
          applyStableOrder(prev.map((d) => (d.id === sid ? { ...d, startDate, installDate: startDate, calendarHidden: false } : d)) as any) as any
        );
        notifyDraftsChanged();
      })();
    } catch {
      // ignore
    }
  }

  function removeFromCalendar(id: string) {
    try {
      const store = readDraftStore();
      const existing: any = drafts.find((d) => d.id === id) ?? store[id];
      if (!existing) return;

      const sid = String(id);
      void (async () => {
        let deletedJob = false;
        try {
          const res = await deleteCanonicalJob({ quoteId: sid });
          deletedJob = Boolean((res as any)?.ok);
        } catch {
          deletedJob = false;
        }

        const nextDraft = { ...existing, startDate: undefined, installDate: undefined, calendarHidden: true, updatedAt: Date.now() };
        if (!deletedJob) {
          try {
            void upsertDraft({ id: sid, data: nextDraft });
          } catch {
          }
        }

        setDrafts((prev) =>
          applyStableOrder(prev.map((d) => (d.id === sid ? { ...d, startDate: undefined, installDate: undefined, calendarHidden: true } : d)) as any) as any
        );
        notifyDraftsChanged();
      })();
    } catch {
      // ignore
    }
  }

  function statusLabel(s: DraftEntry["status"]) {
    if (s === "pending") return "Pending";
    if (s === "sold") return "Sold";
    if (s === "complete") return "Complete";
    if (s === "void") return "Trash";
    return "Estimate";
  }

  function statusCardClass(s: DraftEntry["status"]) {
    if (s === "pending") {
      return "border-[rgba(255,214,10,.40)] bg-[linear-gradient(180deg,rgba(255,214,10,.24),rgba(255,214,10,.10))]";
    }
    if (s === "sold") {
      return "border-[rgba(31,200,120,.40)] bg-[linear-gradient(180deg,rgba(31,200,120,.22),rgba(31,200,120,.10))]";
    }
    if (s === "complete") {
      return "border-[rgba(255,255,255,.18)] bg-[linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.04))]";
    }
    if (s === "void") {
      return "border-[rgba(255,80,80,.40)] bg-[linear-gradient(180deg,rgba(255,80,80,.22),rgba(255,80,80,.10))]";
    }
    return "border-[rgba(64,156,255,.55)] bg-[linear-gradient(180deg,rgba(64,156,255,.26),rgba(64,156,255,.12))]";
  }

  function statusPillClass(s: DraftEntry["status"]) {
    if (s === "pending") return "bg-[rgba(255,214,10,.22)] border-[rgba(255,214,10,.40)]";
    if (s === "sold") return "bg-[rgba(31,200,120,.22)] border-[rgba(31,200,120,.40)]";
    if (s === "complete") return "bg-[rgba(255,255,255,.10)] border-[rgba(255,255,255,.18)]";
    if (s === "void") return "bg-[rgba(255,80,80,.22)] border-[rgba(255,80,80,.40)]";
    return "bg-[rgba(64,156,255,.30)] border-[rgba(64,156,255,.55)]";
  }

  function filterLabel(s: DraftEntry["status"] | "all") {
    if (s === "all") return "All";
    return statusLabel(s);
  }

  function filterPillClass(s: DraftEntry["status"] | "all") {
    if (s === "all") return "bg-[rgba(255,255,255,.10)] border-[rgba(255,255,255,.16)]";
    return statusPillClass(s);
  }

  function bumpSuppressNav(ms = 700) {
    suppressNavUntilRef.current = Date.now() + ms;
  }

  function soldJobHasIncompleteTasks(d: any) {
    const status = String((d as any)?.status || "estimate");
    if (status !== "sold") return false;
    const tasks = ((d as any)?.jobTasks || {}) as any;
    const keys: Array<keyof NonNullable<DraftEntry["jobTasks"]>> = [
      "collectDeposit",
      "orderMaterials",
      "scheduleDelivery",
      "call811"
    ];
    return keys.some((k) => !Boolean(tasks?.[k]));
  }

  const cards = useMemo(() => {
    const cutoffMs = rangeCutoffMs(activeRange);
    return drafts.filter((d) => isInQuotesRange(d, cutoffMs)).map((d) => {
      const items = Array.isArray(d.items) ? d.items : [];

      const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

      const sumLineTotals = (arr: QuoteItem[]) =>
        (Array.isArray(arr) ? arr : []).reduce((a, b) => {
          const v = Number((b as any)?.lineTotal);
          return a + (Number.isFinite(v) ? v : 0);
        }, 0);

      const totals = computeTotals(items, 0, 0, 0);

      const feeNames = new Set(["Disposal", "Delivery", "Equipment Fees"]);
      const materialsSubtotal = sumLineTotals(items.filter((i) => i.section === "materials"));
      const materialsFees = items
        .filter((i) => i.section === "materials" && feeNames.has(i.name))
        .reduce((sum, i) => {
          const v = Number((i as any)?.lineTotal);
          return sum + (Number.isFinite(v) ? v : 0);
        }, 0);
      const materialsUsed = (Number(materialsSubtotal) || 0) - materialsFees;
      const additionalServicesSubtotal = items
        .filter((i) => i.section === "additional")
        .reduce((sum, i) => {
          const v = Number((i as any)?.lineTotal);
          return sum + (Number.isFinite(v) ? v : 0);
        }, 0);

      const takeoffMaterialsRaw = Array.isArray((d as any).takeoffMaterials) ? ((d as any).takeoffMaterials as QuoteItem[]) : [];
      const takeoffMaterials = (Array.isArray(takeoffMaterialsRaw) ? takeoffMaterialsRaw : []).filter(
        (i) => i && (i as any).section === "materials"
      );
      const takeoffManualRaw = Array.isArray((d as any).takeoffManualItems)
        ? (((d as any).takeoffManualItems as any[]) as QuoteItem[])
        : [];
      const takeoffManualItems = (Array.isArray(takeoffManualRaw) ? takeoffManualRaw : []).filter(
        (i) => i && (i as any).section === "materials"
      );
      const persistedMaterialsAndExpensesTotal = Number((d as any)?.totals?.materialsSubtotal);
      const materialsAndExpensesTotal = Number.isFinite(persistedMaterialsAndExpensesTotal)
        ? round2(persistedMaterialsAndExpensesTotal)
        : round2(
            computeMaterialsAndExpensesTotal(
              (Array.isArray(items) && items.length > 0
                ? items
                : ([...takeoffMaterials, ...takeoffManualItems] as QuoteItem[])) as QuoteItem[]
            )
          );

      const segments = Array.isArray(d.segments) ? d.segments : [];
      const removalLf = segments
        .filter((s: any) => Boolean((s as any).removed) || Boolean((s as any).removal))
        .reduce((sum: number, s: any) => sum + (Number(s.length) || 0), 0);
      const removalTotal = round2(removalLf > 0 ? removalLf * 5 : 0);

      const laborBaseTotal = items
        .filter((i) => i.section === "labor" && String(i.name || "") === "Days labor")
        .reduce((sum, i) => {
          const v = Number((i as any)?.lineTotal);
          return sum + (Number.isFinite(v) ? v : 0);
        }, 0);
      const laborBaseTotalRounded = round2(laborBaseTotal);
      const laborFeeItems = items
        .filter((i) => i.section === "labor" && String(i.name || "") !== "Days labor")
        .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number((i as any).lineTotal) || 0) * 100) / 100 }))
        .filter((i) => i.lineTotal !== 0);
      const additionalSectionFeeItems = items
        .filter((i) => i.section === "additional")
        .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number((i as any).lineTotal) || 0) * 100) / 100 }))
        .filter((i) => i.lineTotal !== 0);
      const additionalFeeItems = [...laborFeeItems, ...additionalSectionFeeItems];
      const persistedAdditionalSubtotal = Number((d as any)?.totals?.additionalSubtotal);
      const additionalFeesTotal = Number.isFinite(persistedAdditionalSubtotal)
        ? round2(persistedAdditionalSubtotal)
        : round2(additionalFeeItems.reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0));

      const persistedRemovalTotal = Number((d as any)?.totals?.removalTotal);
      const removalTotalForCard = Number.isFinite(persistedRemovalTotal) ? round2(persistedRemovalTotal) : removalTotal;

      const persistedLaborSubtotal = Number((d as any)?.totals?.laborSubtotal);
      const laborBaseTotalForCard = Number.isFinite(persistedLaborSubtotal) ? round2(persistedLaborSubtotal) : laborBaseTotalRounded;

      const persistedTotal = Number((d as any)?.totals?.total);

      const computedTotal = round2(
        (Number(materialsAndExpensesTotal) || 0) +
          (Number(additionalFeesTotal) || 0) +
          (Number(removalTotalForCard) || 0) +
          (Number(laborBaseTotalForCard) || 0)
      );
      const total = Number.isFinite(persistedTotal) ? round2(persistedTotal) : computedTotal;
      const depositTotal = round2(Number(materialsAndExpensesTotal) || 0);
      const due = round2(Math.max(0, total - depositTotal));

      const style = String(d.selectedStyle?.name || "");
      const fenceBuilderTitle = (() => {
        if (style.trim().toLowerCase() !== "fence builder") return "";
        const fb = (d as any).fenceBuilder;
        if (!fb || typeof fb !== "object") return "";
        const selectedId = String((fb as any).selectedDesignId || "").trim();
        if (!selectedId) return "";
        const designs = Array.isArray((fb as any).designs) ? ((fb as any).designs as any[]) : [];
        const design = designs.find((x) => String((x as any)?.id || "") === selectedId) as any;
        return String(design?.name || "").trim();
      })();
      const styleLabel = style.trim().toLowerCase() === "fence builder" && fenceBuilderTitle ? fenceBuilderTitle : style;
      const estimateTitle = String(d.title || "").trim();
      const customerLabel = String(d.customerName || "").trim();
      const title = estimateTitle || customerLabel || String(d.projectAddress || d.selectedStyle?.name || "Quote");
      const material = (() => {
        const md = (d as any).materialsDetails as any;
        if (!md || typeof md !== "object") return "";
        if (style === "Horizontal Cedar") return String(md.horizontalCedarBoardMaterial || "");
        return String(md.woodType || "");
      })();
      const statusRaw = String((d as any).status ?? "estimate").trim().toLowerCase();
      const status = (statusRaw === "pending" || statusRaw === "estimate" || statusRaw === "sold" || statusRaw === "complete" || statusRaw === "void"
        ? statusRaw
        : "estimate") as DraftEntry["status"];
      const phoneNumber = String((d as any).phoneNumber || "");
      const startDate = String((d as any).startDate || d.installDate || "");
      const laborDays = Number((d as any).laborDays);
      const roundedHalfDays = computeRoundedHalfDays(laborDays);
      const spanDays = computeSpanDays(laborDays);
      const endDate = startDate && spanDays > 0 ? addDaysIso(startDate, spanDays - 1) : "";
      const preInstallPhotoCount = (() => {
        const c = Number((d as any).preInstallCount);
        return Number.isFinite(c) && c > 0 ? Math.floor(c) : normalizePreInstallPhotos((d as any).preInstallPhotos).length;
      })();
      const hasIncompleteTasks = soldJobHasIncompleteTasks(d as any);
      const queueRank = Number((d as any).queueRank);
      const updatedAt = Number((d as any).updatedAt);
      const createdAt = Number((d as any).createdAt);

      const layoutSrc = (() => {
        const url = (d as any).projectPhotoUrl;
        if (typeof url === "string" && url) return url;
        const data = (d as any).projectPhotoDataUrl;
        if (typeof data === "string" && data) return data;
        return "";
      })();

      return {
        id: String(d.id),
        status: (d.status ?? "estimate") as DraftEntry["status"],
        title,
        estimateTitle,
        customerName: String((d as any).customerName || ""),
        style,
        styleLabel,
        material,
        startDate,
        endDate,
        roundedHalfDays,
        spanDays,
        materialsAndExpensesTotal,
        additionalFeesTotal,
        removalTotal: removalTotalForCard,
        laborBaseTotal: laborBaseTotalForCard,
        total,
        due,
        scheduledAt: (() => {
          const s = String((d as any).scheduledAt || "").trim();
          if (!s || s === "null" || s === "undefined") return "";
          return s;
        })(),
        installDate: String((d as any).installDate || ""),
        projectAddress: String((d as any).projectAddress || ""),
        phoneNumber,
        preInstallPhotoCount,
        layoutSrc,
        hasIncompleteTasks,
        queueRank,
        updatedAt,
        createdAt
      };
    });
  }, [drafts, activeRange]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0, estimate: 0, pending: 0, sold: 0, complete: 0, void: 0 };
    for (const c of cards as any[]) {
      const s = String((c as any).status ?? "estimate").trim().toLowerCase();
      if (s !== "complete" && s !== "void") counts.all += 1;
      if (Object.prototype.hasOwnProperty.call(counts, s)) counts[s] += 1;
    }
    return counts;
  }, [cards]);

  // Built per page on first use, so a swipe only computes the page it reveals.
  const stacksForPage = useMemo(() => {
    const query = searchQuery.trim();
    // One or two letters match names only; nearly every quote has some address
    // or style word starting with them.
    const namesOnly = /^\p{L}{1,2}$/u.test(query);
    // Any run of phone digits works, such as the last four.
    const phoneDigits = /^[\d\s()+.-]{3,}$/.test(query) ? query.replace(/\D/g, "") : "";
    const searchFields = (c: any) => {
      if (namesOnly) return [c.customerName || c.title];
      const phone = String(c.phoneNumber || "").replace(/\D/g, "");
      return [
        c.customerName,
        c.estimateTitle,
        c.projectAddress,
        phoneDigits.length >= 3 && phone.includes(phoneDigits) ? query : c.phoneNumber,
        c.styleLabel,
        c.style,
        c.material,
        c.status,
        c.scheduledAt,
        c.startDate,
        c.installDate
      ];
    };

    const cardsForPage = (page: StatusPage) => {
      const recency = (c: any) => {
        const u = Number((c as any).updatedAt ?? 0);
        const cr = Number((c as any).createdAt ?? 0);
        const ut = Number.isFinite(u) ? u : 0;
        const ct = Number.isFinite(cr) ? cr : 0;
        return Math.max(ut, ct);
      };
      const parseIsoMs = (iso: string) => {
        const s = String(iso || "").trim();
        if (!s) return Number.POSITIVE_INFINITY;
        const ms = Date.parse(s);
        return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
      };
      const parseDayMs = (day: string) => {
        const s = String(day || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return Number.POSITIVE_INFINITY;
        const ms = Date.parse(`${s}T12:00:00`);
        return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
      };

      const byStatus = page === "all"
        ? cards.filter((c) => {
            const s = String((c as any).status ?? "estimate").trim().toLowerCase() as any;
            return s !== "complete" && s !== "void";
          })
        : cards.filter((c) => String((c as any).status ?? "estimate").trim().toLowerCase() === page);

      const indexed = byStatus.map((c, idx) => ({ c, idx }));

      if (page === "all") {
        indexed.sort((a, b) => {
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });
        return indexed.map((x) => x.c);
      }

      if (page === "estimate") {
        const scheduled: Array<{ c: any; idx: number }> = [];
        const unscheduled: Array<{ c: any; idx: number }> = [];

        for (const it of indexed) {
          const iso = String((it.c as any).scheduledAt || "").trim();
          if (iso) scheduled.push(it);
          else unscheduled.push(it);
        }

        scheduled.sort((a, b) => {
          const am = parseIsoMs(String((a.c as any).scheduledAt || ""));
          const bm = parseIsoMs(String((b.c as any).scheduledAt || ""));
          if (am !== bm) return am - bm;
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });

        unscheduled.sort((a, b) => {
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });

        return [...scheduled, ...unscheduled].map((x) => x.c);
      }

      if (page === "sold") {
        indexed.sort((a, b) => {
          const am = parseDayMs(String((a.c as any).installDate || (a.c as any).startDate || ""));
          const bm = parseDayMs(String((b.c as any).installDate || (b.c as any).startDate || ""));
          if (am !== bm) return am - bm;
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });
        return indexed.map((x) => x.c);
      }

      if (page === "void") {
        indexed.sort((a, b) => {
          const ad = Number((a.c as any).deletedAt ?? 0);
          const bd = Number((b.c as any).deletedAt ?? 0);
          const aDel = Number.isFinite(ad) ? ad : 0;
          const bDel = Number.isFinite(bd) ? bd : 0;
          if (aDel !== bDel) return bDel - aDel;
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });
        return indexed.map((x) => x.c);
      }

      if (page === "pending" || page === "complete") {
        indexed.sort((a, b) => {
          const ar = recency(a.c);
          const br = recency(b.c);
          if (ar !== br) return br - ar;
          return a.idx - b.idx;
        });
        return indexed.map((x) => x.c);
      }

      return byStatus;
    };

    const buildStacks = (page: StatusPage) => {
      const normalizeKey = (raw: unknown) => String(raw || "").trim().replace(/\s+/g, " ");
      const keyFor = (q: any) => {
        const customer = normalizeKey((q as any).customerName);
        return customer ? customer.toLowerCase() : "";
      };

      const displayNameFor = (q: any) => {
        const customer = normalizeKey((q as any).customerName);
        return customer || "(No customer name)";
      };

      const order: Array<{ key: string; label: string; cards: any[] }> = [];
      const byKey = new Map<string, { key: string; label: string; cards: any[] }>();
      for (const c of searchItems(cardsForPage(page) as any[], query, searchFields)) {
        const key = keyFor(c) || `__no_customer__:${String((c as any).id || "")}`;
        const existing = byKey.get(key);
        if (existing) {
          existing.cards.push(c);
          continue;
        }
        const entry = { key, label: displayNameFor(c), cards: [c] };
        byKey.set(key, entry);
        order.push(entry);
      }
      return order;
    };

    const cache = new Map<StatusPage, ReturnType<typeof buildStacks>>();
    return (page: StatusPage) => {
      const stacks = cache.get(page) ?? buildStacks(page);
      cache.set(page, stacks);
      return stacks;
    };
  }, [cards, searchQuery]);

  const swipeTrackRef = useRef<HTMLDivElement | null>(null);
  const tabRowRef = useRef<HTMLDivElement | null>(null);
  // A page starts with its first cards and gets the rest right after, so landing
  // on a long list doesn't hold up the next swipe.
  const [filledPage, setFilledPage] = useState<StatusPage>(statusFilter);
  useEffect(() => {
    startTransition(() => setFilledPage(statusFilter));
  }, [statusFilter]);
  const [swipeTarget, setSwipeTarget] = useState<StatusPage | null>(null);
  const highlightedTab = swipeTarget ?? statusFilter;

  useEffect(() => {
    const row = tabRowRef.current;
    const tab = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!row || !tab) return;
    const offset = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollTo({ left: row.scrollLeft + offset - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [highlightedTab]);

  // How far to scroll back so the tab row is on screen after a swipe.
  const hiddenAboveList = () => {
    const nav = document.querySelector("nav[aria-label='Top navigation']");
    const navBottom = Math.max(0, nav?.getBoundingClientRect().bottom ?? 0);
    const rowTop = tabRowRef.current?.getBoundingClientRect().top ?? navBottom;
    // 60px keeps the search bar visible and the tabs clear of the iPhone status bar.
    return Math.max(0, navBottom + 60 - rowTop);
  };

  const pageOn = (side: 1 | -1) => STATUS_PAGES[STATUS_PAGES.indexOf(statusFilter) + side] ?? null;
  // How far the page being revealed starts down the list, and the same for the
  // page just left when a new swipe catches it on its way out.
  const swipeTopsRef = useRef<Record<1 | -1, number>>({ 1: 0, [-1]: 0 });
  const scrollBeforeRef = useRef(0);
  const leftPageRef = useRef<{ side: 1 | -1; top: number } | null>(null);
  const swipe = useSwipe({
    el: () => swipeTrackRef.current,
    width: () => (swipeTrackRef.current?.offsetWidth ?? window.innerWidth) + PAGE_GAP_PX,
    has: (side) => Boolean(pageOn(side)),
    firmEnds: true,
    // The pages on either side are already there. This only lines them up with
    // the screen, straight on the elements, so nothing has to render first.
    peek: (shown) => {
      const track = swipeTrackRef.current;
      if (!track) return;
      if (!shown) leftPageRef.current = null;
      const area = track.parentElement;
      if (area) {
        area.style.overflowY = shown ? "clip" : "visible";
        area.style.height = "";
      }
      // Drawn one page at a time while moving. As a single strip they're wide enough
      // for an iPhone to split into blocks, and the seam shows as a line in the cards.
      for (const panel of track.querySelectorAll<HTMLElement>("[data-side]")) panel.style.willChange = shown ? "transform" : "";
      let tallest = shown && area ? area.offsetHeight : 0;
      for (const side of [-1, 1] as const) {
        const panel = track.querySelector<HTMLElement>(`[data-side="${side}"]`);
        if (!panel) continue;
        const on = shown === side || shown === 2;
        const top = !on ? 0 : leftPageRef.current?.side === side ? leftPageRef.current.top : hiddenAboveList();
        if (on) swipeTopsRef.current[side] = top;
        panel.style.top = `${top}px`;
        panel.style.height = on ? "auto" : "100%";
        if (on) tallest = Math.max(tallest, top + panel.offsetHeight);
      }
      // Room for a longer page to show all of itself as it slides in.
      if (area && tallest) area.style.height = `${tallest}px`;
    },
    onRelease: (side) => {
      const area = swipeTrackRef.current?.parentElement;
      const panel = side ? swipeTrackRef.current?.querySelector<HTMLElement>(`[data-side="${side}"]`) : null;
      if (side && area && panel) {
        // Take the next page's length now rather than when it lands, but never so
        // short that the screen has to scroll up in the middle of the slide.
        const scroller = pageScroller();
        const below = scroller ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : 0;
        area.style.height = `${Math.max(swipeTopsRef.current[side] + panel.offsetHeight, area.offsetHeight - below)}px`;
      }
      startTransition(() => setSwipeTarget(side ? pageOn(side) : null));
    },
    commit: (side) => {
      // Before the lists change: a shorter one can move the scroll by itself.
      scrollBeforeRef.current = pageScroller()?.scrollTop ?? 0;
      const to = pageOn(side);
      if (to) setStatusFilter(to);
      setSwipeTarget(null);
      leftPageRef.current = { side: -side as 1 | -1, top: -swipeTopsRef.current[side] };
    },
    onCommitted: (side) => {
      const top = swipeTopsRef.current[side];
      if (!top) return;
      const scroller = pageScroller();
      if (scroller) scroller.scrollTop = scrollBeforeRef.current - top;
    }
  });

  const renderStacks = (page: StatusPage, limit?: number) => {
    const all = stacksForPage(page);
    const stacks = all.slice(0, limit);
    return (
        <>
          {stacks.length === 0 ? (
            <div className="text-sm text-[var(--muted)]">
              {quotesLoading && cards.length === 0
                ? "Loading quotes…"
                : cards.length === 0 && activeRange !== "all"
                ? "No quotes in this date range."
                : cards.length === 0
                ? "No saved quotes yet. Save an estimate to see it here."
                : "No quotes match your search or filter."}
            </div>
          ) : null}
          {stacks.map((stack) => {
            const expanded = Boolean(expandedCustomerStacks[stack.key]);
            const hasScheduled = stack.cards.some(
              (c) => (c as any).status === "estimate" && Boolean(String((c as any).scheduledAt || "").trim())
            );
            const hasIncompleteTasks = stack.cards.some((c) => Boolean((c as any).hasIncompleteTasks));
            const firstUnscheduledEstimate = stack.cards.find(
              (c) => (c as any).status === "estimate" && !String((c as any).scheduledAt || "").trim()
            ) as any;
            const firstPending = stack.cards.find((c) => (c as any).status === "pending") as any;
            const stackCallTel = normalizePhone(String((firstPending as any)?.phoneNumber || (firstUnscheduledEstimate as any)?.phoneNumber || ""));
            const stackCustomerName = String(
              (firstPending as any)?.customerName || (firstUnscheduledEstimate as any)?.customerName || stack.label || ""
            ).trim();
            const stackFirstName = (() => {
              const cleaned = String(stackCustomerName || "").replace(/,+/g, " ").trim();
              if (!cleaned) return "";
              return cleaned.split(/\s+/g).filter(Boolean)[0] || "";
            })();
            const stackSmsBody = stackFirstName ? `Hi ${stackFirstName}` : "Hi";
            const stackSmsHref = `sms:${stackCallTel}?&body=${encodeURIComponent(stackSmsBody)}`;
            const stackStatus = stack.cards.some((c) => (c as any).status === "sold")
              ? "sold"
              : stack.cards.some((c) => (c as any).status === "pending")
                ? "pending"
                : stack.cards.some((c) => (c as any).status === "estimate")
                  ? "estimate"
                  : (stack.cards[0] as any)?.status;

            const soldTopCard = stack.cards.find((c) => (c as any).status === "sold");
            const stackStartDate = (() => {
              // Show the same date field that jobs typically use across the app: installDate (yyyy-mm-dd).
              // Do not derive from scheduledAt here to avoid timezone-based day shifts.
              const iso = String((soldTopCard as any)?.installDate || "").trim();
              if (!iso) return "";
              return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : "";
            })();

            return (
              <div key={stack.key} className="grid grid-cols-[minmax(0,1fr)] gap-2">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() =>
                    setExpandedCustomerStacks((prev) => ({
                      ...prev,
                      [stack.key]: !Boolean(prev[stack.key])
                    }))
                  }
                  className={
                    "w-full text-left rounded-xl border px-3 py-3 transition hover:bg-[rgba(255,255,255,.08)] " +
                    statusCardClass(stackStatus as any)
                  }
                >
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold whitespace-normal break-words">{stack.label}</div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {stack.cards.length} quote{stack.cards.length === 1 ? "" : "s"}
                        {expanded ? " · Tap to collapse" : " · Tap to expand"}
                      </div>
                    </div>

                    <div className="flex items-center justify-center">
                      {page === "sold" && stackStatus === "sold" && stackStartDate ? (
                        <div className="rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-white whitespace-nowrap">
                          {stackStartDate}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {stackStatus === "sold" && hasIncompleteTasks ? (
                        <div className="relative" aria-label="Incomplete tasks" title="Incomplete tasks">
                          {/* Doesn't blink: Safari gives anything moving its own layer, along with the
                              cards after it, and can cut their right edge short. */}
                          <span className="h-3 w-3 rounded-full bg-[rgba(255,80,80,.95)] block" />
                        </div>
                      ) : null}
                      {(stackStatus === "estimate" && !hasScheduled) || stackStatus === "pending" ? (
                        <button
                          type="button"
                          data-no-swipe="true"
                          data-keep-open="true"
                          disabled={!stackCallTel}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                            if (!stackCallTel) return;
                            window.location.href = `tel:${stackCallTel}`;
                          }}
                          className={
                            "rounded-full border px-3 py-1 text-[11px] font-extrabold whitespace-nowrap " +
                            (stackCallTel
                              ? "bg-[rgba(31,200,120,.22)] border-[rgba(31,200,120,.40)] text-white"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.10)] text-[rgba(255,255,255,.35)]")
                          }
                        >
                          Call
                        </button>
                      ) : null}
                      {stackStatus === "estimate" && !hasScheduled ? (
                        <button
                          type="button"
                          data-no-swipe="true"
                          data-keep-open="true"
                          disabled={!stackCallTel}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                            if (!stackCallTel) return;
                            window.location.href = stackSmsHref;
                          }}
                          className={
                            "rounded-full border px-3 py-1 text-[11px] font-extrabold whitespace-nowrap " +
                            (stackCallTel
                              ? "bg-[rgba(60,140,255,.22)] border-[rgba(60,140,255,.42)] text-white"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.10)] text-[rgba(255,255,255,.35)]")
                          }
                        >
                          Message
                        </button>
                      ) : null}
                      {hasScheduled && stackStatus !== "pending" ? (
                        <div className="rounded-full border border-[rgba(255,80,80,.55)] bg-[rgba(255,80,80,.30)] px-2 py-1 text-[11px] font-extrabold text-white whitespace-nowrap">
                          Scheduled
                        </div>
                      ) : null}
                    </div>
                  </div>
                </button>

                {expanded
                  ? stack.cards.map((q) => (
                    <Link
                      key={q.id}
                      data-quote-id={q.id}
                      href={`/quotes/${encodeURIComponent(q.id)}`}
                      onClick={(e) => {
                        const t = e.target as HTMLElement | null;
                        if (t && typeof (t as any).closest === "function" && t.closest("[data-keep-open='true']")) {
                          e.preventDefault();
                          e.stopPropagation();
                          return;
                        }
                        if (openStatusId === q.id || confirmDeleteId === q.id || openStatusId != null || confirmDeleteId != null) {
                          e.preventDefault();
                          e.stopPropagation();
                          return;
                        }
                        if (Date.now() < suppressNavUntilRef.current) {
                          e.preventDefault();
                          e.stopPropagation();
                          return;
                        }
                        rememberQuote(q.id);
                      }}
                      className={
                        "block rounded-xl border px-3 py-3 hover:bg-[rgba(255,255,255,.08)] transition " +
                        statusCardClass(q.status) +
                        (deletingId === q.id
                          ? " !border-[rgba(255,80,80,.70)] !bg-[linear-gradient(180deg,rgba(255,80,80,.22),rgba(255,80,80,.10))]"
                          : "")
                      }
                    >
              <div className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 mb-2">
                <div className="relative">
                  <button
                    type="button"
                    data-no-swipe="true"
                    data-keep-open="true"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      bumpSuppressNav();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                      setConfirmDeleteId(null);
                      setOpenStatusId((cur) => (cur === q.id ? null : q.id));
                    }}
                    className={
                      "relative z-30 rounded-full border px-2 py-1 text-[11px] font-extrabold text-white " +
                      statusPillClass(q.status)
                    }
                  >
                    {statusLabel(q.status)}
                  </button>

                  {openStatusId === q.id ? (
                    <div
                      className="absolute left-0 top-[calc(100%+8px)] z-40 rounded-2xl border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.85)] shadow-glass backdrop-blur-ios p-2 grid gap-2 min-w-[160px]"
                      data-no-swipe="true"
                      data-keep-open="true"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        bumpSuppressNav();
                      }}
                      onPointerUp={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        bumpSuppressNav();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                    >
                      {(q.status === "complete"
                        ? (["sold"] as DraftEntry["status"][])
                        : (["estimate", "pending", "sold", "complete", "void"] as DraftEntry["status"][])
                      )
                        .filter((s) => (q.status === "complete" ? page === "complete" : true))
                        .map((s) => (
                        <button
                          key={s}
                          type="button"
                          data-no-swipe="true"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                            setDraftStatus(q.id, s);
                            setOpenStatusId(null);
                          }}
                          onPointerUp={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseUp={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            bumpSuppressNav();
                          }}
                          className={
                            "w-full text-left rounded-xl border px-3 py-2 text-[12px] font-extrabold text-white " +
                            statusPillClass(s) +
                            (q.status === s ? " opacity-100" : " opacity-90")
                          }
                        >
                          {statusLabel(s)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="min-w-0 text-center">
                  <div className="text-[14px] font-extrabold whitespace-normal break-words leading-tight">
                    {String((q as any).estimateTitle || "").trim() ? String((q as any).estimateTitle || "") : q.title}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 flex-wrap sm:flex-nowrap min-h-[28px] col-span-2 sm:col-span-1">
                  {q.status === "estimate" ? (
                    <button
                      type="button"
                      data-no-swipe="true"
                      data-keep-open="true"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        bumpSuppressNav();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        bumpSuppressNav();
                        setOpenStatusId(null);
                        setConfirmDeleteId(null);
                        const store = readDraftStore();
                        const cur = store[String((q as any).id || "")] as any;
                        const fromState = drafts.find((d) => String((d as any)?.id || "") === String((q as any).id || "")) as any;
                        const existing = String((q as any)?.scheduledAt || fromState?.scheduledAt || cur?.scheduledAt || "");
                        const existingAssignee = String(
                          (q as any)?.estimateAssignee || fromState?.estimateAssignee || cur?.estimateAssignee || ""
                        );
                        setScheduleForId(q.id);
                        const prefill = scheduledAtToPrefill(existing);
                        if (prefill) {
                          setScheduleDate(prefill.date);
                          setScheduleTime(prefill.time);
                        } else {
                          setScheduleDate(defaultScheduleDateValue());
                          setScheduleTime(defaultScheduleTimeValue());
                        }
                        setScheduleAssignee(existingAssignee === "nate" || existingAssignee === "cam" ? (existingAssignee as any) : "");
                      }}
                      className={
                        "inline-flex items-center justify-center h-[28px] min-w-[84px] shrink-0 rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-3 text-[11px] font-black hover:bg-[rgba(255,255,255,.14)]"
                      }
                    >
                      {String((q as any).scheduledAt || "").trim() ? "Scheduled" : "Schedule"}
                    </button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center h-[28px] min-w-[84px] shrink-0 rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-3 text-[11px] font-black text-white invisible"
                    >
                      Schedule
                    </span>
                  )}

                  <div
                    className={
                      "inline-flex items-center justify-center h-[28px] min-w-[48px] shrink-0 rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 text-[11px] font-extrabold text-[rgba(255,255,255,.90)] whitespace-nowrap " +
                      (Number((q as any).preInstallPhotoCount) > 0 ? "" : "invisible")
                    }
                    aria-hidden={Number((q as any).preInstallPhotoCount) > 0 ? undefined : true}
                  >
                    📎 {Number((q as any).preInstallPhotoCount) || 0}
                  </div>

                  <button
                    type="button"
                    data-no-swipe="true"
                    data-keep-open="true"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                      setOpenStatusId(null);
                      setConfirmDeleteId(null);
                      rememberQuote(q.id);
                      window.location.href = `/estimates/contract?draft=${encodeURIComponent(q.id)}`;
                    }}
                    className="inline-flex items-center justify-center h-[28px] shrink-0 rounded-full border px-3 text-[11px] font-extrabold bg-[rgba(255,255,255,.10)] border-[rgba(255,255,255,.16)] text-[rgba(255,255,255,.90)]"
                  >
                    Contract
                  </button>

                  <button
                    type="button"
                    data-no-swipe="true"
                    data-keep-open="true"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                      setOpenStatusId(null);
                      if (confirmDeleteId === q.id) {
                        setConfirmDeleteId(null);
                        setDeletingId(q.id);
                        window.setTimeout(() => {
                          deleteDraft(q.id);
                        }, 220);
                      } else {
                        setConfirmDeleteId(q.id);
                      }
                    }}
                    className={
                      "inline-flex items-center justify-center h-[28px] shrink-0 rounded-full border px-3 text-[11px] font-extrabold " +
                      (confirmDeleteId === q.id
                        ? "bg-[rgba(255,80,80,.30)] border-[rgba(255,80,80,.55)] text-white"
                        : "bg-[rgba(255,255,255,.10)] border-[rgba(255,255,255,.16)] text-[rgba(255,255,255,.85)]")
                    }
                  >
                    {confirmDeleteId === q.id ? "Confirm" : "Delete"}
                  </button>
                </div>
              </div>

              {q.style || (q as any).material ? (
                <div className="text-[15px] font-black leading-tight break-words">
                  {String(
                    [(q as any).styleLabel ?? q.style, (q as any).material].filter((v) => Boolean(String(v || "").trim())).join(" · ")
                  )}
                </div>
              ) : null}

              <div className="flex items-center justify-end">
                <div className="text-sm font-black whitespace-nowrap">{money(q.due)}</div>
              </div>
              {String((q as any).layoutSrc || "") ? (
                <div className="mt-2">
                  <button
                    type="button"
                    data-no-swipe="true"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      bumpSuppressNav();
                      rememberQuote(q.id);
                      window.location.href = `/estimates/contract?draft=${encodeURIComponent(q.id)}&photo=1`;
                    }}
                    className={
                      "block w-full text-left " +
                      (openStatusId === q.id ? "pointer-events-none" : "")
                    }
                    aria-label="Open project photo"
                  >
                    <div className="relative w-full h-[120px] rounded-2xl overflow-hidden border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]">
                      <img src={String((q as any).layoutSrc || "")} alt="Fence layout" className="absolute inset-0 w-full h-full object-cover" />
                    </div>
                  </button>
                </div>
              ) : null}
              <div className="text-[11px] text-[var(--muted)]">
                Materials &amp; expenses {money((q as any).materialsAndExpensesTotal)}
                {` · Additional fees ${money((q as any).additionalFeesTotal)}`}
                {` · Fence removal ${money((q as any).removalTotal)}`}
                {` · Labor ${money((q as any).laborBaseTotal)}`}
                {` · Total ${money(q.total)}`}
                {typeof (q as any).roundedHalfDays === "number" && typeof (q as any).spanDays === "number"
                  ? (Number((q as any).spanDays) > 0
                      ? ` · Install ${(q as any).roundedHalfDays}d (${(q as any).spanDays} day${(q as any).spanDays === 1 ? "" : "s"})`
                      : "")
                  : ""}
              </div>
              {q.status === "estimate" && String((q as any).scheduledAt || "").trim() ? (
                <div className="text-[11px] text-[var(--muted)]">Scheduled {toDateLocalValue(String((q as any).scheduledAt || ""))}</div>
              ) : null}
                    </Link>
                  ))
                  : null}
              </div>
            );
          })}
          {all.length > stacks.length ? <div aria-hidden="true" style={{ height: (all.length - stacks.length) * STACK_PX - 8 }} /> : null}
        </>
    );
  };

  return (
    <div className="vf-sharp" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 136px)" }}>
      <PullToRefresh onRefresh={() => loadNowRef.current?.()} />
      {diagEnabled ? (
        <div className="px-4 pt-3">
          <div className="max-w-[980px] mx-auto">
            <div className="rounded-2xl border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] px-3 py-2 text-[12px] text-[rgba(255,255,255,.88)]">
              <div className="font-black">Diagnostics</div>
              <div className="mt-1 grid gap-1">
                <div>supabaseConfigured: {String(Boolean(remoteDiag?.supabaseConfigured ?? supabaseConfigured))}</div>
                <div>workspaceId: {String(remoteDiag?.workspaceId ?? resolveWorkspaceId() ?? "")}</div>
                {remoteDiag?.canonicalQuotes ? (
                  <div>
                    quotes: {remoteDiag.canonicalQuotes.ok ? "ok" : "fail"} ({remoteDiag.canonicalQuotes.count})
                    {remoteDiag.canonicalQuotes.error ? ` — ${remoteDiag.canonicalQuotes.error}` : ""}
                  </div>
                ) : null}
                {remoteDiag?.quotesEntries ? (
                  <div>
                    quotes_entries: {remoteDiag.quotesEntries.ok ? "ok" : "fail"} ({remoteDiag.quotesEntries.count})
                    {remoteDiag.quotesEntries.error ? ` — ${remoteDiag.quotesEntries.error}` : ""}
                  </div>
                ) : null}
                {remoteDiag?.draftsIndex ? (
                  <div>
                    drafts index: {remoteDiag.draftsIndex.ok ? "ok" : "fail"} ({remoteDiag.draftsIndex.count})
                    {typeof remoteDiag.draftsIndex.gapFilled === "number" ? ` · gap-filled ${remoteDiag.draftsIndex.gapFilled}` : ""}
                    {remoteDiag.draftsIndex.error ? ` — ${remoteDiag.draftsIndex.error}` : ""}
                  </div>
                ) : null}
                {remoteDiag?.draftsFallback ? (
                  <div>
                    drafts fallback: {remoteDiag.draftsFallback.ok ? "ok" : "fail"} ({remoteDiag.draftsFallback.count})
                    {remoteDiag.draftsFallback.error ? ` — ${remoteDiag.draftsFallback.error}` : ""}
                  </div>
                ) : null}
                {remoteDiag?.jobTasks ? (
                  <div>
                    job_tasks: {remoteDiag.jobTasks.ok ? "ok" : "fail"} ({remoteDiag.jobTasks.count})
                    {remoteDiag.jobTasks.error ? ` — ${remoteDiag.jobTasks.error}` : ""}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {scheduleForId ? (
        <div
          className="vf-sharp fixed inset-0 z-50 grid place-items-center p-4"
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
              setScheduleForId(null);
              setScheduleDate("");
              setScheduleTime("");
              setScheduleAssignee("");
            }}
          />
          <div
            className="relative w-full max-w-[420px]"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <GlassCard className="p-4 overflow-hidden">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-black">Schedule estimate</div>
                <SecondaryButton
                  onClick={() => {
                    setScheduleForId(null);
                    setScheduleDate("");
                    setScheduleTime("");
                    setScheduleAssignee("");
                  }}
                >
                  Close
                </SecondaryButton>
              </div>

              <div className="mt-3 grid gap-2">
                <div className="text-[11px] text-[var(--muted)]">Date &amp; time</div>
                <div className="grid gap-2 sm:grid-cols-2 items-end">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--muted)] mb-1">Date</div>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="block box-border w-full max-w-full min-w-0 rounded-full px-2.5 py-1.5 text-[12px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                      style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--muted)] mb-1">Time</div>
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="block box-border w-full max-w-full min-w-0 rounded-full px-2.5 py-1.5 text-[12px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
                      style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2">
                <div className="text-[11px] text-[var(--muted)]">Assigned to</div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => setScheduleAssignee("nate")}
                    className={
                      "rounded-full border px-3 py-2 text-[12px] font-black transition " +
                      (scheduleAssignee === "nate"
                        ? "border-[rgba(64,156,255,.65)] bg-[rgba(64,156,255,.22)]"
                        : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] hover:bg-[rgba(255,255,255,.14)]")
                    }
                  >
                    Nate
                  </button>
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => setScheduleAssignee("cam")}
                    className={
                      "rounded-full border px-3 py-2 text-[12px] font-black transition " +
                      (scheduleAssignee === "cam"
                        ? "border-[rgba(255,214,10,.70)] bg-[rgba(255,214,10,.22)]"
                        : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] hover:bg-[rgba(255,255,255,.14)]")
                    }
                  >
                    Cam
                  </button>
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => setScheduleAssignee("")}
                    className={
                      "rounded-full border px-3 py-2 text-[12px] font-black transition " +
                      (!scheduleAssignee
                        ? "border-[rgba(255,255,255,.28)] bg-[rgba(255,255,255,.14)]"
                        : "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] hover:bg-[rgba(255,255,255,.14)]")
                    }
                    title="Unassigned"
                  >
                    —
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <SecondaryButton
                  onClick={() => {
                    setDraftScheduledAt(scheduleForId, null);
                    setScheduleForId(null);
                    setScheduleDate("");
                    setScheduleTime("");
                    setScheduleAssignee("");
                  }}
                >
                  Clear
                </SecondaryButton>
                <PrimaryButton
                  onClick={() => {
                    const id = scheduleForId;
                    if (!id) return;
                    const d = String(scheduleDate || "").trim();
                    const t = String(scheduleTime || "").trim();
                    if (!d || !t) return;
                    // Treat date+time as local time; store as ISO.
                    const dt = new Date(`${d}T${t}`);
                    if (!Number.isFinite(dt.getTime())) return;
                    setDraftScheduledAt(id, dt.toISOString(), (scheduleAssignee ? (scheduleAssignee as any) : null) as any);
                    setScheduleForId(null);
                    setScheduleDate("");
                    setScheduleTime("");
                    setScheduleAssignee("");
                  }}
                >
                  Save
                </PrimaryButton>
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}

      <SectionTitle title="Recent quotes" />
      <GlassCard className="p-4">
        <div className="mb-3 grid gap-2">
          <div className="flex items-center gap-2">
            <input
              value={searchQuery}
              onChange={(e) => changeSearch(e.target.value)}
              placeholder="Search name, address, phone, style…"
              className="block box-border flex-1 max-w-full min-w-0 rounded-full px-3 py-2 text-[13px] bg-[rgba(255,255,255,.10)] border border-[rgba(255,255,255,.16)] outline-none"
              style={{ minWidth: 0, WebkitAppearance: "none", appearance: "none" }}
            />
          </div>
          <div ref={tabRowRef} className="flex items-center gap-2 overflow-x-auto pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
            <div
              data-no-swipe="true"
              className="relative shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap bg-[rgba(64,156,255,.30)] border-[rgba(64,156,255,.55)] focus-within:ring-2 focus-within:ring-[rgba(255,255,255,.5)]"
            >
              <span aria-hidden="true">{QUOTES_RANGES.find((r) => r.key === activeRange)?.label} ▾</span>
              <select
                aria-label="Date range"
                value={activeRange}
                onChange={(e) => chooseRange(e.target.value as QuotesRangeKey)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-[16px] text-black"
              >
                {QUOTES_RANGES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            {STATUS_PAGES.map((s) => (
              <button
                key={s}
                type="button"
                data-no-swipe="true"
                aria-pressed={highlightedTab === s}
                onClick={() => setStatusFilter(s)}
                className={
                  "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition " +
                  (highlightedTab === s
                    ? filterPillClass(s)
                    : "border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)] text-[rgba(255,255,255,.75)] hover:bg-[rgba(255,255,255,.10)]")
                }
              >
                {filterLabel(s)} · {statusCounts[String(s)] ?? 0}
              </button>
            ))}
          </div>
          {searchQuery.trim() && activeRange !== "all" ? (
            <SecondaryButton
              data-no-swipe="true"
              onClick={() => {
                setSearchAllDates(true);
                applyRange("all");
              }}
            >
              Search all dates
            </SecondaryButton>
          ) : null}
        </div>
        <div
          className={"-mx-4 px-4 mt-1 min-h-[45dvh] " + (!tapReady ? "pointer-events-none" : "")}
          style={{ position: "relative", touchAction: "pan-y", overflowX: "clip", overflowY: "visible" }}
          ref={swipe.area}
          aria-busy={!tapReady}
          onPointerDownCapture={(e) => !openStatusId && swipe.down(e)}
          onPointerMoveCapture={(e) => swipe.move(e)}
          onPointerUpCapture={(e) => swipe.end(e)}
          onPointerCancelCapture={(e) => swipe.end(e, true)}
          onDragStart={(e) => e.preventDefault()}
          onClickCapture={(e) => {
            if (!swipe.justSwiped()) return;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {/* The room on the sides is for iPhones, which can trim a sliver off the
              edge of these when they round it, taking the outline of every card. */}
          <div ref={swipeTrackRef} className="relative -mx-2">
            {([-1, 0, 1] as const).map((side) => {
              const page = side ? pageOn(side) : statusFilter;
              return page ? (
                <div
                  key={page}
                  data-side={side}
                  inert={side !== 0}
                  className={"grid grid-cols-[minmax(0,1fr)] gap-2 content-start px-2" + (side ? " absolute w-full" : "")}
                  style={
                    side
                      ? { top: 0, height: "100%", overflowX: "visible", overflowY: "clip", [side === 1 ? "left" : "right"]: `calc(100% + ${PAGE_GAP_PX}px)` }
                      : undefined
                  }
                >
                  {renderStacks(page, side || filledPage !== page ? NEIGHBOR_STACKS : undefined)}
                </div>
              ) : null;
            })}
          </div>
        </div>
      </GlassCard>

      {portalReady
        ? createPortal(
            <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate" aria-label="Quotes actions">
              <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
                <SwipeBar page="/quotes">
                  <div className="mx-auto w-full max-w-[560px] flex items-center justify-between gap-3">
                    <Link href="/estimates" className="shrink-0">
                      <PrimaryButton>New Quote</PrimaryButton>
                    </Link>

                    <Link href="/tasks" className="shrink-0">
                      <div className="relative">
                        <PrimaryButton
                          className={
                            tasksNeedAttention
                              ? "border-[rgba(255,80,80,.55)] bg-[rgba(255,80,80,.22)]"
                              : undefined
                          }
                        >
                          Tasks
                        </PrimaryButton>
                        {tasksNeedAttention ? (
                          <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-[rgba(255,80,80,.90)] animate-pulse" />
                        ) : null}
                      </div>
                    </Link>

                  </div>
                </SwipeBar>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
