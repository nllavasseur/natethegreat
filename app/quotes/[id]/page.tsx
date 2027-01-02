"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React from "react";
import { createPortal } from "react-dom";
import { GlassCard, PrimaryButton, SecondaryButton, SectionTitle } from "@/components/ui";
import { GatePostsCard } from "@/components/GatePosts";
import { JobSpecsCard } from "@/components/JobSpecs";
import County from "@/components/County";
import MaterialOrder from "@/components/MaterialOrder";
import DriveGatePrints from "@/components/DriveGatePrints";
import JobHours from "@/components/JobHours";
import { LeadInfo } from "@/components/Leads";
import SwipeBar from "@/components/SwipeBar";
import ContractThumbnail from "@/components/ContractThumbnail";
import { asJobPhotos, fetchInstallPhotos } from "@/lib/installPhotos";
import { combinePreInstall } from "@/lib/preInstallPhotos";
import { jobPhotos, withoutMissingStyles, type JobPhoto } from "@/lib/jobPhotos";
import { keepScrollTop, pageScroller } from "@/lib/quotesPlace";
import { fetchDraft } from "@/lib/draftsStore";
import { fetchCanonicalQuoteById } from "@/lib/canonicalStore";
import type { QuoteItem } from "@/lib/types";
import { openInMaps } from "@/lib/maps";
import { money } from "@/lib/money";
import { ratesOf } from "@/lib/rates";
import { computeMaterialsAndExpensesTotal, computeTotals, isFeeName } from "@/lib/totals";

type DraftEntry = {
  id: string;
  createdAt: number;
  updatedAt?: number;
  title?: string;
  customerName?: string;
  projectAddress?: string;
  phoneNumber?: string;
  email?: string;
  selectedStyle?: { name: string } | null;
  notes?: string;
  projectPhotoUrl?: string | null;
  projectPhotoPath?: string | null;
  projectPhotoDataUrl?: string | null;
  preInstallPhotos?: unknown;
  segments?: Array<{ length: number; removed: boolean }>;
  items?: QuoteItem[];
  contract?: any;
  photos?: Array<{ url: string; createdAt?: number }>;
};

type QuoteDetailCacheEntry = {
  id: string;
  updatedAt: number;
  cachedAt: number;
  draft: DraftEntry;
};

const QUOTE_DETAIL_CACHE_KEY = "vf_quote_detail_cache_v1";
const QUOTE_DETAIL_CACHE_MAX = 12;

const quoteDetailMemoryCache = new Map<string, QuoteDetailCacheEntry>();

function stripDataUrlsFromPreInstall(input: unknown) {
  if (!Array.isArray(input)) return [] as Array<{ src: string; note?: string; createdAt?: number }>;
  const out: Array<{ src: string; note?: string; createdAt?: number }> = [];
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

function toQuoteDetailCacheLite(d: DraftEntry): DraftEntry {
  const out: any = { ...(d as any) };
  out.projectPhotoDataUrl = null;
  delete out.projectPhotoInk;
  out.preInstallPhotos = stripDataUrlsFromPreInstall((d as any)?.preInstallPhotos);
  out.contract = null;
  out.items = null;
  return out as DraftEntry;
}

function readQuoteDetailCache(): QuoteDetailCacheEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUOTE_DETAIL_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const list = Array.isArray(parsed?.entries) ? (parsed.entries as any[]) : [];
    return list
      .map((e) => {
        const id = String(e?.id || "").trim();
        const updatedAt = Number(e?.updatedAt) || 0;
        const cachedAt = Number(e?.cachedAt) || 0;
        const draft = e?.draft && typeof e.draft === "object" ? (e.draft as DraftEntry) : null;
        if (!id || !draft) return null;
        return { id, updatedAt, cachedAt, draft } as QuoteDetailCacheEntry;
      })
      .filter(Boolean) as QuoteDetailCacheEntry[];
  } catch {
    return [];
  }
}

function writeQuoteDetailCache(entries: QuoteDetailCacheEntry[]) {
  if (typeof window === "undefined") return;
  try {
    const cleaned = (Array.isArray(entries) ? entries : [])
      .filter((e) => e && typeof e.id === "string")
      .sort((a, b) => Number(b.cachedAt || 0) - Number(a.cachedAt || 0))
      .slice(0, QUOTE_DETAIL_CACHE_MAX);
    const lite = cleaned.map((e) => ({
      ...e,
      draft: e?.draft ? toQuoteDetailCacheLite(e.draft) : (e as any).draft
    }));
    window.localStorage.setItem(QUOTE_DETAIL_CACHE_KEY, JSON.stringify({ updatedAt: Date.now(), entries: lite }));
  } catch {
  }
}

