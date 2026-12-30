import { combinePreInstall, hasPreInstall } from "./preInstallPhotos";
import { upcomingScheduledFilter } from "@/lib/quotesRange";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { clearUnsent, isUnsent, markUnsent } from "@/lib/unsentEstimates";

export const LEGACY_WORKSPACE_ID = "b0fbbfe6-9ee1-4e1b-bb9a-cb51ef240df7";
export const DEFAULT_WORKSPACE_ID = process.env.NEXT_PUBLIC_WORKSPACE_ID || LEGACY_WORKSPACE_ID;

export function resolveWorkspaceId(workspaceId?: string) {
  const explicit = String(workspaceId ?? "").trim();
  if (explicit) return explicit;
  if (typeof window !== "undefined") {
    try {
      const stored = String(window.localStorage.getItem("vf_workspace_id") || "").trim();
      if (stored) return stored;
    } catch {
    }
  }
  return String(DEFAULT_WORKSPACE_ID || "").trim();
}

export const DRAFT_PHOTOS_BUCKET = "draft-photos";

type DraftRow = {
  workspace_id: string;
  draft_id: string;
  draft: any;
  updated_at?: string;
};

const RESERVED_DRAFT_IDS = new Set([
  "vf_calendar_blockouts_v1",
  "vf_calendar_tasks_v1",
  "vf_calendar_colors_v1",
  "vf_price_sheet_v1"
]);
// The price sheet and the like are stored beside the quotes, but aren't quotes.
export const isAppRecord = (id: string) => id.startsWith("vf_");

function draftHasMeaningfulData(d: any) {
  try {
    if (!d || typeof d !== "object") return false;
    const s = (v: any) => String(v ?? "").trim();
    const hasText =
      Boolean(s((d as any).customerName)) ||
      Boolean(s((d as any).projectAddress)) ||
      Boolean(s((d as any).phoneNumber)) ||
      Boolean(s((d as any).email)) ||
      Boolean(s((d as any).title)) ||
      Boolean(s((d as any).notes));
    const hasSegments = Array.isArray((d as any).segments) && (d as any).segments.some((seg: any) => (Number(seg?.length) || 0) > 0);
    const hasItems = Array.isArray((d as any).items) && (d as any).items.some((it: any) => (Number(it?.qty) || 0) > 0 || (Number(it?.unitPrice) || 0) > 0);
    const hasSelectedStyle = Boolean((d as any).selectedStyle) ||
      (Array.isArray((d as any).comboCards) && (d as any).comboCards.some((c: any) => Boolean(c?.selectedStyle)));
    return Boolean(hasText || hasSegments || hasItems || hasSelectedStyle);
  } catch {
    return false;
  }
}

function draftHasPatchIntent(d: any) {
  try {
    if (!d || typeof d !== "object") return false;
    const s = (v: any) => String(v ?? "").trim();
    return Boolean(
      s((d as any).status) ||
        s((d as any).scheduledAt) ||
        s((d as any).startDate) ||
        s((d as any).installDate) ||
        (d as any).calendarHidden != null ||
        (d as any).laborDays != null ||
        (d as any).queueRank != null ||
        s((d as any).estimateAssignee) ||
        s((d as any).holdDate) ||
        (d as any).queueLocked != null ||
        (d as any).queueLockedAt != null
    );
  } catch {
    return false;
  }
}

