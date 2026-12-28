import { combinePreInstall, hasPreInstall } from "./preInstallPhotos";
import { DEFAULT_WORKSPACE_ID, isAppRecord, resolveWorkspaceId } from "@/lib/draftsStore";
import { upcomingScheduledFilter } from "@/lib/quotesRange";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

function isMissingRelationError(e: any) {
  const msg = String(e?.message || e || "").toLowerCase();
  return msg.includes("relation") && msg.includes("does not exist");
}

export async function fetchCanonicalQuoteById(params: { quoteId: string; workspaceId?: string }) {
  const id = String(params.quoteId || "").trim();
  if (!id) return { ok: true as const, quote: null as any };
  const res = await fetchCanonicalQuotesByIds({ quoteIds: [id], workspaceId: params.workspaceId });
  if (!(res as any)?.ok) return { ok: false as const, reason: (res as any)?.reason, error: (res as any)?.error, quote: null as any };
  const q = Array.isArray((res as any).quotes) ? (res as any).quotes[0] : null;
  return { ok: true as const, quote: q || null };
}

function isMissingColumnError(e: any) {
  const msg = String(e?.message || e || "").toLowerCase();
  return msg.includes("column") && msg.includes("does not exist");
}

function parseUpdatedAtMs(updatedAt: unknown) {
  const raw = String(updatedAt || "");
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function hasMeaningfulDetailPayload(d: any) {
  try {
    if (!d || typeof d !== "object") return false;
    if (Array.isArray((d as any).segments) && (d as any).segments.length > 0) return true;
    if (Array.isArray((d as any).items) && (d as any).items.length > 0) return true;
    if (Array.isArray((d as any).comboCards) && (d as any).comboCards.length > 0) return true;
    if ((d as any).fenceBuilder && typeof (d as any).fenceBuilder === "object" && Object.keys((d as any).fenceBuilder || {}).length > 0) return true;
    if ((d as any).materialsDetails && typeof (d as any).materialsDetails === "object" && Object.keys((d as any).materialsDetails || {}).length > 0) return true;
    if (Array.isArray((d as any).takeoffManualItems) && (d as any).takeoffManualItems.length > 0) return true;
    if (Array.isArray((d as any).takeoffPerPanelAddons) && (d as any).takeoffPerPanelAddons.length > 0) return true;
    if ((d as any).takeoffUnitPriceOverrides && typeof (d as any).takeoffUnitPriceOverrides === "object" && Object.keys((d as any).takeoffUnitPriceOverrides || {}).length > 0) return true;
    if ((d as any).materialUnitPrices && typeof (d as any).materialUnitPrices === "object" && Object.keys((d as any).materialUnitPrices || {}).length > 0) return true;
    if ((d as any).contract && typeof (d as any).contract === "object" && Object.keys((d as any).contract || {}).length > 0) return true;
    return false;
  } catch {
    return false;
  }
}

export type CanonicalQuoteRow = {
  id: string;
  data?: any;
  updated_at?: string;
  created_at?: string;
  status?: string | null;
  calendar_hidden?: boolean | null;
  queue_rank?: number | null;
  labor_days?: number | null;
  original_labor_days?: number | null;
  allow_saturday?: boolean | null;
  allow_sunday?: boolean | null;
  hold_date?: string | null;
  estimate_assignee?: string | null;
  customer_name?: string | null;
  phone_number?: string | null;
  project_address?: string | null;
  title?: string | null;
  selected_style?: any;
  totals?: any;
};

export type CanonicalQuoteSummaryRow = {
  id: string;
  updated_at?: string;
  created_at?: string;
  status?: string | null;
  calendar_hidden?: boolean | null;
  queue_rank?: number | null;
  labor_days?: number | null;
  original_labor_days?: number | null;
  allow_saturday?: boolean | null;
  allow_sunday?: boolean | null;
  hold_date?: string | null;
  estimate_assignee?: string | null;
  customer_name?: string | null;
  phone_number?: string | null;
  project_address?: string | null;
  title?: string | null;
  selected_style?: any;
  totals?: any;
  scheduled_at?: string | null;
  project_photo_url?: string | null;
  preinstall_count?: number | null;
};

export async function fetchCanonicalQuoteSummaries(params?: { workspaceId?: string; limit?: number; sinceMs?: number | null }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, quotes: [] as any[] };

  const workspaceId = resolveWorkspaceId(params?.workspaceId);
  const limit = Number(params?.limit);
  const take = Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.min(6000, limit)) : 900;

  try {
    const selectSummaryCore =
      "id,updated_at,created_at,status,calendar_hidden,queue_rank,labor_days,original_labor_days,allow_saturday,allow_sunday,hold_date,estimate_assignee,customer_name,phone_number,project_address,title,selected_style,totals";
    const selectSummaryFull = `${selectSummaryCore},scheduled_at,project_photo_url,preinstall_count`;
    const selectMinimal = "id,updated_at,created_at,status";

    let supportsExtended = true;
    let activeSelect = selectSummaryFull;

    const sinceMs = params?.sinceMs ?? null;
    // created_at is the row's first sync time here, not the quote's creation
    // date, so the created-date match relies on quotes_entries instead.
    const rangeFilter = () =>
      [
        `updated_at.gte.${new Date(sinceMs ?? 0).toISOString()}`,
        "status.eq.sold",
        ...(supportsExtended ? [upcomingScheduledFilter()] : [])
      ].join(",");

    const fetchPage = async (from: number, to: number): Promise<any[]> => {
      for (;;) {
        const base = supabase.from("vf_quotes").select(activeSelect).eq("workspace_id", workspaceId);
        const res = await (sinceMs == null ? base : base.or(rangeFilter()))
          .order("updated_at", { ascending: false })
          // Deterministic tiebreaker: rows sharing updated_at must not drift
          // between pages or .range() pagination can skip them.
          .order("id", { ascending: true })
          .range(from, to);
        if (!res?.error) return ((res as any)?.data ?? []) as any[];
        if (isMissingColumnError(res.error)) {
          if (activeSelect === selectSummaryFull) {
            supportsExtended = false;
            activeSelect = selectSummaryCore;
            continue;
          }
          if (activeSelect === selectSummaryCore) {
            activeSelect = selectMinimal;
            continue;
          }
        }
        throw res.error;
      }
    };

    // Paginate past Supabase's per-request row cap so large workspaces load fully.
    const PAGE = 1000;
    const rows: any[] = [];
    for (let from = 0; rows.length < take; from += PAGE) {
      let page: any[];
      try {
        page = await fetchPage(from, Math.min(from + PAGE, take) - 1);
      } catch (e) {
        // Keep rows already fetched when a later page fails; partial results
        // merged with other sources beat returning nothing.
        if (rows.length > 0) break;
        throw e;
      }
      rows.push(...page);
      if (page.length < PAGE) break;
    }

    const rowsCapped = rows.slice(0, take) as CanonicalQuoteSummaryRow[];
    const mapped = rowsCapped
      .map((r) => {
        const id = String((r as any)?.id || "");
        if (!id || isAppRecord(id)) return null;

        const updatedAtMs = parseUpdatedAtMs((r as any)?.updated_at);
        const createdAtMs = parseUpdatedAtMs((r as any)?.created_at) || updatedAtMs;

        const merged: any = {
          id,
          ...(updatedAtMs > 0 ? { updatedAt: updatedAtMs } : {}),
          ...(createdAtMs > 0 ? { createdAt: createdAtMs } : {})
        };

        if ((r as any).status != null) merged.status = (r as any).status;
        if ((r as any).calendar_hidden != null) merged.calendarHidden = (r as any).calendar_hidden;
        if ((r as any).queue_rank != null) merged.queueRank = (r as any).queue_rank;
        if ((r as any).labor_days != null) merged.laborDays = (r as any).labor_days;
        if ((r as any).original_labor_days != null) merged.originalLaborDays = (r as any).original_labor_days;
        if ((r as any).allow_saturday != null) merged.allowSaturday = (r as any).allow_saturday;
        if ((r as any).allow_sunday != null) merged.allowSunday = (r as any).allow_sunday;
        if ((r as any).hold_date != null) merged.holdDate = (r as any).hold_date;
        if ((r as any).estimate_assignee != null) merged.estimateAssignee = (r as any).estimate_assignee;
        if ((r as any).customer_name != null) merged.customerName = (r as any).customer_name;
        if ((r as any).phone_number != null) merged.phoneNumber = (r as any).phone_number;
        if ((r as any).project_address != null) merged.projectAddress = (r as any).project_address;
        if ((r as any).title != null) merged.title = (r as any).title;
        if ((r as any).selected_style != null) merged.selectedStyle = (r as any).selected_style;
        if ((r as any).totals != null) merged.totals = (r as any).totals;
        if ((r as any).scheduled_at != null) merged.scheduledAt = (r as any).scheduled_at;
        if ((r as any).project_photo_url != null) merged.projectPhotoUrl = (r as any).project_photo_url;
        if ((r as any).preinstall_count != null) merged.preInstallCount = (r as any).preinstall_count;

        return merged;
      })
      .filter(Boolean);

    return { ok: true as const, quotes: mapped as any[], supportsExtended };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, quotes: [] as any[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, quotes: [] as any[] };
  }
}