function seedQuoteDetailMemoryCacheFromStorage() {
  if (typeof window === "undefined") return;
  try {
    if (quoteDetailMemoryCache.size > 0) return;
    const entries = readQuoteDetailCache();
    for (const e of entries) {
      quoteDetailMemoryCache.set(String(e.id), e);
    }
  } catch {
  }
}

function touchQuoteDetailCache(entry: QuoteDetailCacheEntry) {
  const id = String(entry.id || "").trim();
  if (!id) return;
  quoteDetailMemoryCache.set(id, entry);
  try {
    const all = Array.from(quoteDetailMemoryCache.values())
      .sort((a, b) => Number(b.cachedAt || 0) - Number(a.cachedAt || 0))
      .slice(0, QUOTE_DETAIL_CACHE_MAX);
    writeQuoteDetailCache(all);
  } catch {
  }
}

function parseCanonicalQuoteToDraftEntry(id: string, q: any): DraftEntry {
  const data = q && typeof q === "object" ? q : {};
  const createdAt = Number((data as any)?.createdAt) || Date.now();
  const updatedAt = Number((data as any)?.updatedAt) || undefined;
  return {
    ...(data as any),
    id: String((data as any)?.id || id),
    createdAt,
    ...(updatedAt ? { updatedAt } : {})
  } as DraftEntry;
}

function mergePreferNewer(local: DraftEntry | null, remote: DraftEntry | null, fallbackId: string): DraftEntry | null {
  const l = local && typeof local === "object" ? local : null;
  const r = remote && typeof remote === "object" ? remote : null;
  if (!l && !r) return null;
  if (!l) return r as any;
  if (!r) return l as any;

  const lid = String((l as any)?.id || fallbackId);
  const rid = String((r as any)?.id || fallbackId);
  const id = rid || lid || fallbackId;

  const lts = Number((l as any)?.updatedAt ?? (l as any)?.createdAt ?? 0) || 0;
  const rts = Number((r as any)?.updatedAt ?? (r as any)?.createdAt ?? 0) || 0;

  // The newer copy goes on top.
  const base = rts >= lts ? l : r;
  const overlay = rts >= lts ? r : l;
  const merged: any = { ...(base as any), ...(overlay as any), id };

  if ((base as any)?.items != null && (overlay as any)?.items == null) merged.items = (base as any).items;
  if ((base as any)?.segments != null && (overlay as any)?.segments == null) merged.segments = (base as any).segments;
  if ((base as any)?.contract != null && (overlay as any)?.contract == null) merged.contract = (base as any).contract;
  if ((base as any)?.photos != null && (overlay as any)?.photos == null) merged.photos = (base as any).photos;
  if ((base as any)?.projectPhotoUrl != null && (overlay as any)?.projectPhotoUrl == null) merged.projectPhotoUrl = (base as any).projectPhotoUrl;
  if ((base as any)?.projectPhotoPath != null && (overlay as any)?.projectPhotoPath == null) merged.projectPhotoPath = (base as any).projectPhotoPath;
  Object.assign(merged, combinePreInstall(overlay, base));

  if (!(merged as any).createdAt) (merged as any).createdAt = Number((base as any)?.createdAt || (overlay as any)?.createdAt || Date.now());

  return merged as DraftEntry;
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

function readDraftStore(): Record<string, DraftEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("vf_estimate_drafts_v1");
    return raw ? (JSON.parse(raw) as Record<string, DraftEntry>) : {};
  } catch {
    return {};
  }
}

const STATUS_PILL: Record<string, { label: string; className: string }> = {
  estimate: { label: "Estimate", className: "bg-[rgba(64,156,255,.30)] border-[rgba(64,156,255,.55)]" },
  pending: { label: "Pending", className: "bg-[rgba(255,214,10,.22)] border-[rgba(255,214,10,.40)]" },
  sold: { label: "Sold", className: "bg-[rgba(31,200,120,.22)] border-[rgba(31,200,120,.40)]" },
  complete: { label: "Complete", className: "bg-[rgba(255,255,255,.10)] border-[rgba(255,255,255,.18)]" },
  void: { label: "Trash", className: "bg-[rgba(255,80,80,.22)] border-[rgba(255,80,80,.40)]" }
};

// Where this page was scrolled to when its contract was opened.
const QUOTE_PLACE_KEY = "vf_quote_place_v1";