function draftUpdatedAtMs(d: any) {
  const v = Number((d as any)?.updatedAt);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

// Fields the drafts update guard refuses to drop. Calendar and list copies are
// trimmed and lack them, which would make the database reject the whole save.
const GUARDED_DRAFT_FIELDS = [
  "items",
  "takeoffMaterials",
  "takeoffManualItems",
  "totals",
  "photos",
  "preInstallPhotos",
  "projectPhotoUrl",
  "projectPhotoDataUrl",
  "contract",
  "fenceBuilder",
  "jobTasks"
];

// What the estimate itself says. Only saving the estimate may change these: a
// queue move, status change or task sends that device's whole copy of the job,
// which can be older than what someone else just saved.
const ESTIMATE_FIELDS = [
  "items", "takeoffMaterials", "takeoffManualItems", "takeoffPerPanelAddons", "takeoffUnitPriceOverrides", "takeoffQtyOverrides",
  "materialUnitPrices", "totals", "segments", "comboCards", "activeComboCardId", "selectedFenceType", "selectedStyle", "materialsDetails",
  "extraPosts", "fenceBuilder", "notes", "parties", "splitWithNeighborsEnabled", "tenPercentDiscountEnabled", "laborPriceDays", "laborManualDays",
  "laborManualCost", "gradingPrice", "treeRemovalPrice", "stumpGrindingPrice", "toughDigEnabled", "gradeEnabled", "doubleGateCount",
  "referenceLength", "contract", "estimateSavedAt"
];
// The calendar can edit these too, but only on an estimate.
const CONTACT_FIELDS = ["title", "customerName", "projectAddress", "phoneNumber", "email"];
// Set from the calendar, so a late estimate must not put them back.
const SCHEDULE_FIELDS = ["calendarHidden", "queueRank", "holdDate", "allowSaturday", "allowSunday", "queueLocked", "queueLockedAt", "laborDays", "originalLaborDays", "scheduledAt", "estimateAssignee", "startDate", "installDate"];
const PHOTO_FIELDS = ["projectPhotoUrl", "projectPhotoDataUrl", "projectPhotoPath", "projectPhotoInk"];

function isBlankField(v: any) {
  return v == null || v === "" || (Array.isArray(v) && v.length === 0);
}

export type ClosedStatus = { status: "complete" | "void"; calendarHidden: boolean; updatedAt: number };

// Another device may have completed or voided this job since we last synced.
// Returns that status when it is the newest one saved remotely.
export async function fetchClosedStatus(params: { id: string; workspaceId?: string }): Promise<ClosedStatus | null> {
  if (!supabaseConfigured) return null;
  const workspaceId = resolveWorkspaceId(params.workspaceId);
  try {
    const [entry, quote] = await Promise.all([
      supabase
        .from("quotes_entries")
        .select("status,calendar_hidden,updated_at,updated_at_ms")
        .eq("workspace_id", workspaceId)
        .eq("draft_id", params.id)
        .limit(1),
      supabase
        .from("vf_quotes")
        .select("status,calendar_hidden,updated_at")
        .eq("workspace_id", workspaceId)
        .eq("id", params.id)
        .limit(1)
    ]);
    const newest = [...((entry.data ?? []) as any[]), ...((quote.data ?? []) as any[])]
      .map((r) => ({ ...r, ts: Number(r.updated_at_ms) || Date.parse(String(r.updated_at || "")) || 0 }))
      .sort((a, b) => b.ts - a.ts)[0];
    if (newest?.status !== "complete" && newest?.status !== "void") return null;
    return { status: newest.status, calendarHidden: Boolean(newest.calendar_hidden), updatedAt: newest.ts };
  } catch {
    return null;
  }
}

// Just the status of a few jobs, small enough to get through on a weak signal.
export async function fetchJobStatuses(ids: string[]) {
  if (!supabaseConfigured || !ids.length) return null;
  const workspaceId = resolveWorkspaceId();
  try {
    const [entries, quotes] = await Promise.all([
      supabase.from("quotes_entries").select("draft_id,status,updated_at,updated_at_ms").eq("workspace_id", workspaceId).in("draft_id", ids),
      supabase.from("vf_quotes").select("id,status,updated_at").eq("workspace_id", workspaceId).in("id", ids)
    ]);
    if (entries.error || quotes.error) return null;
    return [...entries.data, ...quotes.data].map((r: any) => ({
      id: String(r.draft_id ?? r.id),
      status: r.status,
      updatedAt: Number(r.updated_at_ms) || Date.parse(String(r.updated_at || "")) || 0
    }));
  } catch {
    return null;
  }
}

// The newest change to each job that wasn't an estimate save, like Sold or a move.
const lastChange = new Map<string, { n: number; data: any; statusChange?: boolean }>();
let changes = 0;

export async function upsertDraft(params: { id: string; data: any; workspaceId?: string; statusChange?: boolean; fromEstimate?: boolean; retry?: boolean }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const };
  // Only the Price Sheet itself may write to it.
  if (params.id === "vf_price_sheet_v1" && (params.data?.kind !== "price_sheet" || !params.data?.prices)) return { ok: false as const, reason: "not_a_quote" as const };
  // An estimate saved here that hasn't gone out yet goes along with whatever is sent next.
  let fromEstimate = Boolean(params.fromEstimate) || isUnsent(params.id);
  // Until this lands, so closing the app partway through doesn't lose track of it.
  if (params.fromEstimate) markUnsent(params.id);
  else lastChange.set(params.id, { n: ++changes, data: params.data, statusChange: params.statusChange });
  const startedAt = changes;
  const workspaceId = resolveWorkspaceId(params.workspaceId);

  try {
    const incoming = params.data;
    let allowDestructiveUpdate = Boolean((incoming as any)?._allowDestructiveUpdate) || fromEstimate;
    const incomingClean = (() => {
      try {
        if (!incoming || typeof incoming !== "object") return incoming;
        const next: any = { ...(incoming as any) };
        delete next._allowDestructiveUpdate;
        return next;
      } catch {
        return incoming;
      }
    })();

    const incomingUpdatedAt = draftUpdatedAtMs(incomingClean);
    const incomingHasData = draftHasMeaningfulData(incomingClean);
    let nextDraft = incomingClean;

    if (!RESERVED_DRAFT_IDS.has(String(params.id || ""))) {
      try {
        const existing = await supabase
          .from("drafts")
          .select("draft, updated_at")
          .eq("workspace_id", workspaceId)
          .eq("draft_id", params.id)
          .maybeSingle();

        // Without the saved copy there's no telling whether this one is older.
        if ((existing as any)?.error && !fromEstimate) return { ok: false as const, reason: "error" as const, error: (existing as any).error };

        if ((existing as any)?.data) {
          const remoteDraft = (existing as any).data.draft ?? null;
          const isLateEstimate = fromEstimate && (params.retry || !params.fromEstimate);
          if (isLateEstimate && (Number(remoteDraft?.estimateSavedAt) || 0) > (Number(incomingClean?.estimateSavedAt) || 0)) {
            // Someone saved the estimate again since; theirs is the one to keep.
            if (params.retry) return { ok: false as const, reason: "stale_write" as const };
            fromEstimate = false;
            allowDestructiveUpdate = false;
          }
          const remoteUpdatedAtMs = (() => {
            const raw = String((existing as any).data.updated_at ?? "");
            const ms = raw ? Date.parse(raw) : NaN;
            return Number.isFinite(ms) ? ms : 0;
          })();
          const remoteHasData = draftHasMeaningfulData(remoteDraft);
          const remoteDraftUpdatedAt = draftUpdatedAtMs(remoteDraft);
          const remoteEffectiveUpdatedAt = Math.max(remoteUpdatedAtMs, remoteDraftUpdatedAt);
          const incomingEffectiveUpdatedAt = Math.max(incomingUpdatedAt, 0);

          if (remoteEffectiveUpdatedAt > 0 && incomingEffectiveUpdatedAt > 0 && remoteEffectiveUpdatedAt > incomingEffectiveUpdatedAt) {
            if (!allowDestructiveUpdate && !draftHasPatchIntent(incomingClean)) {
              return { ok: false as const, reason: "stale_write" as const };
            }
          }

          if (!incomingHasData && remoteHasData && !allowDestructiveUpdate && !draftHasPatchIntent(incomingClean)) {
            return { ok: false as const, reason: "prevent_empty_overwrite" as const };
          }

          try {
            if (remoteDraft && typeof remoteDraft === "object" && incomingClean && typeof incomingClean === "object") {
              const merged: any = { ...(remoteDraft as any), ...(incomingClean as any) };
              if ((incoming as any).items == null && (remoteDraft as any).items != null) merged.items = (remoteDraft as any).items;
              if ((incoming as any).takeoffMaterials == null && (remoteDraft as any).takeoffMaterials != null)
                merged.takeoffMaterials = (remoteDraft as any).takeoffMaterials;
              if ((incoming as any).takeoffManualItems == null && (remoteDraft as any).takeoffManualItems != null)
                merged.takeoffManualItems = (remoteDraft as any).takeoffManualItems;
              if ((incoming as any).totals == null && (remoteDraft as any).totals != null) merged.totals = (remoteDraft as any).totals;
              if ((incoming as any).segments == null && (remoteDraft as any).segments != null) merged.segments = (remoteDraft as any).segments;
              if ((incoming as any).contract == null && (remoteDraft as any).contract != null) merged.contract = (remoteDraft as any).contract;
              if ((incoming as any).photos == null && (remoteDraft as any).photos != null) merged.photos = (remoteDraft as any).photos;
              if ((incoming as any).preInstallPhotos == null && (remoteDraft as any).preInstallPhotos != null)
                merged.preInstallPhotos = (remoteDraft as any).preInstallPhotos;
              if (!allowDestructiveUpdate) {
                for (const f of GUARDED_DRAFT_FIELDS) {
                  if (isBlankField(merged[f]) && !isBlankField((remoteDraft as any)[f])) merged[f] = (remoteDraft as any)[f];
                }
              }
              if (!fromEstimate) {
                const kept = incomingClean.status === "estimate" ? ESTIMATE_FIELDS : [...ESTIMATE_FIELDS, ...CONTACT_FIELDS];
                // Blank counts too once the estimate was saved with a time: it was cleared.
                const all = Boolean((remoteDraft as any).estimateSavedAt);
                for (const f of kept) if (all ? f in (remoteDraft as any) : !isBlankField((remoteDraft as any)[f])) merged[f] = (remoteDraft as any)[f];
                if ("projectPhotoUrl" in (remoteDraft as any)) for (const f of PHOTO_FIELDS) merged[f] = (remoteDraft as any)[f];
              }
              // Saving an estimate never takes a job back from sold. Another phone, or
              // this one a moment ago, may have sold it since it was opened.
              const isPastEstimate = ["sold", "complete", "void"].includes((remoteDraft as any).status);
              if (params.retry || (params.fromEstimate && isPastEstimate && !["sold", "complete", "void"].includes(merged.status))) {
                for (const f of SCHEDULE_FIELDS) merged[f] = (remoteDraft as any)[f];
                if (isPastEstimate) merged.status = (remoteDraft as any).status;
              } else if (params.fromEstimate && (remoteDraft as any).status === "sold" && merged.status === "sold") {
                // This device may not know it was moved, held or started since. Only the
                // number of days can be changed on the estimate.
                for (const f of SCHEDULE_FIELDS) if (f !== "laborDays" && f !== "originalLaborDays") merged[f] = (remoteDraft as any)[f];
              }
              // Even a full save only knows about the photos that device had.
              if (hasPreInstall(remoteDraft)) Object.assign(merged, combinePreInstall(incomingClean, remoteDraft));
              nextDraft = merged;
            }
          } catch {
            nextDraft = incomingClean;
          }
        }
      } catch {
        // ignore safety check failures; still attempt upsert
      }
    }

    // Only an explicit status change may reopen a job; any other edit made from
    // a stale "sold" copy keeps the completed/voided status.
    if (nextDraft?.status === "sold" && !params.statusChange) {
      const closed = await fetchClosedStatus({ id: params.id, workspaceId });
      if (closed) nextDraft = { ...nextDraft, status: closed.status, calendarHidden: closed.calendarHidden };
    }

    const payload: DraftRow = {
      workspace_id: workspaceId,
      draft_id: params.id,
      draft: nextDraft
    };

    const write = (row: DraftRow) => supabase.from("drafts").upsert(row, { onConflict: "workspace_id,draft_id" });
    let { error } = await write(payload);
    // The database refuses a save that empties something unless told it's meant,
    // and takes the flag back off. Only sent when it asks, so it's never kept.
    // The price sheet is always saved whole, and may have a quote's leftovers in it.
    if (error && (fromEstimate || params.id === "vf_price_sheet_v1") && /Destructive drafts update/i.test(error.message))
      ({ error } = await write({ ...payload, draft: { ...nextDraft, _allowDestructiveUpdate: true } }));
    if (error) throw error;
    if (fromEstimate) clearUnsent(params.id);
    // A slow save can land on top of a change made while it was on its way, like
    // tapping Sold right after. Put that change back.
    const newer = params.fromEstimate ? lastChange.get(params.id) : undefined;
    if (newer && newer.n > startedAt) await upsertDraft({ id: params.id, data: { ...newer.data, updatedAt: Date.now() }, statusChange: newer.statusChange });
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e };
  }
}

