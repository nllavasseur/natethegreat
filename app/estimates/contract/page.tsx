"use client";

import React from "react";
import { createPortal } from "react-dom";
import ContractPhotos from "@/components/ContractPhotos";
import { markCalendarReturn } from "@/lib/calendarPlace";
import { asJobPhotos, fetchInstallPhotos } from "@/lib/installPhotos";
import { jobPhotos, withoutMissingStyles, type JobPhoto } from "@/lib/jobPhotos";
import { contractEmailUrl } from "@/lib/contractEmail";
import { money } from "@/lib/money";
import { NATHAN, useSalesperson } from "@/lib/salesperson";
import { fetchCanonicalQuoteById } from "@/lib/canonicalStore";
import { DEFAULT_WORKSPACE_ID, fetchDraft, resolveWorkspaceId } from "@/lib/draftsStore";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { ratesOf } from "@/lib/rates";
import { computeGateAwareMaterialsBreakdown, computeMaterialsAndExpensesTotal } from "@/lib/totals";
import type { QuoteItem } from "@/lib/types";

function readDraftStore(): Record<string, any> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("vf_estimate_drafts_v1");
    return raw ? (JSON.parse(raw) as Record<string, any>) : {};
  } catch {
    return {};
  }
}

function readUnsavedSnapshot(): any | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("vf_estimate_unsaved_snapshot_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function snapshotMatchesDraftId(snap: any, draftId: string) {
  try {
    if (!snap || typeof snap !== "object") return false;
    const a = typeof (snap as any).draftParam === "string" ? String((snap as any).draftParam) : "";
    const b = typeof (snap as any).draftId === "string" ? String((snap as any).draftId) : "";
    const did = String(draftId || "").trim();
    return Boolean(did) && (a === did || b === did);
  } catch {
    return false;
  }
}

function hasLineItems(d: any) {
  return Boolean(d) && [d.items, d.takeoffMaterials].some((list) => Array.isArray(list) && list.length > 0);
}

// The calendar and queue keep trimmed copies of jobs that carry no line items.
function hasContractDetail(d: any) {
  return hasLineItems(d) || Boolean(d?.contract && Object.keys(d.contract).length > 0);
}

function draftTs(d: any) {
  return Number(d?.updatedAt ?? d?.createdAt ?? 0) || 0;
}

async function fetchContractDraft(id: string) {
  const remote = await fetchDraft({ id });
  const draft = remote.ok ? remote.draft : null;
  if (hasContractDetail(draft)) return draft;
  const canon = await fetchCanonicalQuoteById({ quoteId: id });
  return canon.ok && hasContractDetail(canon.quote) ? canon.quote : draft;
}

// These are served from cache, so history.back() can bring up a copy from before
// the last deploy. Loading them again gets the current version.
const CACHED_PAGES = ["/quotes", "/calendar", "/portfolio"];

function goBack() {
  try {
    const from = new URL(document.referrer);
    if (from.origin === window.location.origin && CACHED_PAGES.includes(from.pathname)) {
      if (from.pathname === "/calendar") markCalendarReturn();
      window.location.replace(from.href);
      return;
    }
  } catch {
    // no referrer
  }
  window.history.back();
}

