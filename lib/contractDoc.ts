import { HOMESTEAD_SHIPPING } from "@/lib/homestead";
import { money } from "@/lib/money";
import { ratesOf } from "@/lib/rates";
import { NATHAN } from "@/lib/salesperson";
import { computeGateAwareMaterialsBreakdown, computeMaterialsAndExpensesTotal } from "@/lib/totals";
import type { QuoteItem } from "@/lib/types";
import { WARRANTY_TITLE, type WarrantyPart } from "@/lib/warranty";

function readDraftStore(): Record<string, any> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem("vf_estimate_drafts_v1");
    return raw ? (JSON.parse(raw) as Record<string, any>) : {};
  } catch {
    return {};
  }
}

export function formatContractDate(value: unknown) {
  const date = new Date(String(value || ""));
  if (!Number.isFinite(date.getTime())) return String(value || "");
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export function buildContractFromDraft(draftId: string, draft: any): ContractData {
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
    // Picked up, or not typed in yet.
    .filter((i) => !(i.name === HOMESTEAD_SHIPPING && !(Number(i.lineTotal) > 0)))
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

export type ContractRow = { name: string; qty: number; unit: string; unitPrice: number; price: number };

export type ContractData = {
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
  // Only on a contract to sign.
  warranty?: WarrantyPart[];
};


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

// One letter page for each picture, all the same size.
export function jpegDataUrlToLetterPdfBytes(jpegs: string | string[], imgW: number, imgH: number, docTitle: string): Uint8Array {
  const pages = [jpegs].flat();
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let offset = 0;
  const push = (b: Uint8Array | string) => {
    const bytes = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(bytes);
    offset += bytes.length;
  };
  // Numbered in the order they're added, from 1.
  const object = (...parts: Array<Uint8Array | string>) => {
    offsets.push(offset);
    push(`${offsets.length} 0 obj\n`);
    parts.forEach(push);
    push("\nendobj\n");
  };
  const title = String(docTitle || "Estimate").replace(/[\\()]/g, "\\$&");
  push("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object(`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  pages.forEach((jpeg, i) => {
    const bytes = Uint8Array.from(window.atob(jpeg.slice(jpeg.indexOf(",") + 1)), (c) => c.charCodeAt(0));
    const content = "q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n";
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${4 + i * 3} 0 R >> >> /Contents ${5 + i * 3} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`, bytes, "\nendstream");
    object(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  });
  object(`<< /Title (${title}) >>`);
  const start = offset;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info ${offsets.length} 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(offset);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export type SignaturePoint = { x: number; y: number };
// strokes: each time the finger was down.
export type ContractSignature = { strokes: SignaturePoint[][]; name: string; at: Date };

// Curves through the points, so a quick loop isn't made of corners.
export function traceStroke(c: CanvasRenderingContext2D, points: SignaturePoint[]) {
  c.beginPath();
  c.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) c.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + points[i + 1].x) / 2, (points[i].y + points[i + 1].y) / 2);
  c.lineTo(points.at(-1)!.x, points.at(-1)!.y);
  c.stroke();
}

// Who the contract has signature lines for, in the order they're drawn.
export function contractSigners(data: ContractData): Array<{ role: string; name: string }> {
  const estimate = data.estimate as any;
  const parties = estimate?.splitWithNeighborsEnabled && Array.isArray(estimate?.partyBreakdown?.parties) ? (estimate.partyBreakdown.parties as any[]) : [];
  if (parties.length < 2) return [{ role: "Homeowner", name: String(estimate?.customer?.name || "").trim() }];
  return parties.map((p, i) => ({ role: String(p?.name || "").trim() || `Party ${i + 1}`, name: String(p?.name || "").trim() }));
}

// The warranty as its own page, with the contract's header, colors and bars.
function warrantyPage(data: ContractData, signed: ContractSignature[], logo: HTMLImageElement | null): string {
  const [W, H, PAD, DPR] = [816, 1056, 48, 2.5];
  const inner = W - PAD * 2;
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  const page = document.createElement("canvas");
  page.width = W * DPR;
  page.height = H * DPR;
  const c = page.getContext("2d")!;
  c.scale(DPR, DPR);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, W, H);
  c.textBaseline = "top";
  let y = 36;
  if (logo) c.drawImage(logo, PAD, y, (logo.naturalWidth / logo.naturalHeight) * 96, 96);
  const { company, estimate } = data;
  c.textAlign = "right";
  c.fillStyle = "#111";
  [company.salespersonName, ...(company.addressLines ?? []), company.email, company.phone].filter(Boolean).forEach((line, i) => {
    c.font = `${i ? 400 : 800} 12px ${FONT}`;
    c.fillText(String(line), W - PAD, y + i * 16);
  });
  y += 106;
  c.textAlign = "center";
  c.font = `900 28px ${FONT}`;
  c.fillText(WARRANTY_TITLE, W / 2, y);
  y += 38;
  c.fillStyle = "rgba(0,0,0,.6)";
  c.fillRect(PAD, y, inner, 2);
  y += 10;
  c.fillStyle = "#111";
  c.font = `600 13px ${FONT}`;
  for (const line of [estimate.customer.name, estimate.projectAddress].filter(Boolean)) {
    c.fillText(String(line), W / 2, y);
    y += 17;
  }
  y += 10;
  for (const part of data.warranty ?? []) {
    c.fillStyle = "#244B2A";
    c.fillRect(PAD, y, inner, 26);
    c.fillStyle = "#fff";
    c.textAlign = "left";
    c.font = `900 14px ${FONT}`;
    c.fillText(part.title, PAD + 12, y + 6);
    y += 35;
    c.fillStyle = "#111";
    for (const line of part.lines) {
      const at = PAD + (part.isList ? 28 : 12);
      const lead = part.isList && /^[A-Z][^.,]{2,30}: /.test(line) ? line.slice(0, line.indexOf(":") + 1) : "";
      c.font = `400 14px ${FONT}`;
      if (part.isList) c.fillText("•", PAD + 14, y);
      const rows = wrapTextLines(c, line, W - PAD - 12 - at - (lead ? 10 : 0));
      rows.forEach((row, i) => {
        c.font = `400 14px ${FONT}`;
        if (i || !lead || !row.startsWith(lead)) return c.fillText(row, at, y + i * 19);
        c.font = `800 14px ${FONT}`;
        c.fillText(lead, at, y);
        const wide = c.measureText(`${lead} `).width;
        c.font = `400 14px ${FONT}`;
        c.fillText(row.slice(lead.length).trim(), at + wide, y);
      });
      y += rows.length * 19 + 5;
    }
    y += 9;
  }
  c.fillStyle = "#8A5A2B";
  c.fillRect(PAD, y, inner, 34);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.font = `800 13px ${FONT}`;
  const [first] = signed;
  c.fillText(first ? `Accepted with the contract by ${signed.map((s) => s.name).join(" and ")}, ${first.at.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Signing the contract accepts this warranty with it.", W / 2, y + 10, inner - 20);
  const jpeg = page.toDataURL("image/jpeg", 0.92);
  page.width = page.height = 0;
  return jpeg;
}

type RenderExtras = {
  // One for each of contractSigners, or null for a line left blank.
  signatures?: Array<ContractSignature | null>;
  // For added work: the price before it.
  was?: number | null;
  // Off the contract's own page, where the logo isn't already showing.
  logo?: HTMLImageElement | null;
};
export function renderContractPdfFile(data: ContractData, docTitle: string, scaleMode: string, { signatures = [], was = null, logo = null }: RenderExtras = {}): { file: File; blob: Blob; images: string[] } | null {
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
    const imgEl = logo ?? (document.querySelector("img.headerImage") as HTMLImageElement | null);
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

  if (was != null) {
    ctx.fillStyle = TEXT;
    ctx.font = `800 9px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(`Updated contract with added work. Price before: ${money(was)}. New total: ${money(totals.total)}.`, CONTENT_W / 2, y - 6);
    y += 14;
  }

  // Signature lines
  const drawSigRow = (sigLabel: string, printLabel: string, signed?: ContractSignature | null) => {
    const gap = 10;
    const w1 = (INNER_W - gap * 2) * (1 / 2.8);
    const w2 = w1;
    const w3 = (INNER_W - gap * 2) * (0.8 / 2.8);
    const x1 = PAD_X;
    const x2 = x1 + w1 + gap;
    const x3 = x2 + w2 + gap;
    if (signed) {
      // Room above the line, only on a copy that's signed.
      const room = 38;
      y += room;
      const points = signed.strokes.flat();
      const [left, top] = [Math.min(...points.map((p) => p.x)), Math.min(...points.map((p) => p.y))];
      const [wide, high] = [Math.max(...points.map((p) => p.x)) - left, Math.max(...points.map((p) => p.y)) - top];
      const scale = Math.min((w1 - 12) / Math.max(1, wide), (room + 2) / Math.max(1, high), 1);
      ctx.save();
      ctx.translate(x1 + 6, y - 2 - high * scale);
      ctx.strokeStyle = "#0b1f5c";
      ctx.lineWidth = 1.5;
      ctx.lineCap = ctx.lineJoin = "round";
      for (const s of signed.strokes) traceStroke(ctx, s.map((p) => ({ x: (p.x - left) * scale, y: (p.y - top) * scale })));
      ctx.restore();
      ctx.fillStyle = TEXT;
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText(signed.name, x2 + 4, y - 15, w2 - 8);
      ctx.fillText(signed.at.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }), x3 + 4, y - 15);
    }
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
    if (signed) {
      ctx.font = `400 6.5px ${FONT}`;
      ctx.fillText(`I agree to the terms of cost and scope of work. Signed electronically by ${signed.name}, ${signed.at.toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`, x1, y + 16);
      y += 8;
    }
    y += 22;
  };

  if (splitMode && partyBreakdown && Array.isArray(partyBreakdown.parties)) {
    (partyBreakdown.parties as any[]).forEach((p: any, idx: number) => {
      const name = String(p?.name || "").trim() || `Party ${idx + 1}`;
      drawSigRow(`${name} Signature`, `${name} Print`, signatures[idx]);
    });
  } else {
    drawSigRow("Homeowner Signature", "Homeowner Print", signatures[0]);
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
  const images = [jpegDataUrl, ...(data.warranty?.length ? [warrantyPage(data, signatures.filter((x) => x !== null), logo ?? document.querySelector<HTMLImageElement>("img.headerImage"))] : [])];
  const pdfBytes = jpegDataUrlToLetterPdfBytes(images, pageCanvas.width, pageCanvas.height, safeName);
  const fileName = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
  const ab = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: "application/pdf" });
  const file = new File([blob], fileName, { type: "application/pdf" });
  return { file, blob, images };
}