// The `drafts` row carries the full quote payload (line items, photos as data
// URIs, contracts) and its upsert can silently fail. The calendar and quotes
// pages actually read the lightweight projection tables, so a status change
// must land there too or a sold job can vanish from the queue on next sync.
// vf_quotes is included because the calendar also reads sold jobs from it.
export async function patchEntriesStatus(params: {
  id: string;
  status: string;
  calendarHidden?: boolean;
  queueRank?: number | null;
  workspaceId?: string;
}) {
  if (!supabaseConfigured || !supabase) return { ok: false as const, reason: "supabase_not_configured" as const };
  const workspaceId = resolveWorkspaceId(params.workspaceId);
  if (!workspaceId) return { ok: false as const, reason: "no_workspace" as const };

  const nowMs = Date.now();
  const patch: Record<string, any> = {
    status: params.status,
    updated_at: new Date(nowMs).toISOString(),
    updated_at_ms: nowMs
  };
  if (params.calendarHidden !== undefined) patch.calendar_hidden = params.calendarHidden;
  if (params.queueRank !== undefined) patch.queue_rank = params.queueRank;

  let wrote = false;
  const { updated_at_ms: _ms, ...quotePatch } = patch;
  for (const [table, idColumn, values] of [
    ["calendar_entries", "draft_id", patch],
    ["quotes_entries", "draft_id", patch],
    ["vf_quotes", "id", quotePatch]
  ] as const) {
    try {
      const { error } = await supabase
        .from(table)
        .update(values)
        .eq("workspace_id", workspaceId)
        .eq(idColumn, params.id);
      if (!error) wrote = true;
    } catch {
      // best-effort per table
    }
  }
  return wrote ? ({ ok: true as const }) : ({ ok: false as const, reason: "error" as const });
}