export async function fetchCanonicalQuoteSummariesByIds(params: { quoteIds: string[]; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, quotes: [] as any[] };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const ids = (Array.isArray(params.quoteIds) ? params.quoteIds : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (ids.length === 0) return { ok: true as const, quotes: [] as any[] };

  try {
    const selectSummaryCore =
      "id,updated_at,created_at,status,calendar_hidden,queue_rank,labor_days,original_labor_days,allow_saturday,allow_sunday,hold_date,estimate_assignee,customer_name,phone_number,project_address,title,selected_style,totals";
    const selectSummaryFull = `${selectSummaryCore},scheduled_at,project_photo_url,preinstall_count`;

    let supportsExtended = true;

    let res: any;
    try {
      res = await supabase
        .from("vf_quotes")
        .select(selectSummaryFull)
        .eq("workspace_id", workspaceId)
        .in("id", ids);
      if (res?.error) throw res.error;
    } catch (e: any) {
      if (isMissingColumnError(e)) {
        supportsExtended = false;
        try {
          res = await supabase
            .from("vf_quotes")
            .select(selectSummaryCore)
            .eq("workspace_id", workspaceId)
            .in("id", ids);
          if (res?.error) throw res.error;
        } catch (e2: any) {
          if (isMissingColumnError(e2)) {
            res = await supabase
              .from("vf_quotes")
              .select("id,updated_at,created_at,status")
              .eq("workspace_id", workspaceId)
              .in("id", ids);
            if (res?.error) throw res.error;
          } else {
            throw e2;
          }
        }
      } else {
        throw e;
      }
    }

    const rows = ((res as any)?.data ?? []) as CanonicalQuoteSummaryRow[];
    const mapped = rows
      .map((r) => {
        const id = String((r as any)?.id || "");
        if (!id || isAppRecord(id)) return null;

        const updatedAtMs = parseUpdatedAtMs((r as any)?.updated_at);
        const createdAtMs = parseUpdatedAtMs((r as any)?.created_at) || updatedAtMs;

        const merged: any = {
          id,
          ...(updatedAtMs > 0 ? { updatedAt: updatedAtMs } : {}),
          ...(createdAtMs > 0 ? { createdAt: createdAtMs } : {})
        };

        if ((r as any).status != null) merged.status = (r as any).status;
        if ((r as any).calendar_hidden != null) merged.calendarHidden = (r as any).calendar_hidden;
        if ((r as any).queue_rank != null) merged.queueRank = (r as any).queue_rank;
        if ((r as any).labor_days != null) merged.laborDays = (r as any).labor_days;
        if ((r as any).original_labor_days != null) merged.originalLaborDays = (r as any).original_labor_days;
        if ((r as any).allow_saturday != null) merged.allowSaturday = (r as any).allow_saturday;
        if ((r as any).allow_sunday != null) merged.allowSunday = (r as any).allow_sunday;
        if ((r as any).hold_date != null) merged.holdDate = (r as any).hold_date;
        if ((r as any).estimate_assignee != null) merged.estimateAssignee = (r as any).estimate_assignee;
        if ((r as any).customer_name != null) merged.customerName = (r as any).customer_name;
        if ((r as any).phone_number != null) merged.phoneNumber = (r as any).phone_number;
        if ((r as any).project_address != null) merged.projectAddress = (r as any).project_address;
        if ((r as any).title != null) merged.title = (r as any).title;
        if ((r as any).selected_style != null) merged.selectedStyle = (r as any).selected_style;
        if ((r as any).totals != null) merged.totals = (r as any).totals;
        if ((r as any).scheduled_at != null) merged.scheduledAt = (r as any).scheduled_at;
        if ((r as any).project_photo_url != null) merged.projectPhotoUrl = (r as any).project_photo_url;
        if ((r as any).preinstall_count != null) merged.preInstallCount = (r as any).preinstall_count;

        return merged;
      })
      .filter(Boolean);

    return { ok: true as const, quotes: mapped as any[], supportsExtended };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, quotes: [] as any[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, quotes: [] as any[] };
  }
}

export async function fetchCanonicalQuotes(params?: { workspaceId?: string; limit?: number }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, quotes: [] as any[] };

  const workspaceId = resolveWorkspaceId(params?.workspaceId);
  const limit = Number(params?.limit);
  const take = Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.min(2000, limit)) : 900;

  try {
    const selectAll =
      "id,updated_at,created_at,status,calendar_hidden,queue_rank,labor_days,original_labor_days,allow_saturday,allow_sunday,hold_date,estimate_assignee,customer_name,phone_number,project_address,title,selected_style,totals,data";

    let res: any;
    try {
      res = await supabase
        .from("vf_quotes")
        .select(selectAll)
        .eq("workspace_id", workspaceId)
        .order("updated_at", { ascending: false })
        .limit(take);

      if (res?.error) throw res.error;
    } catch (e: any) {
      if (isMissingColumnError(e)) {
        res = await supabase
          .from("vf_quotes")
          .select("id,updated_at,created_at,status,data")
          .eq("workspace_id", workspaceId)
          .order("updated_at", { ascending: false })
          .limit(take);
        if (res?.error) throw res.error;
      } else {
        throw e;
      }
    }

    const rows = ((res as any)?.data ?? []) as CanonicalQuoteRow[];

    const mapped = rows
      .map((r) => {
        const id = String((r as any)?.id || "");
        if (!id || isAppRecord(id)) return null;
        const data = (r as any)?.data && typeof (r as any).data === "object" ? (r as any).data : {};
        const updatedAtMs = Math.max(Number((data as any)?.updatedAt) || 0, parseUpdatedAtMs((r as any)?.updated_at));
        const createdAtMs = Number((data as any)?.createdAt) || parseUpdatedAtMs((r as any)?.created_at) || 0;

        const merged: any = {
          ...(data as any),
          id,
          ...(updatedAtMs > 0 ? { updatedAt: updatedAtMs } : {}),
          ...(createdAtMs > 0 ? { createdAt: createdAtMs } : {})
        };

        // Prefer first-class columns if present.
        if ((r as any).status != null) merged.status = (r as any).status;
        if ((r as any).calendar_hidden != null) merged.calendarHidden = (r as any).calendar_hidden;
        if ((r as any).queue_rank != null) merged.queueRank = (r as any).queue_rank;
        if ((r as any).labor_days != null) merged.laborDays = (r as any).labor_days;
        if ((r as any).original_labor_days != null) merged.originalLaborDays = (r as any).original_labor_days;
        if ((r as any).allow_saturday != null) merged.allowSaturday = (r as any).allow_saturday;
        if ((r as any).allow_sunday != null) merged.allowSunday = (r as any).allow_sunday;
        if ((r as any).hold_date != null) merged.holdDate = (r as any).hold_date;
        if ((r as any).estimate_assignee != null) merged.estimateAssignee = (r as any).estimate_assignee;
        if ((r as any).customer_name != null) merged.customerName = (r as any).customer_name;
        if ((r as any).phone_number != null) merged.phoneNumber = (r as any).phone_number;
        if ((r as any).project_address != null) merged.projectAddress = (r as any).project_address;
        if ((r as any).title != null) merged.title = (r as any).title;
        if ((r as any).selected_style != null) merged.selectedStyle = (r as any).selected_style;
        if ((r as any).totals != null) merged.totals = (r as any).totals;

        return merged;
      })
      .filter(Boolean);

    return { ok: true as const, quotes: mapped as any[] };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, quotes: [] as any[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, quotes: [] as any[] };
  }
}

