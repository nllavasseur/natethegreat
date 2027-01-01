import { panelFeet } from "./aluminumDistributors";
import { wiringPriceId } from "./openers";
import { drivePriceKey, hingePriceId, isDriveLine } from "./driveGate";
import { QuoteItem, QuoteTotals } from "./types";

// Not taxed like materials are.
const FEE_NAMES = new Set(["disposal", "delivery", "shipping", "homestead shipping", "equipment fees", "equipment fee"]);
export const isFeeName = (name: unknown) => FEE_NAMES.has(String(name || "").trim().toLowerCase());

// markup: percent, like 25.
export function computeMaterialsAndExpensesTotal(materialItems: QuoteItem[], markup: number): number {
  const sum = (arr: QuoteItem[]) =>
    arr.reduce((a, b) => {
      const v = Number((b as any)?.lineTotal);
      return a + (Number.isFinite(v) ? v : 0);
    }, 0);

  const safeItems = Array.isArray(materialItems) ? materialItems : [];
  const feesTotal = sum(safeItems.filter((i) => i.section === "materials" && isFeeName(i.name)));
  const materialsBase = sum(safeItems.filter((i) => i.section === "materials" && !isFeeName(i.name)));

  const v = ((materialsBase * 1.08 + feesTotal) * (1 + markup / 100));
  return Math.round(v * 100) / 100;
}

export function computeTotals(items: QuoteItem[], discount: number, tax: number, depositTotal: number): QuoteTotals {
  const sum = (arr: QuoteItem[]) =>
    arr.reduce((a, b) => {
      const v = Number((b as any)?.lineTotal);
      return a + (Number.isFinite(v) ? v : 0);
    }, 0);

  const materialsSubtotal = sum(items.filter(i => i.section === "materials"));
  const laborSubtotal = sum(items.filter(i => i.section === "labor"));
  const additionalSubtotal = sum(items.filter(i => i.section === "additional"));
  const subtotal = materialsSubtotal + laborSubtotal + additionalSubtotal;

  const safeDiscount = Number.isFinite(discount) ? discount : 0;
  const safeTax = Number.isFinite(tax) ? tax : 0;
  const computedTotal = subtotal - safeDiscount + safeTax;

  return {
    materialsSubtotal,
    laborSubtotal,
    additionalSubtotal,
    subtotal,
    discount: safeDiscount,
    tax: safeTax,
    total: computedTotal,
    depositTotal: Number.isFinite(depositTotal) ? depositTotal : 0
  };
}