type QuotesEntryRow = {
  draft_id: string;
  updated_at?: string;
  created_at_ms?: number;
  updated_at_ms?: number;
  status?: string | null;
  calendar_hidden?: boolean | null;
  scheduled_iso?: string | null;
  scheduled_at?: string | null;
  install_date?: string | null;
  start_date?: string | null;
  labor_days?: number | null;
  queue_rank?: number | null;
  estimate_assignee?: string | null;
  customer_name?: string | null;
  title?: string | null;
  phone_number?: string | null;
  project_address?: string | null;
  selected_style_name?: string | null;
  project_photo_url?: string | null;
  preinstall_count?: number | null;
  totals?: any;
  job_tasks?: any;
  job_task_snooze?: any;
};

export async function fetchQuotesEntries(params?: { workspaceId?: string; limit?: number; sinceMs?: number | null }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, drafts: [] as any[] };
  const workspaceId = resolveWorkspaceId(params?.workspaceId);
  const defaultWorkspaceId = String(DEFAULT_WORKSPACE_ID || "").trim();
  const legacyWorkspaceId = String(LEGACY_WORKSPACE_ID || "").trim();
  const limit = Number((params as any)?.limit);
  const take = Number.isFinite(limit) && limit > 0 ? Math.min(6000, Math.max(50, limit)) : 900;

  try {
    const selectCols =
      "draft_id,updated_at,created_at_ms,updated_at_ms,status,calendar_hidden,scheduled_iso,scheduled_at,install_date,start_date,labor_days,queue_rank,estimate_assignee,customer_name,title,phone_number,project_address,selected_style_name,project_photo_url,preinstall_count,totals,job_tasks,job_task_snooze";

    const sinceMs = params?.sinceMs ?? null;
    const rangeFilter =
      sinceMs == null
        ? null
        : [
            `updated_at.gte.${new Date(sinceMs).toISOString()}`,
            `updated_at_ms.gte.${sinceMs}`,
            `created_at_ms.gte.${sinceMs}`,
            "status.eq.sold",
            upcomingScheduledFilter()
          ].join(",");

    const PAGE = 1000;
    const fetchForWorkspace = async (wid: string) => {
      // Paginate past Supabase's per-request row cap so large workspaces load fully.
      const rows: QuotesEntryRow[] = [];
      for (let from = 0; rows.length < take; from += PAGE) {
        const base = supabase.from("quotes_entries").select(selectCols).eq("workspace_id", wid);
        const res = await (rangeFilter ? base.or(rangeFilter) : base)
          .order("updated_at", { ascending: false })
          // Deterministic tiebreaker: rows sharing updated_at (or with NULL
          // updated_at) must not drift between pages or .range() can skip them.
          .order("draft_id", { ascending: true })
          .range(from, Math.min(from + PAGE, take) - 1);
        if ((res as any)?.error) {
          // Keep rows already fetched when a later page fails.
          if (rows.length > 0) break;
          throw (res as any).error;
        }
        const page = ((res as any)?.data ?? []) as QuotesEntryRow[];
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      return rows;
    };

    const fallbackWorkspaces = Array.from(
      new Set(
        [defaultWorkspaceId, legacyWorkspaceId]
          .map((w) => String(w || "").trim())
          .filter((w) => Boolean(w) && w !== workspaceId)
      )
    );

    const [primaryRows, ...fallbackRowsList] = await Promise.all([
      fetchForWorkspace(workspaceId),
      ...fallbackWorkspaces.map((wid) => fetchForWorkspace(wid).catch(() => [] as QuotesEntryRow[]))
    ]);
    let allRows = primaryRows;
    for (const rows of fallbackRowsList) {
      allRows = [...rows, ...allRows];
    }

    const out = allRows
      .map((r) => {
        const id = String((r as any)?.draft_id || "");
        if (!id || isAppRecord(id)) return null;
        const updatedAtMs = Number((r as any)?.updated_at_ms);
        const createdAtMs = Number((r as any)?.created_at_ms);
        return {
          id,
          createdAt: Number.isFinite(createdAtMs) && createdAtMs > 0 ? createdAtMs : undefined,
          updatedAt: Number.isFinite(updatedAtMs) && updatedAtMs > 0 ? updatedAtMs : undefined,
          status: (r as any)?.status ?? undefined,
          calendarHidden: (r as any)?.calendar_hidden ?? undefined,
          scheduledAt: (r as any)?.scheduled_at ?? (r as any)?.scheduled_iso ?? undefined,
          installDate: (r as any)?.install_date ?? undefined,
          startDate: (r as any)?.start_date ?? undefined,
          laborDays: (r as any)?.labor_days ?? undefined,
          queueRank: (r as any)?.queue_rank ?? undefined,
          estimateAssignee: (r as any)?.estimate_assignee ?? undefined,
          customerName: (r as any)?.customer_name ?? undefined,
          title: (r as any)?.title ?? undefined,
          phoneNumber: (r as any)?.phone_number ?? undefined,
          projectAddress: (r as any)?.project_address ?? undefined,
          selectedStyle: (r as any)?.selected_style_name ? { name: (r as any)?.selected_style_name } : undefined,
          projectPhotoUrl: (r as any)?.project_photo_url ?? undefined,
          preInstallCount: typeof (r as any)?.preinstall_count === "number" ? Math.max(0, (r as any).preinstall_count) : undefined,
          totals: (r as any)?.totals ?? undefined,
          jobTasks: (r as any)?.job_tasks ?? undefined,
          jobTaskSnooze: (r as any)?.job_task_snooze ?? undefined
        } as any;
      })
      .filter(Boolean);

    const byId = new Map<string, any>();
    const ts = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
    for (const d of out as any[]) {
      const id = String((d as any)?.id || "");
      if (!id) continue;
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, d);
        continue;
      }
      const prevTs = ts(prev);
      const nextTs = ts(d);
      if (nextTs > prevTs) byId.set(id, d);
    }

    const merged = Array.from(byId.values()).sort((a, b) => ts(b) - ts(a));
    const capped = merged.slice(0, take);
    return { ok: true as const, drafts: capped as any[] };
  } catch (e: any) {
    const msg = String(e?.message || e || "");
    if (msg.toLowerCase().includes("relation") && msg.toLowerCase().includes("does not exist")) {
      return { ok: false as const, reason: "missing_relation" as const, drafts: [] as any[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, drafts: [] as any[] };
  }
}

export async function deleteDraftRemote(params: { id: string; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const };
  const workspaceId = resolveWorkspaceId(params.workspaceId);

  try {
    const { error } = await supabase
      .from("drafts")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("draft_id", params.id);
    if (error) throw error;
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e };
  }
}