export async function fetchCanonicalQuotesByIds(params: { quoteIds: string[]; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, quotes: [] as any[] };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const ids = (Array.isArray(params.quoteIds) ? params.quoteIds : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (ids.length === 0) return { ok: true as const, quotes: [] as any[] };

  try {
    const selectAll =
      "id,updated_at,created_at,status,calendar_hidden,queue_rank,labor_days,original_labor_days,allow_saturday,allow_sunday,hold_date,estimate_assignee,customer_name,phone_number,project_address,title,selected_style,totals,data";

    let res: any;
    try {
      res = await supabase
        .from("vf_quotes")
        .select(selectAll)
        .eq("workspace_id", workspaceId)
        .in("id", ids);
      if (res?.error) throw res.error;
    } catch (e: any) {
      if (isMissingColumnError(e)) {
        res = await supabase
          .from("vf_quotes")
          .select("id,updated_at,created_at,status,data")
          .eq("workspace_id", workspaceId)
          .in("id", ids);
        if (res?.error) throw res.error;
      } else {
        throw e;
      }
    }

    const rows = ((res as any)?.data ?? []) as CanonicalQuoteRow[];

    const mapped = rows
      .map((r) => {
        const id = String((r as any)?.id || "");
        if (!id || isAppRecord(id)) return null;
        const data = (r as any)?.data && typeof (r as any).data === "object" ? (r as any).data : {};
        const updatedAtMs = Math.max(Number((data as any)?.updatedAt) || 0, parseUpdatedAtMs((r as any)?.updated_at));
        const createdAtMs = Number((data as any)?.createdAt) || parseUpdatedAtMs((r as any)?.created_at) || 0;

        const merged: any = {
          ...(data as any),
          id,
          ...(updatedAtMs > 0 ? { updatedAt: updatedAtMs } : {}),
          ...(createdAtMs > 0 ? { createdAt: createdAtMs } : {})
        };

        if ((r as any).status != null) merged.status = (r as any).status;
        if ((r as any).calendar_hidden != null) merged.calendarHidden = (r as any).calendar_hidden;
        if ((r as any).queue_rank != null) merged.queueRank = (r as any).queue_rank;
        if ((r as any).labor_days != null) merged.laborDays = (r as any).labor_days;
        if ((r as any).original_labor_days != null) merged.originalLaborDays = (r as any).original_labor_days;
        if ((r as any).allow_saturday != null) merged.allowSaturday = (r as any).allow_saturday;
        if ((r as any).allow_sunday != null) merged.allowSunday = (r as any).allow_sunday;
        if ((r as any).hold_date != null) merged.holdDate = (r as any).hold_date;
        if ((r as any).estimate_assignee != null) merged.estimateAssignee = (r as any).estimate_assignee;
        if ((r as any).customer_name != null) merged.customerName = (r as any).customer_name;
        if ((r as any).phone_number != null) merged.phoneNumber = (r as any).phone_number;
        if ((r as any).project_address != null) merged.projectAddress = (r as any).project_address;
        if ((r as any).title != null) merged.title = (r as any).title;
        if ((r as any).selected_style != null) merged.selectedStyle = (r as any).selected_style;
        if ((r as any).totals != null) merged.totals = (r as any).totals;

        return merged;
      })
      .filter(Boolean);

    return { ok: true as const, quotes: mapped as any[] };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, quotes: [] as any[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, quotes: [] as any[] };
  }
}

export type CanonicalJobRow = {
  quote_id: string;
  start_date: string;
  duration_half_days: number;
};

export async function fetchCanonicalJobsByQuoteIds(params: { quoteIds: string[]; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, jobs: [] as CanonicalJobRow[] };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const quoteIds = (Array.isArray(params.quoteIds) ? params.quoteIds : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (quoteIds.length === 0) return { ok: true as const, jobs: [] as CanonicalJobRow[] };

  try {
    const res = await supabase
      .from("vf_jobs")
      .select("quote_id,start_date,duration_half_days")
      .eq("workspace_id", workspaceId)
      .in("quote_id", quoteIds);

    if ((res as any)?.error) throw (res as any).error;

    const rows = (((res as any)?.data ?? []) as any[]).map((r) => ({
      quote_id: String((r as any)?.quote_id || ""),
      start_date: String((r as any)?.start_date || "").slice(0, 10),
      duration_half_days: Math.max(1, Math.round(Number((r as any)?.duration_half_days) || 1))
    })) as CanonicalJobRow[];

    return { ok: true as const, jobs: rows.filter((r) => r.quote_id && r.start_date) };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, jobs: [] as CanonicalJobRow[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, jobs: [] as CanonicalJobRow[] };
  }
}

export async function upsertCanonicalQuote(params: { id: string; data: any; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const id = String(params.id || "").trim();
  let data = params.data && typeof params.data === "object" ? params.data : {};
  if (!id) return { ok: false as const, reason: "missing_params" as const };

  // Lists and the calendar hold copies with photos trimmed off. This replaces the
  // whole saved copy, so put back whatever the full draft has.
  try {
    const { data: row } = await supabase
      .from("drafts")
      .select("preInstallPhotos:draft->preInstallPhotos,preInstallRemoved:draft->preInstallRemoved")
      .eq("workspace_id", workspaceId)
      .eq("draft_id", id)
      .maybeSingle();
    if (hasPreInstall(row)) data = { ...data, ...combinePreInstall(data, row) };
  } catch {
    // save what we have
  }

  const toNum = (v: any) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const toIsoDay = (v: any) => {
    const s = String(v || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  };

  try {
    const includeData = hasMeaningfulDetailPayload(data);

    const payloadBase: any = {
      workspace_id: workspaceId || DEFAULT_WORKSPACE_ID,
      id,
      updated_at: new Date().toISOString(),
      status: (data as any)?.status ?? null,
      calendar_hidden: (data as any)?.calendarHidden ?? null,
      queue_rank: toNum((data as any)?.queueRank),
      // Manual labor-days overrides the auto field when the auto value is empty/zero.
      labor_days: (() => {
        const auto = toNum((data as any)?.laborDays);
        const manual = toNum((data as any)?.laborManualDays);
        return !(Number(auto) > 0) && Number(manual) > 0 ? manual : auto;
      })(),
      original_labor_days: toNum((data as any)?.originalLaborDays),
      allow_saturday: (data as any)?.allowSaturday ?? null,
      allow_sunday: (data as any)?.allowSunday ?? null,
      hold_date: toIsoDay((data as any)?.holdDate),
      estimate_assignee: (data as any)?.estimateAssignee ?? null,
      customer_name: (data as any)?.customerName ?? null,
      phone_number: (data as any)?.phoneNumber ?? null,
      project_address: (data as any)?.projectAddress ?? null,
      title: (data as any)?.title ?? null,
      selected_style: (data as any)?.selectedStyle ?? null,
      totals: (data as any)?.totals ?? null,
      ...(includeData ? { data } : {})
    };

    const payloadExtended: any = {
      ...(payloadBase as any),
      scheduled_at: (data as any)?.scheduledAt ?? null,
      project_photo_url: (data as any)?.projectPhotoUrl ?? null,
      preinstall_count: (() => {
        const list = (data as any)?.preInstallPhotos;
        const n = Array.isArray(list) && list.length ? list.length : Number((data as any)?.preInstallCount);
        return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
      })()
    };

    try {
      const res = await supabase.from("vf_quotes").upsert(payloadExtended, { onConflict: "workspace_id,id" } as any);
      if ((res as any)?.error) throw (res as any).error;
    } catch (e: any) {
      if (isMissingColumnError(e)) {
        const res2 = await supabase.from("vf_quotes").upsert(payloadBase, { onConflict: "workspace_id,id" } as any);
        if ((res2 as any)?.error) throw (res2 as any).error;
      } else {
        throw e;
      }
    }
    return { ok: true as const };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const };
    }
    return { ok: false as const, reason: "error" as const, error: e };
  }
}

export async function fetchCanonicalJobsWindow(params: { windowStartIso: string; windowEndIso: string; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, jobs: [] as CanonicalJobRow[] };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const start = String(params.windowStartIso || "").slice(0, 10);
  const end = String(params.windowEndIso || "").slice(0, 10);
  if (!start || !end) return { ok: true as const, jobs: [] as CanonicalJobRow[] };

  // Widen the window so jobs that start a little before the visible range still render.
  const widen = (iso: string, days: number) => {
    const dt = new Date(iso + "T12:00:00");
    if (!Number.isFinite(dt.getTime())) return iso;
    dt.setDate(dt.getDate() + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  };

  const startWide = widen(start, -60);
  const endWide = widen(end, 60);

  try {
    const res = await supabase
      .from("vf_jobs")
      .select("quote_id,start_date,duration_half_days")
      .eq("workspace_id", workspaceId)
      .gte("start_date", startWide)
      .lte("start_date", endWide);

    if ((res as any)?.error) throw (res as any).error;

    const rows = (((res as any)?.data ?? []) as any[]).map((r) => ({
      quote_id: String((r as any)?.quote_id || ""),
      start_date: String((r as any)?.start_date || "").slice(0, 10),
      duration_half_days: Math.max(1, Math.round(Number((r as any)?.duration_half_days) || 1))
    })) as CanonicalJobRow[];

    return { ok: true as const, jobs: rows.filter((r) => r.quote_id && r.start_date) };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, jobs: [] as CanonicalJobRow[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, jobs: [] as CanonicalJobRow[] };
  }
}

export async function upsertCanonicalJob(params: {
  quoteId: string;
  startDate: string;
  durationHalfDays: number;
  workspaceId?: string;
}) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const quoteId = String(params.quoteId || "").trim();
  const startDate = String(params.startDate || "").slice(0, 10);
  const durationHalfDays = Math.max(1, Math.round(Number(params.durationHalfDays) || 1));

  if (!quoteId || !startDate) return { ok: false as const, reason: "missing_params" as const };

  try {
    const payload: any = {
      workspace_id: workspaceId || DEFAULT_WORKSPACE_ID,
      quote_id: quoteId,
      start_date: startDate,
      duration_half_days: durationHalfDays,
      updated_at: new Date().toISOString()
    };

    const res = await supabase.from("vf_jobs").upsert(payload, { onConflict: "workspace_id,quote_id" } as any);
    if ((res as any)?.error) throw (res as any).error;
    return { ok: true as const };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const };
    }
    return { ok: false as const, reason: "error" as const, error: e };
  }
}