function formatContractDate(value: unknown) {
  const date = new Date(String(value || ""));
  if (!Number.isFinite(date.getTime())) return String(value || "");
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function buildContractFromDraft(draftId: string, draft: any): ContractData {
  const items: QuoteItem[] = Array.isArray(draft?.items) ? (draft.items as QuoteItem[]) : [];
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

  const tenPercentDiscountEnabled = Boolean((draft as any)?.tenPercentDiscountEnabled);

  const segments = (() => {
    try {
      return Array.isArray(draft?.segments) ? (draft.segments as any[]) : [];
    } catch {
      return [] as any[];
    }
  })();

  const totalLf = (() => {
    try {
      const lf = segments
        .filter((s) => !Boolean((s as any)?.removed))
        .reduce((sum, s) => sum + (Number((s as any)?.length) || 0), 0);
      return Math.round(lf * 100) / 100;
    } catch {
      return 0;
    }
  })();

  const gateCounts = (() => {
    try {
      const eligible = segments.filter((s) => !Boolean((s as any)?.removed));
      const walk = eligible.filter((s) => (s as any)?.gateType === "walk" || ((s as any)?.gateType == null && Boolean((s as any)?.gate))).length;
      const dbl = eligible.filter((s) => (s as any)?.gateType === "double").length;
      return { walk, dbl };
    } catch {
      return { walk: 0, dbl: 0 };
    }
  })();

  const removalTotal = (() => {
    try {
      const lf = segments
        .filter((s) => Boolean((s as any)?.removal) || Boolean((s as any)?.removed))
        .reduce((sum, s) => sum + (Number((s as any)?.length) || 0), 0);
      const v = lf > 0 ? lf * ratesOf(draft).removal : 0;
      return Math.round(v * 100) / 100;
    } catch {
      return 0;
    }
  })();

  const splitWithNeighborsEnabled = Boolean((draft as any)?.splitWithNeighborsEnabled);
  const parties = (() => {
    try {
      const raw = Array.isArray((draft as any)?.parties) ? ((draft as any).parties as any[]) : [];
      return raw
        .filter((p) => p && typeof p === "object")
        .map((p) => ({
          id: String((p as any).id || "").trim(),
          name: String((p as any).name || "")
        }))
        .filter((p) => Boolean(p.id));
    } catch {
      return [] as Array<{ id: string; name: string }>;
    }
  })();
  const splitEnabled = splitWithNeighborsEnabled && parties.length >= 2;

  const sharedAndSplit = (() => {
    try {
      const comboCards = Array.isArray((draft as any)?.comboCards) ? ((draft as any).comboCards as any[]) : [];
      const baseCardId = typeof comboCards?.[0]?.id === "string" ? String(comboCards[0].id) : null;
      const resolveSegmentCardId = (seg: any) => {
        const cid = seg?.cardId ?? null;
        return cid === null ? baseCardId : cid;
      };

      const computeSharedLfLegacy = () => {
        const sharedCardIds = new Set(
          comboCards
            .filter((c, idx) => idx > 0 && Boolean((c as any)?.shared))
            .map((c) => String((c as any)?.id || ""))
            .filter((id) => Boolean(id))
        );
        if (!sharedCardIds.size) return 0;
        return segments
          .filter((s) => !Boolean((s as any)?.removed))
          .filter((s) => (Number((s as any)?.length) || 0) > 0)
          .filter((s) => sharedCardIds.has(String(resolveSegmentCardId(s) || "")))
          .reduce((sum, s) => sum + (Number((s as any)?.length) || 0), 0);
      };

      const sharedLf = splitEnabled
        ? segments
            .filter((s) => !Boolean((s as any)?.removed))
            .filter((s) => (Number((s as any)?.length) || 0) > 0)
            .filter((s) => String((s as any)?.payerType || "").trim() === "shared")
            .reduce((sum, s) => sum + (Number((s as any)?.length) || 0), 0)
        : computeSharedLfLegacy();

      const totalsForBreakdown = (() => {
        const persisted = (draft as any)?.totals as any;
        const persistedMaterialsSubtotal = Number(persisted?.materialsSubtotal);
        const persistedLaborSubtotal = Number(persisted?.laborSubtotal);
        const persistedAdditionalSubtotal = Number(persisted?.additionalSubtotal);
        const persistedRemovalTotal = Number(persisted?.removalTotal);
        const persistedTotal = Number(persisted?.total);
        const persistedDepositTotal = Number(persisted?.depositTotal);

        const hasPersistedTotals =
          Number.isFinite(persistedMaterialsSubtotal) &&
          Number.isFinite(persistedLaborSubtotal) &&
          Number.isFinite(persistedAdditionalSubtotal) &&
          Number.isFinite(persistedTotal);

        const additionalServicesTotal = items
          .filter((i) => i && (i as any).section === "additional")
          .reduce((a, b) => a + (Number((b as any).lineTotal) || 0), 0);
        const laborBaseTotal = items
          .filter((i) => i && (i as any).section === "labor")
          .filter((i) => String((i as any).name || "") === "Days labor")
          .reduce((a, b) => a + (Number((b as any).lineTotal) || 0), 0);
        const laborFeeTotal = items
          .filter((i) => i && (i as any).section === "labor")
          .filter((i) => String((i as any).name || "") !== "Days labor")
          .reduce((a, b) => a + (Number((b as any).lineTotal) || 0), 0);

        const takeoffMaterialsRaw: QuoteItem[] = Array.isArray(draft?.takeoffMaterials) ? (draft.takeoffMaterials as QuoteItem[]) : [];
        const takeoffMaterials = (Array.isArray(takeoffMaterialsRaw) ? takeoffMaterialsRaw : []).filter(
          (i) => i && (i as any).section === "materials"
        );
        const takeoffManualRaw: QuoteItem[] = Array.isArray((draft as any)?.takeoffManualItems)
          ? (((draft as any).takeoffManualItems as any[]) as QuoteItem[])
          : [];
        const takeoffManualItems = (Array.isArray(takeoffManualRaw) ? takeoffManualRaw : []).filter(
          (i) => i && (i as any).section === "materials"
        );

        const materialsAndExpensesTotalWithManual = hasPersistedTotals
          ? round2(persistedMaterialsSubtotal)
          : round2(
              computeMaterialsAndExpensesTotal(
                (takeoffMaterials?.length || 0) > 0
                  ? ([...takeoffMaterials, ...takeoffManualItems] as QuoteItem[])
                  : ([...items, ...takeoffManualItems] as QuoteItem[]),
                ratesOf(draft).markup
              )
            );
        const tenPercentDiscountEnabled = Boolean((draft as any)?.tenPercentDiscountEnabled);
        const tenPercentDiscountValue = tenPercentDiscountEnabled ? round2(materialsAndExpensesTotalWithManual * 0.1) : 0;
        const materialsAndExpensesDiscounted = round2(materialsAndExpensesTotalWithManual - tenPercentDiscountValue);

        const additionalFeesTotal = hasPersistedTotals
          ? round2(persistedAdditionalSubtotal)
          : round2((Number(additionalServicesTotal) || 0) + (Number(laborFeeTotal) || 0));
        const laborBaseTotalRounded = hasPersistedTotals ? round2(persistedLaborSubtotal) : round2(laborBaseTotal);
        const removalTotalRounded = Number.isFinite(persistedRemovalTotal) ? round2(persistedRemovalTotal) : round2(removalTotal);
        const depositTotalWithManual = Number.isFinite(persistedDepositTotal) ? round2(persistedDepositTotal) : round2(materialsAndExpensesDiscounted);
        const jobTotal = Number.isFinite(persistedTotal)
          ? round2(persistedTotal)
          : round2(materialsAndExpensesDiscounted + additionalFeesTotal + removalTotalRounded + laborBaseTotalRounded);

        const materialItemsForBreakdown =
          (takeoffMaterials?.length || 0) > 0
            ? ([...takeoffMaterials, ...takeoffManualItems] as QuoteItem[])
            : ([...items.filter((i) => i && (i as any).section === "materials"), ...takeoffManualItems] as QuoteItem[]);

        return {
          jobTotal,
          depositTotalWithManual,
          laborBaseTotalRounded,
          additionalFeesTotal,
          removalTotalRounded,
          materialItemsForBreakdown
        };
      })();

      const sharedTotal = (() => {
        const lf = Number(totalLf) || 0;
        const sLf = Number(sharedLf) || 0;
        if (lf <= 0 || sLf <= 0) return 0;

        const { baseDepositWithoutGates, sharedSegmentGateDepositTotal } = computeGateAwareMaterialsBreakdown({
          markup: ratesOf(draft).markup,
          materialsDepositTotal: totalsForBreakdown.depositTotalWithManual,
          tenPercentDiscountEnabled,
          materialItems: totalsForBreakdown.materialItemsForBreakdown,
          segments,
          parties: splitEnabled ? parties : [],
          comboCards,
          selectedFenceType: (draft as any)?.selectedFenceType,
          selectedStyle: (draft as any)?.selectedStyle,
          materialsDetails: (draft as any)?.materialsDetails
        });

        const ratio = sLf / lf;
        const sharedMaterials = baseDepositWithoutGates * ratio + sharedSegmentGateDepositTotal;
        const sharedLabor = (Number(totalsForBreakdown.laborBaseTotalRounded) || 0) * ratio;

        const sharedAdditional = (() => {
          if (splitEnabled) {
            const validIds = new Set(parties.map((p) => String(p.id || "").trim()).filter(Boolean));
            return (Array.isArray(items) ? items : [])
              .filter((i) => i && typeof i === "object")
              .filter((i: any) => {
                const section = String(i.section || "").trim();
                return section === "additional" || (section === "labor" && String(i.name || "") !== "Days labor");
              })
              .filter((i: any) => {
                if (String(i.payerType || "").trim() !== "shared") return false;
                const ids = Array.isArray(i.payerPartyIds)
                  ? i.payerPartyIds.map((x: any) => String(x || "").trim()).filter((id: string) => validIds.has(id))
                  : [];
                return ids.length >= 2;
              })
              .reduce((sum, i: any) => sum + (Number(i.lineTotal) || 0), 0);
          }
          return (Number(totalsForBreakdown.additionalFeesTotal) || 0) * ratio;
        })();

        const sharedRemoval = (() => {
          if (splitEnabled) {
            const validIds = new Set(parties.map((p) => String(p.id || "").trim()).filter(Boolean));
            const sharedRemLf = segments
              .filter((s: any) => s && !Boolean(s.removed) && (Boolean(s.removal) || Boolean(s.removed)))
              .filter((s: any) => {
                if (String(s.payerType || "").trim() !== "shared") return false;
                const ids = Array.isArray(s.payerPartyIds)
                  ? s.payerPartyIds.map((x: any) => String(x || "").trim()).filter((id: string) => validIds.has(id))
                  : [];
                return ids.length >= 2;
              })
              .reduce((sum: number, s: any) => sum + (Number(s.length) || 0), 0);
            return sharedRemLf * ratesOf(draft).removal;
          }
          return (Number(totalsForBreakdown.removalTotalRounded) || 0) * ratio;
        })();

        return Math.round((sharedMaterials + sharedLabor + sharedAdditional + sharedRemoval) * 100) / 100;
      })();

      const computeSplitBreakdown = () => {
        if (!splitEnabled) return null;
        const safeParties = parties;
        const partyIdSet = new Set(safeParties.map((p) => p.id));
        const primaryPartyId = safeParties[0]?.id || "";

        const eligibleSegments = segments
          .filter((s) => s && typeof s === "object")
          .filter((s) => !Boolean((s as any).removed))
          .filter((s) => (Number((s as any).length) || 0) > 0);

        const lfShare: Record<string, number> = {};
        const removalLfShare: Record<string, number> = {};
        for (const p of safeParties) {
          lfShare[p.id] = 0;
          removalLfShare[p.id] = 0;
        }

        let sharedLfRaw = 0;
        let totalLfRaw = 0;
        let totalRemovalLfRaw = 0;

        const cardLabelFor = (seg: any) => {
          const cid = resolveSegmentCardId(seg);
          if (!cid) return "";
          const idx = comboCards.findIndex((c) => String((c as any)?.id || "") === String(cid));
          const card = idx >= 0 ? comboCards[idx] : null;
          const label = card && typeof (card as any).label === "string" ? String((card as any).label || "") : "";
          const base = idx >= 0 ? `Card ${idx + 1}` : "Card";
          return label.trim() ? `${base} - ${label.trim()}` : base;
        };

        const segmentBreakdown = eligibleSegments.map((seg: any) => {
          const length = Number(seg.length) || 0;
          totalLfRaw += length;

          const payerTypeRaw = String(seg.payerType || "").trim();
          const payerType: "individual" | "shared" = payerTypeRaw === "shared" ? "shared" : "individual";

          const individualIdRaw = typeof seg.payerPartyId === "string" ? String(seg.payerPartyId || "").trim() : "";
          const sharedIdsRaw = Array.isArray(seg.payerPartyIds) ? (seg.payerPartyIds as any[]).map((x) => String(x || "").trim()) : [];
          const sharedIds = sharedIdsRaw.filter((id) => partyIdSet.has(id));

          const finalType = payerType === "shared" && sharedIds.length >= 2 ? "shared" : "individual";
          const finalIndividualId = partyIdSet.has(individualIdRaw) ? individualIdRaw : primaryPartyId;
          const finalSharedIds = sharedIds.length >= 2 ? sharedIds : [];

          const participants = finalType === "shared" ? finalSharedIds : [finalIndividualId];
          if (finalType === "shared") sharedLfRaw += length;

          const per = participants.length ? length / participants.length : 0;
          for (const pid of participants) {
            lfShare[pid] = (Number(lfShare[pid]) || 0) + per;
          }

          const removal = Boolean((seg as any).removal) || Boolean((seg as any).removed);
          if (removal) {
            totalRemovalLfRaw += length;
            for (const pid of participants) {
              removalLfShare[pid] = (Number(removalLfShare[pid]) || 0) + per;
            }
          }

          return {
            id: String(seg.id || ""),
            label: String(seg.label || ""),
            length,
            removal,
            gateType: String(seg.gateType || "none"),
            payerType: finalType,
            payerPartyId: finalType === "individual" ? finalIndividualId : undefined,
            payerPartyIds: finalType === "shared" ? finalSharedIds : undefined,
            cardId: resolveSegmentCardId(seg),
            cardLabel: cardLabelFor(seg)
          };
        });

        const allocateCents = (total: number, shares: Record<string, number>) => {
          const centsTotal = Math.round((Number(total) || 0) * 100);
          const totalShare = Object.values(shares).reduce((a, b) => a + (Number(b) || 0), 0);
          const base: Record<string, number> = {};
          if (centsTotal === 0) {
            for (const p of safeParties) base[p.id] = 0;
            return base;
          }
          if (totalShare <= 0) {
            for (const p of safeParties) base[p.id] = 0;
            const fallbackId = String(primaryPartyId || safeParties[0]?.id || "").trim();
            if (fallbackId) base[fallbackId] = centsTotal;
            return base;
          }
          const tmp = safeParties.map((p) => {
            const share = Number(shares[p.id]) || 0;
            const raw = (centsTotal * share) / totalShare;
            const floored = Math.floor(raw);
            return { id: p.id, floored, frac: raw - floored };
          });
          const sumBase = tmp.reduce((a, b) => a + b.floored, 0);
          let remainder = centsTotal - sumBase;
          tmp.sort((a, b) => b.frac - a.frac);
          for (const t of tmp) base[t.id] = t.floored;
          let i = 0;
          while (remainder > 0 && tmp.length) {
            const id = tmp[i % tmp.length].id;
            base[id] = (base[id] || 0) + 1;
            remainder -= 1;
            i += 1;
          }
          return base;
        };

        const additionalCents = (() => {
          const base: Record<string, number> = {};
          for (const p of safeParties) base[p.id] = 0;

          const feeItems = (Array.isArray(items) ? items : [])
            .filter((i) => i && typeof i === "object")
            .filter((i: any) => {
              const section = String(i.section || "").trim();
              if (section === "additional") return true;
              if (section === "labor" && String(i.name || "") !== "Days labor") return true;
              return false;
            })
            .filter((i: any) => Math.round((Number(i.lineTotal) || 0) * 100) !== 0);

          for (const it of feeItems as any[]) {
            const centsTotal = Math.round((Number((it as any).lineTotal) || 0) * 100);
            if (!centsTotal) continue;

            const payerTypeRaw = String((it as any).payerType || "").trim();
            const payerType: "individual" | "shared" = payerTypeRaw === "shared" ? "shared" : "individual";

            const individualIdRaw = typeof (it as any).payerPartyId === "string" ? String((it as any).payerPartyId || "").trim() : "";
            const sharedIdsRaw = Array.isArray((it as any).payerPartyIds)
              ? (((it as any).payerPartyIds as any[]) || []).map((x) => String(x || "").trim())
              : [];
            const sharedIds = sharedIdsRaw.filter((id) => partyIdSet.has(id));

            const finalType = payerType === "shared" && sharedIds.length >= 2 ? "shared" : "individual";
            const finalIndividualId = partyIdSet.has(individualIdRaw) ? individualIdRaw : primaryPartyId;
            const finalSharedIds = sharedIds.length >= 2 ? sharedIds : [];

            const participants = finalType === "shared" ? finalSharedIds : [finalIndividualId];
            const participantSet = new Set(participants);

            const denom = participants.length || 1;
            const per = Math.trunc(centsTotal / denom);
            let remainder = centsTotal - per * denom;

            for (const p of safeParties) {
              if (!participantSet.has(p.id)) continue;
              base[p.id] = (base[p.id] || 0) + per;
              if (remainder > 0) {
                base[p.id] = (base[p.id] || 0) + 1;
                remainder -= 1;
              }
            }
          }

          const expected = Math.round((Number(totalsForBreakdown.additionalFeesTotal) || 0) * 100);
          const actual = Object.values(base).reduce((a, b) => a + (Number(b) || 0), 0);
          const delta = expected - actual;
          if (delta !== 0) {
            const fallbackId = String(primaryPartyId || safeParties[0]?.id || "").trim();
            if (fallbackId) base[fallbackId] = (base[fallbackId] || 0) + delta;
          }

          return base;
        })();

        const { materialsCents } = computeGateAwareMaterialsBreakdown({
          markup: ratesOf(draft).markup,
          materialsDepositTotal: totalsForBreakdown.depositTotalWithManual,
          tenPercentDiscountEnabled,
          materialItems: totalsForBreakdown.materialItemsForBreakdown,
          segments: eligibleSegments,
          parties: safeParties,
          lfShare,
          comboCards,
          selectedFenceType: (draft as any)?.selectedFenceType,
          selectedStyle: (draft as any)?.selectedStyle,
          materialsDetails: (draft as any)?.materialsDetails
        });
        const laborCents = allocateCents(totalsForBreakdown.laborBaseTotalRounded, lfShare);
        const removalCents = allocateCents(
          totalsForBreakdown.removalTotalRounded,
          totalRemovalLfRaw > 0 ? removalLfShare : Object.fromEntries(safeParties.map((p) => [p.id, 0]))
        );

        const partiesOut = safeParties.map((p) => {
          const materials = round2((materialsCents[p.id] || 0) / 100);
          const labor = round2((laborCents[p.id] || 0) / 100);
          const additional = round2((additionalCents[p.id] || 0) / 100);
          const removal = round2((removalCents[p.id] || 0) / 100);
          const deposit = materials;
          const total = round2(materials + labor + additional + removal);
          const remaining = Math.max(0, round2(total - deposit));
          return {
            id: p.id,
            name: p.name,
            lfShare: round2(Number(lfShare[p.id]) || 0),
            removalLfShare: round2(Number(removalLfShare[p.id]) || 0),
            materials,
            labor,
            additional,
            removal,
            deposit,
            remaining,
            total
          };
        });

        return {
          segmentBreakdown,
          partyBreakdown: {
            totalLf: round2(totalLfRaw),
            sharedLf: round2(sharedLfRaw),
            removalLf: round2(totalRemovalLfRaw),
            parties: partiesOut
          }
        };
      };

      const breakdown = computeSplitBreakdown();
      return { sharedLf: round2(sharedLf), sharedTotal: round2(sharedTotal), breakdown };
    } catch {
      return { sharedLf: 0, sharedTotal: 0, breakdown: null };
    }
  })();

  const takeoffMaterialsForRowsRaw: QuoteItem[] = Array.isArray(draft?.takeoffMaterials) ? (draft.takeoffMaterials as QuoteItem[]) : [];
  const takeoffMaterialsForRows = (Array.isArray(takeoffMaterialsForRowsRaw) ? takeoffMaterialsForRowsRaw : [])
    .filter((i) => i && (i as any).section === "materials")
    .filter((i) => (Number((i as any).qty) || 0) > 0);
  const takeoffManualForRowsRaw: QuoteItem[] = Array.isArray((draft as any)?.takeoffManualItems)
    ? (((draft as any).takeoffManualItems as any[]) as QuoteItem[])
    : [];
  const takeoffManualForRowsItems = (Array.isArray(takeoffManualForRowsRaw) ? takeoffManualForRowsRaw : [])
    .filter((i) => i && (i as any).section === "materials")
    .filter((i) => (Number((i as any).qty) || 0) > 0);

  const materialsRowSource: QuoteItem[] =
    (takeoffMaterialsForRows?.length || 0) > 0
      ? ([...takeoffMaterialsForRows, ...takeoffManualForRowsItems] as QuoteItem[])
      : ([...items, ...takeoffManualForRowsItems] as QuoteItem[]);
  const materialsRows = materialsRowSource
    .filter((i) => i.section === "materials" && (Number(i.qty) || 0) > 0)
    .map((i) => ({
      name: String(i.name || ""),
      qty: Number(i.qty) || 0,
      unit: String(i.unit || ""),
      unitPrice: Number(i.unitPrice) || 0,
      price: Number(i.lineTotal) || 0
    }));

  const laborRows = items
    .filter((i) => i.section === "labor" && (Number(i.qty) || 0) > 0)
    .map((i) => ({
      name: String(i.name || ""),
      qty: Number(i.qty) || 0,
      unit: String(i.unit || ""),
      unitPrice: Number(i.unitPrice) || 0,
      price: Number(i.lineTotal) || 0
    }));

  const additionalRows = items
    .filter((i) => i.section === "additional" && (Number(i.qty) || 0) > 0)
    .map((i) => ({
      name: String(i.name || ""),
      qty: Number(i.qty) || 0,
      unit: String(i.unit || ""),
      unitPrice: Number(i.unitPrice) || 0,
      price: Number(i.lineTotal) || 0
    }));

  const additionalServicesTotal = additionalRows.reduce((a, b) => a + (Number(b.price) || 0), 0);
  const laborBaseTotal = laborRows
    .filter((r) => String(r.name || "") === "Days labor")
    .reduce((a, b) => a + (Number(b.price) || 0), 0);
  const laborFeeTotal = items
    .filter((i) => i.section === "labor")
    .filter((r) => String(r.name || "") !== "Days labor")
    .reduce((a, b) => a + (Number(b.lineTotal) || 0), 0);

  const persisted = (draft as any)?.totals as any;
  const persistedMaterialsSubtotal = Number(persisted?.materialsSubtotal);
  const persistedLaborSubtotal = Number(persisted?.laborSubtotal);
  const persistedAdditionalSubtotal = Number(persisted?.additionalSubtotal);
  const persistedRemovalTotal = Number(persisted?.removalTotal);
  const persistedTotal = Number(persisted?.total);
  const persistedDepositTotal = Number(persisted?.depositTotal);

  const hasPersistedTotals =
    Number.isFinite(persistedMaterialsSubtotal) &&
    Number.isFinite(persistedLaborSubtotal) &&
    Number.isFinite(persistedAdditionalSubtotal) &&
    Number.isFinite(persistedTotal);

  const takeoffMaterialsRaw: QuoteItem[] = Array.isArray(draft?.takeoffMaterials) ? (draft.takeoffMaterials as QuoteItem[]) : [];
  const takeoffMaterials = (Array.isArray(takeoffMaterialsRaw) ? takeoffMaterialsRaw : []).filter(
    (i) => i && (i as any).section === "materials"
  );
  const takeoffManualRaw: QuoteItem[] = Array.isArray((draft as any)?.takeoffManualItems)
    ? (((draft as any).takeoffManualItems as any[]) as QuoteItem[])
    : [];
  const takeoffManualItems = (Array.isArray(takeoffManualRaw) ? takeoffManualRaw : []).filter(
    (i) => i && (i as any).section === "materials"
  );

  const materialsAndExpensesTotal = hasPersistedTotals
    ? round2(persistedMaterialsSubtotal)
    : round2(computeMaterialsAndExpensesTotal((takeoffMaterials?.length || 0) > 0 ? takeoffMaterials : items, ratesOf(draft).markup));
  const materialsAndExpensesTotalWithManual = hasPersistedTotals
    ? round2(persistedMaterialsSubtotal)
    : round2(
        computeMaterialsAndExpensesTotal(
          (takeoffMaterials?.length || 0) > 0
            ? ([...takeoffMaterials, ...takeoffManualItems] as QuoteItem[])
            : ([...items, ...takeoffManualItems] as QuoteItem[]),
          ratesOf(draft).markup
        )
      );

  const tenPercentDiscountValue = tenPercentDiscountEnabled
    ? round2(materialsAndExpensesTotalWithManual * 0.1)
    : 0;

  const materialsAndExpensesDiscounted = round2(materialsAndExpensesTotalWithManual - tenPercentDiscountValue);
  const additionalFeesTotal = hasPersistedTotals
    ? round2(persistedAdditionalSubtotal)
    : round2((Number(additionalServicesTotal) || 0) + (Number(laborFeeTotal) || 0));
  const laborBaseTotalRounded = hasPersistedTotals ? round2(persistedLaborSubtotal) : round2(laborBaseTotal);
  const removalTotalRounded = Number.isFinite(persistedRemovalTotal) ? round2(persistedRemovalTotal) : round2(removalTotal);
  const depositTotal = Number.isFinite(persistedDepositTotal)
    ? round2(persistedDepositTotal)
    : round2(tenPercentDiscountEnabled ? round2(materialsAndExpensesTotal - round2(materialsAndExpensesTotal * 0.1)) : materialsAndExpensesTotal);
  const depositTotalWithManual = Number.isFinite(persistedDepositTotal)
    ? round2(persistedDepositTotal)
    : round2(materialsAndExpensesDiscounted);
  const grandTotal = hasPersistedTotals
    ? round2(persistedTotal)
    : round2(materialsAndExpensesDiscounted + additionalFeesTotal + removalTotalRounded + laborBaseTotalRounded);

  const estimateName = (() => {
    const direct = String(((draft as any)?.title ?? (draft as any)?.estimateName ?? (draft as any)?.name ?? (draft as any)?.contract?.estimate?.name ?? "") || "").trim();
    if (direct) return direct;
    try {
      if (draftId) {
        const store = readDraftStore();
        const saved = store?.[draftId] as any;
        const fromSaved = String((saved?.title ?? saved?.estimateName ?? saved?.name ?? saved?.contract?.estimate?.name ?? "") || "").trim();
        if (fromSaved) return fromSaved;
      }
      if (typeof window !== "undefined") {
        const raw = window.localStorage.getItem("vf_contract_preview_v1") || window.sessionStorage.getItem("vf_contract_preview_v1");
        if (raw) {
          const parsed = JSON.parse(raw) as any;
          if (!draftId || String(parsed?.estimate?.id || "").trim() === String(draftId).trim()) {
            const fromPreview = String(parsed?.estimate?.name || "").trim();
            if (fromPreview) return fromPreview;
          }
        }
      }
    } catch {
    }
    return "";
  })();
  const customerName = String(draft?.customerName || "");
  const phoneNumber = String(draft?.phoneNumber || "");
  const email = String(draft?.email || "");
  const projectAddress = String(draft?.projectAddress || "");
  const styleTitle = (() => {
    const fb = draft?.fenceBuilder && typeof draft.fenceBuilder === "object" ? (draft.fenceBuilder as any) : null;
    const selectedId = fb ? String(fb.selectedDesignId || "") : "";
    const designs = fb && Array.isArray(fb.designs) ? (fb.designs as any[]) : [];
    const fbDesign = selectedId ? (designs.find((d) => String((d as any)?.id || "") === selectedId) ?? null) : null;
    const fbName = fbDesign ? String((fbDesign as any).name || "").trim() : "";

    const cards = Array.isArray((draft as any)?.comboCards) ? ((draft as any).comboCards as any[]) : [];
    const titles = cards
      .filter((c) => c && c.selectedStyle && typeof c.selectedStyle.name === "string")
      .map((c) => {
        const n = String(c.selectedStyle.name || "");
        if (n.trim().toLowerCase() === "fence builder") return fbName || n;
        return n;
      })
      .map((t) => String(t || "").trim())
      .filter((t) => Boolean(t));

    const uniq: string[] = [];
    for (const t of titles) {
      if (!uniq.includes(t)) uniq.push(t);
    }
    if (uniq.length > 1) return uniq.join(" + ");
    if (uniq.length === 1) return uniq[0];

    const base = String(draft?.selectedStyle?.name || "");
    if (base.trim().toLowerCase() !== "fence builder") return base;
    return fbName || base;
  })();
  const notes = String(draft?.notes || "");

  return {
    company: {
      name: "Vasseur Fencing",
      tagline: "Fencing Contractor",
      ...NATHAN,
      logoUrl: "/IMG_3454.JPG"
    },
    estimate: {
      id: String(draftId || ""),
      name: estimateName || undefined,
      submittedOn: new Date(Number(draft?.createdAt) || Date.now()).toISOString(),
      customer: { name: customerName, phone: phoneNumber, email },
      projectAddress,
      styleTitle,
      totalLf,
      walkGateCount: gateCounts.walk,
      doubleGateCount: gateCounts.dbl,
      sharedLf: Number(sharedAndSplit.sharedLf) || 0,
      sharedTotal: Number(sharedAndSplit.sharedTotal) || 0,
      splitWithNeighborsEnabled: splitEnabled,
      parties: splitEnabled ? (Array.isArray((draft as any)?.parties) ? ((draft as any).parties as any[]) : []) : undefined,
      segmentBreakdown: splitEnabled ? ((sharedAndSplit as any)?.breakdown?.segmentBreakdown as any) : undefined,
      partyBreakdown: splitEnabled ? ((sharedAndSplit as any)?.breakdown?.partyBreakdown as any) : undefined,
      depositTotal: depositTotalWithManual,
      notes,
      disclaimer: "",
      contractText: "By signing below, the homeowner agrees to the scope of work and pricing described in this estimate."
    },
    sections: {
      materials: materialsRows,
      labor: laborRows,
      additional: additionalRows
    },
    totals: {
      materialsSubtotal: depositTotalWithManual,
      laborSubtotal: laborBaseTotalRounded,
      additionalSubtotal: additionalFeesTotal,
      removalTotal: removalTotalRounded,
      discount: tenPercentDiscountValue,
      tax: 0,
      total: grandTotal
    }
  };
}

type ContractRow = { name: string; qty: number; unit: string; unitPrice: number; price: number };

type ContractData = {
  company: {
    name: string;
    tagline: string;
    salespersonName: string;
    addressLines: string[];
    email: string;
    phone: string;
    logoUrl: string;
  };
  estimate: {
    id: string;
    name?: string;
    submittedOn: string;
    customer: { name: string; phone: string; email: string };
    projectAddress: string;
    styleTitle: string;
    totalLf?: number;
    walkGateCount?: number;
    doubleGateCount?: number;
    sharedLf?: number;
    sharedTotal?: number;
    splitWithNeighborsEnabled?: boolean;
    parties?: Array<{ id: string; name: string; phone?: string; email?: string }>;
    segmentBreakdown?: Array<{
      id: string;
      label: string;
      length: number;
      removal: boolean;
      gateType: string;
      payerType: "individual" | "shared";
      payerPartyId?: string;
      payerPartyIds?: string[];
      cardId?: string | null;
      cardLabel?: string;
    }>;
    partyBreakdown?: {
      totalLf: number;
      sharedLf: number;
      removalLf: number;
      parties: Array<{
        id: string;
        name: string;
        lfShare: number;
        removalLfShare: number;
        materials: number;
        labor: number;
        additional: number;
        removal: number;
        deposit: number;
        remaining: number;
        total: number;
      }>;
    };
    depositTotal: number;
    notes: string;
    disclaimer: string;
    contractText: string;
  };
  sections: {
    materials: ContractRow[];
    labor: ContractRow[];
    additional: ContractRow[];
  };
  totals: {
    materialsSubtotal: number;
    laborSubtotal: number;
    additionalSubtotal: number;
    removalTotal?: number;
    discount: number;
    tax: number;
    total: number;
  };
};

const STORAGE_KEY = "vf_contract_preview_v1";

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  const paragraphs = String(text ?? "").split(/\r?\n/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}

function jpegDataUrlToLetterPdfBytes(jpegDataUrl: string, imgW: number, imgH: number, docTitle: string): Uint8Array {
  const commaIdx = jpegDataUrl.indexOf(",");
  const b64 = commaIdx >= 0 ? jpegDataUrl.slice(commaIdx + 1) : jpegDataUrl;
  const bin = window.atob(b64);
  const jpegBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpegBytes[i] = bin.charCodeAt(i);

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  const pdfTitleEscaped = String(docTitle || "Estimate")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

  const offsets: number[] = [0];
  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets[2] = offset;
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  offsets[3] = offset;
  pushStr(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
  );

  offsets[4] = offset;
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = "q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n";
  offsets[5] = offset;
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  offsets[6] = offset;
  pushStr(`6 0 obj\n<< /Title (${pdfTitleEscaped}) >>\nendobj\n`);

  const xrefStart = offset;
  pushStr("xref\n0 7\n0000000000 65535 f \n");
  for (let i = 1; i <= 6; i++) {
    const pad = String(offsets[i]).padStart(10, "0");
    pushStr(`${pad} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function renderContractPdfFile(data: ContractData, docTitle: string, scaleMode: string): { file: File; blob: Blob } | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const { company, estimate, sections, totals } = data;
  const totalLf = Number(estimate.totalLf ?? sections.labor?.[0]?.qty ?? 0);
  const removalTotal = Number(totals.removalTotal ?? 0);
  const installationTotal = Math.round((Number(totals.laborSubtotal || 0) + Number(totals.additionalSubtotal || 0)) * 100) / 100;
  const gateCount = (Number(estimate.walkGateCount ?? 0) || 0) + (Number(estimate.doubleGateCount ?? 0) || 0);
  const sharedLf = Number(estimate.sharedLf ?? 0);
  const sharedTotal = Number(estimate.sharedTotal ?? 0);
  const splitMode =
    Boolean((estimate as any)?.splitWithNeighborsEnabled) &&
    Array.isArray((estimate as any)?.partyBreakdown?.parties) &&
    ((estimate as any).partyBreakdown.parties as any[]).length >= 2;
  const partyBreakdown = splitMode ? ((estimate as any).partyBreakdown as any) : null;
  const segmentBreakdown =
    splitMode && Array.isArray((estimate as any)?.segmentBreakdown) ? ((estimate as any).segmentBreakdown as any[]) : [];
  const partyNameById = new Map<string, string>();
  const partyList = Array.isArray((estimate as any)?.parties) ? ((estimate as any).parties as any[]) : [];
  for (const p of partyList) {
    const id = typeof p?.id === "string" ? String(p.id) : "";
    if (id) partyNameById.set(id, String(p?.name || "").trim());
  }

  const descriptionText = `${estimate.styleTitle}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`;
  const estimateDisplayName = String((estimate as any)?.name || "").trim();
  const descriptionDisplayText = estimateDisplayName
    ? `${estimateDisplayName}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`
    : descriptionText;
  const acceptanceText =
    "The above prices, specifications and conditions are satisfactory and hereby accepted. You are authorized to do the work as specified.\n" +
    "By signing below you agree to have Vasseur Fencing complete all listed line items above in this document.\n" +
    "We look forward to working with you!";
  const effectiveTotal = (() => {
    const base = Number(totals.total) || 0;
    const candidate =
      Math.round(
        (Number(totals.materialsSubtotal || 0) +
          Number(totals.laborSubtotal || 0) +
          Number(totals.additionalSubtotal || 0) +
          removalTotal) *
          100
      ) / 100;
    const baseRounded = Math.round(base * 100) / 100;
    if (Math.abs(candidate - baseRounded) <= 0.01) return baseRounded;
    if (removalTotal > 0 && Math.abs(candidate - removalTotal - baseRounded) <= 0.01) return candidate;
    return baseRounded;
  })();
  const remainingBalance = Math.max(0, Math.round((effectiveTotal - Number(estimate.depositTotal)) * 100) / 100);
  const estimateIncludesText =
    "Estimate Includes all labor, materials, taxes, 811 miss dig ticket, and a 12 month workmanship warranty.\n" +
    `-The "Materials & Expences" ${money(estimate.depositTotal)} must be paid prior to ordering materials.\n` +
    `-The remaining Balance of ${money(remainingBalance)} is due upon completion of the fence.`;

  const DPR = 2.5;
  const CONTENT_W = 778;
  const PAD_X = 16;
  const INNER_W = CONTENT_W - PAD_X * 2;
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  const GREEN = "#244B2A";
  const BROWN = "#8A5A2B";
  const LIGHT = "#F4F4F4";
  const MID = "#E6E6E6";
  const TEXT = "#111111";

  const workCanvas = document.createElement("canvas");
  workCanvas.width = Math.round(CONTENT_W * DPR);
  workCanvas.height = Math.round(2800 * DPR);
  const ctx = workCanvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(DPR, DPR);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, CONTENT_W, 2800);
  ctx.textBaseline = "top";

  let y = 20;

  // Header: logo left, contact right
  let headerBottom = y;
  try {
    const imgEl = document.querySelector("img.headerImage") as HTMLImageElement | null;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      const h = 96;
      const w = (imgEl.naturalWidth / imgEl.naturalHeight) * h;
      ctx.drawImage(imgEl, PAD_X, y, w, h);
      headerBottom = Math.max(headerBottom, y + h);
    }
  } catch {
  }

  let contactY = y;
  ctx.textAlign = "right";
  ctx.fillStyle = TEXT;
  if (company.salespersonName) {
    ctx.font = `800 9px ${FONT}`;
    ctx.fillText(String(company.salespersonName), CONTENT_W - PAD_X, contactY);
    contactY += 11;
  }
  ctx.font = `400 9px ${FONT}`;
  for (const line of company.addressLines ?? []) {
    ctx.fillText(String(line), CONTENT_W - PAD_X, contactY);
    contactY += 11;
  }
  if (company.email) {
    ctx.fillText(String(company.email), CONTENT_W - PAD_X, contactY);
    contactY += 11;
  }
  if (company.phone) {
    ctx.fillText(String(company.phone), CONTENT_W - PAD_X, contactY);
    contactY += 11;
  }
  y = Math.max(headerBottom, contactY) + 2;

  // Title "Estimate"
  ctx.textAlign = "center";
  ctx.fillStyle = TEXT;
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText("Estimate", CONTENT_W / 2, y);
  y += 32;

  // Rule
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(PAD_X, y, INNER_W, 2);
  y += 5;

  // Submitted block
  const drawCenteredLabelValue = (label: string, val: string) => {
    ctx.font = `800 9px ${FONT}`;
    const lw = label ? ctx.measureText(label + " ").width : 0;
    ctx.font = `600 9px ${FONT}`;
    const vw = val ? ctx.measureText(val).width : 0;
    const startX = (CONTENT_W - (lw + vw)) / 2;
    ctx.textAlign = "left";
    if (label) {
      ctx.font = `800 9px ${FONT}`;
      ctx.fillText(label, startX, y);
    }
    if (val) {
      ctx.font = `600 9px ${FONT}`;
      ctx.fillText(val, startX + lw, y);
    }
    y += 11;
  };
  drawCenteredLabelValue("Submitted on:", formatContractDate(estimate.submittedOn));
  drawCenteredLabelValue("Estimate For:", "");
  if (estimate.customer.name) drawCenteredLabelValue("", String(estimate.customer.name));
  if (estimate.projectAddress) drawCenteredLabelValue("", String(estimate.projectAddress));
  if (estimate.customer.phone) drawCenteredLabelValue("", String(estimate.customer.phone));
  if (estimate.customer.email) drawCenteredLabelValue("", String(estimate.customer.email));
  y += 3;

  // Style bar
  ctx.fillStyle = BROWN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(estimateDisplayName || estimate.styleTitle || "", CONTENT_W / 2, y + 4);
  y += 22;

  // Description bar + row
  ctx.fillStyle = GREEN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Description", PAD_X + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText("Quantity LF", CONTENT_W - PAD_X - 7, y + 4);
  y += 18;

  ctx.fillStyle = TEXT;
  ctx.font = `700 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(descriptionDisplayText, PAD_X + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText(String(Math.round(totalLf)), CONTENT_W - PAD_X - 7, y + 4);
  ctx.fillStyle = MID;
  ctx.fillRect(PAD_X, y + 17, INNER_W, 1);
  y += 24;

  // Materials & Expenses
  const colUnitW = 105;
  const colQtyW = 86;
  const qtyRightX = CONTENT_W - PAD_X - colUnitW - 8;
  const unitRightX = CONTENT_W - PAD_X - 7;
  ctx.fillStyle = GREEN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Materials & Expenses", PAD_X + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText("Quantity", qtyRightX, y + 4);
  ctx.fillText("Unit Price", unitRightX, y + 4);
  y += 18;

  const matMaxNameW = INNER_W - colUnitW - colQtyW - 24;
  (sections.materials || []).forEach((r, idx) => {
    ctx.font = `400 9.5px ${FONT}`;
    const lines = wrapTextLines(ctx, String(r.name || ""), matMaxNameW);
    const rowH = Math.max(17, lines.length * 12 + 5);
    ctx.fillStyle = idx % 2 ? LIGHT : "#FFFFFF";
    ctx.fillRect(PAD_X, y, INNER_W, rowH);
    ctx.strokeStyle = MID;
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD_X + 0.5, y + 0.5, INNER_W - 1, rowH - 1);

    ctx.fillStyle = TEXT;
    ctx.textAlign = "left";
    ctx.font = `400 9.5px ${FONT}`;
    lines.forEach((ln, li) => {
      ctx.fillText(ln, PAD_X + 7, y + 3 + li * 12);
    });
    ctx.textAlign = "right";
    ctx.font = `700 9.5px ${FONT}`;
    ctx.fillText(String(r.qty ?? ""), qtyRightX, y + 3);
    ctx.fillText(money(r.unitPrice), unitRightX, y + 3);
    y += rowH;
  });

  // Deposit row
  y += 4;
  const priceBoxW = 192;
  const priceBoxX = CONTENT_W - PAD_X - priceBoxW;
  ctx.fillStyle = BROWN;
  ctx.fillRect(priceBoxX, y, priceBoxW, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 9.5px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Deposit Total", priceBoxX + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText(money(estimate.depositTotal), CONTENT_W - PAD_X - 7, y + 4);
  y += 24;

  // Installation (Labor) block
  const laborTopY = y;
  ctx.fillStyle = GREEN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Installation (Labor)", PAD_X + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText(`Total LF   ${Math.round(totalLf)}`, CONTENT_W - PAD_X - 7, y + 4);
  y += 24;

  ctx.fillStyle = TEXT;
  ctx.font = `400 8.5px ${FONT}`;
  ctx.textAlign = "left";
  const installNotesLines = wrapTextLines(ctx, estimate.notes || "Install fence per estimate details.", INNER_W - 14);
  for (const ln of installNotesLines) {
    ctx.fillText(ln, PAD_X + 7, y);
    y += 11.5;
  }
  const extraLaborRows = [...(sections.labor || []), ...(sections.additional || [])];
  if (extraLaborRows.length) {
    y += 4;
    ctx.font = `700 9px ${FONT}`;
    for (const r of extraLaborRows) {
      const label = String(r.name || "") === "Days labor" ? "Labor" : String(r.name || "");
      ctx.textAlign = "left";
      ctx.fillText(label, PAD_X + 7, y);
      ctx.textAlign = "right";
      ctx.fillText(money(r.price), CONTENT_W - PAD_X - 7, y);
      y += 11.5;
    }
  }
  y = Math.max(y + 4, laborTopY + 18 + 34);
  ctx.fillStyle = BROWN;
  ctx.fillRect(priceBoxX, y, priceBoxW, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 9.5px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(money(installationTotal), CONTENT_W - PAD_X - 7, y + 4);
  y += 18;
  ctx.strokeStyle = MID;
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD_X + 0.5, laborTopY + 0.5, INNER_W - 1, y - laborTopY - 1);
  y += 6;

  // Fence Removal block
  const remTopY = y;
  ctx.fillStyle = GREEN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Fence Removal", PAD_X + 7, y + 4);
  ctx.textAlign = "right";
  ctx.fillText(`Total LF   ${Math.round(totalLf)}`, CONTENT_W - PAD_X - 7, y + 4);
  y += 24;
  ctx.fillStyle = TEXT;
  ctx.font = `400 8.5px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Remove and dispose of all old fencing and concrete.", PAD_X + 7, y);
  y = Math.max(y + 16, remTopY + 18 + 34);
  ctx.fillStyle = BROWN;
  ctx.fillRect(priceBoxX, y, priceBoxW, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 9.5px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(money(removalTotal), CONTENT_W - PAD_X - 7, y + 4);
  y += 18;
  ctx.strokeStyle = MID;
  ctx.strokeRect(PAD_X + 0.5, remTopY + 0.5, INNER_W - 1, y - remTopY - 1);
  y += 6;

  // Notes block
  const notesTopY = y;
  ctx.fillStyle = GREEN;
  ctx.fillRect(PAD_X, y, INNER_W, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 10px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Notes", PAD_X + 7, y + 4);
  y += 24;
  ctx.fillStyle = TEXT;
  ctx.font = `400 8.5px ${FONT}`;
  ctx.textAlign = "center";
  const stdNotes =
    "All of the utilities for the property will have been marked by 811 Miss Dig under Vasseur Fencing's name for liability purposes,\n" +
    "and it is homeowners responcibility to obtain appropriate permits for project if necessary, including any compliance's with HOA.";
  for (const ln of wrapTextLines(ctx, stdNotes, INNER_W - 14)) {
    ctx.fillText(ln, CONTENT_W / 2, y);
    y += 11.5;
  }
  y += 4;
  ctx.strokeStyle = MID;
  ctx.strokeRect(PAD_X + 0.5, notesTopY + 0.5, INNER_W - 1, y - notesTopY - 1);
  y += 6;

  // Split with neighbors blocks if enabled
  if (splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) {
    const pbTopY = y;
    ctx.fillStyle = GREEN;
    ctx.fillRect(PAD_X, y, INNER_W, 18);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 10px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("Per-party prorated breakdown", PAD_X + 7, y + 4);
    ctx.textAlign = "right";
    ctx.fillText(`Shared LF   ${Math.round(Number(partyBreakdown.sharedLf || 0))}`, CONTENT_W - PAD_X - 7, y + 4);
    y += 24;

    const partiesArr = partyBreakdown.parties as any[];
    const cols = Math.min(3, Math.max(2, partiesArr.length));
    const gap = 8;
    const cardW = (INNER_W - 14 - gap * (cols - 1)) / cols;
    const cardH = 108;
    for (let i = 0; i < partiesArr.length; i += cols) {
      const rowSlice = partiesArr.slice(i, i + cols);
      rowSlice.forEach((p: any, cIdx: number) => {
        const cx = PAD_X + 7 + cIdx * (cardW + gap);
        ctx.strokeStyle = MID;
        ctx.strokeRect(cx + 0.5, y + 0.5, cardW - 1, cardH - 1);
        const name = String(p?.name || "").trim() || `Party ${i + cIdx + 1}`;
        ctx.fillStyle = TEXT;
        ctx.font = `900 9.5px ${FONT}`;
        ctx.textAlign = "left";
        ctx.fillText(name, cx + 6, y + 5);
        ctx.font = `800 8.5px ${FONT}`;
        ctx.textAlign = "right";
        ctx.fillText(`${Math.round((Number(p?.lfShare) || 0) * 100) / 100} LF`, cx + cardW - 6, y + 5);

        const rows: Array<[string, string, boolean?]> = [
          ["Materials & Expenses", money(Number(p?.materials) || 0)],
          ["Labor", money(Number(p?.labor) || 0)],
          ["Additional fees", money(Number(p?.additional) || 0)],
          ["Fence removal", money(Number(p?.removal) || 0)],
          ["Total", money(Number(p?.total) || 0), true],
          ["Deposit", money(Number(p?.deposit) || 0)],
          ["Remaining", money(Number(p?.remaining) || 0)]
        ];
        let ry = y + 19;
        for (const [k, v, bold] of rows) {
          ctx.font = `${bold ? 900 : 700} 8.5px ${FONT}`;
          ctx.textAlign = "left";
          ctx.fillText(k, cx + 6, ry);
          ctx.textAlign = "right";
          ctx.fillText(v, cx + cardW - 6, ry);
          ry += 12;
        }
      });
      y += cardH + 6;
    }
    ctx.strokeStyle = MID;
    ctx.strokeRect(PAD_X + 0.5, pbTopY + 0.5, INNER_W - 1, y - pbTopY - 1);
    y += 6;
  }

  // Bottom grid: Disclaimer left, Total Cost right
  y += 2;
  const discW = INNER_W - priceBoxW - 10;
  ctx.fillStyle = "#000000";
  ctx.fillRect(PAD_X, y, discW, 1);
  let discY = y + 6;
  ctx.fillStyle = TEXT;
  ctx.font = `900 7.5px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Disclaimer:", PAD_X, discY);
  discY += 11;
  ctx.font = `400 7.5px ${FONT}`;
  for (const ln of wrapTextLines(ctx, estimateIncludesText, discW)) {
    ctx.fillText(ln, PAD_X, discY);
    discY += 10;
  }
  for (const ln of wrapTextLines(ctx, String(estimate.disclaimer || ""), discW)) {
    ctx.fillText(ln, PAD_X, discY);
    discY += 10;
  }

  const totalCenterX = priceBoxX + priceBoxW / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = "#A52B2B";
  ctx.font = `900 11px ${FONT}`;
  ctx.fillText("Total Cost", totalCenterX, Math.max(y + 12, discY - 28));
  ctx.fillStyle = TEXT;
  ctx.font = `900 12px ${FONT}`;
  ctx.fillText(money(totals.total), totalCenterX, Math.max(y + 26, discY - 14));

  y = Math.max(discY, y + 42) + 6;

  // Homeowner Contract bar + text
  const contractLines = [
    ...wrapTextLines(ctx, acceptanceText, INNER_W - 14),
    ...(estimate.contractText ? wrapTextLines(ctx, String(estimate.contractText), INNER_W - 14) : [])
  ];
  const contractBoxH = 22 + contractLines.length * 10.5 + 8;
  ctx.fillStyle = BROWN;
  ctx.fillRect(PAD_X, y, INNER_W, contractBoxH);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.font = `900 10px ${FONT}`;
  ctx.fillText("Homeowner Contract", CONTENT_W / 2, y + 5);
  let cy = y + 21;
  ctx.font = `400 8.2px ${FONT}`;
  for (const ln of contractLines) {
    ctx.fillText(ln, CONTENT_W / 2, cy);
    cy += 10.5;
  }
  y += contractBoxH + 14;

  // Signature lines
  const drawSigRow = (sigLabel: string, printLabel: string) => {
    const gap = 10;
    const w1 = (INNER_W - gap * 2) * (1 / 2.8);
    const w2 = w1;
    const w3 = (INNER_W - gap * 2) * (0.8 / 2.8);
    const x1 = PAD_X;
    const x2 = x1 + w1 + gap;
    const x3 = x2 + w2 + gap;
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect(x1, y, w1, 1);
    ctx.fillRect(x2, y, w2, 1);
    ctx.fillRect(x3, y, w3, 1);
    ctx.fillStyle = TEXT;
    ctx.font = `400 8.5px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText(sigLabel, x1, y + 4);
    ctx.fillText(printLabel, x2, y + 4);
    ctx.fillText("Date", x3, y + 4);
    y += 22;
  };

  if (splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) {
    (partyBreakdown.parties as any[]).forEach((p: any, idx: number) => {
      const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
      drawSigRow(`${name} Signature`, `${name} Print`);
    });
  } else {
    drawSigRow("Homeowner Signature", "Homeowner Print");
  }

  const contentH = y + 8;

  // Compose onto US Letter page (816 x 1056 at DPR)
  const PAGE_W = 816;
  const PAGE_H = 1056;
  const availW = PAGE_W - 32;
  const availH = PAGE_H - 56;
  const scaleW = availW / CONTENT_W;
  const scaleH = availH / contentH;
  const userScale = scaleMode !== "auto" && Number.isFinite(Number(scaleMode)) ? Number(scaleMode) / 100 : 1;
  const fitScale = Math.min(scaleW, scaleH, 1, userScale > 0 ? userScale / 0.8 : 1);

  const pageCanvas = document.createElement("canvas");
  pageCanvas.width = Math.round(PAGE_W * DPR);
  pageCanvas.height = Math.round(PAGE_H * DPR);
  const pctx = pageCanvas.getContext("2d");
  if (!pctx) return null;
  pctx.fillStyle = "#FFFFFF";
  pctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

  const destW = CONTENT_W * fitScale * DPR;
  const destH = contentH * fitScale * DPR;
  const destX = (pageCanvas.width - destW) / 2;
  const destY = 24 * DPR;
  pctx.drawImage(
    workCanvas,
    0,
    0,
    Math.round(CONTENT_W * DPR),
    Math.round(contentH * DPR),
    destX,
    destY,
    destW,
    destH
  );

  const jpegDataUrl = pageCanvas.toDataURL("image/jpeg", 0.92);
  const safeName = String(docTitle || "Estimate").replace(/[\\/:*?"<>|]+/g, "-").trim() || "Estimate";
  const pdfBytes = jpegDataUrlToLetterPdfBytes(jpegDataUrl, pageCanvas.width, pageCanvas.height, safeName);
  const fileName = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
  const ab = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: "application/pdf" });
  const file = new File([blob], fileName, { type: "application/pdf" });
  return { file, blob };
}

function Table({ title, rows }: { title: string; rows: ContractRow[] }) {
  return (
    <section className="section">
      <div className="sectionHeader">{title}</div>

      <div className="table">
        <div className="tr th">
          <div className="td material">Material</div>
          <div className="td qty">Qty</div>
          <div className="td unit">Unit</div>
          <div className="td unitPrice">Unit Price</div>
          <div className="td price">Price</div>
        </div>

        {rows.map((r, idx) => (
          <div key={idx} className={`tr ${idx % 2 ? "alt" : ""}`}>
            <div className="td material">{r.name}</div>
            <div className="td qty">{r.qty}</div>
            <div className="td unit">{r.unit}</div>
            <div className="td unitPrice">{money(r.unitPrice)}</div>
            <div className="td price">{money(r.price)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function EstimateContractPage() {
  const [savedData, setData] = React.useState<ContractData | null>(null);
  const salesperson = useSalesperson();
  const data = React.useMemo<ContractData | null>(
    () => (savedData ? { ...savedData, company: { ...savedData.company, ...salesperson } } : null),
    [salesperson, savedData]
  );
  const pageRef = React.useRef<HTMLElement | null>(null);
  const [portalReady, setPortalReady] = React.useState(false);
  const [embed, setEmbed] = React.useState(false);
  const [photos, setPhotos] = React.useState<JobPhoto[]>([]);
  const [startAt, setStartAt] = React.useState(0);
  const photosRequestRef = React.useRef(0);
  const [draftId, setDraftId] = React.useState<string>("");

  const setDataFromDraft = React.useCallback((id: string, draft: any) => {
    try {
      if (!hasLineItems(draft) && hasContractDetail(draft)) {
        const c = (draft as any).contract as ContractData;
        const estName = String(((draft as any)?.title ?? (draft as any)?.estimateName ?? (draft as any)?.name ?? "") || "").trim();
        if (estName && !String((c as any)?.estimate?.name || "").trim()) {
          setData({
            ...(c as any),
            estimate: {
              ...((c as any).estimate || {}),
              name: estName
            }
          } as any);
        } else {
          setData(c);
        }
        return;
      }

      setData(buildContractFromDraft(id, draft));
    } catch {
    }
  }, []);

  // Shows the copy on this device first, then the saved one unless the device's
  // copy is both complete and newer. Returns whether a full contract was shown.
  const showDraft = React.useCallback(async (id: string, isCancelled: () => boolean) => {
    const snap = readUnsavedSnapshot();
    const saved = readDraftStore()?.[id];
    const unsaved = snapshotMatchesDraftId(snap, id);
    // Unsaved edits don't carry the date the estimate was created.
    const local = unsaved ? { ...snap, createdAt: saved?.createdAt } : saved;
    const localTs = unsaved ? Number.MAX_SAFE_INTEGER : draftTs(local);
    const localComplete = hasContractDetail(local);
    // Refreshes run often, so keep the same list unless it really changed.
    const showPhotos = async (...drafts: any[]) => {
      const request = ++photosRequestRef.current;
      const [saved, installed] = await Promise.all([withoutMissingStyles(jobPhotos(...drafts)), fetchInstallPhotos(id)]);
      const next = [...saved, ...asJobPhotos(installed)];
      if (request !== photosRequestRef.current || isCancelled()) return;
      setPhotos((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    if (localComplete && !isCancelled()) {
      setDataFromDraft(id, local);
      void showPhotos(local);
    }

    const remote = await fetchContractDraft(id).catch(() => null);
    if (isCancelled()) return true;
    if (remote && (!localComplete || (hasContractDetail(remote) && draftTs(remote) >= localTs))) {
      setDataFromDraft(id, remote);
      void showPhotos(remote, local);
      return hasContractDetail(remote);
    }
    if (localComplete && !local.createdAt && remote?.createdAt) setDataFromDraft(id, { ...local, createdAt: remote.createdAt });
    void showPhotos(local, remote);
    return localComplete;
  }, [setDataFromDraft]);

  const computeDocTitle = React.useCallback((d: ContractData | null) => {
    try {
      if (!d) return "Estimate";
      const estName = String((d as any)?.estimate?.name || "").trim();
      const customer = String((d as any)?.estimate?.customer?.name || "").trim();
      const address = String((d as any)?.estimate?.projectAddress || "").trim();
      const style = String((d as any)?.estimate?.styleTitle || "").trim();
      const effectiveEstName = estName || style;

      if (customer && effectiveEstName) return `${customer}, (${effectiveEstName})`;
      if (effectiveEstName) return effectiveEstName;
      return customer || address || "Estimate";
    } catch {
      return "Estimate";
    }
  }, []);

  React.useEffect(() => {
    if (!draftId) return;
    let cancelled = false;

    const refresh = () => showDraft(draftId, () => cancelled);

    const debouncedRefresh = (() => {
      let t: any = null;
      return () => {
        try {
          if (t) window.clearTimeout(t);
          t = window.setTimeout(() => {
            if (cancelled) return;
            void refresh();
          }, 150);
        } catch {
          if (!cancelled) void refresh();
        }
      };
    })();

    let realtimeChannel: any = null;
    try {
      if (supabaseConfigured) {
        const workspaceId = resolveWorkspaceId();
        realtimeChannel = supabase
          .channel(`vf-contract-${draftId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "drafts",
              filter: `workspace_id=eq.${workspaceId || DEFAULT_WORKSPACE_ID}`
            },
            (payload: any) => {
              try {
                const changedId = String(payload?.new?.draft_id ?? payload?.old?.draft_id ?? "");
                if (changedId && changedId !== draftId) return;
              } catch {
              }
              debouncedRefresh();
            }
          )
          .subscribe();
      }
    } catch {
      realtimeChannel = null;
    }

    const onChanged = () => {
      debouncedRefresh();
    };
    window.addEventListener("vf-drafts-changed", onChanged);

    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== "vf_estimate_drafts_v1") return;
      debouncedRefresh();
    };
    window.addEventListener("storage", onStorage);

    const onVisibility = () => {
      try {
        if (document.visibilityState === "visible") debouncedRefresh();
      } catch {
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const pollId = window.setInterval(() => {
      try {
        if (document.visibilityState === "visible") debouncedRefresh();
      } catch {
      }
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        if (realtimeChannel) supabase.removeChannel(realtimeChannel);
      } catch {
      }
      window.removeEventListener("vf-drafts-changed", onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [draftId, showDraft]);

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      let nextDraftId = "";
      try {
        try {
          const q = new URLSearchParams(window.location.search);
          setEmbed(q.get("embed") === "1");
          setStartAt(Math.max(0, Math.floor(Number(q.get("photo")) || 0)));
        } catch {
          setEmbed(false);
        }

        nextDraftId = (() => {
          try {
            const q = new URLSearchParams(window.location.search);
            return String(q.get("draft") || "").trim();
          } catch {
            return "";
          }
        })();
        if (!cancelled) setDraftId(nextDraftId);
        if (nextDraftId && (await showDraft(nextDraftId, () => cancelled))) return;
      } catch {
        // ignore
      }

      try {
        let raw: string | null = null;
        try {
          raw = window.localStorage.getItem(STORAGE_KEY);
        } catch {
          raw = null;
        }
        if (!raw) {
          try {
            raw = window.sessionStorage.getItem(STORAGE_KEY);
          } catch {
            raw = null;
          }
        }
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (nextDraftId) {
          const cachedId = String((parsed as any)?.estimate?.id || "").trim();
          if (cachedId && cachedId !== nextDraftId) return;
        }
        if (!cancelled) setData(parsed);
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showDraft]);

  React.useEffect(() => {
    setPortalReady(true);
  }, []);

  React.useEffect(() => {
    try {
      document.title = computeDocTitle(data);
    } catch {
      // ignore
    }
  }, [computeDocTitle, data]);

  const printHiddenElsRef = React.useRef<HTMLElement[]>([]);
  const [printScaleMode, setPrintScaleMode] = React.useState<string>("auto");
  const printScaleModeRef = React.useRef<string>("auto");

  const applyPrintIsolation = React.useCallback(() => {
    try {
      const outer = document.querySelector(".printOuter");
      if (!outer) return;
      const hidden: HTMLElement[] = [];
      for (const child of Array.from(document.body.children)) {
        if (!(child instanceof HTMLElement)) continue;
        if (child.contains(outer)) continue;
        child.classList.add("vfPrintHide");
        hidden.push(child);
      }
      printHiddenElsRef.current = hidden;
    } catch {
    }
  }, []);

  const clearPrintIsolation = React.useCallback(() => {
    try {
      for (const el of printHiddenElsRef.current) {
        try {
          el.classList.remove("vfPrintHide");
        } catch {
        }
      }
      printHiddenElsRef.current = [];
    } catch {
    }
  }, []);

  const setPrintScale = React.useCallback((modeOverride?: string) => {
    const effectiveMode = typeof modeOverride === "string" && modeOverride ? modeOverride : printScaleModeRef.current;
    const el = pageRef.current;
    if (!el) return;

    try {
      document.documentElement.style.setProperty("--vf-print-scale", "1");

      const clone = el.cloneNode(true) as HTMLElement;
      clone.classList.add("vfPrintMeasuring");
      clone.classList.add("vfMeasureClone");
      clone.style.position = "fixed";
      clone.style.left = "-10000px";
      clone.style.top = "0";
      clone.style.visibility = "hidden";
      clone.style.pointerEvents = "none";
      clone.style.width = "8.1in";
      clone.style.maxWidth = "8.1in";
      clone.style.margin = "0";
      clone.style.padding = "0.28in 0.16in 0.18in";
      clone.style.boxSizing = "border-box";
      clone.style.background = "#fff";
      clone.style.transform = "none";
      (clone.style as any).webkitTransform = "none";

      document.body.appendChild(clone);

      const PAGE_W = 8.5 * 96;
      const PAGE_H = 11 * 96;
      const PAGE_MARGIN_X = 0.16 * 96;
      const PAGE_MARGIN_TOP = 0.36 * 96;
      const PAGE_MARGIN_BOTTOM = 0.24 * 96;
      const SIDE_SAFE = 0.08 * 96;
      const TOP_SAFE = 0.16 * 96;
      const BOTTOM_SAFE = 0.16 * 96;
      const TOP_GAP = 0.08 * 96;

      const availW = PAGE_W - PAGE_MARGIN_X * 2 - SIDE_SAFE;
      const availH = PAGE_H - PAGE_MARGIN_TOP - PAGE_MARGIN_BOTTOM - TOP_GAP - TOP_SAFE - BOTTOM_SAFE;

      const rect = clone.getBoundingClientRect();
      const w = Math.max(1, Number((clone as any).scrollWidth) || rect.width);
      const h = Math.max(1, Number((clone as any).scrollHeight) || rect.height);
      document.documentElement.style.setProperty("--vf-print-content-w", `${Math.ceil(w)}px`);
      document.documentElement.style.setProperty("--vf-print-content-h", `${Math.ceil(h)}px`);
      const scaleW = availW / w;
      const scaleH = availH / h;
      const scale = Math.min(scaleW, scaleH, 1) * 0.80;
      const clamped = Math.max(0.2, Math.min(1, scale));
      const est: any = (data as any)?.estimate;
      const prefers85 =
        Boolean(est?.splitWithNeighborsEnabled) &&
        ((Number(est?.sharedLf) || 0) > 0 || (Number(est?.sharedTotal) || 0) > 0);
      const autoCap = prefers85 ? 0.85 : 1;
      const chosenCap = effectiveMode === "auto" ? autoCap : Number(effectiveMode) / 100;
      const userCap = Number.isFinite(chosenCap) ? Math.max(0.2, Math.min(1, chosenCap)) : 1;
      const finalScale = Math.min(clamped, userCap, 0.80);
      const rounded = Math.round(finalScale * 1000) / 1000;
      document.documentElement.style.setProperty("--vf-print-scale", String(rounded));

      try {
        clone.remove();
      } catch {
      }
    } catch {
      const fallbackFromMode = (() => {
        if (effectiveMode !== "auto") {
          const n = Number(effectiveMode);
          if (!Number.isFinite(n)) return 0.8;
          return Math.max(0.2, Math.min(0.8, n / 100));
        }
        return 0.8;
      })();
      document.documentElement.style.setProperty("--vf-print-scale", String(fallbackFromMode));
    }
  }, [data]);

  React.useEffect(() => {
    try {
      if (!data) return;
      const t = window.setTimeout(() => setPrintScale(), 0);
      return () => window.clearTimeout(t);
    } catch {
      return;
    }
  }, [data, printScaleMode, setPrintScale]);

  React.useEffect(() => {
    const onBeforePrint = () => {
      applyPrintIsolation();
    };
    window.addEventListener("beforeprint", onBeforePrint);
    const onAfterPrint = () => clearPrintIsolation();
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, [applyPrintIsolation, clearPrintIsolation]);

  React.useEffect(() => {
    try {
      if (typeof window === "undefined") return;
      if (!window.matchMedia) return;
      const mql = window.matchMedia("print");

      const handler = (e: any) => {
        const matches = typeof e?.matches === "boolean" ? e.matches : Boolean(mql.matches);
        if (matches) {
          applyPrintIsolation();
        } else {
          clearPrintIsolation();
        }
      };

      if (typeof (mql as any).addEventListener === "function") {
        (mql as any).addEventListener("change", handler);
        return () => (mql as any).removeEventListener("change", handler);
      }

      if (typeof (mql as any).addListener === "function") {
        (mql as any).addListener(handler);
        return () => (mql as any).removeListener(handler);
      }
    } catch {
    }
  }, [applyPrintIsolation, clearPrintIsolation]);

  const handlePrint = React.useCallback(() => {
    const docTitle = computeDocTitle(data);
    try {
      document.title = docTitle;
    } catch {
      // ignore
    }

    const nav: any = typeof window !== "undefined" ? window.navigator : null;
    const isStandalone =
      Boolean(nav?.standalone) ||
      Boolean(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    const ua = String(nav?.userAgent || "");
    const isIos = /iPad|iPhone|iPod/i.test(ua) || (nav?.platform === "MacIntel" && Number(nav?.maxTouchPoints) > 1);

    if (isIos && isStandalone && data) {
      try {
        const res = renderContractPdfFile(data, docTitle, printScaleModeRef.current);
        if (res && typeof nav?.share === "function") {
          const canShareFiles = typeof nav.canShare === "function" ? nav.canShare({ files: [res.file] }) : true;
          if (canShareFiles) {
            void nav.share({ files: [res.file] }).catch(() => {});
            return;
          }
        }
        if (res) {
          const url = URL.createObjectURL(res.blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = res.file.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 15000);
          return;
        }
      } catch {
        // fall through to window.print()
      }
    }

    applyPrintIsolation();
    window.print();
  }, [applyPrintIsolation, computeDocTitle, data]);

  const handleEmail = React.useCallback(() => {
    try {
      if (!data) return;
      const to = String(data.estimate?.customer?.email || "").trim();
      if (!to) return;
      const url = contractEmailUrl({
        to,
        customerName: String(data.estimate?.customer?.name || ""),
        sender: String(data.company?.salespersonName || ""),
        phone: String(data.company?.phone || ""),
        email: String(data.company?.email || "")
      });
      window.location.href = url;
    } catch {
      // ignore
    }
  }, [data]);

  if (!data) {
    return (
      <div style={{ padding: 16 }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>No contract data</h1>
          <p style={{ marginTop: 8 }}>
            Go back to Estimates and click <b>Generate Contract</b>.
          </p>
          <button
            onClick={goBack}
            style={{ marginTop: 16, padding: "10px 20px", fontWeight: 700, borderRadius: 4, border: "1px solid rgba(255,255,255,.3)", background: "rgba(31,77,58,.85)", color: "#fff" }}
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  const { company, estimate, sections, totals } = data;
  const subtotal = totals.materialsSubtotal + totals.laborSubtotal + totals.additionalSubtotal;
  const totalLf = Number(estimate.totalLf ?? sections.labor?.[0]?.qty ?? 0);
  const removalTotal = Number(totals.removalTotal ?? 0);
  const installationTotal = Math.round((Number(totals.laborSubtotal || 0) + Number(totals.additionalSubtotal || 0)) * 100) / 100;
  const gateCount =
    (Number(estimate.walkGateCount ?? 0) || 0) + (Number(estimate.doubleGateCount ?? 0) || 0);
  const sharedLf = Number(estimate.sharedLf ?? 0);
  const sharedTotal = Number(estimate.sharedTotal ?? 0);
  const splitMode =
    Boolean((estimate as any)?.splitWithNeighborsEnabled) &&
    Array.isArray((estimate as any)?.partyBreakdown?.parties) &&
    ((estimate as any).partyBreakdown.parties as any[]).length >= 2;
  const partyBreakdown = splitMode ? ((estimate as any).partyBreakdown as any) : null;
  const segmentBreakdown = splitMode && Array.isArray((estimate as any)?.segmentBreakdown)
    ? (((estimate as any).segmentBreakdown as any[]) as any[])
    : [];
  const partyNameById = (() => {
    const m = new Map<string, string>();
    const list = Array.isArray((estimate as any)?.parties) ? ((estimate as any).parties as any[]) : [];
    for (const p of list) {
      const id = typeof (p as any)?.id === "string" ? String((p as any).id) : "";
      if (!id) continue;
      m.set(id, String((p as any)?.name || "").trim());
    }
    return m;
  })();
  const descriptionText = `${estimate.styleTitle}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`;
  const estimateDisplayName = String((estimate as any)?.name || "").trim();
  const descriptionDisplayText = estimateDisplayName
    ? `${estimateDisplayName}${gateCount ? ` + ${gateCount} gate${gateCount === 1 ? "" : "s"}` : ""}`
    : descriptionText;
  const acceptanceText =
    "The above prices, specifications and conditions are satisfactory and hereby accepted. You are authorized to do the work as specified.\n" +
    "By signing below you agree to have Vasseur Fencing complete all listed line items above in this document.\n" +
    "We look forward to working with you!";
  const effectiveTotal = (() => {
    const base = Number(totals.total) || 0;
    const candidate = Math.round((Number(totals.materialsSubtotal || 0) + Number(totals.laborSubtotal || 0) + Number(totals.additionalSubtotal || 0) + removalTotal) * 100) / 100;
    const baseRounded = Math.round(base * 100) / 100;
    // If totals.total already includes removal, it should match the full candidate.
    // Otherwise, treat it as missing and add removal.
    if (Math.abs(candidate - baseRounded) <= 0.01) return baseRounded;
    if (removalTotal > 0 && Math.abs((candidate - removalTotal) - baseRounded) <= 0.01) return candidate;
    return baseRounded;
  })();
  const remainingBalance = Math.max(0, Math.round((effectiveTotal - Number(estimate.depositTotal)) * 100) / 100);
  const estimateIncludesText =
    "Estimate Includes all labor, materials, taxes, 811 miss dig ticket, and a 12 month workmanship warranty.\n" +
    `-The \"Materials & Expences\" ${money(estimate.depositTotal)} must be paid prior to ordering materials.\n` +
    `-The remaining Balance of ${money(remainingBalance)} is due upon completion of the fence.`;

  return (
    <>
      <style>{PRINT_CSS}</style>

      {portalReady
        ? (!embed
          ? createPortal(
          <div className="noPrint stickyBack" aria-label="Contract actions">
            <div className="stickyBackInner">
              <div className="stickyBar">
                <button onClick={goBack} className="backBtnHalf">Back</button>
                <button onClick={handleEmail} className="backBtnHalf" disabled={!estimate.customer.email}>Email</button>
                <button onClick={handlePrint} className="backBtnHalf">Print / Save PDF</button>
              </div>
              <div className="stickyScaleRow">
                <div className="stickyScaleLabel">Print scale</div>
                <select
                  className="stickyScaleSelect"
                  value={printScaleMode}
                  onChange={(e) => {
                    const v = String(e.target.value || "");
                    printScaleModeRef.current = v;
                    if (v !== "auto") {
                      const n = Number(v);
                      if (!Number.isFinite(n)) return;
                      if (n < 60 || n > 80) return;
                      try {
                        document.documentElement.style.setProperty(
                          "--vf-print-scale",
                          String(Math.max(0.2, Math.min(0.8, n / 100)))
                        );
                      } catch {
                      }
                    }
                    setPrintScaleMode(v);
                    try {
                      setPrintScale(v);
                    } catch {
                    }
                  }}
                >
                  <option value="auto">Auto</option>
                  {Array.from({ length: 21 }, (_, idx) => 80 - idx).map((n) => (
                    <option key={n} value={String(n)}>{n}%</option>
                  ))}
                </select>
              </div>
            </div>
          </div>,
          document.body
          )
          : null)
        : null}

      {portalReady && !embed && photos.length ? <ContractPhotos photos={photos} startAt={startAt} /> : null}

      <div className="printOuter">
        <div className="printPos">
          <div className="printScale">
            <main ref={(el) => {
              pageRef.current = el;
            }} className="page">
        <header className="topHeader">
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="headerImage" src="/IMG_3454.JPG" alt="Vasseur Fencing" />
          </div>

          <div className="contact">
            {company.salespersonName ? <div className="contactLine contactBold">{company.salespersonName}</div> : null}
            {(company.addressLines ?? []).map((l, i) => (
              <div key={i} className="contactLine">{l}</div>
            ))}
            {company.email ? <div className="contactLine">{company.email}</div> : null}
            {company.phone ? <div className="contactLine">{company.phone}</div> : null}
          </div>
        </header>

        <div className="docTitleCentered">Estimate</div>

        <div className="rule" />

        <section className="submittedBlock">
          <div className="submittedLabel">Submitted on:</div>
          <div className="submittedValue">{formatContractDate(estimate.submittedOn)}</div>
          <div className="submittedLabel">Estimate For:</div>
          <div className="submittedValue">{estimate.customer.name}</div>
          <div className="submittedValue">{estimate.projectAddress}</div>
          {estimate.customer.phone ? <div className="submittedValue">{estimate.customer.phone}</div> : null}
          {estimate.customer.email ? <div className="submittedValue">{estimate.customer.email}</div> : null}
        </section>

        <div className="styleBar">
          <div className="styleBarText">{estimateDisplayName || estimate.styleTitle}</div>
        </div>

        <div className="descHeader">
          <div className="descHeaderLeft">Description</div>
          <div className="descHeaderRight">Quantity LF</div>
        </div>
        <div className="descRow">
          <div className="descRowLeft">{descriptionDisplayText}</div>
          <div className="descRowRight">{Math.round(totalLf)}</div>
        </div>

        <section className="materialsBlock">
          <div className="sectionBar">
            <div>Materials &amp; Expenses</div>
            <div className="sectionCols">
              <div className="colQty">Quantity</div>
              <div className="colUnit">Unit Price</div>
            </div>
          </div>

          <div className="materialsTable">
            {sections.materials.map((r, idx) => (
              <div key={idx} className={`matRow ${idx % 2 ? "alt" : ""}`}>
                <div className="matName">{r.name}</div>
                <div className="matQty">{r.qty}</div>
                <div className="matUnit">{money(r.unitPrice)}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="depositRow">
          <div className="depositLabel">Deposit Total</div>
          <div className="depositValue">{money(estimate.depositTotal)}</div>
        </div>

        <section className="workBlock">
          <div className="workHeader">
            <div>Installation (Labor)</div>
            <div className="workHeaderRight">
              <div>Total LF</div>
              <div className="workLf">{Math.round(totalLf)}</div>
            </div>
          </div>
          <div className="workBody">
            <div className="workText">
              {estimate.notes || "Install fence per estimate details."}
            </div>
            {[...(sections.labor || []), ...(sections.additional || [])].length ? (
              <div style={{ marginTop: 8 }}>
                {[...(sections.labor || []), ...(sections.additional || [])].map((r, idx) => (
                  <div key={idx} className="flex justify-between gap-3" style={{ fontSize: 9, fontWeight: 700, lineHeight: 1.2 }}>
                    <div style={{ maxWidth: "75%" }}>{String(r.name || "") === "Days labor" ? "Labor" : r.name}</div>
                    <div>{money(r.price)}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div className="workPrice">{money(installationTotal)}</div>
        </section>

        <section className="workBlock">
          <div className="workHeader">
            <div>Fence Removal</div>
            <div className="workHeaderRight">
              <div>Total LF</div>
              <div className="workLf">{Math.round(totalLf)}</div>
            </div>
          </div>
          <div className="workBody">
            <div className="workText">Remove and dispose of all old fencing and concrete.</div>
          </div>
          <div className="workPrice">{money(removalTotal)}</div>
        </section>

        <section className="notesBlock">
          <div className="sectionBar single">Notes</div>
          <div className="notesBody" style={{ whiteSpace: "pre-wrap" }}>
            {"All of the utilities for the property will have been marked by 811 Miss Dig under Vasseur Fencing's name for liability purposes,\n" +
              "and it is homeowners responcibility to obtain appropriate permits for project if necessary, including any compliance's with HOA."}
          </div>
        </section>

        {splitMode && partyBreakdown ? (
          <section className="workBlock">
            <div className="workHeader">
              <div>Segments (paid by)</div>
            </div>
            <div className="workBody" style={{ paddingTop: 8, paddingBottom: 8 }}>
              {segmentBreakdown.length ? (
                <div style={{ border: "1px solid var(--mid)", borderRadius: 10, overflow: "hidden" }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "0.9in 1.9in 0.7in 1fr 0.7in",
                      gap: 0,
                      background: "var(--green)",
                      color: "#fff",
                      fontSize: 9,
                      fontWeight: 900,
                      padding: "4px 7px"
                    }}
                  >
                    <div>Segment</div>
                    <div>Card</div>
                    <div style={{ textAlign: "right" }}>LF</div>
                    <div>Paid by</div>
                    <div style={{ textAlign: "right" }}>Remove</div>
                  </div>
                  {segmentBreakdown.map((seg: any, idx: number) => {
                    const payerType = String(seg?.payerType || "").trim() === "shared" ? "shared" : "individual";
                    const payerLabel = (() => {
                      if (payerType === "shared") {
                        const ids = Array.isArray(seg?.payerPartyIds) ? (seg.payerPartyIds as any[]) : [];
                        const names = ids
                          .map((id) => partyNameById.get(String(id || "")) || "")
                          .map((n) => String(n || "").trim())
                          .filter((n) => Boolean(n));
                        return names.length ? `Shared: ${names.join(", ")}` : "Shared";
                      }
                      const pid = String(seg?.payerPartyId || "");
                      const name = partyNameById.get(pid) || "";
                      return `Individual: ${String(name || "").trim() || "(unnamed)"}`;
                    })();
                    return (
                      <div
                        key={String(seg?.id || idx)}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "0.9in 1.9in 0.7in 1fr 0.7in",
                          padding: "4px 7px",
                          fontSize: 9,
                          fontWeight: 700,
                          background: idx % 2 ? "var(--light)" : "#fff",
                          borderTop: "1px solid var(--mid)"
                        }}
                      >
                        <div>{String(seg?.label || "")}</div>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{String(seg?.cardLabel || "")}</div>
                        <div style={{ textAlign: "right" }}>{Math.round((Number(seg?.length) || 0) * 100) / 100}</div>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{payerLabel}</div>
                        <div style={{ textAlign: "right" }}>{Boolean(seg?.removal) ? "Yes" : ""}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 9, fontWeight: 700 }}>No segments.</div>
              )}
            </div>
          </section>
        ) : null}

        {splitMode && partyBreakdown ? (
          <section className="workBlock">
            <div className="workHeader">
              <div>Per-party prorated breakdown</div>
              <div className="workHeaderRight">
                <div>Shared LF</div>
                <div className="workLf">{Math.round(Number(partyBreakdown.sharedLf || 0))}</div>
              </div>
            </div>
            <div className="workBody" style={{ paddingTop: 8, paddingBottom: 8 }}>
              {Array.isArray(partyBreakdown.parties) ? (
                <div
                  style={{
                    display: "grid",
                    gap: 8,
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    alignItems: "start"
                  }}
                >
                  {partyBreakdown.parties.map((p: any, idx: number) => {
                    const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                    return (
                      <div key={String(p?.id || idx)} style={{ border: "1px solid var(--mid)", borderRadius: 10, padding: "6px 7px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                          <div style={{ fontSize: 10, fontWeight: 900 }}>{name}</div>
                          <div style={{ fontSize: 9, fontWeight: 800 }}>{Math.round((Number(p?.lfShare) || 0) * 100) / 100} LF share</div>
                        </div>
                        <div
                          style={{
                            marginTop: 4,
                            display: "grid",
                            gridTemplateColumns: "1fr auto",
                            gap: 3,
                            fontSize: 9,
                            fontWeight: 700
                          }}
                        >
                          <div>Materials &amp; Expenses</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.materials) || 0)}</div>
                          <div>Labor</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.labor) || 0)}</div>
                          <div>Additional fees</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.additional) || 0)}</div>
                          <div>Fence removal</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.removal) || 0)}</div>
                          <div style={{ fontWeight: 900 }}>Total</div>
                          <div style={{ textAlign: "right", fontWeight: 900 }}>{money(Number(p?.total) || 0)}</div>
                          <div>Deposit</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.deposit) || 0)}</div>
                          <div>Remaining</div>
                          <div style={{ textAlign: "right" }}>{money(Number(p?.remaining) || 0)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {sharedLf > 0 || (splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) ? (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
              {sharedLf > 0 && sharedTotal > 0 ? (
                <div
                  style={{
                    border: "1px solid var(--mid)",
                    borderRadius: 10,
                    padding: "6px 7px"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 9, fontWeight: 900 }}>
                    <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Shared</div>
                    <div style={{ whiteSpace: "nowrap" }}>{money(sharedTotal)}</div>
                  </div>
                  <div style={{ marginTop: 2, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8.5, fontWeight: 700 }}>
                    <div>{Math.round(sharedLf)} LF</div>
                    <div />
                  </div>
                </div>
              ) : null}

              {splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)
                ? partyBreakdown.parties.map((p: any, idx: number) => {
                    const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                    const total = Number(p?.total) || 0;
                    const deposit = Number(p?.deposit) || 0;
                    const remaining = Number(p?.remaining) || 0;
                    return (
                      <div
                        key={String(p?.id || idx)}
                        style={{
                          border: "1px solid var(--mid)",
                          borderRadius: 10,
                          padding: "6px 7px"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 9, fontWeight: 900 }}>
                          <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
                          <div style={{ whiteSpace: "nowrap" }}>{money(total)}</div>
                        </div>
                        <div style={{ marginTop: 2, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8.5, fontWeight: 700 }}>
                          <div>Dep {money(deposit)}</div>
                          <div>Rem {money(remaining)}</div>
                        </div>
                      </div>
                    );
                  })
                : null}
            </div>
          </div>
        ) : null}

        <section className="bottomGrid">
          <div className="disclaimer">
            <div className="discTitle">Disclaimer:</div>
            <div className="discTerms" style={{ whiteSpace: "pre-wrap" }}>{estimateIncludesText}</div>
            <div className="discText">{estimate.disclaimer}</div>
          </div>

          <div className="totalCost">
            {Boolean((estimate as any)?.splitWithNeighborsEnabled) && !(splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) ? (
              <div style={{ marginBottom: 10, textAlign: "left" }}>
                <div className="totalCostLabel">Per-party totals</div>
                <div style={{ fontSize: 9, fontWeight: 800, marginTop: 3, color: "#A52B2B" }}>
                  Split is enabled, but per-party breakdown is not available.
                </div>
                <div style={{ fontSize: 8.5, fontWeight: 700, marginTop: 2 }}>
                  Make sure you have 2+ parties and assign segment payers.
                </div>
              </div>
            ) : null}

            <div className="totalCostLabel">Total Cost</div>
            <div className="totalCostValue">{money(totals.total)}</div>
          </div>
        </section>

        <div className="contractBar">Homeowner Contract</div>
        <div className="contractText">
          <div style={{ whiteSpace: "pre-wrap" }}>{acceptanceText}</div>
          {estimate.contractText ? (
            <div style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{estimate.contractText}</div>
          ) : null}
        </div>

        <div className="sigLines">
          {splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)
            ? partyBreakdown.parties.map((p: any, idx: number) => {
                const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
                return (
                  <div key={String(p?.id || idx)} style={{ marginTop: 10 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.8fr", gap: 10, marginTop: 8 }}>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">{name} Signature</div>
                      </div>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">{name} Print</div>
                      </div>
                      <div>
                        <div className="sigLine" />
                        <div className="sigLabel">Date</div>
                      </div>
                    </div>
                  </div>
                );
              })
            : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.8fr", gap: 10, marginTop: 8 }}>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Homeowner Signature</div>
                  </div>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Homeowner Print</div>
                  </div>
                  <div>
                    <div className="sigLine" />
                    <div className="sigLabel">Date</div>
                  </div>
                </div>
              </>
            )}
        </div>
            </main>
          </div>
        </div>
      </div>
    </>
  );
}

const PRINT_CSS = `
:root{ --green:#244B2A; --brown:#8A5A2B; --text:#111; --light:#F4F4F4; --mid:#E6E6E6; --vf-print-scale:0.80; --vf-print-content-w: 778px; --vf-print-content-h: 1056px; }
*{ box-sizing:border-box; }
html,body{ margin:0; padding:0; color:var(--text); font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif; background:#fff; }
body{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page{ width: 8.5in; margin: 0 auto; padding: 0.35in 0.28in 0.14in; }
.controls{ padding:10px; display:flex; justify-content:center; }
.btn{ padding:10px 14px; border-radius:10px; border:1px solid #ddd; background:#fff; cursor:pointer; font-weight:600; }
.noPrint{ display:block; }
.topHeader{ display:grid; grid-template-columns: 3.2in 1fr; align-items:start; gap:6px; }
.headerImage{ display:block; height:124px; width:auto; object-fit:contain; margin-top:0; }
.vfPrintMeasuring .topHeader{ gap:2px; }
.vfPrintMeasuring .headerImage{ height:96px; }
.docTitleCentered{ text-align:center; font-size:30px; font-weight:900; margin:0 0 2px; line-height:1; }
.contact{ text-align:right; font-size:9px; line-height:1.2; margin-top:0; }
.contactBold{ font-weight:800; }
.rule{ height:2px; background:#000; opacity:.6; margin:2px 0; }
.submittedBlock{ text-align:center; font-size:9px; line-height:1.2; margin: 0 0 3px; }
.submittedLabel{ font-weight:800; display:inline; margin-right:4px; }
.submittedValue{ font-weight:600; }
.styleBar{ background:var(--brown); color:#fff; padding:3px 7px; font-weight:900; text-align:center; margin: 4px 0 4px; font-size:10px; }
.descHeader{ display:flex; justify-content:space-between; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.descRow{ display:flex; justify-content:space-between; padding:3px 7px; border-bottom:1px solid var(--mid); font-size:10px; font-weight:700; }
.materialsBlock{ margin-top:6px; }
.sectionBar{ display:flex; justify-content:space-between; align-items:center; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.sectionBar.single{ justify-content:flex-start; }
.sectionCols{ display:grid; grid-template-columns: .9in 1.1in; gap:8px; font-size:10px; }
.materialsTable{ border-left:1px solid var(--mid); border-right:1px solid var(--mid); }
.matRow{ display:grid; grid-template-columns: 1fr .9in 1.1in; padding:3px 7px; border-bottom:1px solid var(--mid); font-size:9.5px; }
.matRow.alt{ background:var(--light); }
.matQty, .matUnit{ text-align:right; font-weight:700; }
.depositRow{ margin-top:4px; display:flex; justify-content:flex-end; align-items:center; gap:8px; background:var(--brown); color:#fff; padding:3px 7px; font-weight:900; font-size:9.5px; width: 2.0in; margin-left:auto; }
.workBlock{ margin-top:6px; border:1px solid var(--mid); }
.workHeader{ display:flex; justify-content:space-between; align-items:center; background:var(--green); color:#fff; padding:3px 7px; font-weight:900; font-size:10px; }
.workHeaderRight{ display:flex; gap:10px; align-items:baseline; }
.workLf{ font-weight:900; }
.workBody{ padding:6px 7px; font-size:8.5px; min-height:34px; }
.workText{ line-height:1.35; }
.workPrice{ background:var(--brown); color:#fff; font-weight:900; padding:3px 7px; font-size:9.5px; width: 2.0in; margin-left:auto; text-align:right; }
.notesBlock{ margin-top:6px; border:1px solid var(--mid); }
.notesBody{ padding:6px 7px; font-size:8.5px; text-align:center; }
.bottomGrid{ display:grid; grid-template-columns: 1fr 2.0in; gap:10px; margin-top:8px; align-items:end; }
.disclaimer{ border-top:1px solid #000; padding-top:6px; font-size:7.5px; }
.discTitle{ font-weight:900; margin-bottom:4px; }
.discText{ line-height:1.35; }
.totalCost{ text-align:center; }
.totalCostLabel{ color:#A52B2B; font-weight:900; font-size:11px; }
.totalCostValue{ font-weight:900; font-size:12px; margin-top:1px; }
.contractBar{ margin-top:6px; background:var(--brown); color:#fff; padding:5px 7px; text-align:center; font-weight:900; font-size:10px; }
.contractText{ background:var(--brown); color:#fff; padding:5px 7px; text-align:center; font-size:8.2px; line-height:1.2; }
.contractText .totalTerms{ font-size:7.3px; line-height:1.15; margin-bottom:4px; }
.sigLines{ margin-top:8px; }
.sigLineRow{ margin-top:8px; }
.sigLine{ height:1px; background:#000; opacity:.8; }
.sigLabel{ font-size:8.5px; margin-top:3px; }

.stickyBack{ position:fixed; left:0; right:0; bottom:0; z-index:50; padding:0 16px calc(env(safe-area-inset-bottom) + 16px); }
.stickyBackInner{ max-width:980px; margin:0 auto; padding-top:12px; }
.stickyBar{ display:grid; grid-template-columns: 1fr 1fr 1fr; gap:10px; }
.stickyScaleRow{ margin-top:10px; display:flex; justify-content:center; align-items:center; gap:10px; }
.stickyScaleLabel{ color:#fff; font-size:12px; font-weight:900; letter-spacing:.01em; opacity:.92; }
.stickyScaleSelect{
  height:44px;
  border-radius:12px;
  padding:0 12px;
  border:1px solid rgba(255,255,255,.16);
  background: rgba(20,30,24,.55);
  color:#fff;
  font-weight:900;
  letter-spacing:.01em;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}
.backBtnHalf{
  width:100%;
  height:64px;
  border-radius:16px;
  border:1px solid rgba(255,255,255,.12);
  background: rgba(20,30,24,.55);
  color:#fff;
  font-size:16px;
  font-weight:900;
  letter-spacing:.02em;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 12px 30px rgba(0,0,0,.35);
}
@media print{
  @page {
    size: letter;
    margin: 0.36in 0.16in 0.24in 0.16in;
  }

  html, body, #__next {
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    display: block !important;
  }

  .printOuter {
    width: 100% !important;
    display: flex !important;
    justify-content: center !important;
    align-items: flex-start !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
  }

  .printPos {
    width: calc(var(--vf-print-content-w) * var(--vf-print-scale)) !important;
    height: calc(var(--vf-print-content-h) * var(--vf-print-scale)) !important;
    margin: 0 auto !important;
    display: flex !important;
    justify-content: center !important;
    align-items: flex-start !important;
    overflow: visible !important;
    position: relative !important;
  }

  .printScale {
    width: var(--vf-print-content-w) !important;
    margin: 0 auto !important;
    height: var(--vf-print-content-h) !important;
    transform: scale(var(--vf-print-scale)) !important;
    -webkit-transform: scale(var(--vf-print-scale)) !important;
    transform-origin: top center !important;
    -webkit-transform-origin: top center !important;
    position: absolute !important;
    top: 0 !important;
    left: 50% !important;
    translate: -50% 0 !important;
  }

  .page {
    width: 8.1in !important;
    margin: 0 auto !important;
    padding: 0.24in 0.16in 0.06in !important;
    box-sizing: border-box !important;
    transform: none !important;
    -webkit-transform: none !important;
    overflow: visible !important;
    background: #fff !important;
    box-shadow: none !important;
  }

  .noPrint,
  .stickyBack,
  nextjs-portal,
  #__next-route-announcer,
  [aria-live] {
    display: none !important;
  }

  .vfMeasureClone,
  .vfPrintHide{
    display:none !important;
  }
}
.workBlock, .materialsBlock, .notesBlock{ break-inside: avoid; page-break-inside: avoid; }

@media screen{
  html, body{ height: auto; }
  body{
    background:#fff;
    min-height: 100vh;
    display: block;
    padding: 24px 0 140px;
    overflow-y: auto;
  }
  .page{
    box-shadow: 0 10px 30px rgba(0,0,0,.12);
    background:#fff;
    width: min(720px, calc(100vw - 48px));
    max-width: 720px;
    padding: 22px;
    margin: 0 auto;
  }
}
`;