export async function fetchDrafts(params?: { workspaceId?: string; limit?: number }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, drafts: [] as any[] };
  const workspaceId = resolveWorkspaceId(params?.workspaceId);
  const defaultWorkspaceId = String(DEFAULT_WORKSPACE_ID || "").trim();
  const legacyWorkspaceId = String(LEGACY_WORKSPACE_ID || "").trim();
  const limit = Number((params as any)?.limit);

  try {
    const take = Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.min(6000, limit)) : 900;

    const PAGE = 1000;
    const fetchForWorkspace = async (wid: string) => {
      // Paginate past Supabase's per-request row cap so large workspaces load fully.
      const rows: any[] = [];
      for (let from = 0; rows.length < take; from += PAGE) {
        const { data, error } = await supabase
          .from("drafts")
          .select("draft_id, draft, updated_at")
          .eq("workspace_id", wid)
          .order("updated_at", { ascending: false })
          // Deterministic tiebreaker so equal/NULL updated_at rows can't drift
          // between pages and get skipped by .range() pagination.
          .order("draft_id", { ascending: true })
          .range(from, Math.min(from + PAGE, take) - 1);
        if (error) {
          // Keep rows already fetched when a later page fails.
          if (rows.length > 0) break;
          throw error;
        }
        const page = (data ?? []) as any[];
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      return rows;
    };

    const fallbackWorkspaces = Array.from(
      new Set(
        [defaultWorkspaceId, legacyWorkspaceId]
          .map((w) => String(w || "").trim())
          .filter((w) => Boolean(w) && w !== workspaceId)
      )
    );

    const [primaryRows, ...fallbackRowsList] = await Promise.all([
      fetchForWorkspace(workspaceId),
      ...fallbackWorkspaces.map((wid) => fetchForWorkspace(wid).catch(() => [] as any[]))
    ]);
    let allRows = primaryRows;
    for (const rows of fallbackRowsList) {
      allRows = [...rows, ...allRows];
    }

    const mapped = allRows
      .map((r: any) => {
        const d = r?.draft ?? {};
        const id = String(r?.draft_id ?? d?.id ?? "");
        const updatedAt = (() => {
          const raw = String(r?.updated_at ?? "");
          if (!raw) return undefined;
          const ms = Date.parse(raw);
          return Number.isFinite(ms) ? ms : undefined;
        })();
        return { ...d, id, ...(typeof updatedAt === "number" ? { updatedAt } : {}) };
      })
      .filter((d: any) => {
        const id = String((d as any)?.id || "");
        if (!id) return false;
        if (RESERVED_DRAFT_IDS.has(id)) return false;
        const kind = String((d as any)?.kind || "");
        if (kind === "calendar_blockouts" || kind === "calendar_tasks" || kind === "price_sheet") return false;
        return true;
      });

    const byId = new Map<string, any>();
    const ts = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
    for (const d of mapped as any[]) {
      const id = String((d as any)?.id || "");
      if (!id) continue;
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, d);
        continue;
      }
      const prevTs = ts(prev);
      const nextTs = ts(d);
      if (nextTs > prevTs) byId.set(id, d);
    }

    const merged = Array.from(byId.values()).sort((a, b) => ts(b) - ts(a));
    return { ok: true as const, drafts: merged.slice(0, take) };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, drafts: [] as any[] };
  }
}