export async function deleteCanonicalJob(params: { quoteId: string; workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const };

  const workspaceId = resolveWorkspaceId(params.workspaceId);
  const quoteId = String(params.quoteId || "").trim();
  if (!quoteId) return { ok: false as const, reason: "missing_params" as const };

  try {
    const res = await supabase.from("vf_jobs").delete().eq("workspace_id", workspaceId).eq("quote_id", quoteId);
    if ((res as any)?.error) throw (res as any).error;
    return { ok: true as const };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const };
    }
    return { ok: false as const, reason: "error" as const, error: e };
  }
}

export type CanonicalBlockoutRow = {
  id: string;
  start_date: string;
  end_date: string;
  description: string;
};

export async function fetchCanonicalCalendarBlockouts(params?: { workspaceId?: string }) {
  if (!supabaseConfigured) return { ok: false as const, reason: "supabase_not_configured" as const, blockouts: [] as CanonicalBlockoutRow[] };

  const workspaceId = resolveWorkspaceId(params?.workspaceId);

  try {
    const res = await supabase
      .from("vf_calendar_blockouts")
      .select("id,start_date,end_date,description")
      .eq("workspace_id", workspaceId)
      .order("start_date", { ascending: true });

    if ((res as any)?.error) throw (res as any).error;

    const rows = (((res as any)?.data ?? []) as any[]).map((r) => ({
      id: String((r as any)?.id || ""),
      start_date: String((r as any)?.start_date || "").slice(0, 10),
      end_date: String((r as any)?.end_date || "").slice(0, 10),
      description: String((r as any)?.description || "")
    })) as CanonicalBlockoutRow[];

    return { ok: true as const, blockouts: rows.filter((b) => b.id && b.start_date && b.end_date) };
  } catch (e: any) {
    if (isMissingRelationError(e)) {
      return { ok: false as const, reason: "missing_relation" as const, blockouts: [] as CanonicalBlockoutRow[] };
    }
    return { ok: false as const, reason: "error" as const, error: e, blockouts: [] as CanonicalBlockoutRow[] };
  }
}