export function computeGateAwareMaterialsBreakdown(params: {
  markup: number;
  materialsDepositTotal: number;
  tenPercentDiscountEnabled?: boolean;
  materialItems: QuoteItem[];
  segments: any[];
  parties?: Array<{ id: string; name: string }>;
  lfShare?: Record<string, number>;
  comboCards?: any[];
  selectedFenceType?: string;
  selectedStyle?: any;
  materialsDetails?: any;
}): {
  materialsCents: Record<string, number>;
  baseDepositWithoutGates: number;
  gateDepositTotal: number;
  sharedSegmentGateDepositTotal: number;
} {
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const safeParties = Array.isArray(params.parties) ? params.parties.filter((p) => p && Boolean(p.id)) : [];
  const primaryPartyId = safeParties[0]?.id || "";
  const partyIdSet = new Set(safeParties.map((p) => p.id));
  const lfShare = params.lfShare || {};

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

  const eligibleSegments = (Array.isArray(params.segments) ? params.segments : [])
    .filter((s) => s && typeof s === "object")
    .filter((s) => !Boolean((s as any).removed))
    .filter((s) => (Number((s as any).length) || 0) > 0);

  const combo = Array.isArray(params.comboCards) ? params.comboCards : [];
  const baseCardId = typeof combo?.[0]?.id === "string" ? String(combo[0].id) : null;
  const sharedCardIds = new Set(
    combo
      .filter((c, idx) => idx > 0 && Boolean((c as any)?.shared))
      .map((c) => String((c as any)?.id || ""))
      .filter((id) => Boolean(id))
  );

  type EnrichedSeg = {
    raw: any;
    length: number;
    isWalk: boolean;
    isDouble: boolean;
    cardId: string | null;
    fenceType: string;
    styleName: string;
    md: any;
    extraPosts: number;
    isSplitRail: boolean;
    gatePosts: number;
    participants: string[];
    isSharedSegment: boolean;
  };

  const enrichedSegments: EnrichedSeg[] = eligibleSegments.map((seg: any) => {
    const length = Number(seg.length) || 0;
    const isWalk = seg.gateType === "walk" || (seg.gateType == null && Boolean(seg.gate));
    const isDouble = seg.gateType === "double";
    const cid = seg?.cardId ?? null;
    const resolvedCardId = cid === null ? baseCardId : String(cid || "");
    const card = resolvedCardId ? combo.find((c) => String((c as any)?.id || "") === resolvedCardId) : combo[0];
    const fenceType = String(card?.fenceType ?? params.selectedFenceType ?? "wood");
    const styleName = String(card?.selectedStyle?.name ?? params.selectedStyle?.name ?? "");
    const md = card?.materialsDetails ?? params.materialsDetails ?? {};
    const extraPosts = Number(card?.extraPosts ?? 0) || 0;
    const isSplitRail = fenceType === "wood" && styleName.toLowerCase().includes("split rail");

    let gatePosts = 0;
    if (isWalk || isDouble) {
      if (fenceType === "aluminum") {
        gatePosts = md?.aluminumGateAuto !== false ? 2 : 0;
      } else if (isSplitRail) {
        gatePosts = 2;
      } else {
        gatePosts = isWalk ? (length > 0 && length < 8 ? 2 : 1) : 1;
      }
    }

    const payerTypeRaw = String(seg.payerType || "").trim();
    const payerType: "individual" | "shared" = payerTypeRaw === "shared" ? "shared" : "individual";
    const individualIdRaw = typeof seg.payerPartyId === "string" ? String(seg.payerPartyId || "").trim() : "";
    const sharedIdsRaw = Array.isArray(seg.payerPartyIds)
      ? (seg.payerPartyIds as any[]).map((x) => String(x || "").trim())
      : [];
    const sharedIds = sharedIdsRaw.filter((id) => partyIdSet.has(id));

    const finalType = payerType === "shared" && sharedIds.length >= 2 ? "shared" : "individual";
    const finalIndividualId = partyIdSet.has(individualIdRaw) ? individualIdRaw : primaryPartyId;
    const finalSharedIds = sharedIds.length >= 2 ? sharedIds : [];
    const participants = finalType === "shared" ? finalSharedIds : (finalIndividualId ? [finalIndividualId] : []);

    const isSharedSegment =
      safeParties.length >= 2
        ? finalType === "shared"
        : Boolean(resolvedCardId && sharedCardIds.has(resolvedCardId));

    return {
      raw: seg,
      length,
      isWalk,
      isDouble,
      cardId: resolvedCardId || null,
      fenceType,
      styleName,
      md,
      extraPosts,
      isSplitRail,
      gatePosts,
      participants,
      isSharedSegment
    };
  });

  const walkGateSegments = enrichedSegments.filter((s) => s.isWalk);
  const doubleGateSegments = enrichedSegments.filter((s) => s.isDouble);
  const gateSegments = enrichedSegments.filter((s) => s.isWalk || s.isDouble);

  const depositTotal = round2(Number(params.materialsDepositTotal) || 0);
  if (gateSegments.length === 0) {
    return {
      materialsCents: allocateCents(depositTotal, lfShare),
      baseDepositWithoutGates: depositTotal,
      gateDepositTotal: 0,
      sharedSegmentGateDepositTotal: 0
    };
  }

  const gateRawByParty: Record<string, number> = {};
  for (const p of safeParties) gateRawByParty[p.id] = 0;
  let totalGateRaw = 0;
  let sharedGateRaw = 0;

  const attributeRawCost = (rawDollars: number, targets: EnrichedSeg[], weights?: number[]) => {
    const cost = Number(rawDollars) || 0;
    if (cost <= 0 || !targets.length) return;
    const wArr = weights && weights.length === targets.length ? weights : targets.map(() => 1);
    const totalW = wArr.reduce((a, b) => a + (Number(b) || 0), 0);
    if (totalW <= 0) return;

    totalGateRaw += cost;
    targets.forEach((seg, idx) => {
      const w = Number(wArr[idx]) || 0;
      if (w <= 0) return;
      const segCost = cost * (w / totalW);
      if (seg.isSharedSegment) {
        sharedGateRaw += segCost;
      }
      if (seg.participants.length > 0) {
        const per = segCost / seg.participants.length;
        for (const pid of seg.participants) {
          gateRawByParty[pid] = (gateRawByParty[pid] || 0) + per;
        }
      }
    });
  };

  // Group into contiguous runs per card (matching generatedMaterials) to compute exact post-driven concrete/vertical deltas
  type SegRun = {
    cardId: string | null;
    fenceType: string;
    styleName: string;
    md: any;
    segments: EnrichedSeg[];
    gateSegments: EnrichedSeg[];
    postsBase: number;
    gatePosts: number;
    postsWithGates: number;
    extraConcreteBags: number;
    extraVerticals: number;
    extraStapleBoxes: number;
  };

  const runs: SegRun[] = [];
  const usedExtraPostsByCard = new Set<string>();
  let curRunSegs: EnrichedSeg[] = [];
  const flushRun = () => {
    if (!curRunSegs.length) return;
    const first = curRunSegs[0];
    const cardKey = String(first.cardId || "__base__");
    const isFirstForCard = !usedExtraPostsByCard.has(cardKey);
    usedExtraPostsByCard.add(cardKey);

    const normStyle = first.styleName
      .trim()
      .toLowerCase()
      .replaceAll("/", ":")
      .replaceAll("-", " ")
      .replace(/\s+/g, " ");
    const useHorizCedar =
      normStyle === "horizontal cedar" ||
      normStyle === "horizontal" ||
      ((normStyle === "standard privacy" || normStyle === "standard") && first.md?.takeoffPreset === "horizontal_cedar");
    const isWireMesh =
      normStyle.includes("wire mesh") || normStyle.includes("hog wire") || normStyle.includes("mesh");
    const isFiveQuarterTwoRail = normStyle === "5:4 2 rail mesh";
    const isFourRailPoplar = normStyle.includes("poplar");

    const centerFt = (() => {
      if (first.fenceType === "aluminum") return panelFeet(first.styleName, first.md);
      if (first.fenceType === "vinyl") return Math.max(1, Number(first.md?.vinylPanelWidthFt) || 6);
      if (first.isSplitRail) return 10;
      if (useHorizCedar) return 5.5;
      if (isWireMesh && !isFiveQuarterTwoRail && !normStyle.includes("hog")) return 5.5;
      return 7.5;
    })();

    const panelsBase = curRunSegs.reduce((sum, s) => sum + Math.ceil(s.length / centerFt), 0);
    const extraPostsQty = isFirstForCard ? Math.max(0, Math.floor(Number(first.extraPosts) || 0)) : 0;
    const postsBase = (panelsBase > 0 ? panelsBase + 1 : 0) + extraPostsQty;
    const runGateSegs = curRunSegs.filter((s) => s.isWalk || s.isDouble);
    const gatePosts = runGateSegs.reduce((sum, s) => sum + s.gatePosts, 0);
    const postsWithGates = postsBase + gatePosts;

    let extraConcreteBags = 0;
    if ((first.fenceType === "wood" || first.fenceType === "aluminum") && gatePosts > 0) {
      const bagLbs = first.md?.concreteMix === "fast_set" ? 50 : 60;
      const bagsWith = postsWithGates > 0 ? Math.ceil((postsWithGates * 160) / bagLbs) : 0;
      const bagsWithout = postsBase > 0 ? Math.ceil((postsBase * 160) / bagLbs) : 0;
      extraConcreteBags = Math.max(0, bagsWith - bagsWithout);
    }

    let extraVerticals = 0;
    if (first.fenceType === "wood" && gatePosts > 0) {
      if (isFourRailPoplar) {
        const cornerCount = Math.max(0, curRunSegs.length - 1);
        const withG = Math.ceil(postsWithGates * 0.25 + cornerCount * 0.5);
        const withoutG = postsBase > 0 ? Math.ceil(postsBase * 0.25 + cornerCount * 0.5) : 0;
        extraVerticals = Math.max(0, withG - withoutG);
      } else if (useHorizCedar && Boolean(first.md?.horizontalCedarVerticals)) {
        const heightFt = Math.max(4, Math.min(6, Math.floor(Number(first.md?.vinylPanelHeightFt) || 6)));
        const boardsPerPanel = heightFt >= 6 ? 13 : heightFt === 5 ? 11 : 9;
        const baseBoards = panelsBase > 0 ? (panelsBase / 2) * boardsPerPanel : 0;
        const spineBoards = panelsBase > 0 ? panelsBase * 0.25 : 0;
        const cornerBoards = Math.max(0, Math.floor(Number(first.md?.horizontalCedarCornerAdjust) || 0));
        const withG = Math.ceil(baseBoards + postsWithGates * 0.5 + spineBoards + cornerBoards);
        const withoutG = Math.ceil(baseBoards + postsBase * 0.5 + spineBoards + cornerBoards);
        extraVerticals = Math.max(0, withG - withoutG);
      } else if (isWireMesh && !normStyle.includes("hog")) {
        if (!isFiveQuarterTwoRail || Boolean(first.md?.fiveQuarterTwoRailMeshVerticals)) {
          const withG = Math.ceil(postsWithGates / 3);
          const withoutG = postsBase > 0 ? Math.ceil(postsBase / 3) : 0;
          extraVerticals = Math.max(0, withG - withoutG);
        }
      }
    }

    let extraStapleBoxes = 0;
    if (first.fenceType === "wood" && gatePosts > 0 && (isWireMesh || first.isSplitRail)) {
      const withG = postsWithGates > 0 ? Math.ceil(Math.ceil(postsWithGates * 10) / 1000) : 0;
      const withoutG = postsBase > 0 ? Math.ceil(Math.ceil(postsBase * 10) / 1000) : 0;
      extraStapleBoxes = Math.max(0, withG - withoutG);
    }

    runs.push({
      cardId: first.cardId,
      fenceType: first.fenceType,
      styleName: first.styleName,
      md: first.md,
      segments: curRunSegs,
      gateSegments: runGateSegs,
      postsBase,
      gatePosts,
      postsWithGates,
      extraConcreteBags,
      extraVerticals,
      extraStapleBoxes
    });
    curRunSegs = [];
  };

  for (const s of enrichedSegments) {
    if (!curRunSegs.length || curRunSegs[0].cardId === s.cardId) {
      curRunSegs.push(s);
    } else {
      flushRun();
      curRunSegs.push(s);
    }
  }
  flushRun();


  const safeMaterialItems = (Array.isArray(params.materialItems) ? params.materialItems : []).filter(
    (i) => i && i.section === "materials"
  );

  const woodNonSplitGateSegments = gateSegments.filter((s) => s.fenceType === "wood" && !s.isSplitRail);
  const woodAndSplitGateSegments = gateSegments.filter((s) => s.fenceType === "wood");
  let remainingWoodGatePosts = woodNonSplitGateSegments.reduce((sum, s) => sum + s.gatePosts, 0);
  const anySplitRail = enrichedSegments.some((s) => s.isSplitRail);

  for (const it of safeMaterialItems) {
    const name = String(it.name || "").trim();
    if (!name || isFeeName(name)) continue;
    const qty = Number(it.qty) || 0;
    const unitPrice = Number(it.unitPrice) || 0;
    const lineTotal = Number(it.lineTotal) || 0;
    if (qty <= 0 || lineTotal <= 0) continue;

    const id = String((it as any).id || "").trim();

    // A driveway gate is its own run's.
    if (isDriveLine(name)) {
      const mine = gateSegments.filter((s) => [String(s.raw.id), hingePriceId(String(s.raw.id)), wiringPriceId(String(s.raw.id))].some((id) => it.priceKey === drivePriceKey(id)));
      const built = gateSegments.filter((s) => s.md?.driveGates?.[String(s.raw.id)] || s.md?.chainLink?.custom?.[String(s.raw.id)]);
      attributeRawCost(lineTotal, mine.length ? mine : built.length ? built : gateSegments);
      continue;
    }

    // 1. Walk gate items
    if (
      /^gate\s+hinge\s+kit$/i.test(name) ||
      /^vinyl\s+walk\s+gate$/i.test(name) ||
      /\bwalk\s+gate\b/i.test(name)
    ) {
      const targets = walkGateSegments.length ? walkGateSegments : gateSegments;
      attributeRawCost(lineTotal, targets);
      continue;
    }

    // 2. Double gate items
    if (
      /^double\s+gate\s+kit$/i.test(name) ||
      /^vinyl\s+double\s+gate$/i.test(name) ||
      id === "heavy_duty_double_gate_flip_latch" ||
      /heavy\s+duty\s+double\s+gate\s+flip\s+latch/i.test(name) ||
      /\bdouble\s+gate\b/i.test(name)
    ) {
      const targets = doubleGateSegments.length ? doubleGateSegments : gateSegments;
      attributeRawCost(lineTotal, targets);
      continue;
    }

    // 3. Gate framing (5 per walk gate, 10 per double gate)
    if (/\bgate\s+framing\b/i.test(name)) {
      attributeRawCost(
        lineTotal,
        gateSegments,
        gateSegments.map((s) => (s.isDouble ? 10 : 5))
      );
      continue;
    }

    // 4. Explicit gate post rows (Vinyl gate post, Aluminum gate post, Split rail gate post, blank gate post add-on)
    if (/\bgate\s+post\b/i.test(name)) {
      attributeRawCost(
        lineTotal,
        gateSegments,
        gateSegments.map((s) => Math.max(1, s.gatePosts))
      );
      continue;
    }

    // 5. Split rail gate pickets (10 per walk gate, 20 per double gate)
    if (
      /^cedar\s+pickets$/i.test(name) &&
      (anySplitRail || qty === walkGateSegments.length * 10 + doubleGateSegments.length * 20)
    ) {
      attributeRawCost(
        lineTotal,
        gateSegments,
        gateSegments.map((s) => (s.isDouble ? 20 : 10))
      );
      continue;
    }

    // 6. Heavy duty slide bolt
    if (id === "heavy_duty_slide_bolt" || /heavy\s+duty\s+slide\s+bolt/i.test(name)) {
      attributeRawCost(lineTotal, gateSegments);
      continue;
    }

    // 7. Wood fence post row (where gatePostsAdd is included in the post count)
    if (/^(4x4|6x6)\s*x\s*\d+'?\s+.*post$/i.test(name) && remainingWoodGatePosts > 0) {
      const attributedPosts = Math.min(qty, remainingWoodGatePosts);
      remainingWoodGatePosts -= attributedPosts;
      const cost = round2(attributedPosts * unitPrice);
      attributeRawCost(
        cost,
        woodNonSplitGateSegments,
        woodNonSplitGateSegments.map((s) => s.gatePosts)
      );
      continue;
    }

    // 8. Concrete bags row
    if (/\b(concrete\s+60lb\s+bag|fast\s+set\s+50lb\s+bag)\b/i.test(name)) {
      const runsWithExtraConcrete = runs.filter((r) => r.extraConcreteBags > 0 && r.gateSegments.length > 0);
      const totalRunExtraBags = runsWithExtraConcrete.reduce((sum, r) => sum + r.extraConcreteBags, 0);
      if (totalRunExtraBags > 0) {
        const scale = Math.min(1, qty / totalRunExtraBags);
        for (const r of runsWithExtraConcrete) {
          const bagCost = round2(r.extraConcreteBags * scale * unitPrice);
          attributeRawCost(
            bagCost,
            r.gateSegments,
            r.gateSegments.map((s) => Math.max(1, s.gatePosts))
          );
        }
      } else {
        const concreteGateSegs = gateSegments.filter((s) => s.fenceType === "wood" || s.fenceType === "aluminum");
        const totalConcreteGatePosts = concreteGateSegs.reduce((sum, s) => sum + s.gatePosts, 0);
        const match80 = name.match(/\(\u2248\s*(\d+)\s*80lb\)/i);
        if (match80 && totalConcreteGatePosts > 0) {
          const concrete80 = Number(match80[1]) || 0;
          const concrete80Without = Math.max(0, concrete80 - totalConcreteGatePosts * 2);
          const bagLbs = /fast\s+set\s+50lb/i.test(name) ? 50 : 60;
          const bagsWithout = concrete80Without > 0 ? Math.ceil((concrete80Without * 80) / bagLbs) : 0;
          const extraBags = Math.max(0, Math.min(qty, qty - bagsWithout));
          if (extraBags > 0) {
            attributeRawCost(
              round2(extraBags * unitPrice),
              concreteGateSegs,
              concreteGateSegs.map((s) => Math.max(1, s.gatePosts))
            );
          }
        }
      }
      continue;
    }

    // 9. Post caps
    if (/^post\s+caps$/i.test(name) && woodAndSplitGateSegments.length > 0) {
      const totalGatePostCaps = woodAndSplitGateSegments.reduce((sum, s) => sum + s.gatePosts, 0);
      const attributedCaps = Math.min(qty, totalGatePostCaps);
      if (attributedCaps > 0) {
        attributeRawCost(
          round2(attributedCaps * unitPrice),
          woodAndSplitGateSegments,
          woodAndSplitGateSegments.map((s) => Math.max(1, s.gatePosts))
        );
      }
      continue;
    }

    // 10. Post-driven verticals & staples
    if (/poplar\s+verticals/i.test(name) || /\bboards\b/i.test(name) || /\brails\b/i.test(name)) {
      const runsWithExtraVerts = runs.filter((r) => r.extraVerticals > 0 && r.gateSegments.length > 0);
      if (runsWithExtraVerts.length > 0 && (/poplar\s+verticals/i.test(name) || /1x6x12|5\/4x6x12/i.test(name))) {
        const totalExtra = runsWithExtraVerts.reduce((sum, r) => sum + r.extraVerticals, 0);
        const scale = Math.min(1, qty / totalExtra);
        for (const r of runsWithExtraVerts) {
          attributeRawCost(
            round2(r.extraVerticals * scale * unitPrice),
            r.gateSegments,
            r.gateSegments.map((s) => Math.max(1, s.gatePosts))
          );
        }
      }
    }

    if (/^staples$/i.test(name)) {
      const runsWithExtraStaples = runs.filter((r) => r.extraStapleBoxes > 0 && r.gateSegments.length > 0);
      if (runsWithExtraStaples.length > 0) {
        const totalExtra = runsWithExtraStaples.reduce((sum, r) => sum + r.extraStapleBoxes, 0);
        const scale = Math.min(1, qty / totalExtra);
        for (const r of runsWithExtraStaples) {
          attributeRawCost(
            round2(r.extraStapleBoxes * scale * unitPrice),
            r.gateSegments,
            r.gateSegments.map((s) => Math.max(1, s.gatePosts))
          );
        }
      }
    }
  }

  const feesTotal = safeMaterialItems
    .filter((i) => isFeeName(i.name))
    .reduce((a, b) => a + (Number(b.lineTotal) || 0), 0);
  const materialsBaseWithGates = safeMaterialItems
    .filter((i) => !isFeeName(i.name))
    .reduce((a, b) => a + (Number(b.lineTotal) || 0), 0);

  const materialsBaseWithoutGates = Math.max(0, materialsBaseWithGates - totalGateRaw);
  const undiscountedWithoutGates = round2((materialsBaseWithoutGates * 1.08 + feesTotal) * (1 + params.markup / 100));
  const discountWithoutGates = params.tenPercentDiscountEnabled ? round2(undiscountedWithoutGates * 0.1) : 0;
  const baseDepositWithoutGates = Math.min(depositTotal, round2(undiscountedWithoutGates - discountWithoutGates));
  const gateDepositTotal = Math.max(0, round2(depositTotal - baseDepositWithoutGates));

  const sharedSegmentGateDepositTotal =
    totalGateRaw > 0 ? round2(gateDepositTotal * (sharedGateRaw / totalGateRaw)) : 0;

  const baseCents = allocateCents(baseDepositWithoutGates, lfShare);
  const gateCents = allocateCents(gateDepositTotal, gateRawByParty);

  const materialsCents: Record<string, number> = {};
  for (const p of safeParties) {
    materialsCents[p.id] = (baseCents[p.id] || 0) + (gateCents[p.id] || 0);
  }

  return {
    materialsCents,
    baseDepositWithoutGates,
    gateDepositTotal,
    sharedSegmentGateDepositTotal
  };
}