export async function fetchDraftIndex(params?: { workspaceId?: string; limit?: number }) {
  return fetchIdIndex("drafts", params);
}

// Strict: a partial list would make callers treat the absent ids as unsynced.
export async function fetchQuotesEntryIds(params?: { workspaceId?: string; limit?: number }) {
  return fetchIdIndex("quotes_entries", { ...params, strict: true });
}

async function fetchIdIndex(
  table: "drafts" | "quotes_entries",
  params?: { workspaceId?: string; limit?: number; strict?: boolean }
) {
  const strict = Boolean(params?.strict);
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, ids: [] as string[] };
  const workspaceId = resolveWorkspaceId(params?.workspaceId);
  const defaultWorkspaceId = String(DEFAULT_WORKSPACE_ID || "").trim();
  const legacyWorkspaceId = String(LEGACY_WORKSPACE_ID || "").trim();
  const limit = Number((params as any)?.limit);
  const take = Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.min(6000, limit)) : 6000;

  try {
    const PAGE = 1000;
    const fetchForWorkspace = async (wid: string) => {
      const ids: string[] = [];
      for (let from = 0; ids.length < take; from += PAGE) {
        const { data, error } = await supabase
          .from(table)
          .select("draft_id")
          .eq("workspace_id", wid)
          .order("draft_id", { ascending: true })
          .range(from, Math.min(from + PAGE, take) - 1);
        if (error) {
          if (ids.length > 0 && !strict) break;
          throw error;
        }
        const page = (data ?? []) as any[];
        for (const r of page) {
          const id = String((r as any)?.draft_id || "").trim();
          if (id) ids.push(id);
        }
        if (page.length < PAGE) break;
      }
      return ids;
    };

    const fallbackWorkspaces = Array.from(
      new Set(
        [defaultWorkspaceId, legacyWorkspaceId]
          .map((w) => String(w || "").trim())
          .filter((w) => Boolean(w) && w !== workspaceId)
      )
    );

    const [primaryIds, ...fallbackIdLists] = await Promise.all([
      fetchForWorkspace(workspaceId),
      ...fallbackWorkspaces.map((wid) => fetchForWorkspace(wid).catch((e) => {
        if (strict) throw e;
        return [] as string[];
      }))
    ]);

    const seen = new Set<string>();
    for (const id of [...fallbackIdLists.flat(), ...primaryIds]) {
      if (!id || RESERVED_DRAFT_IDS.has(id)) continue;
      seen.add(id);
    }
    return { ok: true as const, ids: Array.from(seen).slice(0, take) };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, ids: [] as string[] };
  }
}

export async function fetchDraftsByIds(params: { ids: string[]; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, drafts: [] as any[] };
  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const defaultWorkspaceId = String(DEFAULT_WORKSPACE_ID || "").trim();
  const legacyWorkspaceId = String(LEGACY_WORKSPACE_ID || "").trim();
  const ids = (Array.isArray(params.ids) ? params.ids : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (ids.length === 0) return { ok: true as const, drafts: [] as any[] };

  try {
    const workspaceIds = Array.from(
      new Set([workspaceId, defaultWorkspaceId, legacyWorkspaceId].map((w) => String(w || "").trim()).filter(Boolean))
    );

    const CHUNK = 200;
    const rows: any[] = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const { data, error } = await supabase
        .from("drafts")
        .select("draft_id, draft, updated_at")
        .in("workspace_id", workspaceIds)
        .in("draft_id", chunk);
      if (error) {
        if (rows.length > 0) break;
        throw error;
      }
      rows.push(...((data ?? []) as any[]));
    }

    const mapped = rows
      .map((r: any) => {
        const d = r?.draft ?? {};
        const id = String(r?.draft_id ?? d?.id ?? "");
        const updatedAt = (() => {
          const raw = String(r?.updated_at ?? "");
          if (!raw) return undefined;
          const ms = Date.parse(raw);
          return Number.isFinite(ms) ? ms : undefined;
        })();
        return { ...d, id, ...(typeof updatedAt === "number" ? { updatedAt } : {}) };
      })
      .filter((d: any) => {
        const id = String((d as any)?.id || "");
        if (!id) return false;
        if (RESERVED_DRAFT_IDS.has(id)) return false;
        const kind = String((d as any)?.kind || "");
        if (kind === "calendar_blockouts" || kind === "calendar_tasks" || kind === "price_sheet") return false;
        return true;
      });

    // Dedupe across workspaces by id keeping the newest.
    const byId = new Map<string, any>();
    const ts = (d: any) => Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
    for (const d of mapped) {
      const id = String(d?.id || "");
      const prev = byId.get(id);
      if (!prev || ts(d) > ts(prev)) byId.set(id, d);
    }
    return { ok: true as const, drafts: Array.from(byId.values()) };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, drafts: [] as any[] };
  }
}