export default function QuoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String((params as any)?.id || "");
  const [draft, setDraft] = React.useState<DraftEntry | null>(null);
  const [isPricing, setIsPricing] = React.useState(false);
  const [portalReady, setPortalReady] = React.useState(false);
  React.useEffect(() => {
    let place: { id: string; top: number } | null = null;
    try {
      place = JSON.parse(window.sessionStorage.getItem(QUOTE_PLACE_KEY) || "null");
    } catch {
      // ignore
    }
    const clear = () => window.sessionStorage.removeItem(QUOTE_PLACE_KEY);
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) clear();
    };
    window.addEventListener("pageshow", onPageShow);
    // Cleared once settled, not at once: a dev-mode double mount reads it twice.
    const timer = window.setTimeout(clear, 0);
    const stop = place?.id === id && place.top > 0 ? keepScrollTop(place.top) : null;
    return () => {
      stop?.();
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [id]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      seedQuoteDetailMemoryCacheFromStorage();
      const store = readDraftStore();
      const local = store[id] ?? null;

      const mem = quoteDetailMemoryCache.get(String(id));
      if (mem && mem.draft) {
        setDraft(mem.draft);
      } else {
        const persisted = readQuoteDetailCache().find((e) => String(e.id) === String(id));
        if (persisted?.draft) setDraft(persisted.draft);
        else setDraft(local);
      }

      // Canonical detail first.
      let canonicalDraft: DraftEntry | null = null;
      try {
        const canon = await fetchCanonicalQuoteById({ quoteId: id });
        if (cancelled) return;
        if ((canon as any)?.ok && (canon as any)?.quote) {
          canonicalDraft = parseCanonicalQuoteToDraftEntry(id, (canon as any).quote);
        }
      } catch {
        canonicalDraft = null;
      }

      // The full draft: the canonical copy can be missing, or missing its photos.
      try {
        const remote = await fetchDraft({ id });
        if (cancelled) return;
        if (remote.ok && remote.draft) {
          canonicalDraft = canonicalDraft
            ? ({ ...canonicalDraft, ...combinePreInstall(canonicalDraft, remote.draft) } as any)
            : (remote.draft as any);
        }
      } catch {
      }

      const merged = mergePreferNewer(local as any, canonicalDraft as any, id);
      if (cancelled) return;
      setDraft(merged);

      if (merged) {
        const ts = Number((merged as any)?.updatedAt ?? (merged as any)?.createdAt ?? 0) || Date.now();
        touchQuoteDetailCache({ id: String(id), updatedAt: ts, cachedAt: Date.now(), draft: merged });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  React.useEffect(() => {
    setPortalReady(true);
  }, []);

  const title = String(draft?.title || draft?.customerName || draft?.projectAddress || draft?.selectedStyle?.name || `Quote #${id}`);
  const items = Array.isArray(draft?.items) ? draft!.items! : [];
  const totals = React.useMemo(() => computeTotals(items, 0, 0, 0), [items]);

  const preInstall = React.useMemo(() => normalizePreInstallPhotos((draft as any)?.preInstallPhotos), [draft]);
  const projectPhotoSrc = (() => {
    const url = (draft as any)?.projectPhotoUrl;
    if (typeof url === "string" && url) return url;
    const data = (draft as any)?.projectPhotoDataUrl;
    if (typeof data === "string" && data) return data;
    return "";
  })();
  const hasProjectPhoto = Boolean(projectPhotoSrc);

  // In the same order as the contract's photo pages, so a tap opens the right one.
  const [photos, setPhotos] = React.useState<JobPhoto[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    void withoutMissingStyles(jobPhotos(draft)).then((list) => !cancelled && setPhotos(list));
    return () => {
      cancelled = true;
    };
  }, [draft]);
  const styles = photos.filter((p) => p.isStyle);
  const [installPhotos, setInstallPhotos] = React.useState<JobPhoto[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    void fetchInstallPhotos(id).then((list) => !cancelled && setInstallPhotos(asJobPhotos(list)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const segments = Array.isArray(draft?.segments) ? draft!.segments! : [];
  const totalLf = segments.reduce((sum, s) => sum + (Number(s.length) || 0), 0);

  const removalLf = segments
    .filter((s: any) => Boolean((s as any).removed) || Boolean((s as any).removal))
    .reduce((sum, s) => sum + (Number((s as any).length) || 0), 0);
  const removalTotalComputed = Math.round(removalLf * ratesOf(draft).removal * 100) / 100;

  const materialsSubtotal = items.filter((i) => i.section === "materials").reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
  const materialsFees = items
    .filter((i) => i.section === "materials" && isFeeName(i.name))
    .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
  const materialsUsed = (Number(materialsSubtotal) || 0) - materialsFees;
  const additionalServicesSubtotal = items.filter((i) => i.section === "additional").reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
  const persistedMaterialsAndExpensesTotal = Number((draft as any)?.totals?.materialsSubtotal);
  const takeoffMaterialsRaw = Array.isArray((draft as any)?.takeoffMaterials) ? (((draft as any).takeoffMaterials as any[]) as QuoteItem[]) : [];
  const takeoffMaterials = (Array.isArray(takeoffMaterialsRaw) ? takeoffMaterialsRaw : []).filter(
    (i) => i && (i as any).section === "materials"
  );
  const takeoffManualRaw = Array.isArray((draft as any)?.takeoffManualItems)
    ? (((draft as any).takeoffManualItems as any[]) as QuoteItem[])
    : [];
  const takeoffManualItems = (Array.isArray(takeoffManualRaw) ? takeoffManualRaw : []).filter(
    (i) => i && (i as any).section === "materials"
  );
  const materialsAndExpensesTotal = Number.isFinite(persistedMaterialsAndExpensesTotal)
    ? persistedMaterialsAndExpensesTotal
    : computeMaterialsAndExpensesTotal(
        (Array.isArray(items) && items.length > 0
          ? items
          : ([...takeoffMaterials, ...takeoffManualItems] as QuoteItem[])) as QuoteItem[],
              ratesOf(draft).markup
      );

  const laborBaseTotal = items
    .filter((i) => i.section === "labor" && String(i.name || "") === "Days labor")
    .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
  const laborFeeItems = items
    .filter((i) => i.section === "labor" && String(i.name || "") !== "Days labor")
    .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number(i.lineTotal) || 0) * 100) / 100 }))
    .filter((i) => i.lineTotal !== 0);
  const additionalSectionFeeItems = items
    .filter((i) => i.section === "additional")
    .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number(i.lineTotal) || 0) * 100) / 100 }))
    .filter((i) => i.lineTotal !== 0);
  const additionalFeeItems = [...laborFeeItems, ...additionalSectionFeeItems];
  const laborFeesTotal = additionalFeeItems.reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);

  const persistedLaborSubtotal = Number((draft as any)?.totals?.laborSubtotal);
  const laborBaseTotalForView = Number.isFinite(persistedLaborSubtotal) ? persistedLaborSubtotal : laborBaseTotal;

  const persistedAdditionalSubtotal = Number((draft as any)?.totals?.additionalSubtotal);
  const laborFeesTotalForView = Number.isFinite(persistedAdditionalSubtotal) ? persistedAdditionalSubtotal : laborFeesTotal;

  const persistedRemovalTotal = Number((draft as any)?.totals?.removalTotal);
  const removalTotal = Number.isFinite(persistedRemovalTotal) ? persistedRemovalTotal : removalTotalComputed;

  const persistedTotal = Number((draft as any)?.totals?.total);

  const totalComputed = Math.round(
    ((Number(materialsAndExpensesTotal) || 0) + (Number(laborBaseTotalForView) || 0) + (Number(laborFeesTotalForView) || 0) + (Number(removalTotal) || 0)) *
      100
  ) / 100;
  const total = Number.isFinite(persistedTotal) ? Math.round(persistedTotal * 100) / 100 : totalComputed;
  const persistedDepositTotal = Number((draft as any)?.totals?.depositTotal);
  const depositTotal = Number.isFinite(persistedDepositTotal)
    ? Math.round(persistedDepositTotal * 100) / 100
    : Math.round((Number(materialsAndExpensesTotal) || 0) * 100) / 100;

  const phoneDigits = String(draft?.phoneNumber || "").replace(/[^0-9+]/g, "");
  const canCall = phoneDigits.length >= 7;
  const canMessage = phoneDigits.length >= 7;
  const canNavigate = String(draft?.projectAddress || "").trim().length > 0;

  const smsBody = (() => {
    const full = String(draft?.customerName || "").trim();
    const cleaned = full.replace(/,+/g, " ").trim();
    const first = cleaned ? (cleaned.split(/\s+/g).filter(Boolean)[0] || "") : "";
    return first ? `Hi ${first}` : "Hi";
  })();
  const smsHref = `sms:${phoneDigits}?&body=${encodeURIComponent(smsBody)}`;

  // photo: the one to open on, or none for the contract itself.
  function viewContract(photo?: string) {
    const at = photo ? [...photos, ...installPhotos].findIndex((p) => p.src === photo) + 1 : 0;
    const href = `/estimates/contract?draft=${encodeURIComponent(id)}${at ? `&photo=${at}` : ""}`;
    try {
      window.sessionStorage.setItem(QUOTE_PLACE_KEY, JSON.stringify({ id, top: pageScroller()?.scrollTop ?? 0 }));
    } catch {
      // ignore
    }
    try {
      if (draft?.contract) {
        try {
          window.localStorage.setItem("vf_contract_preview_v1", JSON.stringify(draft.contract));
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
    try {
      window.location.assign(href);
    } catch {
      try {
        router.push(href);
      } catch {
        // ignore
      }
    }
  }

  if (!id) {
    return (
      <div className="vf-sharp space-y-4">
        <SectionTitle title="Quote" />
        <GlassCard className="p-4">
          <div className="text-sm text-[var(--muted)]">Missing quote id.</div>
        </GlassCard>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="vf-sharp space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xl font-black tracking-tight">Quote</div>
            <div className="text-sm text-[var(--muted)]">Not found.</div>
          </div>
          <Link href="/quotes"><SecondaryButton>Back</SecondaryButton></Link>
        </div>

        <GlassCard className="p-4">
          <div className="text-sm text-[var(--muted)]">This saved quote could not be loaded.</div>
        </GlassCard>
      </div>
    );
  }

  const status = String((draft as any).status || "estimate");
  const styleNames = [
    ...new Set(
      [...(Array.isArray((draft as any).comboCards) ? (draft as any).comboCards : []).map((c: any) => c?.selectedStyle?.name), draft.selectedStyle?.name].filter(Boolean)
    )
  ].join(" + ");
  const heading = String(draft.customerName || "").trim() || title;
  const subheading = [title !== heading ? title : "", styleNames !== title ? styleNames : "", `${Math.round(totalLf)} LF`].filter(Boolean).join(" · ");
  const contact = [
    { label: "Address", value: draft.projectAddress, wide: true },
    { label: "Phone", value: draft.phoneNumber },
    { label: "Email", value: draft.email, wide: String(draft.email || "").length > 20 }
  ].filter((f) => String(f.value || "").trim());
  const breakdown = [
    { label: "Materials & expenses", value: materialsAndExpensesTotal, always: true },
    { label: "Labor", value: laborBaseTotalForView, always: true },
    { label: "Additional fees", value: laborFeesTotalForView },
    { label: "Fence removal", value: removalTotal }
  ].filter((r) => r.always || Number(r.value));

  const photoTile = (label: string, src: string, caption: string, className: string) => (
    <button key={src} type="button" data-no-swipe="true" aria-label={label} onClick={() => viewContract(src)} className="block w-full text-left">
      <div className={"relative w-full rounded-xl overflow-hidden border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.20)] " + className}>
        <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      </div>
      {caption ? <div className="mt-1 text-[11px] text-[var(--muted)] truncate first-letter:uppercase">{caption}</div> : null}
    </button>
  );
  const sidePhotos = [
    ...(hasProjectPhoto ? [photoTile("Open project photo", projectPhotoSrc, "Project photo", "aspect-[4/3]")] : []),
    ...styles.map((p) => photoTile(`Open fence style ${p.note}`, p.src, p.note, "aspect-[4/3]"))
  ];

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+120px)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xl font-black tracking-tight break-words leading-tight">{heading}</div>
          <div className="mt-0.5 text-[12px] text-[var(--muted)] first-letter:uppercase">{subheading}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-xl font-black tracking-tight leading-tight">{money(total)}</div>
          <div className={"mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-extrabold " + (STATUS_PILL[status] ?? STATUS_PILL.estimate).className}>
            {(STATUS_PILL[status] ?? STATUS_PILL.estimate).label}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/estimates?draft=${encodeURIComponent(id)}`}><PrimaryButton className="w-full">Edit</PrimaryButton></Link>
        <Link href={`/estimates?clone=${encodeURIComponent(id)}`}><SecondaryButton className="w-full">Additional quote</SecondaryButton></Link>
      </div>

      {contact.length || draft.notes ? (
        <GlassCard className="p-4">
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            {contact.map((f) => (
              <div key={f.label} className={"min-w-0 " + (f.wide ? "col-span-2" : "")}>
                <div className="text-[11px] text-[var(--muted)]">{f.label}</div>
                <div className="text-sm font-extrabold break-words">{f.value}</div>
                {f.label === "Address" ? <County address={String(f.value || "")} className="mt-0.5 text-[13px]" /> : null}
              </div>
            ))}
            {draft.notes ? (
              <div className="col-span-2">
                <div className="text-[11px] text-[var(--muted)]">Notes</div>
                <div className="text-sm whitespace-pre-wrap break-words">{draft.notes}</div>
              </div>
            ) : null}
          </div>
        </GlassCard>
      ) : null}

      <LeadInfo draftId={String(draft.id)} customer={{ name: String(draft.customerName || ""), phone: String(draft.phoneNumber || ""), address: String(draft.projectAddress || "") }} />
      <SectionTitle title="Contract & photos" />
      <GlassCard className="p-3">
        <div className={sidePhotos.length ? "grid grid-cols-2 gap-3 items-start" : ""}>
          <div>
            <ContractThumbnail draftId={id} onOpen={() => viewContract()} />
            {sidePhotos.length ? <div className="mt-1 text-[11px] text-[var(--muted)]">Contract</div> : null}
          </div>
          {sidePhotos.length ? <div className="grid gap-2">{sidePhotos}</div> : null}
        </div>

        {preInstall.length ? (
          <div className="mt-3 border-t border-[rgba(255,255,255,.14)] pt-3">
            <div className="text-[11px] text-[var(--muted)] mb-2">Pre-install photos</div>
            <div className="grid grid-cols-3 items-start gap-2">
              {preInstall.map((p, idx) => photoTile(`Open pre-install photo ${idx + 1}`, p.src, p.note, "aspect-square"))}
            </div>
          </div>
        ) : null}

        {installPhotos.length ? (
          <div className="mt-3 border-t border-[rgba(255,255,255,.14)] pt-3">
            <div className="text-[11px] text-[var(--muted)] mb-2">Install photos</div>
            <div className="grid grid-cols-3 items-start gap-2">
              {installPhotos.map((p, idx) => photoTile(`Open install photo ${idx + 1}`, p.src, p.note, "aspect-square"))}
            </div>
          </div>
        ) : null}
      </GlassCard>

      <JobSpecsCard draft={draft} />
      <GatePostsCard draft={draft} />
      <Link href={`/jobs/${encodeURIComponent(id)}`} className="block">
        <PrimaryButton className="min-h-12 w-full">Job file: receipts, hours and profit</PrimaryButton>
      </Link>
      <SecondaryButton className="min-h-12 w-full" onClick={() => setIsPricing(true)}>Ask a supplier for prices</SecondaryButton>
      {isPricing ? <MaterialOrder job={{ id, name: String(draft.customerName || title), address: String(draft.projectAddress || "") }} onClose={() => setIsPricing(false)} /> : null}
      <DriveGatePrints draft={draft} job={{ name: String(draft.customerName || title), address: String(draft.projectAddress || "") }} />
      <JobHours jobId={id} laborPrice={Number(laborBaseTotalForView) || 0} />
      <SectionTitle title="Totals" />
      <GlassCard className="p-4">
        <div className="grid gap-2 text-sm">
          {breakdown.map((r) => (
            <div key={r.label} className="flex justify-between gap-3">
              <div className="text-[var(--muted)]">{r.label}</div>
              <div className="font-extrabold">{money(r.value)}</div>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 border-t border-[rgba(255,255,255,.30)] pt-3 text-base font-black">
            <div>Total</div>
            <div>{money(total)}</div>
          </div>
        </div>
      </GlassCard>

      {portalReady
        ? createPortal(
          <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate" aria-label="Quote actions">
            <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
              <SwipeBar page="/quotes">
                <div className="mx-auto grid w-full max-w-[560px] grid-cols-4 gap-2">
                  <SecondaryButton style={{ paddingInline: 4 }} onClick={() => window.history.back()}>Back</SecondaryButton>
                  <PrimaryButton style={{ paddingInline: 4 }} disabled={!canCall} onClick={() => window.location.assign(`tel:${phoneDigits}`)}>Call</PrimaryButton>
                  <PrimaryButton style={{ paddingInline: 4 }} disabled={!canMessage} onClick={() => window.location.assign(smsHref)}>Message</PrimaryButton>
                  <PrimaryButton style={{ paddingInline: 4 }} disabled={!canNavigate} onClick={() => openInMaps(String(draft.projectAddress || ""))}>Navigate</PrimaryButton>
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