export async function fetchDraft(params: { id: string; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, draft: null as any };
  const workspaceId = resolveWorkspaceId(params.workspaceId);

  const sid = String(params.id || "");
  if (RESERVED_DRAFT_IDS.has(sid)) {
    // These are used as internal app records, not user-facing drafts.
    // Use fetchDraft only for internal consumers in that case.
  }

  try {
    const { data, error } = await supabase
      .from("drafts")
      .select("draft_id, draft")
      .eq("workspace_id", workspaceId)
      .eq("draft_id", params.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return { ok: true as const, draft: null as any };

    const d = (data as any).draft ?? {};
    const id = String((data as any).draft_id ?? d?.id ?? "");
    const updatedAt = (() => {
      const raw = String((data as any)?.updated_at ?? "");
      if (!raw) return undefined;
      const ms = Date.parse(raw);
      return Number.isFinite(ms) ? ms : undefined;
    })();
    if (RESERVED_DRAFT_IDS.has(id)) {
      // Still return it (calendar uses fetchDraft for these), but ensure id is stable.
      return { ok: true as const, draft: { ...d, id, ...(typeof updatedAt === "number" ? { updatedAt } : {}) } };
    }
    const kind = String((d as any)?.kind || "");
    if (kind === "calendar_blockouts" || kind === "calendar_tasks") {
      return { ok: true as const, draft: { ...d, id, ...(typeof updatedAt === "number" ? { updatedAt } : {}) } };
    }
    return { ok: true as const, draft: { ...d, id, ...(typeof updatedAt === "number" ? { updatedAt } : {}) } };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, draft: null as any };
  }
}

type CalendarEntryRow = {
  draft_id: string;
  updated_at?: string;
  // denormalized fields
  created_at_ms?: number;
  updated_at_ms?: number;
  status?: string;
  calendar_hidden?: boolean;
  scheduled_iso?: string | null;
  install_date?: string | null;
  start_date?: string | null;
  hold_date?: string | null;
  labor_days?: number | null;
  queue_rank?: number | null;
  allow_saturday?: boolean | null;
  allow_sunday?: boolean | null;
  estimate_assignee?: string | null;
  customer_name?: string | null;
  title?: string | null;
  project_address?: string | null;
  selected_style?: any;
};

export async function fetchCalendarEntries(params: {
  windowStartIso: string;
  windowEndIso: string;
  workspaceId?: string;
  soldLimit?: number;
}) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, drafts: [] as any[] };
  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const soldLimit = Number(params.soldLimit);
  const soldTake = Number.isFinite(soldLimit) && soldLimit > 0 ? Math.min(600, Math.max(50, soldLimit)) : 600;

  try {
    const selectColsWithPhone =
      "draft_id,updated_at,created_at_ms,updated_at_ms,status,calendar_hidden,scheduled_iso,scheduled_day,scheduled_at,install_date,start_date,hold_date,labor_days,queue_rank,allow_saturday,allow_sunday,estimate_assignee,customer_name,title,phone_number,project_address,selected_style";
    const selectColsNoPhone =
      "draft_id,updated_at,created_at_ms,updated_at_ms,status,calendar_hidden,scheduled_iso,scheduled_day,scheduled_at,install_date,start_date,hold_date,labor_days,queue_rank,allow_saturday,allow_sunday,estimate_assignee,customer_name,title,project_address,selected_style";

    const fetchAll = async (selectCols: string, hasScheduledDay: boolean) => {
      const [windowRes, soldRes, unscheduledRes] = await Promise.all([
        supabase
          .from("calendar_entries")
          .select(selectCols)
          .eq("workspace_id", workspaceId)
          .in("status", ["estimate", "pending", "sold", "complete"])
          .gte(hasScheduledDay ? "scheduled_day" : "scheduled_iso", params.windowStartIso)
          .lte(hasScheduledDay ? "scheduled_day" : "scheduled_iso", params.windowEndIso),
        supabase
          .from("calendar_entries")
          .select(selectCols)
          .eq("workspace_id", workspaceId)
          .eq("status", "sold")
          .eq("calendar_hidden", false)
          .order("queue_rank", { ascending: true, nullsFirst: false })
          .order("updated_at", { ascending: false })
          .limit(soldTake),
        supabase
          .from("calendar_entries")
          .select(selectCols)
          .eq("workspace_id", workspaceId)
          .eq("status", "estimate")
          .eq("calendar_hidden", false)
          .is("scheduled_iso", null)
          .order("updated_at", { ascending: false })
          .limit(500)
      ]);
      if (windowRes.error) throw windowRes.error;
      if (soldRes.error) throw soldRes.error;
      if (unscheduledRes.error) throw unscheduledRes.error;
      return [windowRes, soldRes, unscheduledRes] as const;
    };

    let windowRes: any;
    let soldRes: any;
    let unscheduledRes: any;
    try {
      [windowRes, soldRes, unscheduledRes] = await fetchAll(selectColsWithPhone, true);
    } catch (e: any) {
      const msg = String(e?.message || e || "").toLowerCase();
      const missingPhone = msg.includes("phone_number") && (msg.includes("column") || msg.includes("field") || msg.includes("does not exist"));
      const missingScheduledDay = msg.includes("scheduled_day") && (msg.includes("column") || msg.includes("field") || msg.includes("does not exist"));
      const missingScheduledAt = msg.includes("scheduled_at") && (msg.includes("column") || msg.includes("field") || msg.includes("does not exist"));
      if (missingPhone || missingScheduledDay || missingScheduledAt) {
        // Fall back to legacy table schemas by reducing selected columns and filtering on scheduled_iso.
        const legacyColsWithPhone =
          "draft_id,updated_at,created_at_ms,updated_at_ms,status,calendar_hidden,scheduled_iso,install_date,start_date,hold_date,labor_days,queue_rank,allow_saturday,allow_sunday,estimate_assignee,customer_name,title,phone_number,project_address,selected_style";
        const legacyColsNoPhone =
          "draft_id,updated_at,created_at_ms,updated_at_ms,status,calendar_hidden,scheduled_iso,install_date,start_date,hold_date,labor_days,queue_rank,allow_saturday,allow_sunday,estimate_assignee,customer_name,title,project_address,selected_style";

        if (missingPhone) {
          [windowRes, soldRes, unscheduledRes] = await fetchAll(legacyColsNoPhone, false);
        } else {
          [windowRes, soldRes, unscheduledRes] = await fetchAll(legacyColsWithPhone, false);
        }
      } else {
        throw e;
      }
    }

    const rows = [...(windowRes.data ?? []), ...(soldRes.data ?? []), ...(unscheduledRes.data ?? [])] as CalendarEntryRow[];

    const byId = new Map<string, any>();
    for (const r of rows) {
      const id = String((r as any)?.draft_id || "");
      if (!id) continue;
      const updatedAtMs = Number((r as any)?.updated_at_ms);
      const next = {
        id,
        createdAt: Number((r as any)?.created_at_ms) || undefined,
        updatedAt: Number.isFinite(updatedAtMs) && updatedAtMs > 0 ? updatedAtMs : undefined,
        status: (r as any)?.status ?? undefined,
        calendarHidden: (r as any)?.calendar_hidden ?? undefined,
        scheduledAt: (r as any)?.scheduled_at ?? (r as any)?.scheduled_iso ?? undefined,
        installDate: (r as any)?.install_date ?? undefined,
        startDate: (r as any)?.start_date ?? undefined,
        holdDate: (r as any)?.hold_date ?? undefined,
        laborDays: (r as any)?.labor_days ?? undefined,
        queueRank: (r as any)?.queue_rank ?? undefined,
        allowSaturday: (r as any)?.allow_saturday ?? undefined,
        allowSunday: (r as any)?.allow_sunday ?? undefined,
        estimateAssignee: (r as any)?.estimate_assignee ?? undefined,
        customerName: (r as any)?.customer_name ?? undefined,
        title: (r as any)?.title ?? undefined,
        phoneNumber: (r as any)?.phone_number ?? undefined,
        projectAddress: (r as any)?.project_address ?? undefined,
        selectedStyle: (r as any)?.selected_style ?? undefined
      };

      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, next);
        continue;
      }
      const p = Number(prev?.updatedAt ?? prev?.createdAt ?? 0) || 0;
      const n = Number(next?.updatedAt ?? next?.createdAt ?? 0) || 0;
      if (n >= p) byId.set(id, next);
    }

    return { ok: true as const, drafts: Array.from(byId.values()) };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, drafts: [] as any[] };
  }
}

export async function uploadDraftPhoto(params: {
  draftId: string;
  file: File | Blob;
  filename?: string;
  kind: "project" | "preinstall";
  workspaceId?: string;
}) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, url: "", path: "" };
  const workspaceId = resolveWorkspaceId(params.workspaceId);

  try {
    const ts = Date.now();
    const ext = (() => {
      const raw = String(params.filename || "");
      const m = raw.toLowerCase().match(/\.([a-z0-9]+)$/);
      return m ? m[1] : "jpg";
    })();

    const filenameBase = params.filename
      ? String(params.filename).replace(/[^a-zA-Z0-9._-]/g, "_")
      : `${params.kind}-${ts}.${ext}`;

    const path = `${workspaceId}/${params.draftId}/${params.kind}/${ts}-${filenameBase}`;

    const { error } = await supabase
      .storage
      .from(DRAFT_PHOTOS_BUCKET)
      .upload(path, params.file, {
        upsert: true,
        contentType: (params.file as any)?.type || undefined
      });
    if (error) throw error;

    const pub = supabase.storage.from(DRAFT_PHOTOS_BUCKET).getPublicUrl(path);
    const url = String(pub?.data?.publicUrl || "");
    if (!url) throw new Error("No publicUrl returned.");

    return { ok: true as const, url, path };
  } catch (e) {
    return { ok: false as const, reason: "error" as const, error: e, url: "", path: "" };
  }
}

// Which sold jobs have started, and when. The calendar's lists don't carry it.
export async function fetchStarts(ids: string[]): Promise<Map<string, { queueLocked?: boolean; queueLockedAt?: number }> | null> {
  if (!supabaseConfigured || !ids.length) return null;
  const { data, error } = await supabase
    .from("drafts")
    .select("draft_id,queueLocked:draft->queueLocked,queueLockedAt:draft->queueLockedAt")
    .eq("workspace_id", resolveWorkspaceId())
    .in("draft_id", ids);
  return error ? null : new Map((data as any[]).map((r) => [String(r.draft_id), { queueLocked: r.queueLocked ?? undefined, queueLockedAt: r.queueLockedAt ?? undefined }]));
}
