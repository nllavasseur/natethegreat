"use client";

import { useRouter } from "next/navigation";
import NextImage from "next/image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PhotoDimensionsReview from "@/components/PhotoDimensionsReview";
import CameraCapture from "@/components/CameraCapture";
import PhotoDraw from "@/components/PhotoDraw";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import SwipeGallery from "@/components/SwipeGallery";
import CustomerQuotes from "@/components/CustomerQuotes";
import { LeadInfo } from "@/components/Leads";
import { GlassCard, Input, PrimaryButton, SecondaryButton, SectionTitle, Select } from "@/components/ui";
import { IconCamera, IconChevronRight, IconPhoto, IconRefresh, IconTrash } from "@/components/icons";
import { clearEstimateResume, readEstimateResume, saveEstimateForReload, saveEstimateForReturn } from "@/lib/estimateResume";
import { NewPrice, OldMark, OldPrice } from "@/components/OldPrice";
import AfdOptions from "@/components/AfdOptions";
import { openSpecs, Schematic, SpecsButton } from "@/components/Specs";
import VinylDrawing from "@/components/VinylDrawing";
import { chainPicture } from "@/lib/chainPicture";
import ChainDrawing from "@/components/ChainDrawing";
import ChainOptions from "@/components/ChainOptions";
import { chainGateSizes, newChainGate, type ChainGate } from "@/lib/chainGate";
import { chainGateLines, chainGateRuns } from "@/lib/chainGateRuns";
import { OPENER_PRICES, wiringPriceId } from "@/lib/openers";
import ChainSheet from "@/components/ChainSheet";
import { CHAIN_STYLES, chainPick, chainPrice, chainStyle, chainTakeoff, chainThumb, type ChainSegment } from "@/lib/chainLink";
import County from "@/components/County";
import VinylGateDrawing from "@/components/VinylGateDrawing";
import { fenceGate, isMixed, mixLines, switchVinyl, type MixLine } from "@/lib/vinylMix";
import VinylOptions from "@/components/VinylOptions";
import { withoutDoubledStiffeners } from "@/lib/vinylStiffeners";
import VinylSheet from "@/components/VinylSheet";
import WoodSheet from "@/components/WoodSheet";
import { capsToBuy, pickedCap } from "@/lib/vinylCaps";
import { hasVinylSpec, usualPick, vinylPhoto, vinylPick } from "@/lib/vinylSpecs";
import { canPickMiddle, cattleFrame2x2s, hasShortMiddle, hasWoodSpec, isFlatCapped, isHeightLookOnly, shadowboxRails, weaveBoards, weavePost, woodPhoto, woodTitle } from "@/lib/woodSpecs";
import { CloseX } from "@/components/CloseX";
import VinylDistributorPicker, { type VinylCost } from "@/components/VinylDistributorPicker";
import { ASSEMBLY, canAssemble, HOMESTEAD_SHIPPING, HOMESTEAD_STYLES, homesteadStyle, isHomestead, VINYL_DISTRIBUTORS, type VinylDistributor } from "@/lib/homestead";
import GateRuns, { type DriveTools, type GateRun } from "@/components/DriveGate";
import { coversGate, driveSizes, DRIVE_COAT, DRIVE_COAT_PRICE, DRIVE_COAT_SINGLE, DRIVE_STICK, DRIVE_STICK_PRICE, driveAt, driveGateAt, driveLines, drivePriceKey, driveRuns, fenceAround, gateKindOf, hingePriceId, isForPricing, isPictureFramedKind, newDriveGate, takesDriveGates, usualBuild, type Around, type DriveGate } from "@/lib/driveGate";
import DetailsBar from "@/components/DetailsBar";
import SavePrompt from "@/components/SavePrompt";
import WxOptions from "@/components/WxOptions";
import { styleSpec } from "@/lib/aluminumSpecs";
import AluminumDistributorPicker, { listWords } from "@/components/AluminumDistributorPicker";
import { afdAddOnLines, archedPart, afdImage, afdJobPicture, afdLines, afdPriceIn, afdStyle, AFD_STYLES, aluminumHeights, DISTRIBUTORS, ESTIMATED, estimateKeysOf, isAfdKey, isAfdStyle, isArched, isEstimated, isListedKey, isWhiteKey, latchLines, matchOf, panelFeet, panelName, sheetKeysOf, SHIPPING, switchAluminum, withCatalogKeys, withTheirNames, type AfdStyle, type AluminumDistributor, type Gate } from "@/lib/aluminumDistributors";
import { sheetName, usePriceChecks } from "@/lib/priceChecks";
import { priceOf, readAddon, saveAddon } from "@/lib/contracts";
import { openInMaps } from "@/lib/maps";
import { NATHAN } from "@/lib/salesperson";
import { combinePreInstall, removedPhotoKeys } from "@/lib/preInstallPhotos";
import { inkForStorage, inkFromStorage, type PhotoInk, type SavedPhotoInk } from "@/lib/photoInk";
import { keepScrollTop, pageScroller } from "@/lib/quotesPlace";
import { reloadSafely } from "@/lib/supabaseClient";
import { readPhotoDimensions, type PhotoRun } from "@/lib/photoDimensions";
import { money } from "@/lib/money";
import { searchMaterials } from "@/lib/search";
import {
  isRanchRail,
  nearestVinylSize,
  vinylCapLine,
  vinylOptions,
  vinylPost,
  vinylPostLine,
  vinylStiffenerLine,
  vinylStyleKey,
  type VinylGateKind,
  type VinylLine,
  type VinylPostSize,
} from "@/lib/weatherables";
import { DEFAULT_MATERIALS_DETAILS, styleDefaults, woodStyleKind, type MaterialsDetails } from "@/lib/materialsDetails";
import { daysToSave, pricedDays } from "@/lib/laborDays";
import { isRate, ratesFrom, savedPrices } from "@/lib/rates";
import { computeGateAwareMaterialsBreakdown, computeMaterialsAndExpensesTotal, computeTotals, isFeeName } from "@/lib/totals";
import { fetchDraft, upsertDraft, uploadDraftPhoto } from "@/lib/draftsStore";
import { fetchCanonicalQuoteById } from "@/lib/canonicalStore";
import { DEFAULT_MATERIAL_UNIT_PRICES, fetchRemotePriceSheet, readLocalPriceSheet, savePriceSheet, writeLocalPriceSheet } from "@/lib/priceSheet";
import type { QuoteItem, SectionKey } from "@/lib/types";

type PreInstallPhoto = {
  src: string;
  srcPath?: string;
  note: string;
  createdAt: number;
  // When its picture or note last changed.
  editedAt?: number;
  // What was drawn on it. Undefined until it has been drawn on or loaded.
  ink?: SavedPhotoInk | null;
};

const sectionOptions: { key: SectionKey; label: string }[] = [
  { key: "materials", label: "Materials & Expenses" },
  { key: "labor", label: "Fence Installation / Labor" },
  { key: "additional", label: "Additional Services" }
];

function emptyItem(section: SectionKey): QuoteItem {
  return {
    id: `item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    section,
    name: "",
    qty: section === "additional" ? 0 : 1,
    unit: "ea",
    unitPrice: 0,
    lineTotal: 0
  };
}

type StyleOption = { name: string; thumb: string; distributor?: AluminumDistributor; afd?: AfdStyle; saveThumb?: string };

const numbersIn = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).map(([k, v]): [string, number] => [k, Number(v)]).filter(([, n]) => Number.isFinite(n)));

function normalizeUnitPriceKey(name: string) {
  let v = String(name || "").trim().toLowerCase();

  // Normalize curly quotes/apostrophes to ASCII.
  v = v
    .replace(/[’‘‛`´]/g, "'")
    .replace(/[“”„]/g, '"');

  // Normalize spacing and common dimension formatting.
  v = v.replace(/\s+/g, " ");
  v = v.replace(/\s*x\s*/g, "x");

  // Keep a constrained character set so keys match across sources.
  v = v.replace(/[^a-z0-9x'" ]+/g, " ");
  v = v.replace(/\s+/g, " ").trim();
  return v;
}

function canonicalMaterialsMergeKey(name: string) {
  let v = String(name || "").trim().toLowerCase();

  // Drop parenthetical notes that should not create separate line items.
  v = v.replace(/\([^)]*\)/g, "");

  // Normalize common synonyms / phrasing.
  v = v.replace(/pressure\s*treated/g, "");
  v = v.replace(/\bposts\b/g, "post");

  // Normalize punctuation/spacing.
  v = v.replace(/[^a-z0-9x' ]+/g, " ");
  v = v.replace(/\s+/g, " ").trim();

  return v;
}

function getUnitPriceFromMap(params: { materialUnitPrices: Record<string, number>; name: string; priceKey?: string }) {
  const { materialUnitPrices, name, priceKey } = params;
  if (isListedKey(priceKey)) return afdPriceIn(materialUnitPrices, priceKey);
  if (priceKey) {
    const keyed = Number(materialUnitPrices[priceKey] ?? NaN);
    if (Number.isFinite(keyed) && keyed > 0) return keyed;
  }
  const direct = Number(materialUnitPrices[name] ?? NaN);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const baseName = String(name || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (baseName && baseName !== name) {
    const baseDirect = Number(materialUnitPrices[baseName] ?? NaN);
    if (Number.isFinite(baseDirect) && baseDirect > 0) return baseDirect;
  }
  const normalized = Number(materialUnitPrices[normalizeUnitPriceKey(name)] ?? NaN);
  if (Number.isFinite(normalized)) return normalized;
  if (baseName) {
    const normalizedBase = Number(materialUnitPrices[normalizeUnitPriceKey(baseName)] ?? NaN);
    if (Number.isFinite(normalizedBase)) return normalizedBase;
  }
  // If we had an explicit 0 set as a placeholder, keep it as the final fallback.
  if (Number.isFinite(direct)) return direct;
  return 0;
}

function aluminumHeightKeySuffix(hIn: number) {
  if (hIn === 54) return "54";
  if (hIn === 60) return "60";
  return "48";
}

function aluminumGateHeightSuffix(hIn: number) {
  if (hIn === 54) return "45";
  if (hIn === 60) return "5";
  return "4";
}

function aluminumStyleKeyPrefix(style: string) {
  return String(style || "").trim().toUpperCase();
}

function aluminumPanelPriceKey(style: string, hIn: number) {
  return `ALU_PANEL_${aluminumStyleKeyPrefix(style)}_${aluminumHeightKeySuffix(hIn)}`;
}

function aluminumPostPriceKey(kind: "LINE" | "CORNER" | "END" | "GATE" | "BLANK", style: string, hIn: number) {
  return `ALU_POST_${kind}_${aluminumStyleKeyPrefix(style)}_${aluminumHeightKeySuffix(hIn)}`;
}

function aluminumBlankGatePostPriceKey(style: string, hIn: number) {
  return `${aluminumStyleKeyPrefix(style)}_BLANK_GATE_POST_${aluminumHeightKeySuffix(hIn)}`;
}

function aluminumGatePriceKey(params: { style: string; kind: "WALK" | "DOUBLE"; widthIn: 48 | 60; hIn: number }) {
  const styleKey = aluminumStyleKeyPrefix(params.style);
  const h = aluminumGateHeightSuffix(params.hIn);
  return `${styleKey}_GATE_${params.kind}_${params.widthIn}_${h}`;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let i = 0;
  let inQuotes = false;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i += 1;
      continue;
    }
    if (!inQuotes && ch === ",") {
      out.push(cur);
      cur = "";
      i += 1;
      continue;
    }
    cur += ch;
    i += 1;
  }
  out.push(cur);
  return out;
}

function isCedarLike(m: unknown) {
  if (m === "Cedar") return true;
  if (typeof m === "string" && m.startsWith("Rough sawn cedar")) return true;
  return false;
}

function woodMaterialLabel(m: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  return m === "Cedar tone" ? "CedarTone" : (isCedarLike(m) ? "Cedar" : "Pressure Treated");
}

function woodPostItemName(postSize: number, postType: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  const s = postSize === 14 ? "14" : postSize === 12 ? "12" : postSize === 10 ? "10" : "8";
  if (postType === "Rough sawn cedar") return `4x4 x ${s}' Rough Sawn Cedar Post`;
  if (postType === "Cedar") return `4x4 x ${s}' Cedar S4S Post`;
  if (postType === "Cedar tone") return `4x4 x ${s}' CedarTone Post`;
  return `4x4 x ${s}' Post`;
}

function woodPostItemNameByDim(params: { postDim: "4x4" | "6x6"; postSize: number; postType: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" }) {
  const { postDim, postSize, postType } = params;
  return postDim === "6x6" ? woodPost6x6ItemName(postSize, postType) : woodPostItemName(postSize, postType);
}

function woodPost6x6ItemName(postSize: number, postType: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  const s = postSize === 14 ? "14" : postSize === 12 ? "12" : postSize === 10 ? "10" : "8";
  if (postType === "Rough sawn cedar") return `6x6 x ${s}' Rough Sawn Cedar Post`;
  if (postType === "Cedar") return `6x6 x ${s}' Cedar S4S Post`;
  if (postType === "Cedar tone") return `6x6 x ${s}' CedarTone Post`;
  return `6x6 x ${s}' Pressure Treated Post`;
}

function woodRail2x4Name(lengthFt: 8 | 16, railMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (railMaterial === "Rough sawn cedar") return `2x4 ${lengthFt}' Rough Sawn Cedar Rails`;
  if (isCedarLike(railMaterial)) return `2x4 ${lengthFt}' Cedar S4S Rails`;
  if (railMaterial === "Cedar tone") return `2x4 ${lengthFt}' CedarTone Rails`;
  return `2x4 ${lengthFt}' Pressure Treated Rails`;
}

function woodPicketName(picketMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4") {
  if (picketMaterial === "Rough sawn cedar 5/8") return "6' Rough Sawn Cedar Dog Ear Pickets 5/8";
  if (picketMaterial === "Rough sawn cedar 3/4") return "6' Rough Sawn Cedar Dog Ear Pickets 3/4";
  if (isCedarLike(picketMaterial)) return "6' Cedar Dog Ear Pickets";
  if (picketMaterial === "Cedar tone") return "6' CedarTone Dog Ear Pickets";
  return "6' Pressure Treated Dog Ear Pickets";
}

function woodPicketNameByHeight(
  picketMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4",
  heightFt: number
) {
  const h = Math.floor(Number(heightFt) || 0);
  if (h >= 8) {
    if (picketMaterial === "Rough sawn cedar 5/8") return "8' Rough Sawn Cedar Dog Ear Pickets 5/8";
    if (picketMaterial === "Rough sawn cedar 3/4") return "8' Rough Sawn Cedar Dog Ear Pickets 3/4";
    if (isCedarLike(picketMaterial)) return "8' Cedar Dog Ear Pickets";
    if (picketMaterial === "Cedar tone") return "8' CedarTone Dog Ear Pickets";
    return "8' Pressure Treated Dog Ear Pickets";
  }
  return woodPicketName(picketMaterial);
}

function picketEffectiveSpacingIn(raw: any) {
  const base = Math.max(0.5, Number(raw) || 0);
  return base;
}

function woodTrimName(trimMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (trimMaterial === "Rough sawn cedar") return "1x4 x 8' Rough Sawn Cedar Trim";
  if (isCedarLike(trimMaterial)) return "1x4 x 8' Cedar Trim";
  if (trimMaterial === "Cedar tone") return "1x4 x 8' CedarTone Trim";
  return "1x4 x 8' Trim";
}

function woodGateFramingName(railMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  return railMaterial === "Rough sawn cedar" ? "Rough Sawn Cedar Gate Framing" : "Cedar S4S Gate Framing";
}

function woodTwoByTwoName(twoByTwoMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (isCedarLike(twoByTwoMaterial)) return "2x2 8' Cedar S4S";
  if (twoByTwoMaterial === "Cedar tone") return "2x2 8' CedarTone";
  return "2x2 8' Pressure Treated";
}

function woodBoard1x6x12Name(boardMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (isCedarLike(boardMaterial)) return "1x6x12 Cedar Boards";
  if (boardMaterial === "Cedar tone") return "1x6x12 CedarTone Boards";
  return "1x6x12 Pressure Treated Boards";
}

function woodBoard1x6x8Name(boardMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (isCedarLike(boardMaterial)) return "1x6x8 Cedar";
  if (boardMaterial === "Cedar tone") return "1x6x8 CedarTone";
  return "1x6x8";
}

function woodBoard2x2x8Name(boardMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar") {
  if (boardMaterial === "Rough sawn cedar") return "2x2x8 Rough Sawn Cedar";
  if (isCedarLike(boardMaterial)) return "2x2x8 Cedar";
  if (boardMaterial === "Cedar tone") return "2x2x8 CedarTone";
  return "2x2x8";
}

function woodNailsBoxQty(picketMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4") {
  return isCedarLike(picketMaterial) ? 1000 : 2000;
}

function woodNailsItemName(picketMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4") {
  const qty = woodNailsBoxQty(picketMaterial);
  if (isCedarLike(picketMaterial)) return `2\" Nails ${qty}ct Stainless Steel Ring Shank Nails`;
  return `2\" Nails ${qty}ct Hot-Dipped Galvanized Ring Shank Nails`;
}

function concreteTakeoffRow(params: { concrete80Bags: number; concreteMix: "standard" | "fast_set" }) {
  const concrete80 = Math.max(0, Math.floor(Number(params.concrete80Bags) || 0));
  const requiredLbs = concrete80 * 80;
  if (requiredLbs <= 0) return null;
  const mix = params.concreteMix === "fast_set" ? "fast_set" : "standard";
  if (mix === "fast_set") {
    const qty = Math.ceil(requiredLbs / 50);
    return { name: `Fast Set 50lb Bag (≈ ${concrete80} 80lb)`, qty, unit: "bag" as const };
  }
  const qty = Math.ceil(requiredLbs / 60);
  return { name: `Concrete 60lb Bag (≈ ${concrete80} 80lb)`, qty, unit: "bag" as const };
}

type FenceBuilderCatalogItem = {
  key: string;
  name: string;
  unit: "ea" | "box";
  unitPrice: number;
};

type FenceBuilderDesign = {
  id: string;
  name: string;
  photoUrl?: string;
  postCentersFt: number;
  postMaterialKey?: string;
  picketsEnabled?: boolean;
  picketMaterial?: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4";
  picketSpacingIn?: number;
  panelComponents: Array<{ materialKey: string; qtyPerPanel: number }>;
  postComponents: Array<{ materialKey: string; qtyPerPost: number }>;
  fastenersPerPanel: Array<{ fastenerKey: string; qtyPerPanel: number }>;
  wireMeshEnabled: boolean;
};

type FenceBuilderState = {
  version: 1;
  selectedDesignId: string;
  designs: FenceBuilderDesign[];
  catalog: FenceBuilderCatalogItem[];
};

export default function EstimatesPage() {
  // A fresh page for each quote that's switched to, so nothing carries over from the last one.
  const [opened, setOpened] = useState(0);
  const openQuote = (id: string) => {
    clearEstimateResume();
    window.history.replaceState(null, "", `/estimates?draft=${encodeURIComponent(id)}`);
    window.scrollTo(0, 0);
    setOpened((n) => n + 1);
  };
  return <EstimatesPageInner key={opened} onOpen={openQuote} />;
}

function EstimatesPageInner({ onOpen }: { onOpen: (id: string) => void }) {
  const router = useRouter();
  const restoringRef = useRef(false);
  const hydratingRemoteRef = useRef(false);
  const [tapReady, setTapReady] = useState(false);
  const [draftParam, setDraftParam] = useState<string | null>(null);
  const [debugTotals, setDebugTotals] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  type Party = { id: string; name: string; phone?: string; email?: string };
  type SegmentPayerType = "individual" | "shared";
  const [estimateName, setEstimateName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [projectAddress, setProjectAddress] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [splitWithNeighborsEnabled, setSplitWithNeighborsEnabled] = useState<boolean>(false);
  const [parties, setParties] = useState<Party[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [projectPhoto, setProjectPhoto] = useState<File | null>(null);
  const [projectPhotoUrl, setProjectPhotoUrl] = useState<string | null>(null);
  const [projectPhotoPath, setProjectPhotoPath] = useState<string | null>(null);
  const [projectPhotoDataUrl, setProjectPhotoDataUrl] = useState<string | null>(null);
  // What was drawn on the project photo. file is the full-size original, kept
  // only until the page closes.
  const [projectPhotoInk, setProjectPhotoInk] = useState<(SavedPhotoInk & { file?: File }) | null>(null);
  const [photoViewerSrc, setPhotoViewerSrc] = useState<string | null>(null);
  const [photoViewerScale, setPhotoViewerScale] = useState(1);
  const [photoViewerX, setPhotoViewerX] = useState(0);
  const [photoViewerY, setPhotoViewerY] = useState(0);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [tracePoints, setTracePoints] = useState<Array<{ x: number; y: number }>>([]);

  function makeId(prefix: string) {
    try {
      if (typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function") {
        return `${prefix}-${(crypto as any).randomUUID()}`;
      }
    } catch {
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function getPrimaryPartyId(nextParties: Party[]) {
    return nextParties[0]?.id || "";
  }

  function ensurePartiesForSplitMode() {
    setParties((prev) => {
      const safe = Array.isArray(prev) ? prev.filter((p) => p && typeof p === "object" && String((p as any).id || "").trim()) : [];
      if (safe.length) return safe as any;
      const id = makeId("party");
      return [{ id, name: String(customerName || "") }];
    });
  }

  useEffect(() => {
    try {
      const m = window.matchMedia?.("(display-mode: standalone)");
      const compute = () => Boolean((m as any)?.matches) || Boolean((navigator as any)?.standalone);
      setIsStandalone(compute());
      const onChange = () => setIsStandalone(compute());
      (m as any)?.addEventListener?.("change", onChange);
      return () => (m as any)?.removeEventListener?.("change", onChange);
    } catch {
      setIsStandalone(Boolean((navigator as any)?.standalone));
    }
  }, []);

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
  const tracedSegments = useMemo(() => {
    if (tracePoints.length < 2) return [] as Array<{ label: string; a: { x: number; y: number }; b: { x: number; y: number } }>;
    return tracePoints.slice(0, -1).map((p, i) => ({
      label: `S${i + 1}`,
      a: p,
      b: tracePoints[i + 1]
    }));
  }, [tracePoints]);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrResults, setOcrResults] = useState<Array<{ label: string; value: number | null; raw: string }>>([]);
  const [ocrEmpty, setOcrEmpty] = useState(false);
  const [ocrCenters, setOcrCenters] = useState<Record<string, { x: number; y: number }>>({});
  const [pickOcrForLabel, setPickOcrForLabel] = useState<string | null>(null);
  const [referenceLength, setReferenceLength] = useState(0);
  const [segments, setSegments] = useState<
    Array<{
      id: string;
      label: string;
      length: number;
      removed: boolean;
      removal?: boolean;
      gate?: boolean;
      cardId?: string | null;
      gateType?: "none" | "walk" | "double";
      payerType?: SegmentPayerType;
      payerPartyId?: string;
      payerPartyIds?: string[];
    }>
  >([]);
  const [notes, setNotes] = useState("");
  const [preInstallPhotos, setPreInstallPhotos] = useState<PreInstallPhoto[]>([]);
  const [preInstallRemoved, setPreInstallRemoved] = useState<string[]>([]);
  const preInstallPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [notePhotoIdx, setNotePhotoIdx] = useState<number | null>(null);
  const preInstallPendingRef = useRef<Set<number>>(new Set());
  const [preInstallPendingCount, setPreInstallPendingCount] = useState(0);
  // What the customer is charged for, which the calendar can't change.
  const [laborDays, setLaborDays] = useState<number>(0);
  const loadedDaysRef = useRef<any>(null);
  const [laborManualDays, setLaborManualDays] = useState<string>("");
  const [laborManualCost, setLaborManualCost] = useState<string>("");
  const [gradingPrice, setGradingPrice] = useState<number>(0);
  const [treeRemovalPrice, setTreeRemovalPrice] = useState<number>(0);
  const [toughDigEnabled, setToughDigEnabled] = useState<boolean>(false);
  const [gradeEnabled, setGradeEnabled] = useState<boolean>(false);
  const [stumpGrindingPrice, setStumpGrindingPrice] = useState<number>(0);
  const [doubleGateCount, setDoubleGateCount] = useState<number>(0);

  function scanLengthsFromPhoto() {
    setOcrBusy(true);
    setOcrError(null);
    setOcrEmpty(false);
    setTimeout(() => {
      setOcrBusy(false);
      setOcrError("OCR scanning is not configured.");
    }, 50);
  }

  function applyTracedSegments() {
    const next = tracedSegments.map((s, i) => {
      const current = ocrResults.find((r) => r.label === s.label);
      const length = Number(current?.value) || 0;
      const id =
        typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
          ? (crypto as any).randomUUID()
          : `${Date.now()}-${i}-${s.label}`;
      const primaryPartyId = parties[0]?.id;
      return {
        id,
        label: s.label,
        length,
        removed: false,
        removal: false,
        cardId: null,
        gateType: "none" as const,
        payerType: splitWithNeighborsEnabled ? ("individual" as const) : undefined,
        payerPartyId: splitWithNeighborsEnabled && primaryPartyId ? primaryPartyId : undefined,
        payerPartyIds: undefined
      };
    });
    setSegments(next);
    setMeasureOpen(false);
  }

  const materialStyles: Array<{ type: "wood" | "vinyl" | "aluminum" | "chainlink"; name: string; thumb: string; group?: "privacy" | "semi-privacy" | "pool" | "picket" | "horse" }> = [
    // Drawn, so there's no picture.
    ...HOMESTEAD_STYLES.map(({ name, group }) => ({ type: "vinyl" as const, name, group, thumb: "" })),
    ...CHAIN_STYLES.map(({ name }) => ({ type: "chainlink" as const, name, thumb: chainThumb(name) })),
    {
      type: "wood",
      name: "standard",
      thumb: "/standard.jpeg"
    },
    {
      type: "wood",
      name: "horizontal",
      thumb: "/horizontal.jpeg"
    },
    {
      type: "wood",
      name: "board on board fence",
      thumb: "/Board-on-Board-Fence.jpg"
    },
    {
      type: "wood",
      name: "picture framed flat top",
      thumb: "/picture framed flat top.jpeg"
    },
    {
      type: "wood",
      name: "4 rail wire mesh",
      thumb: "/4 rail wire mesh.jpeg"
    },
    {
      type: "wood",
      name: "split rail",
      thumb: "/split rail.jpeg"
    }
    ,
    {
      type: "wood",
      name: "fence builder",
      thumb: "/fencebuilder.jpg"
    }
    ,
    {
      type: "wood",
      name: "1x4 shadowbox",
      thumb: "/1x4 shadowbox.jpg"
    },
    {
      type: "wood",
      name: "2 trim picture framed",
      thumb: "/2 trim picture framed.jpeg"
    },
    {
      type: "wood",
      name: "4' picture framed",
      thumb: "/4' picture framed.jpeg"
    },
    {
      type: "wood",
      name: "5:4 2 rail mesh",
      thumb: "/5:4 2 rail mesh.jpeg"
    },
    {
      type: "wood",
      name: "A & M",
      thumb: "/A & M.jpg"
    },
    {
      type: "wood",
      name: "all cedar niko",
      thumb: "/all cedar niko.jpeg"
    },
    {
      type: "wood",
      name: "all cedar picture framed",
      thumb: "/all cedar picture framed.jpeg"
    },
    {
      type: "wood",
      name: "basket-weve",
      thumb: "/basket-weve.jpeg"
    },
    {
      type: "wood",
      name: "board on board",
      thumb: "/board on board.jpeg"
    },
    {
      type: "wood",
      name: "casto",
      thumb: "/casto.jpg"
    },
    {
      type: "wood",
      name: "four rail poplar 6x6",
      thumb: "/four rail poplar 6x6.jpg"
    },
    {
      type: "wood",
      name: "hog-wire",
      thumb: "/hog-wire.jpeg"
    },
    {
      type: "wood",
      name: "mary-jane",
      thumb: "/mary-jane.jpeg"
    },
    {
      type: "wood",
      name: "niko",
      thumb: "/niko.jpeg"
    },
    {
      type: "wood",
      name: "picture framed lattice panel",
      thumb: "/picture framed lattice panel.jpeg"
    },
    {
      type: "wood",
      name: "picture framed caps",
      thumb: "/picture framed caps.jpg"
    },
    {
      type: "wood",
      name: "scalloped",
      thumb: "/scalloped.jpeg"
    },
    {
      type: "wood",
      name: "shadowbox top cap",
      thumb: "/shadowbox top cap.jpeg"
    },
    {
      type: "wood",
      name: "shadowbox",
      thumb: "/shadowbox.jpeg"
    }
    ,
    {
      type: "vinyl",
      name: "Savannah",
      group: "privacy",
      thumb: "/savannah.jpg"
    },
    {
      type: "vinyl",
      name: "Pembroke",
      group: "privacy",
      thumb: "/pembroke.jpg"
    },
    {
      type: "vinyl",
      name: "Glenshire",
      group: "privacy",
      thumb: "/glenshire.jpg"
    },
    {
      type: "vinyl",
      name: "Halifax",
      group: "privacy",
      thumb: "/halifax.jpg"
    },
    {
      type: "vinyl",
      name: "Tuscany",
      group: "privacy",
      thumb: "/tuscany.jpg"
    },
    {
      type: "vinyl",
      name: "Dora",
      group: "privacy",
      thumb: "/dora.jpg"
    },
    {
      type: "vinyl",
      name: "Calgary",
      group: "privacy",
      thumb: "/calgary.jpg"
    },
    {
      type: "vinyl",
      name: "Gideon",
      group: "privacy",
      thumb: "/gideon.jpg"
    },
    {
      type: "vinyl",
      name: "Ashton",
      group: "privacy",
      thumb: "/ashton.jpg"
    },
    {
      type: "vinyl",
      name: "Augusta",
      group: "privacy",
      thumb: "/augusta.jpg"
    },
    {
      type: "vinyl",
      name: "Bradford",
      group: "privacy",
      thumb: "/bradford.jpg"
    },
    {
      type: "vinyl",
      name: "Mason",
      group: "privacy",
      thumb: "/mason.jpg"
    },
    {
      type: "vinyl",
      name: "Scottsdale",
      group: "privacy",
      thumb: "/scottsdale.jpg"
    },
    {
      type: "vinyl",
      name: "Neptune",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/neptune.jpg"
    },
    {
      type: "vinyl",
      name: "Williamsport",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/williamsport.jpg"
    },
    {
      type: "vinyl",
      name: "Atlantis",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/atlantis.jpg"
    },
    {
      type: "vinyl",
      name: "Crestview",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/crestview.jpg"
    },
    {
      type: "vinyl",
      name: "Hanover",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/hanover.jpg"
    },
    {
      type: "vinyl",
      name: "Captiva",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/captiva.jpg"
    },
    {
      type: "vinyl",
      name: "Sarasota",
      group: "pool",
      thumb: "/style-thumbs/vinyl/brochure/styles/sarasota.jpg"
    },
    {
      type: "vinyl",
      name: "Davenport",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/davenport.jpg"
    },
    {
      type: "vinyl",
      name: "Glendale",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/glendale.jpg"
    },
    {
      type: "vinyl",
      name: "Alden",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/alden.jpg"
    },
    {
      type: "vinyl",
      name: "Everglade",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/everglade.jpg"
    },
    {
      type: "vinyl",
      name: "Huntington",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/huntington.jpg"
    },
    {
      type: "vinyl",
      name: "Meridian",
      group: "semi-privacy",
      thumb: "/style-thumbs/vinyl/brochure/styles/meridian.jpg"
    },
    {
      type: "vinyl",
      name: "Provincetown",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/provincetown.jpg"
    },
    {
      type: "vinyl",
      name: "Plymouth",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/plymouth.jpg"
    },
    {
      type: "vinyl",
      name: "Ellington",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/ellington.jpg"
    },
    {
      type: "vinyl",
      name: "Chelsea",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/chelsea.jpg"
    },
    {
      type: "vinyl",
      name: "Hampshire",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/hampshire.jpg"
    },
    {
      type: "vinyl",
      name: "Monterey",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/monterey.jpg"
    },
    {
      type: "vinyl",
      name: "Richmond",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/richmond.jpg"
    },
    {
      type: "vinyl",
      name: "Abbington",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/abbington.jpg"
    },
    {
      type: "vinyl",
      name: "Classic",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/classic.jpg"
    },
    {
      type: "vinyl",
      name: "Stratford",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/stratford.jpg"
    },
    {
      type: "vinyl",
      name: "Barrington",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/barrington.jpg"
    },
    {
      type: "vinyl",
      name: "Hartford",
      group: "picket",
      thumb: "/style-thumbs/vinyl/brochure/styles/hartford.jpg"
    },
    {
      type: "vinyl",
      name: "Cross Buck",
      group: "horse",
      thumb: "/style-thumbs/vinyl/brochure/styles/cross-buck.jpg"
    },
    {
      type: "vinyl",
      name: "2 Rail Horse",
      group: "horse",
      thumb: "/style-thumbs/vinyl/brochure/styles/2-rail-horse.jpg"
    },
    {
      type: "vinyl",
      name: "3 Rail Horse",
      group: "horse",
      thumb: "/style-thumbs/vinyl/brochure/styles/3-rail-horse.jpg"
    },
    {
      type: "vinyl",
      name: "4 Rail Horse",
      group: "horse",
      thumb: "/style-thumbs/vinyl/brochure/styles/4-rail-horse.jpg"
    },
    {
      type: "aluminum",
      name: "Mansfield",
      thumb: "/style-thumbs/aluminum/mansfield.jpg"
    },
    {
      type: "aluminum",
      name: "Atlantic",
      thumb: "/style-thumbs/aluminum/atlantic.jpg"
    },
    {
      type: "aluminum",
      name: "Pacific",
      thumb: "/style-thumbs/aluminum/pacific.jpg"
    },
    {
      type: "aluminum",
      name: "Toledo",
      thumb: "/style-thumbs/aluminum/toledo.jpg"
    },
    {
      type: "aluminum",
      name: "Terrier",
      thumb: "/style-thumbs/aluminum/terrier.webp"
    }
  ];

  type ComboCard = {
    id: string;
    fenceType: "wood" | "vinyl" | "aluminum" | "chainlink";
    vinylStyleTab: "privacy" | "semi-privacy" | "pool" | "picket" | "horse";
    selectedStyle: { name: string; thumb: string } | null;
    materialsDetails: MaterialsDetails;
    extraPosts: number;
    extraPostSize?: number;
    shared?: boolean;
    label?: string;
  };

  const [stylePickerIdx, setStylePickerIdx] = useState<boolean>(false);
  const [selectedFenceType, setSelectedFenceType] = useState<"wood" | "vinyl" | "aluminum" | "chainlink">("wood");
  const [vinylStyleTab, setVinylStyleTab] = useState<"privacy" | "semi-privacy" | "pool" | "picket" | "horse">("privacy");
  const [selectedStyle, setSelectedStyle] = useState<{ name: string; thumb: string } | null>(null);
  const [materialsDetailsOpen, setMaterialsDetailsOpen] = useState<boolean>(false);
  const [materialsDetails, setMaterialsDetails] = useState<MaterialsDetails>(DEFAULT_MATERIALS_DETAILS);

  const postSizeTouchedRef = useRef(false);

  const [woodUnitPriceItems, setWoodUnitPriceItems] = useState<string[]>([]);

  const [fenceBuilderOpen, setFenceBuilderOpen] = useState(false);
  const [fenceBuilder, setFenceBuilder] = useState<FenceBuilderState>({
    version: 1,
    selectedDesignId: "",
    designs: [],
    catalog: []
  });

  const [fenceBuilderPostFilter, setFenceBuilderPostFilter] = useState<"all" | "pressure" | "cedar" | "cedartone" | "rough">("all");

  const builtInPostOptions = useMemo(() => {
    const fromCsv = Array.isArray(woodUnitPriceItems)
      ? woodUnitPriceItems.filter((n) => /\bpost\b/i.test(String(n || "")))
      : [];
    if (fromCsv.length) return fromCsv;
    return [
      "4x4 x 8' Post",
      "4x4 x 10' Post",
      "4x4 x 8' Cedar S4S Post",
      "4x4 x 10' Cedar S4S Post",
      "4x4 x 8' Rough Sawn Cedar Post",
      "4x4 x 10' Rough Sawn Cedar Post",
      "6x6 x 8' Pressure Treated Post",
      "6x6 x 10' Pressure Treated Post",
      "6x6 x 12' Pressure Treated Post",
      "6x6 x 8' Cedar S4S Post",
      "6x6 x 10' Cedar S4S Post",
      "6x6 x 12' Cedar S4S Post",
      "6x6 x 8' Rough Sawn Cedar Post",
      "6x6 x 10' Rough Sawn Cedar Post",
      "6x6 x 12' Rough Sawn Cedar Post"
    ];
  }, [woodUnitPriceItems]);

  const fenceBuilderPostOptions = useMemo(() => {
    const cat = Array.isArray((fenceBuilder as any)?.catalog) ? (fenceBuilder as any).catalog : [];
    const custom = cat
      .filter((c: any) => c && typeof c === "object")
      .map((c: any) => ({ key: `catalog:${String(c.key || "")}`, label: String(c.name || "") }))
      .filter((c: any) => c.key !== "catalog:");
    const built = builtInPostOptions.map((name) => ({ key: name, label: name }));
    return [...built, ...custom];
  }, [builtInPostOptions, fenceBuilder]);

  const fenceBuilderPostOptionsFiltered = useMemo(() => {
    const opts = Array.isArray(fenceBuilderPostOptions) ? fenceBuilderPostOptions : [];
    if (fenceBuilderPostFilter === "all") return opts;
    const classify = (label: string) => {
      const v = String(label || "").toLowerCase();
      if (v.includes("rough")) return "rough" as const;
      if (v.includes("cedartone") || v.includes("cedar tone")) return "cedartone" as const;
      if (v.includes("cedar")) return "cedar" as const;
      return "pressure" as const;
    };
    return opts.filter((o: any) => classify(String((o as any).label || (o as any).key || "")) === fenceBuilderPostFilter);
  }, [fenceBuilderPostFilter, fenceBuilderPostOptions]);

  const selectedFenceDesign = useMemo(() => {
    const id = String((fenceBuilder as any)?.selectedDesignId || "");
    if (!id) return null;
    return (Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : []).find((d: any) => String(d?.id || "") === id) ?? null;
  }, [fenceBuilder]);

  const fenceBuilderPresets = useMemo(() => {
    const mk = (name: string, patch: Partial<FenceBuilderDesign>) => {
      const id =
        typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
          ? (crypto as any).randomUUID()
          : `fb-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const base: FenceBuilderDesign = {
        id,
        name,
        postCentersFt: 7.5,
        postMaterialKey: "",
        panelComponents: [],
        postComponents: [],
        fastenersPerPanel: [],
        wireMeshEnabled: false
      };
      return { ...base, ...patch };
    };

    return [
      mk("Picture framed", {
        postCentersFt: 7.5,
        panelComponents: [
          { materialKey: "2x4x16 Pressure treated", qtyPerPanel: 1 },
          { materialKey: "1x4 x 8' Pressure Treated Trim", qtyPerPanel: 3 }
        ],
        fastenersPerPanel: [{ fastenerKey: "deck_screws_3in", qtyPerPanel: 12 }]
      }),
      mk("Horizontal", {
        postCentersFt: 5.5,
        panelComponents: [
          { materialKey: "2x4x16 Pressure treated", qtyPerPanel: 1 },
          { materialKey: "5/4x6x12 Pressure Treated Boards", qtyPerPanel: 10 }
        ],
        fastenersPerPanel: [{ fastenerKey: "deck_screws_3in", qtyPerPanel: 18 }]
      }),
      mk("Wire mesh", {
        postCentersFt: 5.5,
        panelComponents: [
          { materialKey: "2x4x16 Pressure treated", qtyPerPanel: 1 },
          { materialKey: "5/4x6x12 Pressure Treated Boards", qtyPerPanel: 3 }
        ],
        fastenersPerPanel: [
          { fastenerKey: "deck_screws_3in", qtyPerPanel: 12 },
          { fastenerKey: "staples", qtyPerPanel: 10 }
        ],
        wireMeshEnabled: true
      })
    ];
  }, []);

  const [fenceBuilderEditingId, setFenceBuilderEditingId] = useState<string | null>(null);
  const [fenceBuilderNewName, setFenceBuilderNewName] = useState<string>("");
  const [fenceBuilderNewCenters, setFenceBuilderNewCenters] = useState<string>("");
  const [fenceBuilderNewPhotoUrl, setFenceBuilderNewPhotoUrl] = useState<string>("");
  const [fenceBuilderCatalogName, setFenceBuilderCatalogName] = useState<string>("");
  const [fenceBuilderCatalogUnitPrice, setFenceBuilderCatalogUnitPrice] = useState<string>("");
  const [fenceBuilderCatalogUnit, setFenceBuilderCatalogUnit] = useState<"ea" | "box">("ea");
  const [fenceBuilderQuickPostName, setFenceBuilderQuickPostName] = useState<string>("");
  const [fenceBuilderQuickPostUnitPrice, setFenceBuilderQuickPostUnitPrice] = useState<string>("");
  const [fenceBuilderPanelRowFilters, setFenceBuilderPanelRowFilters] = useState<Record<number, "all" | "2x4" | "1x4" | "pickets" | "5_4" | "misc">>({});

  const builtInMaterialOptions = useMemo(() => {
    const fromCsv = Array.isArray(woodUnitPriceItems) ? woodUnitPriceItems : [];
    if (fromCsv.length) return fromCsv;
    return [
      "2x4x16 Pressure treated",
      "2x4x16 Cedar S4S",
      "5/4x6x12 Pressure Treated Boards",
      "5/4x6x12 Cedar S4S Rails",
      "1x4 x 8' Pressure Treated Trim",
      "1x4 x 8' Cedar Trim",
      "1x6 x 6' Pressure treated pickets",
      "1x6 x 6' Cedar pickets",
      "Wire mesh roll",
      "Post caps",
      "Concrete 60lb Bag",
      "Fast Set 50lb Bag"
    ];
  }, [woodUnitPriceItems]);

  const fenceBuilderMaterialOptions = useMemo(() => {
    const cat = Array.isArray((fenceBuilder as any)?.catalog) ? (fenceBuilder as any).catalog : [];
    const custom = cat
      .filter((c: any) => c && typeof c === "object")
      .map((c: any) => ({ key: `catalog:${String(c.key || "")}`, label: String(c.name || "") }))
      .filter((c: any) => c.key !== "catalog:");
    const built = builtInMaterialOptions.map((name) => ({ key: name, label: name }));
    return [...built, ...custom];
  }, [builtInMaterialOptions, fenceBuilder]);

  const fenceBuilderOptionsForFilter = useCallback((filter: "all" | "2x4" | "1x4" | "pickets" | "5_4" | "misc") => {
    if (filter === "all") return fenceBuilderMaterialOptions;
    const classify = (key: string) => {
      const k = String(key || "");
      const label = k.startsWith("catalog:") ? k.slice("catalog:".length) : k;
      const v = String(label || "").toLowerCase();
      if (v.includes("picket")) return "pickets" as const;
      if (v.startsWith("2x4") || v.includes("2x4 ")) return "2x4" as const;
      if (v.startsWith("1x4") || v.includes("1x4")) return "1x4" as const;
      if (v.startsWith("5/4") || v.includes("5/4")) return "5_4" as const;
      return "misc" as const;
    };
    return fenceBuilderMaterialOptions.filter((o) => classify(o.key) === filter);
  }, [fenceBuilderMaterialOptions]);

  const fastenerOptions = useMemo(() => {
    return [
      { key: "deck_screws_3in", label: '3" Deck Screws (350ct box)' },
      { key: "staples", label: "Staples (1000ct box)" },
      { key: "nails", label: "2\" Nails (box)" }
    ];
  }, []);

  const fenceBuilderEditing = useMemo(() => {
    const id = String(fenceBuilderEditingId || "");
    if (!id) return null;
    const list = Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : [];
    return list.find((d: any) => String(d?.id || "") === id) ?? null;
  }, [fenceBuilder, fenceBuilderEditingId]);

  useEffect(() => {
    if (!fenceBuilderOpen) return;
    const current = selectedFenceDesign as any;
    if (current && !fenceBuilderEditingId) setFenceBuilderEditingId(String(current.id || ""));
  }, [fenceBuilderOpen, fenceBuilderEditingId, selectedFenceDesign]);

  function persistFenceBuilder(next: FenceBuilderState) {
    setFenceBuilder(next);
  }

  const [extraPosts, setExtraPosts] = useState<number>(0);
  const [extraPostSize, setExtraPostSize] = useState<number>(10);

  const initialComboCardId =
    typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
      ? (crypto as any).randomUUID()
      : `card-${Date.now()}`;
  const [comboCards, setComboCards] = useState<ComboCard[]>([
    {
      id: initialComboCardId,
      fenceType: "wood",
      vinylStyleTab: "privacy",
      selectedStyle: null,
      materialsDetails: DEFAULT_MATERIALS_DETAILS,
      extraPosts: 0,
      extraPostSize: 10,
      shared: false,
      label: ""
    }
  ]);
  const [activeComboCardId, setActiveComboCardId] = useState<string>(initialComboCardId);

  useEffect(() => {
    setComboCards((prev) =>
      prev.map((c) =>
        c.id === activeComboCardId
          ? {
              ...c,
              fenceType: selectedFenceType,
              vinylStyleTab,
              selectedStyle,
              materialsDetails,
              extraPosts,
              extraPostSize
            }
          : c
      )
    );
  }, [activeComboCardId, extraPostSize, extraPosts, materialsDetails, selectedFenceType, selectedStyle, vinylStyleTab]);

  useEffect(() => {
    const card = comboCards.find((c) => c.id === activeComboCardId);
    if (!card) return;
    if (card.fenceType !== selectedFenceType) setSelectedFenceType(card.fenceType);
    if (card.vinylStyleTab !== vinylStyleTab) setVinylStyleTab(card.vinylStyleTab);
    if ((card.selectedStyle?.name || "") !== (selectedStyle?.name || "")) setSelectedStyle(card.selectedStyle);
    if (card.materialsDetails !== materialsDetails) setMaterialsDetails(card.materialsDetails);
    if ((Number(card.extraPosts) || 0) !== (Number(extraPosts) || 0)) setExtraPosts(Number(card.extraPosts) || 0);
    const nextExtraPostSize = Number((card as any).extraPostSize);
    if (Number.isFinite(nextExtraPostSize) && nextExtraPostSize > 0 && nextExtraPostSize !== extraPostSize) setExtraPostSize(nextExtraPostSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeComboCardId]);

  const baseComboCardId = comboCards[0]?.id;

  const activeCardSegments = useMemo(() => {
    const baseId = baseComboCardId || null;
    const activeId = String(activeComboCardId || "");
    if (!activeId) return [] as typeof segments;
    return segments.filter((s) => {
      if (s.removed) return false;
      const cid = (s as any).cardId ?? null;
      const resolved = cid === null ? baseId : cid;
      return resolved === activeId;
    });
  }, [activeComboCardId, baseComboCardId, segments]);

  const activeCardWalkGates = useMemo(() => {
    return Math.max(0, activeCardSegments.filter((s: any) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate))).length);
  }, [activeCardSegments]);

  const activeCardDoubleGates = useMemo(() => {
    return Math.max(0, activeCardSegments.filter((s: any) => (s as any).gateType === "double").length);
  }, [activeCardSegments]);

  function resolveSegmentCardId(seg: { cardId?: string | null }) {
    const cid = seg.cardId ?? null;
    return cid === null ? (baseComboCardId || null) : cid;
  }

  // The driveway gate on a run, when it has one.
  function driveOn(seg: any) {
    const kind = gateKindOf(seg);
    const owner = comboCards.find((c) => c.id === resolveSegmentCardId(seg));
    const gate = kind && owner && takesDriveGates(owner.fenceType) ? driveGateAt(comboCards, owner.id, String(seg.id)) : null;
    return gate && kind ? { gate, kind } : null;
  }
  // A chain link one made to order.
  function chainGateOn(seg: any): ChainGate | null {
    const owner = comboCards.find((c) => c.id === resolveSegmentCardId(seg));
    return owner?.fenceType === "chainlink" && gateKindOf(seg) ? owner.materialsDetails.chainLink?.custom?.[String(seg.id)] ?? null : null;
  }
  const putAwayChain = useRef<Record<string, { gate: ChainGate; kind: "walk" | "double" }>>({});
  // From the gate button beside a run's length: none, walk, double, driveway, and around again.
  const putAwayDrives = useRef<Record<string, DriveGate>>({});
  function nextGate(seg: any) {
    const id = String(seg.id);
    const now = gateKindOf(seg);
    const drive = driveOn(seg);
    const cardId = resolveSegmentCardId(seg);
    const owner = comboCards.find((c) => c.id === cardId);
    if (owner?.fenceType === "chainlink") {
      const made = chainGateOn(seg);
      const name = owner.selectedStyle?.name;
      const put = (gate: ChainGate | null) => {
        const change = (d: MaterialsDetails): MaterialsDetails => ({ ...d, chainLink: chainPick(name, { ...d.chainLink, custom: { ...d.chainLink?.custom, [id]: gate } }) });
        if (cardId === activeComboCardId) setMaterialsDetails(change);
        else setComboCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, materialsDetails: change(c.materialsDetails) } : c)));
      };
      if (made) {
        putAwayChain.current[id] = { gate: made, kind: now! };
        put(null);
        return patchSegment(seg.id, { gateType: "none", gate: false });
      }
      if (now === "double") {
        const was = putAwayChain.current[id];
        put(was?.gate ?? newChainGate("roll", chainStyle(name)?.group === "commercial"));
        const kind = was?.kind ?? "walk";
        return patchSegment(seg.id, { gateType: kind, gate: kind === "walk" });
      }
    }
    const set = (gate: DriveGate | null) => {
      const put = (d: MaterialsDetails): MaterialsDetails => ({ ...d, driveGates: { ...d.driveGates, [id]: gate } });
      if (cardId === activeComboCardId) setMaterialsDetails(put);
      else setComboCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, materialsDetails: put(c.materialsDetails) } : c)));
    };
    if (drive) {
      // Tapped past by accident, it comes back the way it was.
      putAwayDrives.current[id] = drive.gate;
      set(null);
      return patchSegment(seg.id, { gateType: "none", gate: false });
    }
    if (now === "double" && owner && takesDriveGates(owner.fenceType)) return set(putAwayDrives.current[id] ?? newDriveGate(usualBuild(owner.fenceType, owner.selectedStyle?.name ?? "")));
    const next = now === "walk" ? "double" : now === "double" ? "none" : "walk";
    patchSegment(seg.id, { gateType: next, gate: next === "walk" });
  }

  function comboCardAccent(idx: number) {
    if (idx === 0) {
      return { border: "rgba(255,214,10,.55)", bg: "rgba(255,214,10,.10)" };
    }
    if (idx === 1) {
      return { border: "rgba(60,140,255,.70)", bg: "rgba(60,140,255,.14)" };
    }
    if (idx === 2) {
      return { border: "rgba(170,90,255,.42)", bg: "rgba(170,90,255,.12)" };
    }
    if (idx === 3) {
      return { border: "rgba(255,90,180,.40)", bg: "rgba(255,90,180,.10)" };
    }
    if (idx >= 4) {
      return { border: "rgba(40,210,180,.40)", bg: "rgba(40,210,180,.10)" };
    }
    return null;
  }

  function deleteComboCard(cardId: string) {
    const baseId = baseComboCardId;
    if (!baseId) return;
    if (cardId === baseId) return;

    setComboCards((prev) => prev.filter((c) => c.id !== cardId));
    setSegments((prev) => prev.map((s) => (resolveSegmentCardId(s) === cardId ? { ...s, cardId: null } : s)));
    setActiveComboCardId(baseId);
  }

  const sharedLf = useMemo(() => {
    if (splitWithNeighborsEnabled && parties.length >= 2) {
      return segments
        .filter((s) => !s.removed)
        .filter((s) => (Number(s.length) || 0) > 0)
        .filter((s) => {
          if (String((s as any).payerType || "") !== "shared") return false;
          const ids = Array.isArray((s as any).payerPartyIds) ? ((s as any).payerPartyIds as any[]) : [];
          return ids.map((x) => String(x || "").trim()).filter((x) => Boolean(x)).length >= 2;
        })
        .reduce((sum, s) => sum + (Number(s.length) || 0), 0);
    }
    const sharedCardIds = new Set(comboCards.filter((c, idx) => idx > 0 && Boolean(c.shared)).map((c) => c.id));
    if (!sharedCardIds.size) return 0;
    return segments
      .filter((s) => !s.removed)
      .filter((s) => (Number(s.length) || 0) > 0)
      .filter((s) => sharedCardIds.has(resolveSegmentCardId(s) || ""))
      .reduce((sum, s) => sum + (Number(s.length) || 0), 0);
  }, [comboCards, parties.length, segments, splitWithNeighborsEnabled]);

  const [items, setItems] = useState<QuoteItem[]>([]);

  const [takeoffMaterialsStable, setTakeoffMaterialsStable] = useState<QuoteItem[]>([]);

  const [takeoffManualItems, setTakeoffManualItems] = useState<QuoteItem[]>([]);
  const [takeoffManualDraft, setTakeoffManualDraft] = useState(() => ({ desc: "", qty: "", unitPrice: "" }));
  const [takeoffManualMaterialPickerOpen, setTakeoffManualMaterialPickerOpen] = useState(false);
  const [takeoffManualMaterialPickerQuery, setTakeoffManualMaterialPickerQuery] = useState("");
  const [takeoffManualDescSuggestOpen, setTakeoffManualDescSuggestOpen] = useState(false);
  const takeoffManualDescSuggestCloseTimeoutRef = useRef<any>(null);

  const [takeoffPerPanelAddons, setTakeoffPerPanelAddons] = useState<
    Array<{ id: string; desc: string; qtyPerPanel: number; unitPrice: number }>
  >([]);
  const [takeoffPerPanelDraft, setTakeoffPerPanelDraft] = useState(() => ({ desc: "", qtyPerPanel: "", unitPrice: "" }));
  const [takeoffPerPanelMaterialPickerOpen, setTakeoffPerPanelMaterialPickerOpen] = useState(false);
  const [takeoffPerPanelMaterialPickerQuery, setTakeoffPerPanelMaterialPickerQuery] = useState("");
  const [takeoffPerPanelDescSuggestOpen, setTakeoffPerPanelDescSuggestOpen] = useState(false);
  const takeoffPerPanelDescSuggestCloseTimeoutRef = useRef<any>(null);

  const [saving, setSaving] = useState(false);
  const [savingAsNew, setSavingAsNew] = useState(false);
  const [saveAsNewJustSaved, setSaveAsNewJustSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  // Adding work to a sold job, and what it cost before.
  const [isAddon, setIsAddon] = useState(false);
  const [addonWas, setAddonWas] = useState<number | null>(null);

  const [cloneParam, setCloneParam] = useState<string | null>(null);

  const [takeoffError, setTakeoffError] = useState<string | null>(null);
  const takeoffErrorRef = useRef<string | null>(null);

  const [tenPercentDiscountEnabled, setTenPercentDiscountEnabled] = useState(false);

  const takeoffDiagnostics = useMemo(() => {
    try {
      const baseId = baseComboCardId || null;
      const eligibleSegments = segments.filter((s) => !s.removed && (Number(s.length) || 0) > 0);
      const cardsWithStyle = comboCards.filter((c) => Boolean(c.selectedStyle));
      const perCard = comboCards.map((c) => {
        const assigned = eligibleSegments.filter((s) => {
          const cid = (s as any).cardId ?? null;
          const resolved = cid === null ? baseId : cid;
          return resolved === c.id;
        }).length;
        return {
          id: c.id,
          hasStyle: Boolean(c.selectedStyle),
          fenceType: c.fenceType,
          assignedSegments: assigned
        };
      });

      const hasEligibleSegments = eligibleSegments.length > 0;
      const hasStyledCards = cardsWithStyle.length > 0;
      const hasAnyAssignedToStyled = perCard.some((p) => p.hasStyle && p.assignedSegments > 0);

      return {
        baseId,
        activeId: String(activeComboCardId || ""),
        eligibleSegments: eligibleSegments.length,
        hasEligibleSegments,
        hasStyledCards,
        hasAnyAssignedToStyled,
        perCard
      };
    } catch {
      return null;
    }
  }, [activeComboCardId, baseComboCardId, comboCards, segments]);

  const [materialUnitPriceDrafts, setMaterialUnitPriceDrafts] = useState<Record<string, string>>({});
  const touchedMaterialUnitPricesRef = useRef<Set<string>>(new Set());
  const materialUnitPricesActive = useMemo(() => {
    return Object.keys(materialUnitPriceDrafts).length > 0;
  }, [materialUnitPriceDrafts]);

  const [takeoffUnitPriceOverrides, setTakeoffUnitPriceOverrides] = useState<Record<string, number>>({});
  const [takeoffUnitPriceOverrideDrafts, setTakeoffUnitPriceOverrideDrafts] = useState<Record<string, string>>({});

  const [takeoffQtyOverrides, setTakeoffQtyOverrides] = useState<Record<string, number>>({});
  const [takeoffQtyOverrideDrafts, setTakeoffQtyOverrideDrafts] = useState<Record<string, string>>({});

  function takeoffLineKeyForItem(m: any) {
    const name = String((m as any)?.name || "");
    const unit = String((m as any)?.unit || "");
    const priceKey = typeof (m as any)?.priceKey === "string" ? String((m as any).priceKey) : "";
    const nameKey = canonicalMaterialsMergeKey(name);
    const core = priceKey ? `${priceKey}__${nameKey}` : nameKey;
    return `${core}__${unit}`;
  }

  const [itemNumberDrafts, setItemNumberDrafts] = useState<Record<string, string>>({});

  const materialsDetailsActive = useMemo(() => {
    return (
      (materialsDetails.mansfieldWalkGateOptions || []).some((v) => Boolean(v)) ||
      (materialsDetails.mansfieldDoubleGateOptions || []).some((v) => Boolean(v)) ||
      Boolean(materialsDetails.mansfieldBlankGatePost) ||
      (materialsDetails.atlanticDoubleGateOptions || []).some((v) => Boolean(v)) ||
      (materialsDetails.toledoWalkGateOptions || []).some((v) => Boolean(v)) ||
      (materialsDetails.toledoDoubleGateOptions || []).some((v) => Boolean(v)) ||
      Boolean(materialsDetails.postCaps) ||
      Boolean(materialsDetails.topCaps) ||
      Boolean(materialsDetails.arbor) ||
      String(materialsDetails.railMaterial || "Pressure treated") !== "Pressure treated" ||
      String(materialsDetails.picketMaterial || "Pressure treated") !== "Pressure treated" ||
      (Number((materialsDetails as any).picketSpacingIn) || 5.5) !== 5.5 ||
      String(materialsDetails.trimMaterial || "Pressure treated") !== "Pressure treated" ||
      String(materialsDetails.twoByTwoMaterial || "Pressure treated") !== "Pressure treated" ||
      String(materialsDetails.shadowboxBoardMaterial || "Pressure Treated") !== "Pressure Treated" ||
      Boolean(materialsDetails.fiveQuarterTwoRailMeshVerticals) !== true ||
      Boolean(materialsDetails.fiveQuarterTwoRailMeshCorners) !== true ||
      (Number(materialsDetails.wireMeshCornerBoardsOverride) || -1) !== -1 ||
      (Number(materialsDetails.wireMeshVerticalBoardsOverride) || -1) !== -1 ||
      (Number(materialsDetails.splitRailRails) || 3) !== 3 ||
      Boolean(materialsDetails.splitRailWireMesh) ||
      String(materialsDetails.splitRailMaterial || "Pressure treated") !== "Pressure treated" ||
      Boolean(materialsDetails.fourRailPoplarWireMesh) ||
      (Number(materialsDetails.splitRailCornerPosts) || 0) !== 0 ||
      (Number(materialsDetails.splitRailEndPosts) || 0) !== 0 ||
      String(materialsDetails.vinylColor || "White") !== "White" ||
      (Number(materialsDetails.vinylPanelWidthFt) || 6) !== 6 ||
      (Number(materialsDetails.vinylPanelHeightFt) || 6) !== 6 ||
      (Number(materialsDetails.vinylCornerPosts) || 0) !== 0 ||
      (Number(materialsDetails.vinylEndPosts) || 0) !== 0 ||
      (Number(materialsDetails.vinylBlankPosts) || 0) !== 0 ||
      (Number(materialsDetails.vinylThreeWayPosts) || 0) !== 0 ||
      (Number(materialsDetails.vinylPostStiffeners) || 0) !== 0 ||
      materialsDetails.vinylPostSize === 4 ||
      materialsDetails.vinylTop === "Dogear" ||
      Object.keys(materialsDetails.vinylGateWidths || {}).length > 0 ||
      Object.keys(materialsDetails.vinylParts || {}).length > 0 ||
      Object.keys(materialsDetails.vinylGateStyles || {}).length > 0 ||
      Boolean(materialsDetails.chainLink) ||
      Object.values(materialsDetails.driveGates || {}).some(Boolean) ||
      (Number(materialsDetails.railEndBracketPacks) || 0) !== 0 ||
      (Number(materialsDetails.heavyDutyDoubleGateFlipLatchQty) || 0) !== 0 ||
      (Number(materialsDetails.heavyDutySlideBoltQty) || 0) !== 0 ||
      String(materialsDetails.concreteMix || "standard") !== "standard" ||
      (Number(extraPosts) || 0) !== 0
    );
  }, [extraPosts, materialsDetails]);

  const effectiveDoubleGateCount = useMemo(() => {
    const fromSegments = Math.max(
      0,
      segments
        .filter((s) => !s.removed)
        .filter((s) => (s as any).gateType === "double")
        .length
    );
    if (fromSegments > 0) return fromSegments;
    return Math.max(0, Number(doubleGateCount) || 0);
  }, [doubleGateCount, segments]);

  const isWalkGateSegment = (s: any) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate));
  const isDoubleGateSegment = (s: any) => (s as any).gateType === "double";
  const gatesIn = (list: any[]): Gate[] => list.filter((s) => !s.removed && (isWalkGateSegment(s) || isDoubleGateSegment(s))).map((s) => ({ id: String(s.id), kind: isDoubleGateSegment(s) ? "double" : "walk" }));

  const splitRailPostsSummary = useMemo(() => {
    const n = String(selectedStyle?.name || "").trim().toLowerCase();
    const styleKind = !n
      ? ""
      : (n === "standard privacy" || n === "standard")
          ? "wood_standard"
          : (n === "horizontal cedar" || n === "horizontal")
              ? "wood_horizontal"
              : (n === "picture framed" || n.startsWith("picture framed") || n.includes("picture framed"))
                  ? "wood_picture_framed"
                  : (n === "3 rail w/ wire mesh" || n.includes("wire mesh") || n.includes("hog-wire") || n.includes("hog wire") || n.includes("mesh"))
                      ? "wood_wire_mesh"
                      : (n === "split rail" || n.includes("split rail"))
                          ? "wood_split_rail"
                          : n;

    if (selectedFenceType !== "wood" || styleKind !== "wood_split_rail") {
      return { total: 0, line: 0, corner: 0, end: 0, gateDerived: 0 };
    }

    const walkGates = Math.max(0, segments.filter((s) => !s.removed).filter((s) => isWalkGateSegment(s)).length);
    const doubleGates = Math.max(0, Number(effectiveDoubleGateCount) || 0);
    const gateDerived = (walkGates + doubleGates) * 2;

    const lf = segments.filter((s) => !s.removed).reduce((sum, s) => sum + (Number(s.length) || 0), 0);
    const segmentLengths = segments
      .filter((s) => !s.removed)
      .map((s) => Number(s.length) || 0)
      .filter((n) => n > 0);
    const panels = segmentLengths.length
      ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 10), 0)
      : (lf > 0 ? Math.ceil(lf / 10) : 0);
    const broken = fenceAround(segments.filter((s) => !s.removed && Number(s.length) > 0), driveOn);
    const brokenGates = broken ? broken.pieces.filter((s) => gateKindOf(s)).length * 2 : gateDerived;
    const brokenTotal = broken ? broken.pieces.reduce((sum, s) => sum + Math.ceil(s.length / 10), 0) + (broken.pieces.length ? 1 : 0) + broken.breaks + brokenGates : null;
    const postsBase = panels > 0 ? panels + 1 : 0;
    const total = Math.max(0, (brokenTotal ?? postsBase + gateDerived) + (Number(extraPosts) || 0));

    const corner = Math.max(0, Math.floor(Number(materialsDetails.splitRailCornerPosts) || 0));
    const end = Math.max(0, Math.floor(Number(materialsDetails.splitRailEndPosts) || 0));
    const line = Math.max(0, total - (corner + end + brokenGates));

    return { total, line, corner, end, gateDerived: brokenGates };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comboCards, effectiveDoubleGateCount, extraPosts, materialsDetails.splitRailCornerPosts, materialsDetails.splitRailEndPosts, segments, selectedFenceType, selectedStyle?.name]);

  const selectedStyleKind = useMemo(() => woodStyleKind(selectedStyle?.name), [selectedStyle?.name]);

  const castoTopCapsLocked = selectedStyleKind === "wood_casto" && materialsDetails.postDim !== "4x4";

  useEffect(() => {
    if (!castoTopCapsLocked) return;
    if (!materialsDetails.topCaps) return;
    setMaterialsDetails((p) => ({
      ...p,
      topCaps: false
    }));
  }, [castoTopCapsLocked, materialsDetails.topCaps]);

  useEffect(() => {
    if (selectedStyleKind !== "wood_am") return;
    if ((Number(materialsDetails.pictureFrameTrimPieces) || 0) === 5) return;
    setMaterialsDetails((p) => ({
      ...p,
      pictureFrameTrimPieces: 5
    }));
  }, [materialsDetails.pictureFrameTrimPieces, selectedStyleKind]);

  useEffect(() => {
    const useHorizontalCedarTakeoff =
      (selectedStyleKind === "wood_standard" && materialsDetails.takeoffPreset === "horizontal_cedar") ||
      selectedStyleKind === "wood_horizontal";
    if (!useHorizontalCedarTakeoff) return;

    const wood = (materialsDetails.woodType || "Pressure treated") as "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
    const desired =
      wood === "Cedar tone"
        ? "CedarTone"
        : wood === "Pressure treated"
          ? "Pressure Treated"
          : (materialsDetails.horizontalCedarBoardProfile === "1x6" ? "1x6 cedar" : "5/4 cedar");
    if (materialsDetails.horizontalCedarBoardMaterial === desired) return;
    setMaterialsDetails((p) => ({ ...p, horizontalCedarBoardMaterial: desired }));
  }, [materialsDetails.horizontalCedarBoardMaterial, materialsDetails.horizontalCedarBoardProfile, materialsDetails.takeoffPreset, materialsDetails.woodType, selectedStyleKind]);

  useEffect(() => {
    const isPictureFramedFamily =
      selectedStyleKind === "wood_picture_framed" ||
      selectedStyleKind === "wood_niko" ||
      selectedStyleKind === "wood_casto" ||
      selectedStyleKind === "wood_picture_framed_4ft" ||
      selectedStyleKind === "wood_picture_framed_lattice" ||
      selectedStyleKind === "wood_board_on_board_fence";
    if (!isPictureFramedFamily) return;

    const raw = Math.floor(Number(materialsDetails.pictureFrameTrimPieces) || 0);
    const next = raw === 2 ? 2 : 3;
    if (raw === next) return;
    setMaterialsDetails((p) => ({
      ...p,
      pictureFrameTrimPieces: next
    }));
  }, [materialsDetails.pictureFrameTrimPieces, selectedStyleKind]);

  const vinylStyle = selectedFenceType === "vinyl" && selectedStyle ? vinylStyleKey(selectedStyle.name, materialsDetails.vinylTop) : "";
  const vinylColor = String(materialsDetails.vinylColor || "White");
  const vinylHeight = Number(materialsDetails.vinylPanelHeightFt) || 6;
  // An older quote may use a size or color that isn't sold; keep it selectable.
  const vinylAllowed = useMemo(() => {
    const { colors, heights, widths } = vinylOptions(vinylStyle, vinylColor, vinylHeight);
    const keep = <T,>(list: T[], current: T) => (list.includes(current) ? list : [current, ...list]);
    return {
      colors: keep(colors, vinylColor),
      heights: keep(heights, vinylHeight),
      widths: keep(widths, Number(materialsDetails.vinylPanelWidthFt) || 6)
    };
  }, [materialsDetails.vinylPanelWidthFt, vinylColor, vinylHeight, vinylStyle]);

  function changeVinyl(styleName: string, patch: Partial<MaterialsDetails>) {
    setMaterialsDetails((p) => {
      const next = { ...p, ...patch };
      const size = nearestVinylSize(vinylStyleKey(styleName, next.vinylTop), {
        color: String(next.vinylColor || "White"),
        height: Number(next.vinylPanelHeightFt) || 6,
        width: Number(next.vinylPanelWidthFt) || 6
      });
      return { ...next, vinylColor: size.color, vinylPanelHeightFt: size.height, vinylPanelWidthFt: size.width };
    });
  }

  const aluminumPostsSummary = useMemo(() => {
    if (selectedFenceType !== "aluminum") {
      return {
        total: 0,
        line: 0,
        corner: 0,
        end: 0,
        gate: 0,
        blank: 0,
        gateDerived: 0
      };
    }

    const walkGates = Math.max(0, Number(activeCardWalkGates) || 0);
    const doubleGates = Math.max(0, Number(activeCardDoubleGates) || 0);
    const gateDerived = (walkGates + doubleGates) * 2;

    const w = panelFeet(String(selectedStyle?.name || ""), materialsDetails);
    const segmentLengths = activeCardSegments
      .map((s) => Number(s.length) || 0)
      .filter((n) => n > 0);
    const panels = segmentLengths.length
      ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / w), 0)
      : 0;

    const postsBase = panels > 0 ? panels + 1 : 0;
    const total = Math.max(0, postsBase + gateDerived + (Number(extraPosts) || 0));

    const corner = Math.max(0, Math.floor(Number(materialsDetails.aluminumCornerPosts) || 0));
    const gate = materialsDetails.aluminumGateAuto
      ? gateDerived
      : Math.max(0, Math.floor(Number(materialsDetails.aluminumGatePosts) || 0));
    const end = Math.max(0, Math.floor(Number(materialsDetails.aluminumEndPosts) || 0));
    const blank = Math.max(0, Math.floor(Number(materialsDetails.aluminumBlankPosts) || 0));
    const line = Math.max(0, total - (corner + gate + end + blank));

    return { total, line, corner, end, gate, blank, gateDerived };
  }, [activeCardDoubleGates, activeCardSegments, activeCardWalkGates, extraPosts, materialsDetails, selectedFenceType, selectedStyle?.name]);

  const walkGateCount = useMemo(() => {
    return Math.max(
      0,
      segments
        .filter((s) => !s.removed)
        .filter((s) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate)))
        .length
    );
  }, [segments]);

  const totalLf = useMemo(() => {
    return segments
      .filter((s) => !s.removed)
      .reduce((sum, s) => sum + (Number(s.length) || 0), 0);
  }, [segments]);

  const horizontalCedarDetailsActive = useMemo(() => {
    if (selectedStyleKind !== "wood_horizontal") return false;
    return (
      materialsDetails.horizontalCedarVerticals ||
      (Number(materialsDetails.horizontalCedarCornerAdjust) || 0) !== 0 ||
      (Number(materialsDetails.horizontalCedarExtraBoards) || 0) !== 0 ||
      materialsDetails.horizontalCedarBoardMaterial !== "5/4 cedar" ||
      materialsDetails.postSize !== 10 ||
      materialsDetails.postType !== "Pressure treated" ||
      Boolean(materialsDetails.postCaps) ||
      Boolean(materialsDetails.arbor) ||
      (Number(extraPosts) || 0) !== 0
    );
  }, [extraPosts, materialsDetails, selectedStyleKind]);

  const useHorizontalCedarTakeoff = useMemo(() => {
    return (
      (selectedStyleKind === "wood_standard" && materialsDetails.takeoffPreset === "horizontal_cedar") ||
      selectedStyleKind === "wood_horizontal"
    );
  }, [materialsDetails.takeoffPreset, selectedStyleKind]);

  const aluminumAllowedPanelHeights = useMemo(() => {
    if (selectedFenceType !== "aluminum") return [48];
    return aluminumHeights(String(selectedStyle?.name || ""));
  }, [selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Mansfield") return;

    const walkGates = Math.max(0, Number(activeCardWalkGates) || 0);
    const doubleGates = Math.max(0, Number(activeCardDoubleGates) || 0);

    setMaterialsDetails((p) => {
      const defaultWalk = (Number(p.aluminumPanelHeight) || 0) === 60 ? "walk_48_5" : "walk_48_4";
      const defaultDouble = (Number(p.aluminumPanelHeight) || 0) === 60 ? "double_48_5" : "double_48_4";
      const nextWalk = Array.from({ length: walkGates }, (_, i) => {
        const cur = p.mansfieldWalkGateOptions?.[i] || defaultWalk;
        if (cur === "walk_48_5_arched") return "walk_48_5";
        if (cur === "walk_60_5_arched") return "walk_60_5";
        return cur;
      });
      const nextDouble = Array.from({ length: doubleGates }, (_, i) => p.mansfieldDoubleGateOptions?.[i] || defaultDouble);

      const walkSame = (p.mansfieldWalkGateOptions?.length || 0) === nextWalk.length && nextWalk.every((v, i) => v === p.mansfieldWalkGateOptions?.[i]);
      const doubleSame = (p.mansfieldDoubleGateOptions?.length || 0) === nextDouble.length && nextDouble.every((v, i) => v === p.mansfieldDoubleGateOptions?.[i]);
      if (walkSame && doubleSame) return p;
      return {
        ...p,
        mansfieldWalkGateOptions: nextWalk,
        mansfieldDoubleGateOptions: nextDouble
      };
    });
  }, [activeCardDoubleGates, activeCardWalkGates, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Toledo") return;

    const isFive = (Number(materialsDetails.aluminumPanelHeight) || 0) === 60;
    setMaterialsDetails((p) => {
      const nextWalk = (p.toledoWalkGateOptions || []).map((v) => {
        const s = String(v);
        const n = s === "walk_48_5_arched" ? "walk_48_5" : s === "walk_60_5_arched" ? "walk_60_5" : s;
        if (isFive) {
          if (n === "walk_48_4") return "walk_48_5";
          if (n === "walk_60_4") return "walk_60_5";
        } else {
          if (n === "walk_48_5") return "walk_48_4";
          if (n === "walk_60_5") return "walk_60_4";
        }
        return n;
      });

      const nextDouble = (p.toledoDoubleGateOptions || []).map((v) => {
        const s = String(v);
        const n = s === "double_60_4_arched" ? "double_60_4" : s === "double_60_5_arched" ? "double_60_5" : s;
        if (isFive) {
          if (n === "double_48_4") return "double_48_5";
          if (n === "double_60_4") return "double_60_5";
        } else {
          if (n === "double_48_5") return "double_48_4";
          if (n === "double_60_5") return "double_60_4";
        }
        return n;
      });

      const sameWalk = (p.toledoWalkGateOptions || []).length === nextWalk.length && nextWalk.every((v, i) => v === p.toledoWalkGateOptions?.[i]);
      const sameDouble = (p.toledoDoubleGateOptions || []).length === nextDouble.length && nextDouble.every((v, i) => v === p.toledoDoubleGateOptions?.[i]);
      if (sameWalk && sameDouble) return p;
      return { ...p, toledoWalkGateOptions: nextWalk, toledoDoubleGateOptions: nextDouble };
    });
  }, [materialsDetails.aluminumPanelHeight, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Mansfield") return;

    const isFive = (Number(materialsDetails.aluminumPanelHeight) || 0) === 60;
    setMaterialsDetails((p) => {
      const nextWalk = (p.mansfieldWalkGateOptions || []).map((v) => {
        const s = String(v);
        const n = s === "walk_48_5_arched" ? "walk_48_5" : s === "walk_60_5_arched" ? "walk_60_5" : s;
        if (isFive) {
          if (n === "walk_48_4") return "walk_48_5";
          if (n === "walk_60_4") return "walk_60_5";
        } else {
          if (n === "walk_48_5") return "walk_48_4";
          if (n === "walk_60_5") return "walk_60_4";
        }
        return n;
      });

      const nextDouble = (p.mansfieldDoubleGateOptions || []).map((v) => {
        const s = String(v);
        if (isFive) {
          if (s === "double_48_4") return "double_48_5";
          if (s === "double_60_4") return "double_60_5";
        } else {
          if (s === "double_48_5") return "double_48_4";
          if (s === "double_60_5") return "double_60_4";
        }
        return s;
      });

      const sameWalk = (p.mansfieldWalkGateOptions || []).length === nextWalk.length && nextWalk.every((v, i) => v === p.mansfieldWalkGateOptions?.[i]);
      const sameDouble = (p.mansfieldDoubleGateOptions || []).length === nextDouble.length && nextDouble.every((v, i) => v === p.mansfieldDoubleGateOptions?.[i]);
      if (sameWalk && sameDouble) return p;
      return { ...p, mansfieldWalkGateOptions: nextWalk, mansfieldDoubleGateOptions: nextDouble };
    });
  }, [materialsDetails.aluminumPanelHeight, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Pacific") return;

    const walkGates = Math.max(0, Number(activeCardWalkGates) || 0);
    const doubleGates = Math.max(0, Number(activeCardDoubleGates) || 0);

    setMaterialsDetails((p) => {
      const nextWalk = Array.from({ length: walkGates }, (_, i) => p.pacificWalkGateOptions?.[i] || "walk_48_45");
      const nextDouble = Array.from({ length: doubleGates }, (_, i) => p.pacificDoubleGateOptions?.[i] || "double_48_45");
      const walkSame = (p.pacificWalkGateOptions?.length || 0) === nextWalk.length && nextWalk.every((v, i) => v === p.pacificWalkGateOptions?.[i]);
      const doubleSame = (p.pacificDoubleGateOptions?.length || 0) === nextDouble.length && nextDouble.every((v, i) => v === p.pacificDoubleGateOptions?.[i]);
      if (walkSame && doubleSame) return p;
      return {
        ...p,
        pacificWalkGateOptions: nextWalk,
        pacificDoubleGateOptions: nextDouble
      };
    });
  }, [activeCardDoubleGates, activeCardWalkGates, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Atlantic") return;

    const walkGates = Math.max(0, Number(activeCardWalkGates) || 0);
    const doubleGates = Math.max(0, Number(activeCardDoubleGates) || 0);

    setMaterialsDetails((p) => {
      const nextWalk = Array.from({ length: walkGates }, (_, i) => p.atlanticWalkGateOptions?.[i] || "walk_48_4");
      const nextDouble = Array.from({ length: doubleGates }, (_, i) => {
        const cur = p.atlanticDoubleGateOptions?.[i] || "double_60_4";
        return cur === "double_60_4_arched" ? "double_60_4" : cur;
      });
      const walkSame = (p.atlanticWalkGateOptions?.length || 0) === nextWalk.length && nextWalk.every((v, i) => v === p.atlanticWalkGateOptions?.[i]);
      const doubleSame = (p.atlanticDoubleGateOptions?.length || 0) === nextDouble.length && nextDouble.every((v, i) => v === p.atlanticDoubleGateOptions?.[i]);
      if (walkSame && doubleSame) return p;
      return {
        ...p,
        atlanticWalkGateOptions: nextWalk,
        atlanticDoubleGateOptions: nextDouble
      };
    });
  }, [activeCardDoubleGates, activeCardWalkGates, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    if (String(selectedStyle?.name || "") !== "Toledo") return;

    const walkGates = Math.max(0, Number(activeCardWalkGates) || 0);
    const doubleGates = Math.max(0, Number(activeCardDoubleGates) || 0);
    setMaterialsDetails((p) => {
      const defaultWalk = (Number(p.aluminumPanelHeight) || 0) === 60 ? "walk_48_5" : "walk_48_4";
      const nextWalk = Array.from({ length: walkGates }, (_, i) => {
        const cur = p.toledoWalkGateOptions?.[i] || defaultWalk;
        if (cur === "walk_48_5_arched") return "walk_48_5";
        if (cur === "walk_60_5_arched") return "walk_60_5";
        return cur;
      });
      const defaultDouble = (Number(p.aluminumPanelHeight) || 0) === 60 ? "double_48_5" : "double_48_4";
      const nextDouble = Array.from({ length: doubleGates }, (_, i) => {
        const cur = p.toledoDoubleGateOptions?.[i] || defaultDouble;
        if (cur === "double_60_4_arched") return "double_60_4";
        if (cur === "double_60_5_arched") return "double_60_5";
        return cur;
      });
      const sameWalk = (p.toledoWalkGateOptions?.length || 0) === nextWalk.length && nextWalk.every((v, i) => v === p.toledoWalkGateOptions?.[i]);
      const sameDouble = (p.toledoDoubleGateOptions?.length || 0) === nextDouble.length && nextDouble.every((v, i) => v === p.toledoDoubleGateOptions?.[i]);
      if (sameWalk && sameDouble) return p;
      return {
        ...p,
        toledoWalkGateOptions: nextWalk,
        toledoDoubleGateOptions: nextDouble
      };
    });
  }, [effectiveDoubleGateCount, segments, selectedFenceType, selectedStyle?.name]);

  useEffect(() => {
    if (selectedFenceType !== "aluminum") return;
    const allowed = aluminumAllowedPanelHeights;
    if (!allowed.length) return;
    const cur = Number(materialsDetails.aluminumPanelHeight) || 0;
    if (allowed.includes(cur)) return;
    const next = allowed[0];
    if (next === cur) return;
    setMaterialsDetails((p) => ({ ...p, aluminumPanelHeight: next }));
  }, [aluminumAllowedPanelHeights, materialsDetails.aluminumPanelHeight, selectedFenceType]);

  useEffect(() => {
    if (selectedStyleKind !== "wood_scalloped") return;

    if (postSizeTouchedRef.current) return;

    const desiredPostSize = 8;
    if (materialsDetails.postSize === desiredPostSize) return;

    setMaterialsDetails((p) => ({ ...p, postSize: desiredPostSize }));
  }, [materialsDetails.postSize, selectedStyleKind]);

  useEffect(() => {
    if (selectedStyleKind !== "wood_standard") return;
    if (useHorizontalCedarTakeoff) return;

    const heightFt = Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6);
    if (heightFt < 8) return;
    if (materialsDetails.postSize === 12) return;
    setMaterialsDetails((p) => ({ ...p, postSize: 12 }));
  }, [materialsDetails.postSize, materialsDetails.vinylPanelHeightFt, selectedStyleKind, useHorizontalCedarTakeoff]);

  useEffect(() => {
    if (!useHorizontalCedarTakeoff) return;

    if (postSizeTouchedRef.current) return;

    const heightFt = Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6)));
    const desiredPostSize = heightFt >= 6 ? 10 : 8;
    if (materialsDetails.postSize === desiredPostSize) return;

    setMaterialsDetails((p) => ({ ...p, postSize: desiredPostSize }));
  }, [materialsDetails.postSize, materialsDetails.vinylPanelHeightFt, useHorizontalCedarTakeoff]);

  const [materialUnitPrices, setMaterialUnitPrices] = useState<Record<string, number>>(() => ({
    ...DEFAULT_MATERIAL_UNIT_PRICES
  }));

  // Price layers: defaults < CSV catalogs < saved price sheet < per-draft prices.
  const csvPricesRef = useRef<Record<string, number>>({});
  const sheetPricesRef = useRef<Record<string, number>>({});
  const draftPricesRef = useRef<Record<string, number>>({});

  const expandMaterialPricePatch = (src: Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(src || {})) {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      out[k] = n;
      const nk = normalizeUnitPriceKey(k);
      if (nk && nk !== k) out[nk] = n;
    }
    return out;
  };

  const [todaysRates, setTodaysRates] = useState(() => ratesFrom(null));
  // What a new estimate would use, whatever this one was saved with.
  // The aluminum a saved quote was priced with. On a job with more than one fence, it could be
  // the wrong height before.
  const [savedAluminum, setSavedAluminum] = useState<{ names: string[]; total: number } | null>(null);
  // The prices a saved quote had when it was opened.
  const [quoted, setQuoted] = useState<{ prices: Record<string, number>; typed: Record<string, number>; byHand: Record<string, number> } | null>(null);
  const [isUpdated, setIsUpdated] = useState(false);
  const [todaysPrices, setTodaysPrices] = useState<Record<string, number>>({});
  const rebuildMaterialUnitPrices = useCallback(() => {
    setTodaysRates(ratesFrom(sheetPricesRef.current));
    const today = {
      ...DEFAULT_MATERIAL_UNIT_PRICES,
      ...expandMaterialPricePatch(csvPricesRef.current),
      ...expandMaterialPricePatch(sheetPricesRef.current)
    };
    setTodaysPrices(today);
    setMaterialUnitPrices({ ...today, ...expandMaterialPricePatch(draftPricesRef.current) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rates = useMemo(() => ratesFrom(materialUnitPrices), [materialUnitPrices]);
  // Saved before a rate changed. Sold and finished ones keep what they were sold for.
  const [loadedStatus, setLoadedStatus] = useState("");
  const hasOldRates = !["sold", "complete"].includes(loadedStatus) && (rates.markup !== todaysRates.markup || rates.dayRate !== todaysRates.dayRate || rates.removal !== todaysRates.removal);
  const startWithTodaysPrices = useCallback(() => {
    draftPricesRef.current = {};
    rebuildMaterialUnitPrices();
  }, [rebuildMaterialUnitPrices]);

  const applyPriceSheet = useCallback(
    (prices: Record<string, number> | null | undefined) => {
      sheetPricesRef.current = prices && typeof prices === "object" ? withCatalogKeys(prices) : {};
      rebuildMaterialUnitPrices();
    },
    [rebuildMaterialUnitPrices]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    fetch("/aluminum_pricing_form.csv")
      .then((r) => (r.ok ? r.text() : ""))
      .then((raw) => {
        if (!raw || cancelled) return;
        const lines = raw
          .split(/\r?\n/)
          .map((l) => String(l || "").trim())
          .filter((l) => Boolean(l));
        const headerIdx = lines.findIndex((l) => l.toLowerCase() === "key,description,unit,price_usd");
        const start = headerIdx >= 0 ? headerIdx + 1 : 0;
        const patch: Record<string, number> = {};
        for (const line of lines.slice(start)) {
          const cols = parseCsvLine(line);
          const k = String(cols[0] || "").trim();
          const price = Number(String(cols[3] || "").trim());
          if (!k) continue;
          if (!Number.isFinite(price)) continue;
          patch[k] = price;
        }
        if (!Object.keys(patch).length) return;
        csvPricesRef.current = { ...csvPricesRef.current, ...patch };
        rebuildMaterialUnitPrices();
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
    };
  }, [rebuildMaterialUnitPrices]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const woodUnitPricesVersion = "2026-04-10-1";
    fetch(`/wood_unit_prices.csv?v=${encodeURIComponent(woodUnitPricesVersion)}`,
      {
        cache: "no-store",
        headers: {
          "cache-control": "no-cache",
          pragma: "no-cache"
        }
      }
    )
      .then((r) => (r.ok ? r.text() : ""))
      .then((raw) => {
        if (!raw || cancelled) return;
        const lines = raw
          .split(/\r?\n/)
          .map((l) => String(l || "").trim())
          .filter((l) => Boolean(l));
        const headerIdx = lines.findIndex((l) => l.toLowerCase() === "item_name,unit_price");
        const start = headerIdx >= 0 ? headerIdx + 1 : 0;
        const patch: Record<string, number> = {};
        const names: string[] = [];
        for (const line of lines.slice(start)) {
          const [itemRaw, priceRaw] = parseCsvLine(line);
          const exactName = String(itemRaw || "").trim();
          const name = normalizeUnitPriceKey(itemRaw);
          const price = Number(String(priceRaw || "").trim());
          if (!name && !exactName) continue;
          if (!Number.isFinite(price)) continue;
          if (exactName) patch[exactName] = price;
          if (name) patch[name] = price;
          if (exactName) names.push(exactName);
        }
        if (Object.keys(patch).length <= 0) return;
        csvPricesRef.current = { ...csvPricesRef.current, ...patch };
        rebuildMaterialUnitPrices();
        if (names.length) {
          const unique = Array.from(new Set(names.map((n) => String(n || "").trim()).filter((n) => Boolean(n))));
          unique.sort((a, b) => a.localeCompare(b));
          setWoodUnitPriceItems(unique);
        }
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
    };
  }, [rebuildMaterialUnitPrices]);

  // Saved Price Sheet overrides sit above the catalog prices.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    applyPriceSheet(readLocalPriceSheet()?.prices);

    void (async () => {
      const remote = await fetchRemotePriceSheet();
      if (!remote || cancelled) return;
      writeLocalPriceSheet(remote);
      applyPriceSheet(remote.prices);
    })();

    const onChanged = () => {
      try {
        applyPriceSheet(readLocalPriceSheet()?.prices);
      } catch {
        // ignore
      }
    };
    window.addEventListener("vf-drafts-changed", onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("vf-drafts-changed", onChanged);
    };
  }, [applyPriceSheet]);

  function generateMaterialsForContext(ctx: {
    selectedStyle: { name: string; thumb: string } | null;
    selectedFenceType: "wood" | "vinyl" | "aluminum" | "chainlink";
    vinylStyleTab: "privacy" | "semi-privacy" | "pool" | "picket" | "horse";
    materialsDetails: MaterialsDetails;
    extraPosts: number;
    segments: typeof segments;
    fenceBuilder?: FenceBuilderState;
    // When a driveway gate breaks it up. The segments are the pieces left.
    around?: Around<(typeof segments)[number]>;
  }) {
    const around = ctx.around;
    const selectedStyle = ctx.selectedStyle;
    const selectedFenceType = ctx.selectedFenceType;
    const vinylStyleTab = ctx.vinylStyleTab;
    const materialsDetails = ctx.materialsDetails;
    const extraPosts = ctx.extraPosts;
    const segments = ctx.segments;

    const totalLf = segments
      .filter((s) => !s.removed)
      .reduce((sum, s) => sum + (Number(s.length) || 0), 0);

    const walkGateCount = Math.max(
      0,
      segments
        .filter((s) => !s.removed)
        .filter((s) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate)))
        .length
    );
    const doubleGateCount = Math.max(
      0,
      segments
        .filter((s) => !s.removed)
        .filter((s) => (s as any).gateType === "double")
        .length
    );

    const selectedStyleKind = (() => {
      const nRaw = String(selectedStyle?.name || "");
      const n = nRaw
        .trim()
        .toLowerCase()
        .replaceAll("/", ":")
        .replaceAll("-", " ")
        .replace(/\s+/g, " ");

      if (n === "standard privacy" || n === "standard") return "wood_standard";
      if (n === "horizontal cedar" || n === "horizontal") return "wood_horizontal";
      if (n === "niko" || n === "all cedar niko") return "wood_niko";
      if (n === "casto") return "wood_casto";
      if (n === "a & m") return "wood_am";
      if (n === "4' picture framed") return "wood_picture_framed_4ft";
      if (n === "picture framed lattice panel") return "wood_picture_framed_lattice";
      if (n === "picture framed" || n.startsWith("picture framed") || n.includes("picture framed")) return "wood_picture_framed";
      if (n === "mary jane") return "wood_picture_framed";
      if (n === "picture framed caps") return "wood_picture_framed";
      if (n === "hog wire" || n === "hog-wire" || n.includes("hog wire") || n.includes("hog-wire")) return "wood_hog_wire";
      if ((n.includes("4 rail") || n.includes("four rail")) && n.includes("wire") && n.includes("mesh")) return "wood_4_rail_wire_mesh";
      if (n === "4 rail wire mesh" || n.includes("4 rail wire mesh")) return "wood_4_rail_wire_mesh";
      if (n === "3 rail w/ wire mesh" || n.includes("wire mesh") || n.includes("hog-wire") || n.includes("hog wire") || n.includes("mesh")) return "wood_wire_mesh";
      if (n === "split rail" || n.includes("split rail")) return "wood_split_rail";
      if (n === "shadowbox top cap" || n.includes("shadowbox top cap")) return "wood_shadowbox_top_cap";
      if (n === "1x4 shadowbox" || n.includes("1x4 shadowbox")) return "wood_shadowbox";
      if (n === "shadowbox" ) return "wood_shadowbox_pickets";
      if (n.includes("shadowbox")) return "wood_shadowbox_pickets";
      if (n === "basket weve" || n === "basket weave" || n.includes("basket weve") || n.includes("basket weave")) return "wood_basket_weave";
      if (n === "board on board fence" || n.includes("board on board fence") || n.includes("board-on-board-fence")) return "wood_board_on_board_fence";
      if (n === "board on board" || n.includes("board on board") || n.includes("board-on-board")) return "wood_board_on_board";
      if (n.includes("four rail poplar") && materialsDetails.fourRailPoplarBoards) return "wood_four_rail_poplar";
      if (n === "scalloped" || n.includes("scalloped")) return "wood_scalloped";
      if (n === "fence builder") return "wood_fence_builder";
      return n;
    })();

    const aluminumPostsSummary = (() => {
      if (selectedFenceType !== "aluminum") {
        return { total: 0, line: 0, corner: 0, end: 0, gate: 0, blank: 0, gateDerived: 0 };
      }

      const panelW = panelFeet(String(selectedStyle?.name || ""), materialsDetails);
      const segmentLengths = segments
        .filter((s) => !s.removed)
        .map((s) => Number(s.length) || 0)
        .filter((n) => n > 0);
      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / panelW), 0)
        : (totalLf > 0 ? Math.ceil(totalLf / panelW) : 0);
      const postsBase = panels > 0 ? panels + 1 : 0;

      const walkGates = walkGateCount;
      const doubleGates = doubleGateCount;
      const gateDerived = (walkGates + doubleGates) * 2;

      const corner = Math.max(0, Math.floor(Number(materialsDetails.aluminumCornerPosts) || 0));
      const end = Math.max(0, Math.floor(Number(materialsDetails.aluminumEndPosts) || 0));
      const blank = Math.max(0, Math.floor(Number(materialsDetails.aluminumBlankPosts) || 0));

      const gate = materialsDetails.aluminumGateAuto
        ? gateDerived
        : Math.max(0, Math.floor(Number(materialsDetails.aluminumGatePosts) || 0));

      const total = Math.max(0, postsBase + gate + (Number(extraPosts) || 0));
      const line = Math.max(0, total - (corner + gate + end + blank));
      return { total, line, corner, end, gate, blank, gateDerived };
    })();

    if (!selectedStyle) return [] as QuoteItem[];

    const walkGates = Number(walkGateCount) || 0;
    const doubleGates = Number(doubleGateCount) || 0;

    const walkGatePostsAdd = segments
      .filter((s) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate)))
      .reduce((sum, s) => {
        const len = Number((s as any).length) || 0;
        return sum + (len > 0 && len < 8 ? 2 : 1);
      }, 0);

    // Fence on both sides of a driveway gate ends in a post on each side.
    const gatePostsAdd = walkGatePostsAdd + doubleGates + (around?.breaks ?? 0);
    const gateHingeKitsAdd = walkGates * 1;
    const doubleGateKitsAdd = doubleGates;
    const gateFramingAdd = walkGates * 5 + doubleGates * 10;

    if (selectedStyleKind === "wood_fence_builder") {
      const fb = ctx.fenceBuilder;
      const fbState = fb && typeof fb === "object" ? fb : null;
      const selectedDesignId = fbState ? String((fbState as any).selectedDesignId || "") : "";
      const designs = fbState && Array.isArray((fbState as any).designs) ? ((fbState as any).designs as FenceBuilderDesign[]) : [];
      const design = selectedDesignId ? (designs.find((d) => String((d as any)?.id || "") === selectedDesignId) ?? null) : null;
      if (!design) return [] as QuoteItem[];

      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments
        .filter((s) => !s.removed)
        .map((s) => Number(s.length) || 0)
        .filter((n) => n > 0);

      const postCenters = Math.max(0.1, Number((design as any).postCentersFt) || 7.5);
      const panelsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / postCenters), 0)
        : (lf > 0 ? Math.ceil(lf / postCenters) : 0);
      const postsBase = panelsBase > 0 ? panelsBase + 1 : 0;

      const walkGates = Number(walkGateCount) || 0;
      const doubleGates = Number(doubleGateCount) || 0;
      const gatePanelsAdd = walkGates * 1 + doubleGates * 2;

      // Keep existing post rules for gates, and assume per-post materials multiply by all posts.
      const postsAll = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const effectivePanels = Math.max(0, panelsBase + gatePanelsAdd);

      if (effectivePanels <= 0 || postsAll <= 0) {
        throw new Error("Fence Builder: no fence length found. Add measured segments/length so materials can be generated.");
      }
      const cat = fbState && Array.isArray((fbState as any).catalog) ? ((fbState as any).catalog as FenceBuilderCatalogItem[]) : [];
      const findCatalogItem = (key: string) => {
        const k = String(key || "");
        if (!k.startsWith("catalog:")) return null;
        const id = k.slice("catalog:".length);
        if (!id) return null;
        return cat.find((c) => String((c as any)?.key || "") === id) ?? null;
      };

      const resolvePostName = () => {
        const key = String((design as any)?.postMaterialKey || "").trim();
        if (!key) {
          return woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
        }
        const c = findCatalogItem(key);
        if (c) return String((c as any).name || "").trim() || woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
        return key;
      };

      const postName = resolvePostName();
      const extraPostsQty = Math.max(0, Math.floor(Number(extraPosts) || 0));
      const extraPostName = postName;

      const picketsEnabled = Boolean((design as any).picketsEnabled);
      const picketSpacingIn = Math.max(0.5, Number((design as any).picketSpacingIn) || 5.5);
      const picketSpacingEffectiveIn = picketEffectiveSpacingIn(picketSpacingIn);
      const picketMaterial = (String((design as any).picketMaterial || "Pressure treated") as any) as
        "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4";

      const pickets = picketsEnabled && totalLf > 0
        ? (Math.ceil((totalLf * 12) / picketSpacingEffectiveIn) + 10 + Math.floor((totalLf + 1e-6) / 100) * 5)
        : 0;
      const picketName = woodPicketName(picketMaterial);
      const nailsPerBox = woodNailsBoxQty(picketMaterial);
      const nailsName = woodNailsItemName(picketMaterial);
      const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;

      const resolveRecipeRow = (materialKey: string) => {
        const k = String(materialKey || "");
        const c = findCatalogItem(k);
        if (c) {
          return {
            name: String((c as any).name || ""),
            unit: (String((c as any).unit || "ea") === "box" ? "box" : "ea") as "ea" | "box",
            unitPrice: Number((c as any).unitPrice) || 0,
            fromCatalog: true
          };
        }

        // Built-in material keys map to existing takeoff item names.
        const name = k;
        const unit = name.toLowerCase().includes("concrete") || name.toLowerCase().includes("fast set") ? "bag" : "ea";
        return { name, unit, unitPrice: undefined as any, fromCatalog: false };
      };

      const panelComponents = Array.isArray((design as any).panelComponents) ? ((design as any).panelComponents as any[]) : [];
      const postComponents = Array.isArray((design as any).postComponents) ? ((design as any).postComponents as any[]) : [];

      const recipeRows: Array<{ name: string; qty: number; unit: string; unitPrice?: number }> = [];

      // Always include posts/concrete/post caps using existing rules.
      if (postsAll > 0) recipeRows.push({ name: postName, qty: postsAll - extraPostsQty, unit: "ea" });
      if (extraPostsQty > 0) recipeRows.push({ name: extraPostName, qty: extraPostsQty, unit: "ea" });

      const concrete80Bags = postsAll * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });
      if (concreteRow) recipeRows.push({ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit });
      if (materialsDetails.postCaps && postsAll > 0) recipeRows.push({ name: "Post caps", qty: postsAll, unit: "ea" });

      // Per-panel components.
      for (const row of panelComponents) {
        const key = String((row as any)?.materialKey || "");
        const qtyPerPanel = Number((row as any)?.qtyPerPanel) || 0;
        if (!key || qtyPerPanel <= 0) continue;
        const resolved = resolveRecipeRow(key);
        const qty = effectivePanels > 0 ? (effectivePanels * qtyPerPanel) : 0;
        if (qty <= 0) continue;
        recipeRows.push({
          name: resolved.name,
          qty,
          unit: resolved.unit,
          ...(resolved.fromCatalog ? { unitPrice: resolved.unitPrice } : {})
        });
      }

      // Per-post components (all posts multiplier).
      for (const row of postComponents) {
        const key = String((row as any)?.materialKey || "");
        const qtyPerPost = Number((row as any)?.qtyPerPost) || 0;
        if (!key || qtyPerPost <= 0) continue;
        const resolved = resolveRecipeRow(key);
        const qty = postsAll > 0 ? (postsAll * qtyPerPost) : 0;
        if (qty <= 0) continue;
        recipeRows.push({
          name: resolved.name,
          qty,
          unit: resolved.unit,
          ...(resolved.fromCatalog ? { unitPrice: resolved.unitPrice } : {})
        });
      }

      // Wire mesh toggle.
      if (Boolean((design as any).wireMeshEnabled)) {
        const meshRolls = lf > 0 ? Math.ceil(lf / 50) : 0;
        if (meshRolls > 0) recipeRows.push({ name: "Wire mesh roll", qty: meshRolls, unit: "ea" });
      }

      // Fasteners per panel => boxes.
      const fasteners = Array.isArray((design as any).fastenersPerPanel) ? ((design as any).fastenersPerPanel as any[]) : [];
      const fastenerNailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
      const fastenerNailsName = woodNailsItemName(materialsDetails.picketMaterial);

      for (const f of fasteners) {
        const key = String((f as any)?.fastenerKey || "");
        const qtyPerPanel = Number((f as any)?.qtyPerPanel) || 0;
        if (!key || qtyPerPanel <= 0) continue;
        const count = effectivePanels > 0 ? Math.ceil(effectivePanels * qtyPerPanel) : 0;
        if (count <= 0) continue;
        if (key === "deck_screws_3in") {
          const boxes = Math.ceil(count / 350);
          if (boxes > 0) recipeRows.push({ name: "3\" Deck Screws", qty: boxes, unit: "box" });
          continue;
        }
        if (key === "staples") {
          const boxes = Math.ceil(count / 1000);
          if (boxes > 0) recipeRows.push({ name: "Staples", qty: boxes, unit: "box" });
          continue;
        }
        if (key === "nails") {
          const boxes = Math.ceil(count / fastenerNailsPerBox);
          if (boxes > 0) recipeRows.push({ name: fastenerNailsName, qty: boxes, unit: "box" });
          continue;
        }
      }

      // Gate extras remain as current rules.
      if (gateFramingAdd > 0) recipeRows.push({ name: woodGateFramingName(materialsDetails.railMaterial), qty: gateFramingAdd, unit: "ea" });
      if (gateHingeKitsAdd > 0) recipeRows.push({ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" });
      if (doubleGateKitsAdd > 0) recipeRows.push({ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" });

      // Pickets
      if (pickets > 0) recipeRows.push({ name: picketName, qty: pickets, unit: "ea" });
      if (nailsBoxes > 0) recipeRows.push({ name: nailsName, qty: nailsBoxes, unit: "box" });

      return recipeRows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice =
            typeof (r as any).unitPrice === "number"
              ? Number((r as any).unitPrice)
              : getUnitPriceFromMap({ materialUnitPrices, name: r.name });
          const lineTotal = Math.round((Number(r.qty) * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_wire_mesh") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const extraPostsQty = Math.max(0, Math.floor(Number(extraPosts) || 0));
      const extraPostSizeSafe = ([8, 10, 12, 14] as const).includes(extraPostSize as any) ? (extraPostSize as 8 | 10 | 12 | 14) : 10;
      const segmentLengths = segments
        .filter((s) => !s.removed)
        .map((s) => Number(s.length) || 0)
        .filter((n) => n > 0);

      const normalizedWireMeshStyle = String(selectedStyle?.name || "")
        .trim()
        .toLowerCase()
        .replaceAll("/", ":")
        .replaceAll("-", " ")
        .replace(/\s+/g, " ");
      const isFiveQuarterTwoRailMesh = normalizedWireMeshStyle === "5:4 2 rail mesh";

      if (isFiveQuarterTwoRailMesh) {
        // 7.5' centers.
        const postsBase = segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
          : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
        const postsFence = Math.max(0, postsBase + gatePostsAdd);
        const posts = postsFence;

        const panels = segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
          : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

        const cornerCount = materialsDetails.fiveQuarterTwoRailMeshCorners
          ? around?.corners ?? Math.max(0, segmentLengths.length - 1)
          : 0;

        // 5/4 rails: (segmentLength/15) * 3
        const rails5_4 = segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 15) * 3), 0)
          : (lf > 0 ? Math.ceil((lf / 15) * 3) : 0);

        // Verticals: +1/3 board per post (toggle) + 1 per corner (toggle)
        const verticalBoards = materialsDetails.fiveQuarterTwoRailMeshVerticals && postsFence > 0
          ? Math.ceil(postsFence * (1 / 3))
          : 0;

        // Cedar S4S: 2x 2x4x8 per panel
        const cedarS4SRails2x4x8 = panels * 2;

        // Wire mesh: total lf / 50 rolls, round up
        const meshRolls = lf > 0 ? Math.ceil(lf / 50) : 0;

        // Screws: 6 per 5/4 board
        const screwCount = rails5_4 > 0 ? Math.ceil(rails5_4 * 6) : 0;
        const useStainlessScrews = isCedarLike(materialsDetails.railMaterial);
        const deckScrewBoxes = !useStainlessScrews && screwCount > 0 ? Math.ceil(screwCount / 350) : 0;

        // Staples: 10 per post
        const staples = postsFence > 0 ? Math.ceil(postsFence * 10) : 0;
        const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

        const concrete80Bags = postsFence * 2;
        const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

        const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
        const extraPostName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: extraPostSizeSafe, postType: materialsDetails.postType });

        const fiveQuarterRailName =
          materialsDetails.railMaterial === "Cedar tone"
            ? "5/4x6x12 CedarTone Rails"
            : isCedarLike(materialsDetails.railMaterial)
              ? "5/4x6x12 Cedar S4S Rails"
              : "5/4x6x12 Pressure Treated Boards";

        const fiveQuarterVerticalName = fiveQuarterRailName;

        const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
        const picketName = woodPicketName(materialsDetails.picketMaterial);

        const rows: Array<{ name: string; qty: number; unit: string }> = [
          { name: postName, qty: postsFence, unit: "ea" },
          ...(extraPostsQty > 0 ? [{ name: extraPostName, qty: extraPostsQty, unit: "ea" }] : []),
          ...(rails5_4 > 0 ? [{ name: fiveQuarterRailName, qty: rails5_4, unit: "ea" }] : []),
          ...(verticalBoards + cornerCount > 0 ? [{ name: fiveQuarterVerticalName, qty: verticalBoards + cornerCount, unit: "ea" }] : []),
          ...(cedarS4SRails2x4x8 > 0 ? [{ name: rail8Name, qty: cedarS4SRails2x4x8, unit: "ea" }] : []),
          ...(meshRolls > 0 ? [{ name: "Wire mesh roll", qty: meshRolls, unit: "ea" }] : []),
          ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
          ...(useStainlessScrews && screwCount > 0 ? [{ name: "Stainless screws", qty: screwCount, unit: "ea" }] : []),
          ...(deckScrewBoxes > 0 ? [{ name: "3\" Deck Screws", qty: deckScrewBoxes, unit: "box" }] : []),
          ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
          ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: postsFence, unit: "ea" }] : []),
          ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
          ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
          ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
          ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
          { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
          { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
          { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
        ];

        const combinedRows = rows.reduce((acc, r) => {
          const key = `${canonicalMaterialsMergeKey(r.name)}__${r.unit}`;
          const prev = acc.get(key);
          if (prev) {
            prev.qty = (Number(prev.qty) || 0) + (Number(r.qty) || 0);
          } else {
            acc.set(key, { ...r });
          }
          return acc;
        }, new Map<string, { name: string; qty: number; unit: string }>());

        return Array.from(combinedRows.values())
          .filter((r) => (Number(r.qty) || 0) > 0)
          .map((r) => {
            const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
            const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
            return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
          });
      }

      // 5.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 5.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 5.5) + 1) : 0);
      const postsFence = Math.max(0, postsBase + gatePostsAdd);

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 5.5), 0)
        : (lf > 0 ? Math.ceil(lf / 5.5) : 0);

      const cornerDefault = around?.corners ?? Math.max(0, segmentLengths.length - 1);
      const cornerOverride = Number(materialsDetails.wireMeshCornerBoardsOverride);
      const cornerCount = Number.isFinite(cornerOverride) && cornerOverride >= 0 ? Math.floor(cornerOverride) : cornerDefault;

      // Boards: (segmentLength/12) * 4 + 1/3 board per post + 1 per corner
      const boardsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 12) * 4), 0)
        : (lf > 0 ? Math.ceil((lf / 12) * 4) : 0);

      const verticalDefault = postsFence > 0 ? Math.ceil(postsFence * (1 / 3)) : 0;
      const verticalOverride = Number(materialsDetails.wireMeshVerticalBoardsOverride);
      const verticalBoards = Number.isFinite(verticalOverride) && verticalOverride >= 0 ? Math.floor(verticalOverride) : verticalDefault;
      const boards = boardsBase + verticalBoards + cornerCount;

      // Wire mesh: total lf / 50 rolls, round up
      const meshRolls = lf > 0 ? Math.ceil(lf / 50) : 0;

      // Nails: one box per job (priced in wood_unit_prices.csv)
      const nailsBoxes = boards > 0 ? 1 : 0;
      const nailsName = "2\" Nails 2000ct Hot-Dipped Galvanized Ring Shank Nails";

      // Staples: 10 per post
      const staples = postsFence > 0 ? Math.ceil(postsFence * 10) : 0;
      const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

      const concrete80Bags = postsFence * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const extraPostName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: extraPostSizeSafe, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, (materialsDetails.topCapMaterial || materialsDetails.railMaterial) as any);

      const boardsName = woodBoard1x6x12Name(materialsDetails.railMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: postsFence, unit: "ea" },
        ...(extraPostsQty > 0 ? [{ name: extraPostName, qty: extraPostsQty, unit: "ea" }] : []),
        { name: boardsName, qty: boards, unit: "ea" },
        ...(meshRolls > 0 ? [{ name: "Wire mesh roll", qty: meshRolls, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
        ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: postsFence, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_shadowbox_top_cap") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const picketSpacingIn = 8;
      const picketSpacingEffectiveIn = picketEffectiveSpacingIn(picketSpacingIn);
      const segmentLengths = segments
        .filter((s) => !s.removed)
        .map((s) => Number(s.length) || 0)
        .filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      const heightFt = Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6)));
      const rails2x4x8 = panels * (heightFt <= 4 ? 2 : 3);

      // 16' 2x4 rule
      const rails2x4x16 = segmentLengths.length ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15), 0) : 0;

      // Pickets: (lf inches / 8) * 2
      const pickets = lf > 0 ? Math.ceil(((lf * 12) / picketSpacingEffectiveIn) * 2) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const nailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
      const nailsName = woodNailsItemName(materialsDetails.picketMaterial);
      const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;
      const screwBoxes = (rails2x4x8 + rails2x4x16) > 0 ? Math.ceil(((rails2x4x8 + rails2x4x16) * 6) / 350) : 0;

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, (materialsDetails.topCapMaterial || materialsDetails.railMaterial) as any);
      const picketName = woodPicketName(materialsDetails.picketMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails2x4x8 > 0 ? [{ name: rail8Name, qty: rails2x4x8, unit: "ea" }] : []),
        ...(rails2x4x16 > 0 ? [{ name: rail16Name, qty: rails2x4x16, unit: "ea" }] : []),
        ...(pickets > 0 ? [{ name: picketName, qty: pickets, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_hog_wire") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      // 2x4x8 rails per panel (post caps adds 1). Two 2x2x8s take the place of one, so it doesn't have to be ripped, except in rough sawn.
      const frameBoards = panels * (materialsDetails.postCaps ? 6 : 5);
      const swapped = cattleFrame2x2s(materialsDetails.railMaterial) ? panels : 0;
      const rails2x4x8 = frameBoards - swapped;
      const spindles2x2x8 = swapped * 2;
      // The Price Sheet calls the pressure treated one just 2x2x8.
      const spindleName = woodBoard2x2x8Name(materialsDetails.railMaterial);

      // Top cap rule: 2x4x16 adders
      const rails2x4x16 = materialsDetails.topCaps
        ? (segmentLengths.length ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15), 0) : 0)
        : 0;

      // Cattle panel: 0.5 of a 16' panel per fence panel => ceil(panels/2)
      const cattlePanels = panels > 0 ? Math.ceil(panels / 2) : 0;

      // Screws: 8 per board (boards = all rail boards), sold by 350/box
      const screwsPerBox = 350;
      const screwBoxes = (frameBoards + rails2x4x16) > 0
        ? Math.ceil(((frameBoards + rails2x4x16) * 8) / screwsPerBox)
        : 0;
      const screwName = "Cattle panel screws (350ct box)";

      // Staples: 25 per panel
      const staples = panels > 0 ? Math.ceil(panels * 25) : 0;
      const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, (materialsDetails.topCapMaterial || materialsDetails.railMaterial) as any);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails2x4x8 > 0 ? [{ name: rail8Name, qty: rails2x4x8, unit: "ea" }] : []),
        ...(spindles2x2x8 > 0 ? [{ name: materialsDetails.railMaterial === "Pressure treated" ? "2x2x8 Pressure Treated" : spindleName, priceKey: spindleName, qty: spindles2x2x8, unit: "ea" } as any] : []),
        ...(rails2x4x16 > 0 ? [{ name: rail16Name, qty: rails2x4x16, unit: "ea" }] : []),
        ...(cattlePanels > 0 ? [{ name: "16' Cattle Panel", qty: cattlePanels, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(screwBoxes > 0 ? [{ name: screwName, qty: screwBoxes, unit: "box" }] : []),
        ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_scalloped") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const picketSpacingIn = (materialsDetails.picketSpacingIn === 8 ? 8 : materialsDetails.picketSpacingIn === 7 ? 7 : 5.5) as 5.5 | 7 | 8;
      const picketSpacingEffectiveIn = picketEffectiveSpacingIn(picketSpacingIn);
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      const use16FtRails = Boolean((materialsDetails as any).scallopedUse16FtRails);
      const heightFt = Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 5)));
      const railsPerSection16 = heightFt >= 6 ? 3 : 2;
      const railsPerSection8 = heightFt >= 6 ? 3 : 2;

      const rails2x4x8 = use16FtRails ? 0 : panels * railsPerSection8;
      const rails2x4x16 = use16FtRails
        ? (segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15) * railsPerSection16, 0)
          : (lf > 0 ? Math.ceil(lf / 15) * railsPerSection16 : 0))
        : 0;

      // Pickets: base +10 pickets, plus +5 pickets per every 100ft
      const pickets = totalLf > 0
        ? (Math.ceil((totalLf * 12) / picketSpacingEffectiveIn) + 10 + Math.floor((totalLf + 1e-6) / 100) * 5)
        : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const nailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
      const nailsName = woodNailsItemName(materialsDetails.picketMaterial);
      const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;

      // Screws: 6 per rail, 350 per box
      const screwBoxes = (rails2x4x8 + rails2x4x16) > 0 ? Math.ceil(((rails2x4x8 + rails2x4x16) * 6) / 350) : 0;

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, materialsDetails.railMaterial);
      const picketName = woodPicketName(materialsDetails.picketMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails2x4x8 > 0 ? [{ name: rail8Name, qty: rails2x4x8, unit: "ea" }] : []),
        ...(rails2x4x16 > 0 ? [{ name: rail16Name, qty: rails2x4x16, unit: "ea" }] : []),
        { name: picketName, qty: pickets, unit: "ea" },
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_shadowbox") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      const railsPerPanel = shadowboxRails(materialsDetails.vinylPanelHeightFt, materialsDetails.postCaps);
      const rails2x4x8 = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 7.5) * railsPerPanel), 0)
        : (lf > 0 ? Math.ceil((lf / 7.5) * railsPerPanel) : 0);
      const rails2x4x16 = isFlatCapped(materialsDetails.vinylPanelHeightFt, materialsDetails.postCaps) ? 0 : segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15), 0)
        : (lf > 0 ? Math.ceil(lf / 15) : 0);

      // 1x4 boards: ceil((segment inches / 7.5 inches) * 2)
      const shadowboxBoards = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(((len * 12) / 7) * 2), 0)
        : (lf > 0 ? Math.ceil(((lf * 12) / 7) * 2) : 0);

      const nailsMaterial = isCedarLike(materialsDetails.shadowboxBoardMaterial) ? ("Cedar" as const) : ("Pressure treated" as const);
      const nailsPerBox = woodNailsBoxQty(nailsMaterial);
      const nailsName = woodNailsItemName(nailsMaterial);
      const nailsBoxes = shadowboxBoards > 0 ? Math.ceil((shadowboxBoards * 6) / nailsPerBox) : 0;

      const screwsPerBox = 350;
      const screwBoxes = (rails2x4x8 + rails2x4x16) > 0
        ? Math.ceil(((rails2x4x8 + rails2x4x16) * 5) / screwsPerBox)
        : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const boardName = isCedarLike(materialsDetails.shadowboxBoardMaterial)
        ? "1x4 Cedar Boards"
        : materialsDetails.shadowboxBoardMaterial === "Cedar tone"
          ? "1x4 CedarTone Boards"
          : "1x4 Pressure Treated Boards";

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, materialsDetails.railMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails2x4x8 > 0 ? [{ name: rail8Name, qty: rails2x4x8, unit: "ea" }] : []),
        ...(rails2x4x16 > 0 ? [{ name: rail16Name, qty: rails2x4x16, unit: "ea" }] : []),
        ...(shadowboxBoards > 0 ? [{ name: boardName, qty: shadowboxBoards, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_shadowbox_pickets") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const picketSpacingIn = 8;
      const picketSpacingEffectiveIn = picketEffectiveSpacingIn(picketSpacingIn);
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      const use16FtRails = Boolean((materialsDetails as any).shadowboxUse16FtRails);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      // Rails: 3 per section, or 2 at 4' without post caps. Choose either 8' rails or 16' rails.
      const railsPerPanel = shadowboxRails(materialsDetails.vinylPanelHeightFt, materialsDetails.postCaps);
      const rails2x4x8 = use16FtRails ? 0 : panels * railsPerPanel;
      const rails2x4x16 = use16FtRails
        ? (segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15) * railsPerPanel, 0)
          : (lf > 0 ? Math.ceil(lf / 15) * railsPerPanel : 0))
        : 0;

      // Pickets: use the prior shadowbox math, but output as pickets (not 1x4 boards)
      const pickets = lf > 0 ? Math.ceil(((lf * 12) / picketSpacingEffectiveIn) * 2) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const nailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
      const nailsName = woodNailsItemName(materialsDetails.picketMaterial);
      const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;
      const screwBoxes = (rails2x4x8 + rails2x4x16) > 0 ? Math.ceil(((rails2x4x8 + rails2x4x16) * 6) / 350) : 0;

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const rail8Name = woodRail2x4Name(8, materialsDetails.railMaterial);
      const rail16Name = woodRail2x4Name(16, materialsDetails.railMaterial);
      const picketName = woodPicketName(materialsDetails.picketMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails2x4x8 > 0 ? [{ name: rail8Name, qty: rails2x4x8, unit: "ea" }] : []),
        ...(rails2x4x16 > 0 ? [{ name: rail16Name, qty: rails2x4x16, unit: "ea" }] : []),
        ...(pickets > 0 ? [{ name: picketName, qty: pickets, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_basket_weave") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (lf > 0 ? Math.ceil(lf / 7.5) : 0);

      // Per-panel material rules
      const twoByTwo8 = panels * 3;
      const oneBySix8 = panels * (weaveBoards(materialsDetails.vinylPanelHeightFt) + 1);

      // Fasteners (screws): 6 per board, 350 per box
      const screwPieces = twoByTwo8 + oneBySix8;
      const screwBoxes = screwPieces > 0 ? Math.ceil((screwPieces * 6) / 350) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });

      const twoByTwoName = woodBoard2x2x8Name(materialsDetails.twoByTwoMaterial);
      const oneBySixName = woodBoard1x6x8Name(materialsDetails.railMaterial);

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(twoByTwo8 > 0 ? [{ name: twoByTwoName, qty: twoByTwo8, unit: "ea" }] : []),
        ...(oneBySix8 > 0 ? [{ name: oneBySixName, qty: oneBySix8, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_four_rail_poplar") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 7.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 7.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const panels = segmentLengths.length
      const cornerCount = around?.corners ?? Math.max(0, segmentLengths.length - 1);

      // Rails: ceil((segment/15)*railCount)
      const railCount = materialsDetails.fourRailPoplarThreeRail ? 3 : 4;
      const railsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 15) * railCount), 0)
        : (lf > 0 ? Math.ceil((lf / 15) * railCount) : 0);

      // +5 for every 200'
      const railsWaste = lf > 0 ? Math.ceil(lf / 200) * 5 : 0;
      const rails = railsBase + railsWaste;

      // Verticles = 0.25 per post + 0.5 per corner
      const verticalAdders = posts > 0
        ? Math.ceil((posts * 0.25) + (cornerCount * 0.5))
        : 0;

      // Optional wire mesh
      const meshRolls = materialsDetails.fourRailPoplarWireMesh && lf > 0 ? Math.ceil(lf / 50) : 0;
      const staples = materialsDetails.fourRailPoplarWireMesh && posts > 0 ? Math.ceil(posts * 10) : 0;
      const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails > 0 ? [{ name: "1x6x16 Poplar Rails", qty: rails, unit: "ea" }] : []),
        ...(verticalAdders > 0 ? [{ name: "1x6x16 Poplar Verticals", qty: verticalAdders, unit: "ea" }] : []),
        ...(materialsDetails.fourRailPoplarNails && rails > 0 ? [{ name: "3\" Nails 2000ct Hot-Dipped Galvanized Ring Shank Nails", qty: 1, unit: "box" }] : []),
        ...(meshRolls > 0 ? [{ name: "Wire mesh roll", qty: meshRolls, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
        ...(materialsDetails.fourRailPoplarPostCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_4_rail_wire_mesh") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 5.5' centers.
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 5.5), 0) + 1
        : (lf > 0 ? Math.max(2, Math.ceil(lf / 5.5) + 1) : 0);
      const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));

      const cornerCount = around?.corners ?? Math.max(0, segmentLengths.length - 1);

      // Rails: ceil((segment/11) * railCount)
      const railCount = materialsDetails.fourRailWireMeshThreeRail ? 3 : 4;
      const railsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 11) * railCount), 0)
        : (lf > 0 ? Math.ceil((lf / 11) * railCount) : 0);

      // +5 for every 200'
      const railsWaste = lf > 0 ? Math.ceil(lf / 200) * 5 : 0;
      const rails = railsBase + railsWaste;

      // Verticles = 1/3 per post + 1 per corner
      const verticalAdders = posts > 0
        ? Math.ceil((posts * (1 / 3)) + (cornerCount * 1))
        : 0;

      const railBoardName = woodBoard1x6x12Name(materialsDetails.railMaterial);

      // Optional wire mesh
      const meshRolls = materialsDetails.fourRailWireMeshWireMesh && lf > 0 ? Math.ceil(lf / 50) : 0;
      const staples = materialsDetails.fourRailWireMeshWireMesh && posts > 0 ? Math.ceil(posts * 10) : 0;
      const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: posts, unit: "ea" },
        ...(rails > 0 ? [{ name: railBoardName, qty: rails, unit: "ea" }] : []),
        ...(verticalAdders > 0 ? [{ name: railBoardName, qty: verticalAdders, unit: "ea" }] : []),
        ...(meshRolls > 0 ? [{ name: "Wire mesh roll", qty: meshRolls, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
        ...(materialsDetails.fourRailWireMeshPostCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedStyleKind === "wood_split_rail") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      // 10' centers.
      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 10), 0)
        : (lf > 0 ? Math.ceil(lf / 10) : 0);
      const postsBase = panels > 0 ? panels + 1 : 0;
      const walkGates = Number(walkGateCount) || 0;
      const doubleGates = Number(doubleGateCount) || 0;
      const gatePostsDerived = (walkGates + doubleGates) * 2;
      const posts = Math.max(0, postsBase + gatePostsDerived + (around?.breaks ?? 0) + (Number(extraPosts) || 0));
      const postKinds = around
        ? { corner: splitRailPostsSummary.corner, end: splitRailPostsSummary.end, gateDerived: gatePostsDerived, line: Math.max(0, posts - splitRailPostsSummary.corner - splitRailPostsSummary.end - gatePostsDerived) }
        : splitRailPostsSummary;

      // Rails: ceil((segmentLength/10) * railCount)
      const railCount = materialsDetails.splitRailRails === 2 ? 2 : 3;
      const rails = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 10) * railCount), 0)
        : (lf > 0 ? Math.ceil((lf / 10) * railCount) : 0);

      // Optional wire mesh (same as wood wire mesh: rolls + staples).
      const meshRolls = materialsDetails.splitRailWireMesh && lf > 0 ? Math.ceil(lf / 50) : 0;
      const staples = materialsDetails.splitRailWireMesh && posts > 0 ? Math.ceil(posts * 10) : 0;
      const staplesBoxes = staples > 0 ? Math.ceil(staples / 1000) : 0;

      const concrete80Bags = posts * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const gateFramingS4S = walkGates * 5 + doubleGates * 10;
      const cedarPickets = walkGates * 10 + doubleGates * 20;

      const splitRailName = materialsDetails.splitRailMaterial === "Cedar tone" ? "Split rail (CedarTone)" : "Split rail";

      const splitRailLinePostName = materialsDetails.splitRailMaterial === "Cedar tone"
        ? `CedarTone split rail line post (${railCount} rail)`
        : `Pressure treated split rail line post (${railCount} rail)`;
      const splitRailCornerPostName = materialsDetails.splitRailMaterial === "Cedar tone"
        ? `CedarTone split rail corner post (${railCount} rail)`
        : `Pressure treated split rail corner post (${railCount} rail)`;
      const splitRailEndPostName = materialsDetails.splitRailMaterial === "Cedar tone"
        ? `CedarTone split rail end post (${railCount} rail)`
        : `Pressure treated split rail end post (${railCount} rail)`;
      const splitRailGatePostName = materialsDetails.splitRailMaterial === "Cedar tone"
        ? `CedarTone split rail gate post (${railCount} rail)`
        : `Pressure treated split rail gate post (${railCount} rail)`;

      const splitRailPostsPriceKey = materialsDetails.splitRailMaterial === "Cedar tone"
        ? null
        : (railCount === 2 ? "Pressure treated split rail posts (2 rail)" : null);

      const splitRailRailsPriceKey = materialsDetails.splitRailMaterial === "Cedar tone"
        ? "CedarTone split rail rails"
        : "Pressure treated split rail rails";

      const rows: Array<{ name: string; qty: number; unit: string; priceKey?: string }> = [
        ...(postKinds.line > 0 ? [{ name: splitRailLinePostName, qty: postKinds.line, unit: "ea", priceKey: splitRailPostsPriceKey ?? splitRailLinePostName }] : []),
        ...(postKinds.corner > 0 ? [{ name: splitRailCornerPostName, qty: postKinds.corner, unit: "ea", priceKey: splitRailPostsPriceKey ?? splitRailCornerPostName }] : []),
        ...(postKinds.end > 0 ? [{ name: splitRailEndPostName, qty: postKinds.end, unit: "ea", priceKey: splitRailPostsPriceKey ?? splitRailEndPostName }] : []),
        ...(postKinds.gateDerived > 0 ? [{ name: splitRailGatePostName, qty: postKinds.gateDerived, unit: "ea", priceKey: splitRailPostsPriceKey ?? splitRailGatePostName }] : []),
        { name: splitRailName, qty: rails, unit: "ea", priceKey: splitRailRailsPriceKey },
        ...(meshRolls > 0 ? [{ name: "Wire mesh roll", qty: meshRolls, unit: "ea" }] : []),
        ...(staplesBoxes > 0 ? [{ name: "Staples", qty: staplesBoxes, unit: "box" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(gateFramingS4S > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingS4S, unit: "ea" } as any] : []),
        ...(cedarPickets > 0 ? [{ name: "Cedar pickets", qty: cedarPickets, unit: "ea" }] : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (
      selectedStyleKind === "wood_standard" ||
      selectedStyleKind === "wood_picture_framed" ||
      selectedStyleKind === "wood_am" ||
      selectedStyleKind === "wood_niko" ||
      selectedStyleKind === "wood_casto" ||
      selectedStyleKind === "wood_picture_framed_4ft" ||
      selectedStyleKind === "wood_picture_framed_lattice" ||
      selectedStyleKind === "wood_board_on_board_fence" ||
      selectedStyleKind === "wood_horizontal" ||
      selectedStyleKind === "wood_board_on_board"
    ) {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);

      const normalizedWoodStyle = String(selectedStyle?.name || "")
        .trim()
        .toLowerCase();
      const isBoardOnBoard =
        selectedStyleKind === "wood_board_on_board" ||
        normalizedWoodStyle === "board on board" ||
        normalizedWoodStyle.includes("board-on-board");

      const isNikoStyleName = normalizedWoodStyle === "niko" || normalizedWoodStyle.includes("niko");
      const isCastoStyleName = normalizedWoodStyle === "casto" || normalizedWoodStyle.includes("casto");

      const useHorizontalCedarTakeoff =
        (selectedStyleKind === "wood_standard" && materialsDetails.takeoffPreset === "horizontal_cedar") ||
        selectedStyleKind === "wood_horizontal";

      if (useHorizontalCedarTakeoff) {
        const lf = Number(totalLf) || 0;
        const extraPostsQty = Math.max(0, Math.floor(Number(extraPosts) || 0));
        const extraPostSizeSafe = ([8, 10, 12, 14] as const).includes(extraPostSize as any) ? (extraPostSize as 8 | 10 | 12 | 14) : 10;
        const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
        const extraPostName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: extraPostSizeSafe, postType: materialsDetails.postType });
        const boardProfile = materialsDetails.horizontalCedarBoardProfile === "1x6" ? "1x6" : "5/4";
        const woodType = (materialsDetails.woodType || "Pressure treated") as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone";
        const boardName =
          boardProfile === "1x6"
            ? (woodType === "Pressure treated"
              ? "1x6x12 Pressure Treated Boards"
              : woodType === "Cedar tone"
                ? "1x6x12 CedarTone Boards"
                : "1x6x12 Cedar Boards")
            : (woodType === "Pressure treated"
              ? "5/4x6x12 Pressure Treated Boards"
              : woodType === "Cedar tone"
                ? "5/4x6x12 CedarTone Rails"
                : "5/4x6x12 Cedar S4S Rails");

        const segmentLengths = segments
          .filter((s) => !s.removed)
          .map((s) => Number(s.length) || 0)
          .filter((n) => n > 0);

        // Posts: same as Standard Privacy, but 5.5' spacing.
        // Sum ceil(segment/5.5) + 1 (first post) for base line.
        const postsBase = segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 5.5), 0) + 1
          : (lf > 0 ? Math.max(2, Math.ceil(lf / 5.5) + 1) : 0);
        const postsFence = Math.max(0, postsBase + gatePostsAdd);

        const panels = segmentLengths.length
          ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 5.5), 0)
          : (lf > 0 ? Math.ceil(lf / 5.5) : 0);
        const cornerCount = Math.max(0, Math.floor(Number(materialsDetails.horizontalCedarCornerAdjust) || 0));

        const heightFt = Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6)));
        const boardsPerPanel = heightFt >= 6 ? 13 : heightFt === 5 ? 11 : 9;

        const baseBoards = panels > 0 ? (panels / 2) * boardsPerPanel : 0;
        const includeVerticals = Boolean(materialsDetails.horizontalCedarVerticals);
        const verticalBoards = includeVerticals && postsFence > 0 ? postsFence * 0.5 : 0;
        const spineBoards = panels > 0 ? panels * 0.25 : 0;
        const cornerBoards = cornerCount;
        const extraBoards = Math.max(0, Math.floor(Number(materialsDetails.horizontalCedarExtraBoards) || 0));
        const boardsBase = Math.ceil(baseBoards + verticalBoards + spineBoards + cornerBoards) + extraBoards;
        const topCapBoards = materialsDetails.topCaps && panels > 0 ? Math.ceil(panels / 2) : 0;
        const boards = boardsBase + topCapBoards;

        // Keep these proportional to the reference sheet (274 LF):
        const screwCount = lf > 0 ? Math.ceil(lf * (50 / 274)) : 0;
        const useStainlessScrews =
          materialsDetails.horizontalCedarBoardMaterial === "5/4 cedar" ||
          materialsDetails.horizontalCedarBoardMaterial === "1x6 cedar";
        const deckScrewBoxes = !useStainlessScrews && screwCount > 0 ? Math.ceil(screwCount / 350) : 0;
        const concrete80Bags = postsFence * 2;
        const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });
        const gateFramingS4S = walkGates * 5 + doubleGates * 10;

        const rows: Array<{ name: string; qty: number; unit: string }> = [
          { name: postName, qty: postsFence, unit: "ea" },
          ...(extraPostsQty > 0 ? [{ name: extraPostName, qty: extraPostsQty, unit: "ea" }] : []),
          { name: boardName, qty: boards, unit: "ea" },
          ...(useStainlessScrews && screwCount > 0 ? [{ name: "3\" screws 60 ct stainless steel", qty: screwCount, unit: "ea" }] : []),
          ...(deckScrewBoxes > 0 ? [{ name: "3\" Deck Screws", qty: deckScrewBoxes, unit: "box" }] : []),
          ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
          ...(gateFramingS4S > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingS4S, unit: "ea" } as any] : []),
          ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
          ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
          ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: postsFence, unit: "ea" }] : []),
          ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
          { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
          { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
          { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
        ];

        return rows
          .filter((r) => (Number(r.qty) || 0) > 0)
          .map((r) => {
            const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
            const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
            return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
          });
      }

      const segmentLengths = segments.map((s) => Number(s.length) || 0).filter((n) => n > 0);

      const isPictureFramedFamily =
        selectedStyleKind === "wood_picture_framed" ||
        selectedStyleKind === "wood_am" ||
        selectedStyleKind === "wood_niko" ||
        selectedStyleKind === "wood_casto" ||
        selectedStyleKind === "wood_picture_framed_4ft" ||
        selectedStyleKind === "wood_picture_framed_lattice" ||
        selectedStyleKind === "wood_board_on_board_fence";
      const isNiko = selectedStyleKind === "wood_niko";
      const isCasto = selectedStyleKind === "wood_casto";
      const isAm = selectedStyleKind === "wood_am";
      const isFourFootPictureFramedKind = selectedStyleKind === "wood_picture_framed_4ft";
      const isPictureFramedLattice = selectedStyleKind === "wood_picture_framed_lattice";

      const isPictureFramed = isPictureFramedFamily;
      const isFourFootPictureFramed = String(selectedStyle?.name || "").trim().toLowerCase() === "4' picture framed";

      const picketSpacingIn = (materialsDetails.picketSpacingIn === 8 ? 8 : materialsDetails.picketSpacingIn === 7 ? 7 : 5.5) as 5.5 | 7 | 8;
      const picketSpacingEffectiveIn = picketEffectiveSpacingIn(picketSpacingIn);

      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0)
        : (totalLf > 0 ? Math.ceil(totalLf / 7.5) : 0);

      const extraPostsQty = Math.max(0, Math.floor(Number(extraPosts) || 0));
      const extraPostSizeSafe = ([8, 10, 12, 14] as const).includes(extraPostSize as any) ? (extraPostSize as 8 | 10 | 12 | 14) : 10;

      // Posts = ceil(segment/7.5) for each segment + 1 for first segment
      const postsBase = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 7.5), 0) + 1
        : (totalLf > 0 ? Math.max(2, Math.ceil(totalLf / 7.5) + 1) : 0);
      const postsFence = Math.max(0, postsBase + gatePostsAdd);

      // Rails for picture-framed family styles (7.5' centers) are style-specific.
      // Assumption from you: styles will have either topCaps OR postCaps on.
      const heightMax = selectedStyleKind === "wood_standard" ? 8 : 6;
      const heightFt = Math.max(4, Math.min(heightMax, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6)));
      const pictureFramedRailsPerSection = (isFourFootPictureFramedKind
        ? (materialsDetails.postCaps ? 3 : 2) + (hasShortMiddle(materialsDetails) ? 1 : 0)
        : (isNiko
            ? (materialsDetails.postCaps ? 5 : 4)
            : (isAm
                ? (materialsDetails.postCaps ? 4 : 3)
                : (isPictureFramedLattice
                    ? (materialsDetails.postCaps ? 5 : 4)
                    : (materialsDetails.postCaps ? 4 : 3)))));

      const standardRailsPerSection16 =
        selectedStyleKind === "wood_standard"
          ? (heightFt >= 8 ? 4 : heightFt <= 4 ? 2 : 3)
          : 3;

      const rails = isPictureFramed
        ? (segmentLengths.length
            ? segmentLengths.reduce((sum, len) => sum + (Math.ceil(len / 7.5) * pictureFramedRailsPerSection), 0)
            : (totalLf > 0 ? panels * pictureFramedRailsPerSection : 0))
        : (segmentLengths.length
            ? segmentLengths.reduce((sum, len) => sum + Math.ceil((len / 15) * standardRailsPerSection16), 0)
            : (totalLf > 0 ? Math.ceil((totalLf / 15) * standardRailsPerSection16) : 0));

      const pictureFramed2x4x8 = isPictureFramed ? rails : 0;
      const pictureFramed2x4x16 =
        (isPictureFramed && Boolean(materialsDetails.topCaps))
          ? (segmentLengths.length
              ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / 15), 0)
              : (totalLf > 0 ? Math.ceil(totalLf / 15) : 0))
          : 0;

      // Pickets
      // Standard: ceil(totalLf * 12 / spacing) + 15 pickets per every 100ft
      // Board-on-board: sum( ceil((segment inches / 8) * 2) )
      const isBoardOnBoardFence = selectedStyleKind === "wood_board_on_board_fence";
      const boardOnBoardBasePickets = totalLf > 0 ? Math.ceil(((totalLf * 12) / 8) * 2) : 0;
      const extraPicketBundles = totalLf > 0 ? Math.floor((totalLf + 1e-6) / 100) : 0;
      const pickets = isBoardOnBoardFence
        ? (boardOnBoardBasePickets + 10 + extraPicketBundles * 5)
        : isBoardOnBoard
            ? boardOnBoardBasePickets
            : (totalLf > 0 ? Math.ceil((totalLf * 12) / picketSpacingEffectiveIn) + 10 + Math.floor((totalLf + 1e-6) / 100) * 5 : 0);

      const concrete80Bags = postsFence * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const nailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
      const nailsName = woodNailsItemName(materialsDetails.picketMaterial);
      const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;

      const picketName = selectedStyleKind === "wood_standard"
        ? woodPicketNameByHeight(materialsDetails.picketMaterial, heightFt)
        : woodPicketName(materialsDetails.picketMaterial);

      const trimMaterialFinal = isPictureFramed
        ? (materialsDetails.pictureFrameTrimMaterial || materialsDetails.trimMaterial)
        : materialsDetails.trimMaterial;
      const trimNameFinal = woodTrimName(trimMaterialFinal);
      const trimBoards = isPictureFramed ? Math.max(0, Math.floor(Number(materialsDetails.pictureFrameTrimPieces) || 0)) * panels : 0;

      const latticeName = "";
      const latticePanels = 0;

      const nailsNameFinal = nailsName;
      const nailsBoxesFinal = nailsBoxes;

      const railEndBracketsQty = Math.max(0, Math.floor(Number(materialsDetails.railEndBracketPacks) || 0)) * 3;

      // Screws: 6 per rail, 350 per box
      // For picture framed styles we use the actual picture-framed rail counts.
      const railsForScrews = isPictureFramed ? (pictureFramed2x4x8 + pictureFramed2x4x16) : rails;
      const screwBoxes = railsForScrews > 0 ? Math.ceil((railsForScrews * 6) / 350) : 0;

      const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
      const extraPostName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: extraPostSizeSafe, postType: materialsDetails.postType });

      const rows: Array<{ name: string; qty: number; unit: string }> = [
        { name: postName, qty: postsFence, unit: "ea" },
        ...(extraPostsQty > 0 ? [{ name: extraPostName, qty: extraPostsQty, unit: "ea" }] : []),
        ...(isPictureFramed
          ? [
            {
              name: woodRail2x4Name(8, materialsDetails.railMaterial),
              qty: pictureFramed2x4x8,
              unit: "ea"
            },
            ...(isNiko
              ? [{ name: woodBoard2x2x8Name(materialsDetails.twoByTwoMaterial), qty: panels * 8, unit: "ea" }]
              : []),
            ...(isCasto
              ? [{ name: woodBoard2x2x8Name(materialsDetails.twoByTwoMaterial), qty: panels * 7, unit: "ea" }]
              : []),
            ...(pictureFramed2x4x16 > 0
              ? [{ name: woodRail2x4Name(16, (materialsDetails.topCapMaterial || materialsDetails.railMaterial) as any), qty: pictureFramed2x4x16, unit: "ea" }]
              : []),
          ]
          : [{ name: woodRail2x4Name(16, materialsDetails.railMaterial), qty: rails, unit: "ea" }]),
        { name: picketName, qty: pickets, unit: "ea" },
        ...(trimBoards > 0 ? [{ name: trimNameFinal, qty: trimBoards, unit: "ea" }] : []),
        ...(latticePanels > 0 ? [{ name: latticeName, qty: latticePanels, unit: "ea" }] : []),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        ...(nailsBoxesFinal > 0 ? [{ name: nailsNameFinal, qty: nailsBoxesFinal, unit: "box" }] : []),
        ...(screwBoxes > 0 ? [{ name: "3\" Deck Screws", qty: screwBoxes, unit: "box" }] : []),
        ...(railEndBracketsQty > 0
          ? [{ name: "Rail end bracket packs", qty: railEndBracketsQty, unit: "ea" }]
          : []),
        ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: postsFence, unit: "ea" }] : []),
        ...(materialsDetails.arbor ? [{ name: "Arbor", qty: fixedOrZero(1), unit: "ea" }] : []),
        ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
        ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
        ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          return { section: "materials" as const, name: r.name, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
        });
    }

    if (selectedFenceType === "vinyl") {
      const lf = Number(totalLf) || 0;
      const panelW = Math.max(1, Number(materialsDetails.vinylPanelWidthFt) || 6);
      const panelH = Math.max(1, Number(materialsDetails.vinylPanelHeightFt) || 6);
      const color = String(materialsDetails.vinylColor || "White");

      // Each piece beside a driveway gate takes its own panels, and so does each side of a vinyl gate.
      const inGates = (around?.drives ?? []).filter((g) => g.gate.build === "vinyl").reduce((n, g) => n + (g.kind === "double" ? 2 : 1) * Math.ceil((g.leaf - 0.5) / 12 / panelW), 0);
      const groups = around ? around.groups.map((feet) => Math.ceil(feet / panelW - 1e-6)) : [];
      const panels = around ? groups.reduce((n, p) => n + p, 0) + inGates : lf > 0 ? Math.ceil(lf / panelW) : 0;
      // The two at a driveway gate are the sleeves over its steel posts.
      const sleeves = (around?.drives.length ?? 0) * 2;
      const postsBase = around ? groups.reduce((n, p) => n + p + 1, 0) - sleeves : panels > 0 ? panels + 1 : 0;
      const gatePosts = walkGatePostsAdd + doubleGates * 2 + sleeves;
      const posts = Math.max(0, postsBase + gatePosts + (Number(extraPosts) || 0));

      const corner = Math.max(0, Math.floor(Number(materialsDetails.vinylCornerPosts) || 0));
      const end = Math.max(0, Math.floor(Number(materialsDetails.vinylEndPosts) || 0));
      const blank = Math.max(0, Math.floor(Number(materialsDetails.vinylBlankPosts) || 0));
      const threeWay = Math.max(0, Math.floor(Number(materialsDetails.vinylThreeWayPosts) || 0));
      // Two for every gate, plus any added by hand.
      // A driveway gate hangs on steel posts instead.
      const isDriveway = (seg: any) => Boolean(driveAt(comboCards, resolveSegmentCardId(seg), String(seg.id), "driveGates"));
      const stiffeners = (walkGates + doubleGates - segments.filter((s) => !s.removed && gateKindOf(s) && isDriveway(s)).length) * 2 + Math.max(0, Math.floor(Number(materialsDetails.vinylPostStiffeners) || 0));
      const line = Math.max(0, posts - (corner + end + blank + threeWay + gatePosts));

      const style = vinylStyleKey(selectedStyle.name, materialsDetails.vinylTop);
      const mix = mixLines(selectedStyle.name, materialsDetails);
      const post = vinylPost(style, mix.colors.post, panelH, materialsDetails.vinylPostSize);
      // Each ranch rail panel comes with its own post and cap.
      const postsIncluded = isRanchRail(style) ? panels : 0;
      const concreteRow = concreteTakeoffRow({ concrete80Bags: posts * 2, concreteMix: materialsDetails.concreteMix });

      // Homestead's never had other names, and the old ones have other prices.
      const isTheirs = isHomestead(selectedStyle.name);
      const gateRows = segments
        .filter((s) => !s.removed && (isWalkGateSegment(s) || isDoubleGateSegment(s)) && !isDriveway(s))
        .map((s) => {
          const kind: VinylGateKind = isDoubleGateSegment(s) ? "double" : "walk";
          const { line, isOther } = fenceGate(selectedStyle.name, materialsDetails, { id: String(s.id), kind });
          return { line, qty: 1, was: line.isEstimate || isOther || isTheirs ? "" : `Vinyl ${kind} gate` };
        });

      // was: what the line was called before it had a catalog price, so prices
      // entered under that name still count.
      // Weatherables' ranch rail comes with its own.
      const capWanted = isRanchRail(style) && !isTheirs ? undefined : materialsDetails.vinylCap;
      const rows: Array<{ line: MixLine; qty: number; was: string; part?: "panel" | "post" }> = [
        { line: mix.panel, qty: panels, was: mix.panel.isEstimate || isTheirs ? "" : `Vinyl ${selectedStyle.name} panel ${panelH}' x ${panelW}' (${color})`, part: "panel" },
        ...(
          [
            ["line", Math.max(0, line - postsIncluded)],
            ["corner", corner],
            ["end", end],
            ["blank", blank],
            ["3-way", threeWay],
            ["gate", gatePosts]
          ] as const
        ).map(([kind, qty]) => ({ line: vinylPostLine(kind, post.size, post.length, mix.colors.post, style), qty, was: isTheirs ? "" : `Vinyl ${kind} post`, part: "post" as const })),
        { line: vinylCapLine(post.size, mix.colors.cap, style, capWanted), qty: capsToBuy(pickedCap(style, post.size, mix.colors.cap, capWanted)?.pack, posts - postsIncluded), was: "" },
        { line: vinylStiffenerLine(post.size, post.length, style), qty: stiffeners, was: isTheirs ? "" : "Vinyl post stiffener" },
        ...(isTheirs && materialsDetails.vinylGatesAssembled && canAssemble(style, panelH) ? [{ line: ASSEMBLY, qty: gateRows.length, was: "" }] : []),
        ...gateRows
      ];

      const priced = rows
        .filter((r) => r.qty > 0)
        .map(({ line: l, qty, was, part }) => {
          const mine =
            Number(sheetPricesRef.current[l.priceKey ?? l.name]) ||
            getUnitPriceFromMap({ materialUnitPrices, name: l.name, priceKey: l.priceKey }) ||
            (was ? getUnitPriceFromMap({ materialUnitPrices, name: was }) : 0);
          const unitPrice = mine || l.price;
          return {
            section: "materials" as const,
            name: l.name,
            priceKey: l.priceKey,
            qty,
            unit: "ea",
            unitPrice,
            lineTotal: Math.round(qty * unitPrice * 100) / 100,
            __vinyl: { was, part, base: unitPrice, fromCatalog: !mine && l.price > 0, isEstimate: Boolean(l.isEstimate) && Math.abs(unitPrice - l.price) < 0.005 }
          };
        });
      const concretePrice = concreteRow ? getUnitPriceFromMap({ materialUnitPrices, name: concreteRow.name }) : 0;
      return [
        ...priced,
        ...(concreteRow
          ? [{ section: "materials" as const, ...concreteRow, unitPrice: concretePrice, lineTotal: Math.round(concreteRow.qty * concretePrice * 100) / 100 }]
          : [])
      ] as QuoteItem[];
    }

    if (selectedFenceType === "aluminum") {
      const fixedOrZero = (qty: number) => (totalLf > 0 ? qty : 0);
      const lf = Number(totalLf) || 0;
      const style = String(selectedStyle?.name || "Aluminum");
      const hRaw = Math.max(1, Math.floor(Number(materialsDetails.aluminumPanelHeight) || 48));
      // By this fence's own style, whichever one is open.
      const allowedHeights = aluminumHeights(style);
      const h = allowedHeights.includes(hRaw) ? hRaw : Math.max(1, Math.floor(Number(allowedHeights[0]) || hRaw));

      const w = panelFeet(style, materialsDetails);
      const segmentLengths = segments
        .filter((s) => !s.removed)
        .map((s) => Number(s.length) || 0)
        .filter((n) => n > 0);
      const panels = segmentLengths.length
        ? segmentLengths.reduce((sum, len) => sum + Math.ceil(len / w), 0)
        : (lf > 0 ? Math.ceil(lf / w) : 0);

      const corner = aluminumPostsSummary.corner;
      const end = aluminumPostsSummary.end;
      const blank = aluminumPostsSummary.blank;
      const gate = aluminumPostsSummary.gate;
      const line = aluminumPostsSummary.line;

      // Concrete: 160lb per post (2x 80lb bags per post). Priced using 60lb bag line item.
      const concrete80Bags = Math.max(0, aluminumPostsSummary.total) * 2;
      const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

      const heightLabel = h === 54 ? "4.5'" : `${Math.round(h / 12)}'`;
      const panelTitle = `${style} aluminum panel 6ft (${heightLabel})`;
      const linePostName = `${style} line post (${heightLabel})`;
      const cornerPostName = `${style} corner post (${heightLabel})`;
      const endPostName = `${style} end post (${heightLabel})`;
      const gatePostName = `${style} gate post (${heightLabel})`;
      const blankPostName = `${style} blank post (${heightLabel})`;
      const blankGatePostName = `${style} blank gate post add-on (${heightLabel})`;

      const panelKey = aluminumPanelPriceKey(style, h);
      const linePostKey = aluminumPostPriceKey("LINE", style, h);
      const cornerPostKey = aluminumPostPriceKey("CORNER", style, h);
      const endPostKey = aluminumPostPriceKey("END", style, h);
      const gatePostKey = aluminumPostPriceKey("GATE", style, h);
      const blankPostKey = aluminumPostPriceKey("BLANK", style, h);
      const blankGatePostKey = aluminumBlankGatePostPriceKey(style, h);

      const walkGateItems: Array<{ name: string; qty: number; unit: string; priceKey?: string }> = (() => {
        if (!selectedStyle) return [] as Array<{ name: string; qty: number; unit: string }>;
        const walkCount = Math.max(0, segments.filter((s) => !s.removed).filter((s) => isWalkGateSegment(s)).length);
        if (walkCount <= 0) return [];

        if (style === "Mansfield") {
          const defaultOpt = h === 60 ? "walk_48_5" : "walk_48_4";
          const raw = materialsDetails.mansfieldWalkGateOptions || [];
          const opts = raw.length === walkCount ? raw : Array.from({ length: walkCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => (h === 60 ? v === "walk_48_5" : v === "walk_48_4")).length;
          const qty60 = opts.filter((v) => (h === 60 ? v === "walk_60_5" : v === "walk_60_4")).length;
          const name48 = `Mansfield walk gate 48\" x ${heightLabel}`;
          const name60 = `Mansfield walk gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Mansfield", kind: "WALK", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Mansfield", kind: "WALK", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Toledo") {
          const defaultOpt = h === 60 ? "walk_48_5" : "walk_48_4";
          const raw = materialsDetails.toledoWalkGateOptions || [];
          const opts = raw.length === walkCount ? raw : Array.from({ length: walkCount }, (_, i) => String(raw[i] || defaultOpt));
          // Priced on their own.
          const arched = gatesIn(segments).filter((g) => g.kind === "walk").map((g) => isArched(style, materialsDetails, g));
          const archedRows = [48, 60].flatMap((width) => {
            const qty = opts.filter((v, i) => arched[i] && (/_60_/.test(v) ? 60 : 48) === width).length;
            const part = archedPart("walk", width, h);
            return qty ? [{ name: part.name, qty, unit: "ea", priceKey: part.key }] : [];
          });
          const qty48 = opts.filter((v, i) => !arched[i] && (h === 60 ? v === "walk_48_5" : v === "walk_48_4")).length;
          const qty60 = opts.filter((v, i) => !arched[i] && (h === 60 ? v === "walk_60_5" : v === "walk_60_4")).length;
          const name48 = `Toledo walk gate 48\" x ${heightLabel}`;
          const name60 = `Toledo walk gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Toledo", kind: "WALK", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Toledo", kind: "WALK", widthIn: 60, hIn: h }) }] : []),
            ...archedRows
          ];
        }

        if (style === "Atlantic") {
          const defaultOpt = h === 60 ? "walk_48_5" : "walk_48_4";
          const raw = materialsDetails.atlanticWalkGateOptions || [];
          const opts = raw.length === walkCount ? raw : Array.from({ length: walkCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => v === "walk_48_4" || v === "walk_48_5" || v === "walk_48_45").length;
          const qty60 = opts.filter((v) => v === "walk_60_4" || v === "walk_60_5" || v === "walk_60_45").length;
          const name48 = `Atlantic walk gate 48\" x ${heightLabel}`;
          const name60 = `Atlantic walk gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Atlantic", kind: "WALK", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Atlantic", kind: "WALK", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Pacific") {
          const defaultOpt = "walk_48_45";
          const raw = materialsDetails.pacificWalkGateOptions || [];
          const opts = raw.length === walkCount ? raw : Array.from({ length: walkCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => v === "walk_48_45").length;
          const qty60 = opts.filter((v) => v === "walk_60_45").length;
          const name48 = `Pacific walk gate 48\" x ${heightLabel}`;
          const name60 = `Pacific walk gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Pacific", kind: "WALK", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Pacific", kind: "WALK", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Terrier") {
          const name48 = `Terrier walk gate 48\" x ${heightLabel}`;
          return walkCount > 0
            ? [{ name: name48, qty: walkCount, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Terrier", kind: "WALK", widthIn: 48, hIn: 48 }) }]
            : [];
        }

        return [];
      })();

      const doubleGateItems: Array<{ name: string; qty: number; unit: string; priceKey?: string }> = (() => {
        const doubleCount = Math.max(0, Number(effectiveDoubleGateCount) || 0);
        if (doubleCount <= 0) return [] as Array<{ name: string; qty: number; unit: string }>;

        if (style === "Mansfield") {
          const defaultOpt = h === 60 ? "double_48_5" : "double_48_4";
          const raw = materialsDetails.mansfieldDoubleGateOptions || [];
          const opts = raw.length === doubleCount ? raw : Array.from({ length: doubleCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => (h === 60 ? v === "double_48_5" : v === "double_48_4")).length;
          const qty60 = opts.filter((v) => (h === 60 ? v === "double_60_5" : v === "double_60_4")).length;
          const name48 = `Mansfield double gate 48\" x ${heightLabel}`;
          const name60 = `Mansfield double gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Mansfield", kind: "DOUBLE", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Mansfield", kind: "DOUBLE", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Atlantic") {
          const defaultOpt = "double_60_4";
          const raw = materialsDetails.atlanticDoubleGateOptions || [];
          const opts = raw.length === doubleCount ? raw : Array.from({ length: doubleCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => v === "double_48_4").length;
          const qty60 = opts.filter((v) => v === "double_60_4").length;
          const name48 = `Atlantic double gate 48\" x ${heightLabel}`;
          const name60 = `Atlantic double gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Atlantic", kind: "DOUBLE", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Atlantic", kind: "DOUBLE", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Toledo") {
          const defaultOpt = h === 60 ? "double_48_5" : "double_48_4";
          const raw = materialsDetails.toledoDoubleGateOptions || [];
          const opts = raw.length === doubleCount ? raw : Array.from({ length: doubleCount }, (_, i) => String(raw[i] || defaultOpt));
          // Priced on their own.
          const arched = gatesIn(segments).filter((g) => g.kind === "double").map((g) => isArched(style, materialsDetails, g));
          const archedRows = [48, 60].flatMap((width) => {
            const qty = opts.filter((v, i) => arched[i] && (/_60_/.test(v) ? 60 : 48) === width).length;
            const part = archedPart("double", width, h);
            return qty ? [{ name: part.name, qty, unit: "ea", priceKey: part.key }] : [];
          });
          const qty48 = opts.filter((v, i) => !arched[i] && (h === 60 ? v === "double_48_5" : v === "double_48_4")).length;
          const qty60 = opts.filter((v, i) => !arched[i] && (h === 60 ? v === "double_60_5" : v === "double_60_4")).length;
          const name48 = `Toledo double gate 48\" x ${heightLabel}`;
          const name60 = `Toledo double gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Toledo", kind: "DOUBLE", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Toledo", kind: "DOUBLE", widthIn: 60, hIn: h }) }] : []),
            ...archedRows
          ];
        }

        if (style === "Pacific") {
          const defaultOpt = "double_48_45";
          const raw = materialsDetails.pacificDoubleGateOptions || [];
          const opts = raw.length === doubleCount ? raw : Array.from({ length: doubleCount }, (_, i) => String(raw[i] || defaultOpt));
          const qty48 = opts.filter((v) => v === "double_48_45").length;
          const qty60 = opts.filter((v) => v === "double_60_45").length;
          const name48 = `Pacific double gate 48\" x ${heightLabel}`;
          const name60 = `Pacific double gate 60\" x ${heightLabel}`;
          return [
            ...(qty48 > 0 ? [{ name: name48, qty: qty48, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Pacific", kind: "DOUBLE", widthIn: 48, hIn: h }) }] : []),
            ...(qty60 > 0 ? [{ name: name60, qty: qty60, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Pacific", kind: "DOUBLE", widthIn: 60, hIn: h }) }] : [])
          ];
        }

        if (style === "Terrier") {
          const name48 = `Terrier double gate 48\" x ${heightLabel}`;
          return doubleCount > 0
            ? [{ name: name48, qty: doubleCount, unit: "ea", priceKey: aluminumGatePriceKey({ style: "Terrier", kind: "DOUBLE", widthIn: 48, hIn: 48 }) }]
            : [];
        }

        return [];
      })();

      const theirs = isAfdStyle(style) ? afdStyle(style)! : null;
      const rows: Array<{ name: string; qty: number; unit: string; priceKey?: string }> = [
        ...(theirs
          ? afdLines(theirs, materialsDetails, h, { panels, posts: { line, corner, end, blank, gate } }, gatesIn(segments))
          : [
            ...(panels > 0 ? [{ name: panelTitle, qty: panels, unit: "ea", priceKey: panelKey }] : []),
            ...(line > 0 ? [{ name: linePostName, qty: line, unit: "ea", priceKey: linePostKey }] : []),
            ...(corner > 0 ? [{ name: cornerPostName, qty: corner, unit: "ea", priceKey: cornerPostKey }] : []),
            ...(end > 0 ? [{ name: endPostName, qty: end, unit: "ea", priceKey: endPostKey }] : []),
            ...(blank > 0 ? [{ name: blankPostName, qty: blank, unit: "ea", priceKey: blankPostKey }] : []),
            ...(gate > 0 ? [{ name: gatePostName, qty: gate, unit: "ea", priceKey: gatePostKey }] : []),
            ...(selectedStyle?.name === "Mansfield" && materialsDetails.mansfieldBlankGatePost
              ? [{ name: blankGatePostName, qty: 1, unit: "ea", priceKey: blankGatePostKey }]
              : []),
            ...walkGateItems,
            ...doubleGateItems,
            ...latchLines(style, materialsDetails, gatesIn(segments)),
            ]),
        ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
        { name: "Disposal", qty: fixedOrZero(1), unit: "ea" },
        { name: "Delivery", qty: fixedOrZero(1), unit: "ea" },
        { name: "Equipment Fees", qty: fixedOrZero(1), unit: "ea" }
      ];

      return rows
        .filter((r) => (Number(r.qty) || 0) > 0)
        .map((r) => {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: r.priceKey });
          const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
          // Weatherables' lines are saved without a key, and prices typed on them go by that.
          return { section: "materials" as const, ...(isListedKey(r.priceKey) ? r : { name: r.name, qty: r.qty, unit: r.unit }), unitPrice, lineTotal };
        });
    }

    // Placeholder rule set for now (iterate with you): driven by total LF.
    // We’ll replace these rules with your exact Standard Privacy rules.
    const lf = totalLf;
    const panels = lf > 0 ? Math.ceil(lf / 7.5) : 0;
    const postSpacingFt = 8;
    const postsBase = lf > 0 ? Math.max(2, Math.ceil(lf / postSpacingFt) + 1) : 0;
    const posts = Math.max(0, postsBase + gatePostsAdd + (Number(extraPosts) || 0));
    const railsPerSection = 3;
    const rails = posts > 1 ? (posts - 1) * railsPerSection : 0;
    const picketsPerFt = 1.3;
    const pickets = lf > 0 ? Math.ceil(lf * picketsPerFt) : 0;
    const concrete80Bags = posts * 2;
    const concreteRow = concreteTakeoffRow({ concrete80Bags, concreteMix: materialsDetails.concreteMix });

    const nailsPerBox = woodNailsBoxQty(materialsDetails.picketMaterial);
    const nailsName = woodNailsItemName(materialsDetails.picketMaterial);
    const nailsBoxes = pickets > 0 ? Math.ceil((pickets * 6) / nailsPerBox) : 0;

    const isPictureFrameKind =
      selectedStyleKind === "wood_picture_framed" ||
      selectedStyleKind === "wood_am" ||
      selectedStyleKind === "wood_niko" ||
      selectedStyleKind === "wood_casto" ||
      selectedStyleKind === "wood_picture_framed_4ft" ||
      selectedStyleKind === "wood_picture_framed_lattice" ||
      selectedStyleKind === "wood_board_on_board_fence";
    const trimMaterialFinal = isPictureFrameKind
      ? (materialsDetails.pictureFrameTrimMaterial || materialsDetails.trimMaterial)
      : materialsDetails.trimMaterial;
    const trimName = woodTrimName(trimMaterialFinal);
    const trimBoards = selectedStyleKind === "wood_picture_framed" || selectedStyleKind === "wood_am" || selectedStyleKind === "wood_niko" || selectedStyleKind === "wood_casto" || selectedStyleKind === "wood_picture_framed_4ft" || selectedStyleKind === "wood_picture_framed_lattice" || selectedStyleKind === "wood_board_on_board_fence"
      ? Math.max(0, Math.floor(Number(materialsDetails.pictureFrameTrimPieces) || 0)) * panels
      : 0;

    const railEndBracketsQty = Math.max(0, Math.floor(Number(materialsDetails.railEndBracketPacks) || 0)) * 3;

    const postName = woodPostItemNameByDim({ postDim: materialsDetails.postDim, postSize: materialsDetails.postSize, postType: materialsDetails.postType });
    const railName = woodRail2x4Name(16, materialsDetails.railMaterial);
    const picketName = woodPicketName(materialsDetails.picketMaterial);

    const rows: Array<{ name: string; qty: number; unit: string }> = [
      { name: postName, qty: posts, unit: "ea" },
      { name: railName, qty: rails, unit: "ea" },
      { name: picketName, qty: pickets, unit: "ea" },
      ...(concreteRow ? [{ name: concreteRow.name, qty: concreteRow.qty, unit: concreteRow.unit }] : []),
      ...(trimBoards > 0 ? [{ name: trimName, qty: trimBoards, unit: "ea" }] : []),
      ...(nailsBoxes > 0 ? [{ name: nailsName, qty: nailsBoxes, unit: "box" }] : []),
      ...(railEndBracketsQty > 0
        ? [{ name: "Rail end bracket", qty: railEndBracketsQty, unit: "ea" }]
        : []),
      ...(materialsDetails.postCaps ? [{ name: "Post caps", qty: posts, unit: "ea" }] : []),
      ...(materialsDetails.arbor ? [{ name: "Arbor", qty: 1, unit: "ea" }] : []),
      ...(gateHingeKitsAdd > 0 ? [{ name: "Gate Hinge Kit", qty: gateHingeKitsAdd, unit: "ea" }] : []),
      ...(doubleGateKitsAdd > 0 ? [{ name: "Double gate kit", qty: doubleGateKitsAdd, unit: "ea" }] : []),
      ...(gateFramingAdd > 0 ? [{ name: woodGateFramingName(materialsDetails.railMaterial), priceKey: "Cedar S4S Gate Framing", qty: gateFramingAdd, unit: "ea" } as any] : [])
    ];

    return rows.map((r) => {
      const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: r.name, priceKey: (r as any).priceKey });
      const lineTotal = Math.round((r.qty * unitPrice) * 100) / 100;
      return { section: "materials" as const, name: r.name, priceKey: (r as any).priceKey, qty: r.qty, unit: r.unit, unitPrice, lineTotal };
    });
  }

  // What one fence card takes.
  // A card's stretches, in groups that connect end to end.
  function chainRuns(cardId: string) {
    const runs: ChainSegment[][] = [[]];
    for (const seg of segments) {
      const length = Number(seg.length) || 0;
      if (seg.removed || length <= 0 || resolveSegmentCardId(seg) !== cardId) runs.push([]);
      else runs.at(-1)!.push({ id: String(seg.id), length, gate: isDoubleGateSegment(seg) ? "double" : isWalkGateSegment(seg) ? "walk" : null });
    }
    return runs.filter((r) => r.length);
  }

  // Figured for the whole fence at once: rolls and bags shouldn't be rounded up for every stretch.
  function chainRows(card: (typeof comboCards)[number]): QuoteItem[] {
    const name = String(card.selectedStyle?.name || "");
    const runs = chainRuns(card.id);
    if (!chainStyle(name) || !runs.length) return [];
    const take = chainTakeoff(name, card.materialsDetails.chainLink, runs, Number(card.extraPosts) || 0);
    const concrete = concreteTakeoffRow({ concrete80Bags: take.concrete80, concreteMix: card.materialsDetails.concreteMix });
    const tag = { __cardId: card.id, __shared: Boolean((card as any).shared) };
    return [
      ...take.lines.map((l) => {
        const listed = chainPrice(l.priceKey ?? l.name);
        const mine = Number(sheetPricesRef.current[l.priceKey ?? l.name]) || getUnitPriceFromMap({ materialUnitPrices, name: l.name, priceKey: l.priceKey });
        const unitPrice = mine || listed.price;
        return {
          section: "materials" as const, ...l, unitPrice, lineTotal: Math.round(l.qty * unitPrice * 100) / 100, ...tag,
          __vinyl: { was: "", base: unitPrice, fromCatalog: !mine && listed.price > 0, isEstimate: listed.isEstimate && Math.abs(unitPrice - listed.price) < 0.005 }
        };
      }),
      ...(concrete ? [concrete].map((c) => {
        const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: c.name });
        return { section: "materials" as const, ...c, unitPrice, lineTotal: Math.round(c.qty * unitPrice * 100) / 100, ...tag };
      }) : [])
    ] as QuoteItem[];
  }

  function rowsForCard(card: ComboCard) {
    const rows: QuoteItem[] = [];
    if (!card.selectedStyle) return rows;

    if (card.fenceType === "chainlink") return chainRows(card);

    let usedExtraPosts = false;

    // Split into contiguous runs based on original segment order.
    let currentRun: typeof segments = [];
    const flush = () => {
      if (!currentRun.length) return;
      const figure = (list: typeof segments, around?: Around<(typeof segments)[number]>) => generateMaterialsForContext({
        selectedStyle: card.selectedStyle,
        selectedFenceType: card.fenceType,
        vinylStyleTab: card.vinylStyleTab,
        materialsDetails: card.materialsDetails,
        extraPosts: usedExtraPosts ? 0 : (Number(card.extraPosts) || 0),
        segments: list,
        fenceBuilder,
        around
      });
      const around = takesDriveGates(card.fenceType) ? fenceAround(currentRun, driveOn) : null;
      let generated: QuoteItem[];
      if (!around) generated = figure(currentRun);
      else if (card.fenceType === "vinyl") generated = figure(around.pieces, around);
      else {
        generated = around.pieces.length ? figure(around.pieces, around) : [];
        // Pickets and the like go across the gate too, when it's built like the fence.
        if (around.drives.every((g) => g.gate.build === usualBuild("wood", card.selectedStyle!.name))) {
          const isTrimAsked = around.drives.some((g) => g.gate.trim !== undefined);
          for (const r of figure(around.covered, around).filter((x) => coversGate(x.name) && !(isTrimAsked && /\btrim\b/i.test(x.name)))) {
            const same = generated.findIndex((x) => x.name === r.name && x.unit === r.unit);
            if (same < 0) generated.push(r);
            else generated[same] = r;
          }
        }
        // What he puts on the gate's own frame.
        const md = card.materialsDetails;
        const isPictureFramed = isPictureFramedKind(woodStyleKind(card.selectedStyle!.name));
        const isTrimAsked = around.drives.some((g) => g.gate.trim !== undefined);
        const add = (name: string, qty: number) => {
          if (qty <= 0) return;
          const i = generated.findIndex((x) => x.name === name);
          const unitPrice = i < 0 ? getUnitPriceFromMap({ materialUnitPrices, name }) : generated[i].unitPrice;
          const total = qty + (i < 0 ? 0 : generated[i].qty);
          const row: QuoteItem = { ...generated[i], section: "materials", name, qty: total, unit: "ea", unitPrice, lineTotal: Math.round(total * unitPrice * 100) / 100 };
          if (i < 0) generated.push(row);
          else generated[i] = row;
        };
        for (const { gate, kind, leaf } of around.drives) {
          if (gate.build !== "wood") continue;
          const sides = kind === "double" ? 2 : 1;
          add(woodRail2x4Name(leaf <= 96 ? 8 : 16, md.railMaterial), (gate.woodRails ?? 0) * sides);
          if (!isPictureFramed) continue;
          // Both sides' caps come out of one 16 when they fit.
          if (gate.topCap) add(woodRail2x4Name(16, md.topCapMaterial || md.railMaterial), Math.ceil((leaf * sides) / 192));
          if (isTrimAsked && gate.trim !== false) add(woodTrimName(md.pictureFrameTrimMaterial || md.trimMaterial), Math.max(0, Math.floor(Number(md.pictureFrameTrimPieces) || 0)) * sides * Math.ceil(leaf / 90));
        }
        // Two 80s for each of the gate's own posts, like any other. Vinyl's are counted with its sleeves.
        const at = generated.findIndex((x) => /^(concrete|fast set) \d/i.test(x.name));
        const poured = Number(generated[at]?.name.match(/≈ (\d+) 80lb/)?.[1]) || 0;
        const concrete = concreteTakeoffRow({ concrete80Bags: poured + around.drives.length * 4, concreteMix: card.materialsDetails.concreteMix })!;
        const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: concrete.name });
        const row: QuoteItem = { ...generated[at], section: "materials", ...concrete, unitPrice, lineTotal: Math.round(concrete.qty * unitPrice * 100) / 100 };
        if (at < 0) generated.push(row);
        else generated[at] = row;
      }
      rows.push(
        ...generated.map((r) => ({
          ...r,
          __cardId: card.id,
          __shared: Boolean((card as any).shared)
        }))
      );
      usedExtraPosts = true;
      currentRun = [];
    };

    for (const s of segments) {
      if (s.removed) {
        flush();
        continue;
      }
      const len = Number(s.length) || 0;
      if (len <= 0) {
        flush();
        continue;
      }
      const resolved = resolveSegmentCardId(s);
      if (resolved === card.id) {
        currentRun.push(s);
      } else {
        flush();
      }
    }
    flush();
    // By the whole fence, however many stretches it's in.
    const theirs = card.fenceType === "aluminum" && isAfdStyle(card.selectedStyle.name) ? afdStyle(card.selectedStyle.name)! : null;
    if (theirs) {
      const count = (is: RegExp) => rows.reduce((n, r) => n + (is.test(r.name) ? Number(r.qty) || 0 : 0), 0);
      for (const l of afdAddOnLines(theirs, card.materialsDetails, count(/ aluminum panel \d/), count(/ (line|corner|end|blank|gate) post \(/))) {
        const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name: l.name, priceKey: l.priceKey });
        rows.push({ section: "materials", ...l, unitPrice, lineTotal: Math.round(l.qty * unitPrice * 100) / 100, __cardId: card.id, __shared: Boolean((card as any).shared) } as QuoteItem);
      }
    }
    return rows;
  }

  const generatedMaterials = useMemo(() => {
    try {
      if (takeoffErrorRef.current) {
        takeoffErrorRef.current = null;
        setTimeout(() => setTakeoffError(null), 0);
      }
      const baseId = baseComboCardId;
      if (!baseId) return [] as QuoteItem[];

      const allRows: QuoteItem[] = [];

      for (const card of comboCards) {
        allRows.push(...rowsForCard(card));
      }
      // All of them together, since posts for two gates can come out of one stick.
      const drives = driveRuns(segments, comboCards);
      for (const l of [...driveLines(drives), ...chainGateLines(chainGateRuns(segments, comboCards))]) {
        const mine = l.price === undefined ? getUnitPriceFromMap({ materialUnitPrices, name: l.priceName ?? l.name }) : l.price;
        const unitPrice = mine || (l.name === DRIVE_STICK ? DRIVE_STICK_PRICE : l.name === DRIVE_COAT || l.name === DRIVE_COAT_SINGLE ? DRIVE_COAT_PRICE : OPENER_PRICES[l.priceName ?? l.name] ?? 0);
        const from = resolveSegmentCardId(segments.find((s) => s.id === (l.id ?? l.from ?? drives[0].id))!);
        allRows.push({
          section: "materials", name: l.name, qty: l.qty, unit: "ea", unitPrice, lineTotal: Math.round(l.qty * unitPrice * 100) / 100,
          ...(l.id ? { priceKey: drivePriceKey(l.priceId ?? l.id), __drive: l.id } : l.priceName ? { priceKey: l.priceName } : {}), __cardId: from, __shared: Boolean((comboCards.find((c) => c.id === from) as any)?.shared),
          __vinyl: { was: "", base: unitPrice, fromCatalog: !mine && unitPrice > 0, isEstimate: l.name === DRIVE_COAT_SINGLE && Math.abs(unitPrice - DRIVE_COAT_PRICE) < 0.005 }
        } as any);
      }

      const merged = allRows.reduce((acc, r) => {
        let key = `${canonicalMaterialsMergeKey(r.name)}__${r.unit}${isListedKey(r.priceKey) || (r as any).__drive ? `__${r.priceKey}` : ""}`;
        // The height isn't in that, so another height of the same style gets a line of its own.
        const match = matchOf(r.name);
        if (match && acc.has(key) && acc.get(key)!.name !== r.name) {
          key += `__${match.ours.key}`;
          if (!r.priceKey) r = { ...r, priceKey: match.ours.key };
        }
        const prev = acc.get(key);
        if (prev) {
          const prevIds = Array.isArray((prev as any).__cardIds) ? ((prev as any).__cardIds as string[]) : [];
          const nextId = typeof (r as any).__cardId === "string" ? String((r as any).__cardId) : "";
          const nextIds = nextId ? (prevIds.includes(nextId) ? prevIds : [...prevIds, nextId]) : prevIds;
          (prev as any).__cardIds = nextIds;
          (prev as any).__shared = Boolean((prev as any).__shared) || Boolean((r as any).__shared);

          prev.qty = (Number(prev.qty) || 0) + (Number(r.qty) || 0);
          const prevPrice = Number(prev.unitPrice) || 0;
          const nextPrice = Number(r.unitPrice) || 0;
          if (prevPrice <= 0 && nextPrice > 0) {
            prev.unitPrice = nextPrice;
            prev.name = r.name;
          } else if (nextPrice > prevPrice) {
            // If we canonical-merge two equivalent names, keep the higher non-zero price.
            // Also switch display name so price edits map to the priced name.
            prev.unitPrice = nextPrice;
            prev.name = r.name;
          }
          prev.lineTotal = Math.round((Number(prev.qty) || 0) * (Number(prev.unitPrice) || 0) * 100) / 100;
        } else {
          const nextId = typeof (r as any).__cardId === "string" ? String((r as any).__cardId) : "";
          acc.set(key, {
            ...(r as any),
            __cardIds: nextId ? [nextId] : [],
            __shared: Boolean((r as any).__shared)
          });
        }
        return acc;
      }, new Map<string, QuoteItem>());

      const applyTakeoffOverrides = (rows: QuoteItem[]) => {
        const indexed = (Array.isArray(rows) ? rows : []).map((r) => ({ r, idx: 0 }));
        return indexed.map(({ r }) => {
          const lk = takeoffLineKeyForItem(r as any);
          const unitPriceOverride = Number((takeoffUnitPriceOverrides as any)[lk]);
          const qtyOverride = Number((takeoffQtyOverrides as any)[lk]);
          const hasUnitPriceOverride = Number.isFinite(unitPriceOverride);
          const hasQtyOverride = Number.isFinite(qtyOverride);
          if (!hasUnitPriceOverride && !hasQtyOverride) return r;
          const unitPrice = hasUnitPriceOverride ? unitPriceOverride : (Number((r as any).unitPrice) || 0);
          const qty = hasQtyOverride ? qtyOverride : (Number((r as any).qty) || 0);
          const lineTotal = Math.round(qty * unitPrice * 100) / 100;
          return { ...(r as any), qty, unitPrice, lineTotal } as QuoteItem;
        });
      };

      // Gate accessories (hinges/kits/framing) are wood-only and should reflect estimate-level wood gate count,
      // not multiply per card/run.
      const baseIdResolved = baseComboCardId || null;
      const woodGateSegments = segments
        .filter((s) => !s.removed)
        .filter((s) => {
          const cid = (s as any).cardId ?? null;
          const resolved = cid === null ? baseIdResolved : cid;
          const card = comboCards.find((c) => c.id === resolved);
          // A driveway gate comes welded, with no kit or framing.
          return card?.fenceType === "wood" && !drives.some((g) => g.id === String(s.id));
        });

      const resolvedWoodGateCardIds = Array.from(
        new Set(
          woodGateSegments
            .map((s: any) => {
              const cid = (s as any).cardId ?? null;
              return (cid === null ? baseIdResolved : cid) as string | null;
            })
            .filter((id): id is string => typeof id === "string" && Boolean(id))
        )
      );

      // Choose the card context that owns the wood gates. This prevents switching railMaterial when the
      // user is actively editing a different (e.g. aluminum) card.
      const woodGateAccessoryCardId =
        resolvedWoodGateCardIds[0] || comboCards.find((c) => c.fenceType === "wood")?.id || baseIdResolved || null;
      const woodGateAccessoryCard = woodGateAccessoryCardId ? comboCards.find((c) => c.id === woodGateAccessoryCardId) : null;
      const woodGateRailMaterial = woodGateAccessoryCard?.materialsDetails?.railMaterial ?? materialsDetails.railMaterial;

      const totalWalkGates = Math.max(
        0,
        woodGateSegments.filter((s: any) => (s as any).gateType === "walk" || ((s as any).gateType == null && Boolean((s as any).gate))).length
      );
      const totalDoubleGates = Math.max(0, woodGateSegments.filter((s: any) => (s as any).gateType === "double").length);

      const ensureQty = (name: string, unit: QuoteItem["unit"], qty: number, meta?: { cardId?: string | null; cardIds?: string[]; shared?: boolean }) => {
        const k = `${canonicalMaterialsMergeKey(name)}__${unit}`;
        if (qty <= 0) {
          merged.delete(k);
          return;
        }
        const prev = merged.get(k);
        if (prev) {
          prev.qty = qty;
          prev.name = name;
          prev.unit = unit;
          if (meta && Object.prototype.hasOwnProperty.call(meta, "cardIds")) {
            const raw = Array.isArray(meta.cardIds) ? meta.cardIds : [];
            const nextIds = raw.map((x) => String(x || "").trim()).filter((x) => Boolean(x));
            (prev as any).__cardIds = Array.from(new Set(nextIds));
          } else if (meta && Object.prototype.hasOwnProperty.call(meta, "cardId")) {
            const nextId = typeof meta.cardId === "string" ? meta.cardId : "";
            (prev as any).__cardIds = nextId ? [nextId] : [];
          }
          if (meta && Object.prototype.hasOwnProperty.call(meta, "shared")) {
            (prev as any).__shared = Boolean(meta.shared);
          }
          prev.lineTotal = Math.round((Number(qty) || 0) * (Number(prev.unitPrice) || 0) * 100) / 100;
        } else {
          const unitPrice = getUnitPriceFromMap({ materialUnitPrices, name });
          const nextIds = Array.isArray(meta?.cardIds)
            ? Array.from(new Set(meta.cardIds.map((x) => String(x || "").trim()).filter((x) => Boolean(x))))
            : (typeof meta?.cardId === "string" ? [meta.cardId] : []);
          merged.set(k, {
            section: "materials",
            name,
            qty,
            unit,
            unitPrice,
            lineTotal: Math.round(qty * unitPrice * 100) / 100,
            __cardIds: nextIds,
            __shared: Boolean(meta?.shared)
          } as any);
        }
      };

      const woodGateMeta = { cardId: woodGateAccessoryCardId, shared: false };
      ensureQty("Gate Hinge Kit", "ea", totalWalkGates * 1, woodGateMeta);
      ensureQty("Double gate kit", "ea", totalDoubleGates * 1, woodGateMeta);
      const selectedGateFramingName = woodGateFramingName(woodGateRailMaterial);
      const otherGateFramingName = selectedGateFramingName === "Rough Sawn Cedar Gate Framing"
        ? "Cedar S4S Gate Framing"
        : "Rough Sawn Cedar Gate Framing";

      const gateFramingMeta = resolvedWoodGateCardIds.length > 1
        ? { cardIds: resolvedWoodGateCardIds, shared: false }
        : woodGateMeta;
      ensureQty(selectedGateFramingName, "ea", totalWalkGates * 5 + totalDoubleGates * 10, gateFramingMeta as any);
      // Prevent duplicates when railMaterial changes (or when takeoff has already added the other name).
      ensureQty(otherGateFramingName, "ea", 0, gateFramingMeta as any);

      ensureQty("Disposal", "ea", 1);
      ensureQty("Delivery", "ea", 1);
      // Once, however many of the fences come from there.
      ensureQty(SHIPPING, "ea", [...merged.values()].some((r) => isAfdKey(r.priceKey)) ? 1 : 0);
      ensureQty(HOMESTEAD_SHIPPING, "ea", comboCards.some((c) => c.fenceType === "vinyl" && isHomestead(c.selectedStyle?.name) && segments.some((s) => !s.removed && Number(s.length) > 0 && resolveSegmentCardId(s) === c.id)) ? 1 : 0);
      ensureQty("Equipment Fees", "ea", 1);

      const out = applyTakeoffOverrides(Array.from(merged.values()));
      const feeOrder: Record<string, number> = { Disposal: 0, Delivery: 1, [SHIPPING]: 2, [HOMESTEAD_SHIPPING]: 2, "Equipment Fees": 3 };
      const indexed = out.map((r, idx) => ({ r, idx }));
      indexed.sort((a, b) => {
        const aName = String((a.r as any).name || "");
        const bName = String((b.r as any).name || "");
        const aCardIds = Array.isArray((a.r as any).__cardIds) ? ((a.r as any).__cardIds as string[]) : [];
        const bCardIds = Array.isArray((b.r as any).__cardIds) ? ((b.r as any).__cardIds as string[]) : [];
        const aIsSharedMaterial = aCardIds.length > 1;
        const bIsSharedMaterial = bCardIds.length > 1;
        const isGateFraming = (n: string) => /\bgate\s+framing\b/i.test(String(n || ""));
        const isConcrete = (n: string) => /\bconcrete\b/i.test(String(n || ""));
        const aIsSharedGateFraming = aIsSharedMaterial && isGateFraming(aName);
        const bIsSharedGateFraming = bIsSharedMaterial && isGateFraming(bName);
        if (aIsSharedGateFraming && isConcrete(bName)) return -1;
        if (bIsSharedGateFraming && isConcrete(aName)) return 1;

        const ai = feeOrder[a.r.name];
        const bi = feeOrder[b.r.name];
        const aIsFee = Number.isFinite(ai);
        const bIsFee = Number.isFinite(bi);

        const group = (isSharedMaterial: boolean, isFee: boolean) => (isFee ? 2 : isSharedMaterial ? 1 : 0);
        const ag = group(aIsSharedMaterial, aIsFee);
        const bg = group(bIsSharedMaterial, bIsFee);
        if (ag !== bg) return ag - bg;

        if (aIsFee && bIsFee) return ai - bi;
        return a.idx - b.idx;
      });
      return indexed.map((x) => x.r);
    } catch (e) {
      try {
        console.error(e);
      } catch {
      }
      const errAny = e as any;
      const name = typeof errAny?.name === "string" ? errAny.name : (e instanceof Error ? e.name : "");
      const msg = e instanceof Error ? e.message : String(e);
      const details = String(msg || "").trim() || String(name || "").trim() || "Unknown error";
      if (takeoffErrorRef.current !== details) {
        takeoffErrorRef.current = details;
        setTimeout(() => setTakeoffError(`Takeoff error: ${details}`), 0);
      }
      return [] as QuoteItem[];
    }
  }, [baseComboCardId, comboCards, fenceBuilder, materialUnitPrices, segments, takeoffQtyOverrides, takeoffUnitPriceOverrides]);

  const wrongHeights = !savedAluminum || comboCards.length < 2 ? [] : comboCards.flatMap((c) => {
    const style = c.fenceType === "aluminum" ? c.selectedStyle?.name ?? "" : "";
    const h = Number(c.materialsDetails.aluminumPanelHeight);
    if (!aluminumHeights(style).includes(h) || !generatedMaterials.some((m) => m.name === panelName(style, h))) return [];
    const isSaved = savedAluminum.names.some((n) => matchOf(n)?.ours.style === style) && !savedAluminum.names.includes(panelName(style, h));
    return isSaved ? [`${h === 54 ? "4.5" : h / 12}' ${style}`] : [];
  });

  // This fence's aluminum at each distributor, taxed, with shipping. Amounts and prices typed
  // on the lines count. Null when only one of them has the style.
  const aluminumCosts = (() => {
    const card = comboCards.find((c) => c.id === activeComboCardId);
    if (!card?.selectedStyle || card.fenceType !== "aluminum" || !afdStyle(card.selectedStyle.name)?.ours) return null;
    const typed = (from: Record<string, number>, m: any) => {
      const n = Number(from[takeoffLineKeyForItem(m)] ?? NaN);
      return Number.isFinite(n) ? n : null;
    };
    const { name } = card.selectedStyle;
    const gates = gatesIn(segments.filter((s) => resolveSegmentCardId(s as any) === card.id));
    const at = (d: AluminumDistributor) => {
      const as = switchAluminum(name, card.materialsDetails, gates, d)!;
      const lines = new Map<string, QuoteItem>();
      for (const r of rowsForCard({ ...card, selectedStyle: { ...card.selectedStyle!, name: as.name }, materialsDetails: as.details })) {
        if (!isListedKey(r.priceKey) && !matchOf(r.name)) continue;
        // By the line of ours, to match them up.
        const key = (r as any).__match ?? r.name;
        lines.set(key, { ...r, qty: r.qty + (lines.get(key)?.qty ?? 0) });
      }
      return { lines, lost: as.lost };
    };
    const now = at(isAfdStyle(name) ? "afd" : "weatherables").lines;
    if (!now.size) return null;
    const others = comboCards.filter((c) => c.id !== card.id);
    // Already on the job when another fence comes from there.
    const isShipped = generatedMaterials.some((m) => isAfdKey(m.priceKey) && others.some((c) => ((m as any).__cardIds as string[]).includes(c.id)));
    const costAt = (d: AluminumDistributor) => {
      let missing = 0;
      let isEstimate = false;
      let cost = 0;
      const { lines, lost } = at(d);
      for (const [key, r] of lines) {
        const price = typed(takeoffUnitPriceOverrides, r) ?? r.unitPrice;
        // A typed amount is for the whole line, which can cover more than one fence.
        const qty = (others.length ? null : typed(takeoffQtyOverrides, now.get(key))) ?? r.qty;
        if (qty > 0 && !(price > 0)) missing++;
        if (qty > 0 && isEstimated(r.priceKey, price)) isEstimate = true;
        cost += qty * price * 1.08;
      }
      const shipping = d === "afd" && !isShipped ? typed(takeoffUnitPriceOverrides, { name: SHIPPING, unit: "ea" }) ?? getUnitPriceFromMap({ materialUnitPrices, name: SHIPPING }) : 0;
      return { cost: Math.round((cost + shipping) * 100) / 100, shipping, missing, isEstimate, lost };
    };
    return { weatherables: costAt("weatherables"), afd: costAt("afd") };
  })();
  // The same for vinyl, as each of them would sell it. Null without a length, or anything like it at the other one.
  const vinylCosts = ((): Record<VinylDistributor, VinylCost> | null => {
    const card = comboCards.find((c) => c.id === activeComboCardId);
    if (!card?.selectedStyle || card.fenceType !== "vinyl") return null;
    const at = (d: VinylDistributor): VinylCost | null => {
      const as = switchVinyl(card.selectedStyle!.name, card.materialsDetails, d);
      if (!as) return null;
      const lines = rowsForCard({ ...card, selectedStyle: { ...card.selectedStyle!, name: as.name }, materialsDetails: as.details }).filter((r) => (r as any).__vinyl);
      if (!lines.length) return null;
      return { name: as.name, lost: as.lost, missing: lines.filter((r) => !(r.unitPrice > 0)).length, isEstimate: lines.some((r) => (r as any).__vinyl.isEstimate), cost: Math.round(lines.reduce((n, r) => n + r.qty * r.unitPrice, 0) * 108) / 100 };
    };
    const [weatherables, homestead] = [at("weatherables"), at("homestead")];
    return weatherables && homestead ? { weatherables, homestead } : null;
  })();
  // The same line at the other distributor.
  const otherAluminum = (m: QuoteItem) => {
    const match = matchOf((m as any).__match ?? m.name);
    if (!match) return "";
    const isTheirs = isAfdKey(m.priceKey);
    const price = Number(materialUnitPrices[isTheirs ? match.ours.key : match.theirs.key]) || 0;
    return `${DISTRIBUTORS[isTheirs ? "weatherables" : "afd"]}: ${price ? `${money(price)} each` : "no price yet"}`;
  };

  // A driveway gate's price typed on the materials list goes with the gate, so both places show the same one.
  useEffect(() => {
    const typed = segments.flatMap((seg) => [String(seg.id), hingePriceId(String(seg.id)), wiringPriceId(String(seg.id))].flatMap((id) => {
      const key = Object.keys(takeoffUnitPriceOverrides).find((k) => k.startsWith(`${drivePriceKey(id)}__`));
      return key ? [{ key, id, cardId: resolveSegmentCardId(seg), price: Number(takeoffUnitPriceOverrides[key]) || 0 }] : [];
    }));
    if (!typed.length) return;
    const put = (d: MaterialsDetails, cardId: string | null): MaterialsDetails => ({ ...d, driveGatePrices: { ...d.driveGatePrices, ...Object.fromEntries(typed.filter((t) => t.cardId === cardId).map((t) => [t.id, t.price])) } });
    if (typed.some((t) => t.cardId === activeComboCardId)) setMaterialsDetails((p) => put(p, activeComboCardId));
    if (typed.some((t) => t.cardId !== activeComboCardId)) setComboCards((prev) => prev.map((c) => (c.id === activeComboCardId || !typed.some((t) => t.cardId === c.id) ? c : { ...c, materialsDetails: put(c.materialsDetails, c.id) })));
    setTakeoffUnitPriceOverrides((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !typed.some((t) => t.key === k))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeoffUnitPriceOverrides]);

  const vinylRows = useMemo(
    () => generatedMaterials.filter((m) => (m as any).__vinyl && ((m as any).__cardIds as string[]).includes(String(activeComboCardId))),
    [activeComboCardId, generatedMaterials]
  );
  // The same price the takeoff would use.
  const vinylPriceOf = (l: VinylLine) =>
    Number(sheetPricesRef.current[l.priceKey ?? l.name]) || getUnitPriceFromMap({ materialUnitPrices, name: l.name, priceKey: l.priceKey }) || l.price;
  const vinylPartCount = (part: string) => vinylRows.reduce((sum, m) => sum + ((m as any).__vinyl.part === part ? Number(m.qty) || 0 : 0), 0);
  const vinylUnpriced = vinylRows.filter((m) => !(Number(m.unitPrice) > 0));

  // Prices and quantities typed in before vinyl lines had their current names.
  useEffect(() => {
    const byOldKey = new Map<string, string[]>();
    for (const m of generatedMaterials) {
      const was = (m as any).__vinyl?.was;
      if (!was) continue;
      const old = takeoffLineKeyForItem({ name: was, unit: "ea" });
      byOldKey.set(old, [...(byOldKey.get(old) ?? []), takeoffLineKeyForItem(m)]);
    }
    const move = (prev: Record<string, number>, sharedOk: boolean) => {
      const olds = [...byOldKey].filter(([old]) => old in prev);
      if (!olds.length) return prev;
      const next = { ...prev };
      for (const [old, keys] of olds) {
        if (sharedOk || keys.length === 1) keys.forEach((k) => (next[k] ??= prev[old]));
        delete next[old];
      }
      return next;
    };
    if (!byOldKey.size) return;
    setTakeoffUnitPriceOverrides((prev) => move(prev, true));
    setTakeoffQtyOverrides((prev) => move(prev, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generatedMaterials]);

  // Saved with the estimate so a newer catalog doesn't change its total. Only
  // the vinyl prices it uses: the whole catalog is thousands of them.
  function pricesForSave() {
    const out = { ...materialUnitPrices };
    for (const m of generatedMaterials) {
      const v = (m as any).__vinyl;
      if (v?.fromCatalog) out[(m as any).priceKey || m.name] = v.base;
    }
    return out;
  }

  // A line whose price was changed here from the Price Sheet's, even while it's being typed.
  function changedPrice(m: QuoteItem) {
    const k = takeoffLineKeyForItem(m);
    const typed = takeoffUnitPriceOverrideDrafts[k];
    const price = typed === undefined ? Number((takeoffUnitPriceOverrides as any)[k]) : typed.trim() === "" ? NaN : Number(typed);
    const name = String((m as any).name || "").trim();
    const priceKey = typeof (m as any).priceKey === "string" ? String((m as any).priceKey).trim() : "";
    // The Price Sheet has Weatherables' aluminum by name.
    const sheetKey = priceKey && (isListedKey(priceKey) || !matchOf(name)) ? priceKey : sheetName(name);
    const was = (m as any).__vinyl?.base ?? getUnitPriceFromMap({ materialUnitPrices, name, priceKey: priceKey || undefined });
    return { sheetKey, price, isChanged: !(m as any).__drive && Boolean(sheetKey) && Number.isFinite(price) && price >= 0 && Math.abs(price - was) >= 0.005 };
  }

  const [priceSheetSyncSaving, setPriceSheetSyncSaving] = useState("");
  const priceChecks = usePriceChecks();
  // Wood prices no one has looked at in a month. A sold job's are settled.
  const isOldPrice = (m: any) => !["sold", "complete"].includes(loadedStatus) && !m?.__vinyl && !m?.priceKey && Number(m?.qty) > 0 && priceChecks.isOld(sheetName(String(m?.name || "")));
  const keepPrice = async (name: string, shown: number) => {
    const now = getUnitPriceFromMap({ materialUnitPrices: todaysPrices, name });
    // An older quote can have an older price. What's checked is the one new quotes get.
    if (Math.abs(now - shown) >= 0.005 && !window.confirm(`This estimate uses ${money(shown)}, but your Price Sheet has ${money(now)}. Is ${money(now)} still the right price?`)) return;
    await priceChecks.check([name]);
  };
  // Puts every price back to what it was when this was opened. Lengths, amounts and
  // anything added stay.
  const byHandKey = (m: any) => String(m?.id || m?.name);
  const same = (a: Record<string, number>, b: Record<string, number>) => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);
  const isRepriced = Boolean(loadedStatus && quoted) && (!same(takeoffUnitPriceOverrides, quoted!.typed) || isUpdated || takeoffManualItems.some((m) => byHandKey(m) in quoted!.byHand && quoted!.byHand[byHandKey(m)] !== Number(m.unitPrice)));
  const putBackPrices = () => {
    if (!quoted) return;
    draftPricesRef.current = { ...quoted.prices };
    setTakeoffUnitPriceOverrides(quoted.typed);
    setTakeoffUnitPriceOverrideDrafts({});
    setTakeoffManualItems((prev) => prev.map((m: any) => {
      const was = quoted.byHand[byHandKey(m)];
      return was === undefined ? m : { ...m, unitPrice: was, lineTotal: Math.round((Number(m.qty) || 0) * was * 100) / 100 };
    }));
    setIsUpdated(false);
    rebuildMaterialUnitPrices();
  };
  // A saved quote keeps its prices. This is the Price Sheet's now, when it's different.
  const newPriceOf = (m: any): number | null => {
    if (!loadedStatus || !woodUnitPriceItems.length || takeoffUnitPriceOverrideDrafts[takeoffLineKeyForItem(m)] !== undefined) return null;
    const now = getUnitPriceFromMap({ materialUnitPrices: todaysPrices, name: String(m?.name || ""), priceKey: m?.priceKey || undefined });
    const quoted = Number(m?.unitPrice) || 0;
    return now > 0 && quoted > 0 && Number(m?.qty) > 0 && Math.abs(now - quoted) >= 0.005 ? now : null;
  };
  const applyNewPrices = (lines: any[]) => {
    setIsUpdated(true);
    const names = new Set(lines.flatMap((m) => (isListedKey(m.priceKey) ? sheetKeysOf(m.priceKey) : [...estimateKeysOf(String(m.name || "")), String(m.priceKey || "")])).filter(Boolean).flatMap((n) => [n, sheetName(n), normalizeUnitPriceKey(n), normalizeUnitPriceKey(sheetName(n))]));
    draftPricesRef.current = Object.fromEntries(Object.entries(draftPricesRef.current).filter(([k]) => !names.has(k) && !names.has(sheetName(k)) && !names.has(normalizeUnitPriceKey(k))));
    const keys = new Set(lines.map((m) => takeoffLineKeyForItem(m)));
    setTakeoffUnitPriceOverrides((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.has(k))));
    const byHand = new Map(lines.filter((m) => takeoffManualItems.includes(m)).map((m) => [m, newPriceOf(m)]));
    if (byHand.size) setTakeoffManualItems((prev) => prev.map((row) => {
      const now = byHand.get(row);
      return now ? { ...row, unitPrice: now, lineTotal: Math.round((Number(row.qty) || 0) * now * 100) / 100 } : row;
    }));
    rebuildMaterialUnitPrices();
  };
  const newPrice = (m: any) => {
    const now = newPriceOf(m);
    return now === null ? null : <NewPrice name={String(m.name)} was={Number(m.unitPrice)} now={now} onUse={() => applyNewPrices([m])} />;
  };
  const oldPrice = (m: any, c?: ReturnType<typeof changedPrice>) =>
    isOldPrice(m) ? <OldPrice name={sheetName(String(m.name))} at={priceChecks.checkedAt(String(m.name))} canKeep={!c?.isChanged} onKeep={() => keepPrice(sheetName(String(m.name)), Number(m.unitPrice) || 0)} /> : null;
  const [priceSheetSyncNote, setPriceSheetSyncNote] = useState<{ sheetKey: string; text: string } | null>(null);

  async function savePriceToSheet(c: { sheetKey: string; price: number }) {
    const changes = [c];
    if (priceSheetSyncSaving) return;
    setPriceSheetSyncSaving(c.sheetKey);
    setPriceSheetSyncNote(null);
    try {
      const remote = await fetchRemotePriceSheet();
      const base = remote?.prices ?? readLocalPriceSheet()?.prices ?? {};
      const merged: Record<string, number> = { ...base };
      for (const c of changes) {
        // Saved with a bag count on the end before, which would win over this one.
        for (const k of Object.keys(merged)) if (k !== c.sheetKey && sheetName(k) === c.sheetKey) delete merged[k];
        for (const k of sheetKeysOf(c.sheetKey)) merged[k] = c.price;
      }

      // This draft's saved prices sit above the sheet; update them too so the
      // new sheet price isn't shadowed by the old value.
      const draftNext = { ...draftPricesRef.current };
      for (const c of changes) {
        const nk = normalizeUnitPriceKey(c.sheetKey);
        for (const dk of Object.keys(draftNext)) {
          if (dk === c.sheetKey || sheetName(dk) === c.sheetKey || (nk && normalizeUnitPriceKey(dk) === nk)) draftNext[dk] = c.price;
        }
        for (const k of estimateKeysOf(c.sheetKey)) draftNext[k] = c.price;
      }
      draftPricesRef.current = draftNext;
      setIsUpdated(true);

      await savePriceSheet(merged);
      sheetPricesRef.current = withCatalogKeys(merged);
      rebuildMaterialUnitPrices();
      void priceChecks.check([c.sheetKey]).catch(() => null);
      setPriceSheetSyncNote({ sheetKey: c.sheetKey, text: "Saved to the Price Sheet" });
    } catch {
      setPriceSheetSyncNote({ sheetKey: c.sheetKey, text: "That didn't save. Try again." });
    } finally {
      setPriceSheetSyncSaving("");
    }
  }

  useEffect(() => {
    if ((generatedMaterials?.length || 0) > 0) {
      setTakeoffMaterialsStable(generatedMaterials);
      return;
    }

    // If we're truly not configured for a takeoff, clear.
    // Otherwise keep the last non-empty list to avoid momentary UI wipes on mobile while editing.
    if (takeoffDiagnostics && (!takeoffDiagnostics.hasStyledCards || !takeoffDiagnostics.hasEligibleSegments)) {
      setTakeoffMaterialsStable([]);
    }
  }, [generatedMaterials, takeoffDiagnostics]);

  const storageKey = "vf_estimate_drafts_v1";
  const unsavedSnapshotKey = "vf_estimate_unsaved_snapshot_v1";

  function stripDataUrlsFromPreInstall(input: PreInstallPhoto[]) {
    if (!Array.isArray(input)) return [] as PreInstallPhoto[];
    return input.filter((p) => p && typeof (p as any).src === "string" && !String((p as any).src || "").startsWith("data:"));
  }

  function mergePreInstallForStorage(input: PreInstallPhoto[], sanitizedData: PreInstallPhoto[]) {
    const remote = Array.isArray(input)
      ? input
          .filter((p) => p && typeof (p as any).src === "string" && !String((p as any).src || "").startsWith("data:"))
          .map((p) => ({
            src: String((p as any).src || ""),
            srcPath: typeof (p as any).srcPath === "string" ? (p as any).srcPath : undefined,
            note: String((p as any).note || ""),
            createdAt: Number((p as any).createdAt) || Date.now(),
            editedAt: p.editedAt,
            ink: (inkForStorage(p.ink ?? null, p.src) ?? undefined) as SavedPhotoInk | undefined
          }))
          .filter((p) => Boolean(p.src))
      : [];

    const local = Array.isArray(sanitizedData)
      ? sanitizedData
          .map((p) => ({ src: String((p as any).src || ""), note: String((p as any).note || ""), createdAt: Number((p as any).createdAt) || Date.now(), editedAt: p.editedAt, ink: (inkForStorage(p.ink ?? null, p.src) ?? undefined) as SavedPhotoInk | undefined }))
          .filter((p) => Boolean(p.src))
      : [];

    return [...remote, ...local];
  }

  function readDraftStore(): Record<string, any> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, any>) : {};
    } catch {
      return {};
    }
  }

  function writeDraftStore(store: Record<string, any>) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(storageKey, JSON.stringify(store));
    try {
      window.dispatchEvent(new Event("vf-drafts-changed"));
    } catch {
      // ignore
    }
  }

  function clearUnsavedSnapshot() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(unsavedSnapshotKey);
    } catch {
      // ignore
    }
  }

  const [resumeOnOpen] = useState<any>(readEstimateResume);

  // Only what was changed by hand counts as unsaved. The app fills some things in by itself
  // after a quote opens, so "before" keeps up until something is tapped or typed.
  const editsRef = useRef<{ before: string | null; hasActed: boolean; isCopyEdited: boolean }>({ before: null, hasActed: false, isCopyEdited: false });
  // Photo links change on their own, so photos go by what they are.
  const onScreen = () =>
    JSON.stringify({
      ...buildUnsavedSnapshot(),
      draftId: null, draftParam: null, activeComboCardId: null, projectPhotoUrl: null, projectPhotoDataUrl: null,
      preInstallPhotos: preInstallPhotos.map((p) => [p.srcPath ?? p.createdAt, p.note, p.editedAt]),
      extraPostSize, takeoffManualItems, takeoffPerPanelAddons
    });
  const beforeTouch = () => {
    const e = editsRef.current;
    if (restoringRef.current || (e.hasActed && e.before !== null && e.before !== onScreen())) return;
    e.before = onScreen();
    e.hasActed = false;
  };
  const afterTouch = () => {
    if (editsRef.current.before !== null) editsRef.current.hasActed = true;
  };
  const nothingEdited = (isCopyEdited = false) => {
    editsRef.current = { before: null, hasActed: false, isCopyEdited };
  };
  const isEdited = () => {
    const e = editsRef.current;
    return e.isCopyEdited || (e.hasActed && e.before !== null && e.before !== onScreen());
  };
  const hasUnsavedChanges = () => !draftId || isEdited();
  // How it was before anything was touched in Details.
  const detailsBeforeRef = useRef<string | null>(null);
  const [askDetailsSave, setAskDetailsSave] = useState(false);
  // Everything Details can change, for putting it back.
  const [detailsUndo, setDetailsUndo] = useState<{ materialsDetails: MaterialsDetails; extraPosts: number; extraPostSize: number; takeoffPerPanelAddons: typeof takeoffPerPanelAddons; fenceBuilder: FenceBuilderState; isPostSizePicked: boolean; gates: Record<string, "none" | "walk" | "double"> } | null>(null);
  const gatesNow = () => Object.fromEntries(segments.map((s) => [s.id, gateKindOf(s) ?? ("none" as const)]));
  const beforeDetailsTouch = () => {
    if (detailsBeforeRef.current !== null) return;
    detailsBeforeRef.current = onScreen();
    setDetailsUndo({ materialsDetails, extraPosts, extraPostSize, takeoffPerPanelAddons, fenceBuilder, isPostSizePicked: postSizeTouchedRef.current, gates: gatesNow() });
  };
  const undoDetails = () => {
    if (!detailsUndo) return;
    postSizeTouchedRef.current = detailsUndo.isPostSizePicked;
    setMaterialsDetails(detailsUndo.materialsDetails);
    setExtraPosts(detailsUndo.extraPosts);
    setExtraPostSize(detailsUndo.extraPostSize);
    setTakeoffPerPanelAddons(detailsUndo.takeoffPerPanelAddons);
    setFenceBuilder(detailsUndo.fenceBuilder);
    setSegments((prev) => prev.map((s) => (s.id in detailsUndo.gates && detailsUndo.gates[s.id] !== (gateKindOf(s) ?? "none") ? { ...s, gateType: detailsUndo.gates[s.id], gate: detailsUndo.gates[s.id] === "walk" } : s)));
  };
  const isDetailsChanged = Boolean(
    detailsUndo && JSON.stringify([detailsUndo.materialsDetails, detailsUndo.extraPosts, detailsUndo.extraPostSize, detailsUndo.takeoffPerPanelAddons, detailsUndo.fenceBuilder, detailsUndo.gates]) !== JSON.stringify([materialsDetails, extraPosts, extraPostSize, takeoffPerPanelAddons, fenceBuilder, gatesNow()])
  );
  // The picture on the estimate, and everywhere the job goes, is the chain link fence they built here.
  const builtPicture = selectedFenceType === "chainlink" && selectedStyle && materialsDetails.chainLink ? chainPicture(selectedStyle.name, materialsDetails.chainLink, "photo") : "";
  useEffect(() => {
    if (builtPicture) setSelectedStyle((prev) => (prev && prev.thumb !== builtPicture ? { ...prev, thumb: builtPicture } : prev));
  }, [builtPicture]);
  // Same for a vinyl fence in mixed colors. Back to one color, it's the style's own picture again.
  const mixDrawingRef = useRef<HTMLDivElement | null>(null);
  const isVinylMix = selectedFenceType === "vinyl" && Boolean(selectedStyle) && hasVinylSpec(selectedStyle!.name) && isMixed(selectedStyle!.name, String(materialsDetails.vinylColor || "White"), materialsDetails.vinylParts);
  // A gate that's another style goes in the picture too.
  const upgradedGate = selectedFenceType === "vinyl" && selectedStyle && hasVinylSpec(selectedStyle.name) ? gatesIn(activeCardSegments).filter((g) => !driveAt(comboCards, activeComboCardId, g.id, "driveGates")).map((g) => ({ kind: g.kind, ...fenceGate(selectedStyle.name, materialsDetails, g) })).find((g) => g.isOther) : undefined;
  // Homestead's pictures are theirs, so the job gets a drawing.
  const isVinylDrawn = isVinylMix || Boolean(upgradedGate) || (selectedFenceType === "vinyl" && isHomestead(selectedStyle?.name));
  const mixLook = isVinylDrawn ? JSON.stringify([selectedStyle!.name, vinylPick(materialsDetails), upgradedGate?.style, upgradedGate?.kind]) : "";
  useEffect(() => {
    if (selectedFenceType !== "vinyl") return;
    const svg = mixLook ? (mixDrawingRef.current?.querySelector("svg")?.cloneNode(true) as SVGSVGElement | undefined) : undefined;
    if (mixLook && !svg) return;
    let thumb = "";
    if (svg) {
      const [, , w, h] = String(svg.getAttribute("viewBox")).split(" ").map(Number);
      svg.setAttribute("width", String(Math.round(w * 6)));
      svg.setAttribute("height", String(Math.round(h * 6)));
      svg.removeAttribute("class");
      thumb = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    }
    setSelectedStyle((prev) => {
      if (!prev) return prev;
      const next = thumb || (prev.thumb.startsWith("data:image/svg") ? materialStyles.find((m) => m.type === "vinyl" && m.name === prev.name)?.thumb ?? "" : prev.thumb);
      return next === prev.thumb ? prev : { ...prev, thumb: next };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixLook, selectedFenceType]);
  // How the style comes before anything's picked.
  const usualDetails = () => {
    if (!selectedStyle) return;
    const name = selectedStyle.name;
    postSizeTouchedRef.current = false;
    setMaterialsDetails((p) => ({
      ...styleDefaults(name),
      ...(selectedFenceType === "aluminum" ? { aluminumDistributor: p.aluminumDistributor } : {}),
      ...(selectedFenceType === "vinyl" ? { vinylDistributor: p.vinylDistributor } : {}),
      ...(selectedFenceType === "chainlink" ? { chainLink: chainPick(name, p.chainLink?.custom ? { custom: p.chainLink.custom } : null), driveGatePrices: p.driveGatePrices } : {})
    }));
    if (selectedFenceType === "vinyl") changeVinyl(name, {});
    setExtraPosts(0);
    setExtraPostSize(10);
    setTakeoffPerPanelAddons([]);
  };
  // For the gates in Details: the open fence as it's being changed.
  const driveCards = comboCards.map((c) => (c.id === activeComboCardId ? { ...c, materialsDetails } : c));
  const driveTools: DriveTools = {
    fenceType: selectedFenceType,
    style: selectedStyle?.name ?? "",
    isPictureFramed: selectedFenceType === "wood" && isPictureFramedKind(woodStyleKind(selectedStyle?.name)),
    job: { name: customerName.trim(), address: projectAddress.trim() },
    gateAt: (id) => driveGateAt(driveCards, activeComboCardId, id),
    priceAt: (id) => Number(driveAt<number>(driveCards, activeComboCardId, id, "driveGatePrices")) || 0,
    setGate: (id, gate) => setMaterialsDetails((p) => ({ ...p, driveGates: { ...p.driveGates, [id]: gate } })),
    setPrice: (id, price) => setMaterialsDetails((p) => ({ ...p, driveGatePrices: { ...p.driveGatePrices, [id]: price } })),
    setKind: (id, kind) => patchSegment(id, { gateType: kind, gate: kind === "walk" }),
    priceOf: (name) => getUnitPriceFromMap({ materialUnitPrices, name }) || OPENER_PRICES[name] || chainPrice(name).price
  };
  const gateRuns: GateRun[] = activeCardSegments.map((s) => ({ id: String(s.id), label: s.label, feet: Number(s.length) || 0, kind: gateKindOf(s) }));
  const isBuilderStyle = selectedFenceType === "wood" && String(selectedStyle?.name || "").trim().toLowerCase() === "fence builder";
  // Opened from a run's shortcut: straight to its gate. Again after the pictures above it have loaded.
  const [gateToShow, setGateToShow] = useState("");
  useEffect(() => {
    if (!gateToShow || !materialsDetailsOpen) return;
    const show = () => document.getElementById(`drive-gate-${gateToShow}`)?.scrollIntoView({ block: "start" });
    const timers = [0, 120, 350].map((ms) => window.setTimeout(show, ms));
    const stop = () => timers.forEach((t) => window.clearTimeout(t));
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    timers.push(window.setTimeout(() => setGateToShow(""), 400));
    return () => {
      stop();
      window.removeEventListener("touchstart", stop);
    };
  }, [gateToShow, materialsDetailsOpen]);
  const leaveDetails = () => {
    detailsBeforeRef.current = null;
    setDetailsUndo(null);
    setAskDetailsSave(false);
    setMaterialsDetailsOpen(false);
  };
  const closeDetails = () => {
    if (detailsBeforeRef.current !== null && detailsBeforeRef.current !== onScreen()) setAskDetailsSave(true);
    else leaveDetails();
  };
  // Saved on this phone counts, since it's sent once there's a signal.
  async function saveBeforeLeaving() {
    const savedAt = () => Number(draftId && readDraftStore()[draftId]?.updatedAt) || 0;
    const was = savedAt();
    return (await save()) || savedAt() > was;
  }

  const saveLatestRef = useRef(saveBeforeLeaving);
  useEffect(() => {
    saveLatestRef.current = saveBeforeLeaving;
  });
  async function saveDetails() {
    const id = isBuilderStyle ? String((fenceBuilder as any)?.selectedDesignId || fenceBuilderEditingId || "") : "";
    if (id && id !== (fenceBuilder as any)?.selectedDesignId) {
      // The fence uses the design that's open. Saved once the page has it.
      persistFenceBuilder({ ...(fenceBuilder as any), selectedDesignId: id, designs: Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : [] });
      await new Promise((r) => window.setTimeout(r, 80));
    }
    return saveLatestRef.current();
  }

  // Everything on screen, for picking up where the user left off. Throws while
  // a save or upload is running, or if a photo could not be kept.
  function captureEstimate() {
    const photoWouldBeLost =
      Boolean(projectPhotoDataUrl) &&
      (!projectPhotoUrl || projectPhotoUrl.startsWith("data:")) &&
      !sanitizePhotosForStorage({ projectPhotoDataUrl, preInstallPhotos }).projectPhotoDataUrl;
    if (photoWouldBeLost || saving || savingAsNew || photoScanBusy || preInstallPendingCount > 0) throw new Error("busy");
    return { ...buildUnsavedSnapshot(), isEdited: isEdited(), cloneParam, extraPostSize, takeoffManualItems, takeoffPerPanelAddons, takeoffManualDraft, loadedStatus, quoted, savedAluminum };
  }

  function loadNewVersion() {
    try {
      saveEstimateForReload(captureEstimate());
    } catch {
      setSaveNotice("A new version is ready. Save this estimate, then pull down again.");
      window.setTimeout(() => setSaveNotice(null), 5000);
      return;
    }
    void reloadSafely();
  }

  function leaveBySwipe() {
    try {
      saveEstimateForReturn(captureEstimate());
    } catch {
      return saving || savingAsNew ? "Still saving…" : "Save this estimate first";
    }
  }

  function showUpToDate() {
    setSaveNotice("You're on the latest version.");
    window.setTimeout(() => setSaveNotice(null), 2000);
  }

  function buildUnsavedSnapshot() {
    const comboPayload = {
      comboCards,
      activeComboCardId
    };

    const sanitized = sanitizePhotosForStorage({ projectPhotoDataUrl, preInstallPhotos });
    const projectDataBackup = sanitized.projectPhotoDataUrl;
    const projectUrlSafe = typeof projectPhotoUrl === "string" && projectPhotoUrl.startsWith("data:") ? null : projectPhotoUrl;
    const preInstallForStorage = mergePreInstallForStorage(preInstallPhotos, sanitized.preInstallPhotos);

    return {
      draftId,
      draftParam,
      title: estimateName,
      estimateName,
      customerName,
      projectAddress,
      phoneNumber,
      email,
      tenPercentDiscountEnabled,
      splitWithNeighborsEnabled,
      parties,
      // Keep photo state in the snapshot so navigating away/back doesn't wipe in-progress photo edits.
      // Prefer remote URL if available; otherwise keep a small local data backup.
      projectPhotoUrl: projectUrlSafe || projectDataBackup,
      projectPhotoPath,
      projectPhotoDataUrl: projectDataBackup,
      projectPhotoInk: inkForStorage(projectPhotoInk, projectUrlSafe || projectDataBackup),
      selectedFenceType,
      selectedStyle,
      materialsDetails,
      extraPosts,
      ...comboPayload,
      fenceBuilder,
      materialUnitPrices: pricesForSave(),
      takeoffUnitPriceOverrides,
      takeoffQtyOverrides,
      laborDays,
      laborPriceDays: laborDays,
      laborManualDays,
      laborManualCost,
      gradingPrice,
      treeRemovalPrice,
      toughDigEnabled,
      gradeEnabled,
      stumpGrindingPrice,
      doubleGateCount: effectiveDoubleGateCount,
      referenceLength,
      notes,
      preInstallPhotos: preInstallForStorage,
      preInstallRemoved,
      segments,
      items
    };
  }

  function writeUnsavedSnapshot() {
    if (typeof window === "undefined") return;
    try {
      const snapshot = { ...buildUnsavedSnapshot(), isEdited: isEdited() };
      try {
        window.localStorage.setItem(unsavedSnapshotKey, JSON.stringify(snapshot));
      } catch {
        // Full: the estimate itself matters more than being able to erase later.
        window.localStorage.setItem(unsavedSnapshotKey, JSON.stringify({ ...snapshot, projectPhotoInk: undefined }));
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (draftParam) {
      // Still persist while editing an existing draft so navigation away/back restores unsaved changes.
    }
    if (restoringRef.current) return;

    const t = window.setTimeout(() => {
      try {
        writeUnsavedSnapshot();
      } catch {
      }
    }, 250);
    return () => {
      window.clearTimeout(t);
      try {
        if (!restoringRef.current) writeUnsavedSnapshot();
      } catch {
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    draftId,
    draftParam,
    estimateName,
    customerName,
    projectAddress,
    phoneNumber,
    email,
    tenPercentDiscountEnabled,
    splitWithNeighborsEnabled,
    parties,
    projectPhotoUrl,
    projectPhotoPath,
    projectPhotoInk,
    selectedFenceType,
    selectedStyle,
    materialsDetails,
    extraPosts,
    comboCards,
    activeComboCardId,
    fenceBuilder,
    materialUnitPrices,
    takeoffUnitPriceOverrides,
    takeoffQtyOverrides,
    laborDays,
    laborManualDays,
    laborManualCost,
    gradingPrice,
    treeRemovalPrice,
    toughDigEnabled,
    gradeEnabled,
    stumpGrindingPrice,
    effectiveDoubleGateCount,
    referenceLength,
    notes,
    preInstallPhotos,
    preInstallRemoved,
    segments,
    items
  ]);

  function buildDraftData(id: string) {
    const hasRealMaterials = Array.isArray(items)
      ? items.some((i: any) => i && i.section === "materials" && (Number(i.qty) || 0) > 0 && !isFeeName(i.name))
      : false;
    const existingStatus = (() => {
      try {
        const store = readDraftStore();
        return store && (store as any)[id] ? String((store as any)[id].status || "") : "";
      } catch {
        return "";
      }
    })();

    const existingSchedule = (() => {
      try {
        const store = readDraftStore();
        return store && (store as any)[id] && typeof (store as any)[id] === "object" ? (store as any)[id] : null;
      } catch {
        return null;
      }
    })();
    const status = existingStatus === "sold" || existingStatus === "complete" || existingStatus === "void"
      ? (existingStatus as any)
      : (hasRealMaterials ? "pending" : "estimate");

    // Calendar scheduling fields live on the draft object and should not be blown away by an edit-save.
    // This is especially important for SOLD jobs whose calendar position is queue-based.
    const createdAt = Number((existingSchedule as any)?.createdAt) || Date.now();
    const scheduledAt = typeof (existingSchedule as any)?.scheduledAt === "string" ? (existingSchedule as any).scheduledAt : undefined;
    const installDate = typeof (existingSchedule as any)?.installDate === "string" ? (existingSchedule as any).installDate : undefined;
    const startDate = typeof (existingSchedule as any)?.startDate === "string" ? (existingSchedule as any).startDate : undefined;
    const holdDate = typeof (existingSchedule as any)?.holdDate === "string" ? (existingSchedule as any).holdDate : undefined;
    const allowSaturday = typeof (existingSchedule as any)?.allowSaturday === "boolean" ? (existingSchedule as any).allowSaturday : undefined;
    const allowSunday = typeof (existingSchedule as any)?.allowSunday === "boolean" ? (existingSchedule as any).allowSunday : undefined;
    const calendarHidden = typeof (existingSchedule as any)?.calendarHidden === "boolean" ? (existingSchedule as any).calendarHidden : undefined;
    const queueLocked = typeof (existingSchedule as any)?.queueLocked === "boolean" ? (existingSchedule as any).queueLocked : undefined;
    const queueLockedAt = Number.isFinite(Number((existingSchedule as any)?.queueLockedAt))
      ? Number((existingSchedule as any).queueLockedAt)
      : undefined;
    const originalLaborDays = Number.isFinite(Number((existingSchedule as any)?.originalLaborDays))
      ? Number((existingSchedule as any).originalLaborDays)
      : undefined;

    // Keep a stable sold ordering key so edits don't reshuffle the calendar.
    const queueRank = status === "sold"
      ? (Number.isFinite(Number((existingSchedule as any)?.queueRank))
        ? Number((existingSchedule as any).queueRank)
        : createdAt)
      : (Number.isFinite(Number((existingSchedule as any)?.queueRank)) ? Number((existingSchedule as any).queueRank) : undefined);
    const sanitized = sanitizePhotosForStorage({ projectPhotoDataUrl, preInstallPhotos });
    const projectDataBackup = sanitized.projectPhotoDataUrl;
    const projectUrlSafe = typeof projectPhotoUrl === "string" && projectPhotoUrl.startsWith("data:") ? null : projectPhotoUrl;
    const preInstallForStorage = mergePreInstallForStorage(preInstallPhotos, sanitized.preInstallPhotos);

    const normalizedMaterialsDetails = {
      ...DEFAULT_MATERIALS_DETAILS,
      ...(materialsDetails as any),
      concreteMix: (materialsDetails as any)?.concreteMix === "fast_set" ? "fast_set" : "standard"
    } as MaterialsDetails;

    const normalizedComboCards = Array.isArray(comboCards)
      ? comboCards
          .filter((c: any) => c && typeof c === "object")
          .map((c: any) => {
            const mdBase = (c as any).materialsDetails && typeof (c as any).materialsDetails === "object"
              ? ({ ...DEFAULT_MATERIALS_DETAILS, ...((c as any).materialsDetails as any) } as MaterialsDetails)
              : DEFAULT_MATERIALS_DETAILS;
            const concreteMix = (c as any)?.materialsDetails?.concreteMix === "fast_set" ? "fast_set" : "standard";
            const nextMaterialsDetails = { ...mdBase, concreteMix } as MaterialsDetails;
            return { ...(c as any), materialsDetails: nextMaterialsDetails };
          })
      : comboCards;

    return {
      id,
      createdAt,
      estimateSavedAt: Date.now(),
      title: String(estimateName || "").trim() || undefined,
      customerName,
      projectAddress,
      phoneNumber,
      email,
      splitWithNeighborsEnabled,
      parties,
      // Prefer remote URL if available; otherwise keep a small local data backup so the preview survives saves.
      projectPhotoUrl: projectUrlSafe || projectDataBackup,
      projectPhotoPath,
      projectPhotoDataUrl: projectDataBackup,
      projectPhotoInk: inkForStorage(projectPhotoInk, projectUrlSafe || projectDataBackup),
      selectedFenceType,
      selectedStyle,
      materialsDetails: normalizedMaterialsDetails,
      extraPosts,
      comboCards: normalizedComboCards,
      activeComboCardId,
      materialUnitPrices: pricesForSave(),
      takeoffUnitPriceOverrides,
      takeoffQtyOverrides,
      ...daysToSave(laborDays, existingSchedule ?? loadedDaysRef.current),
      laborManualDays,
      laborManualCost,
      gradingPrice,
      treeRemovalPrice,
      toughDigEnabled,
      gradeEnabled,
      stumpGrindingPrice,
      doubleGateCount,
      referenceLength,
      notes,
      preInstallPhotos: preInstallForStorage,
      preInstallRemoved,
      segments,
      items,
      takeoffMaterials: ((generatedMaterials?.length || 0) > 0
        ? generatedMaterials
        : (Array.isArray(takeoffMaterialsStable) ? takeoffMaterialsStable : [])),
      takeoffManualItems: (Array.isArray(takeoffManualItems) ? takeoffManualItems : []),
      takeoffPerPanelAddons: (Array.isArray(takeoffPerPanelAddons) ? takeoffPerPanelAddons : []),
      fenceBuilder,
      tenPercentDiscountEnabled,
      totals: {
        materialsSubtotal: Number(materialsDepositTotal) || 0,
        laborSubtotal: Number(laborBaseTotal) || 0,
        additionalSubtotal: Number(additionalFeesTotal) || 0,
        removalTotal: Number(removalTotal) || 0,
        discount: Number(tenPercentDiscountValue) || 0,
        tax: 0,
        total: Number(grandTotal) || 0,
        depositTotal: Number(materialsDepositTotal) || 0
      },
      status,
      scheduledAt,
      installDate,
      startDate,
      holdDate,
      allowSaturday,
      allowSunday,
      calendarHidden,
      queueRank,
      queueLocked,
      queueLockedAt,
      originalLaborDays,
      updatedAt: Date.now()
    };
  }

  // True once it's saved for everyone, not only on this phone.
  async function save(): Promise<boolean> {
    let isShared = false;
    if (heightFix && !window.confirm(`${heightFix.styles} on this job was priced at the wrong height before. Saving changes the total from ${money(heightFix.was)} to ${money(grandTotal)}.${loadedStatus === "sold" || loadedStatus === "complete" ? " That changes what they owe." : ""} Save it?`)) return false;
    const id = draftId || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      let localWriteOk = false;
      if (photoWorking || preInstallPendingCount > 0 || preInstallPhotos.some((p) => !String((p as any)?.src || "").trim())) {
        setSaveError("Photos are still processing. Please wait a moment and try saving again.");
        return false;
      }
      const store = readDraftStore();
      const payload = buildDraftData(id);
      const prev = store[id] as any;
      const payloadAny = payload as any;
      const mergedPayload: any = prev && typeof prev === "object" ? { ...prev, ...payload } : payload;
      if (payloadAny?.jobTasks == null && prev?.jobTasks != null) mergedPayload.jobTasks = prev.jobTasks;
      if (payloadAny?.jobTaskSnooze == null && prev?.jobTaskSnooze != null) mergedPayload.jobTaskSnooze = prev.jobTaskSnooze;
      if (payloadAny?.jobTaskLabels == null && prev?.jobTaskLabels != null) mergedPayload.jobTaskLabels = prev.jobTaskLabels;
      if (payloadAny?.jobTaskHidden == null && prev?.jobTaskHidden != null) mergedPayload.jobTaskHidden = prev.jobTaskHidden;
      if (payloadAny?.jobCustomTasks == null && prev?.jobCustomTasks != null) mergedPayload.jobCustomTasks = prev.jobCustomTasks;

      store[id] = mergedPayload;
      try {
        writeDraftStore(store);
        localWriteOk = true;
        setSavedAluminum(null);
      } catch (e) {
        if (!isQuotaError(e)) {
          try {
            setSaveNotice("Saved remotely (local storage unavailable on this device). ");
          } catch {
          }
        } else {
        const quotaSanitized = sanitizePhotosForStorage({
          projectPhotoDataUrl:
            typeof (mergedPayload as any)?.projectPhotoDataUrl === "string" && String((mergedPayload as any).projectPhotoDataUrl).startsWith("data:")
              ? String((mergedPayload as any).projectPhotoDataUrl)
              : null,
          preInstallPhotos: normalizePreInstallPhotos((mergedPayload as any)?.preInstallPhotos)
        });
        const lite = {
          ...mergedPayload,
          projectPhotoInk: undefined,
          projectPhotoDataUrl: quotaSanitized.projectPhotoDataUrl,
          projectPhotoUrl:
            typeof mergedPayload.projectPhotoUrl === "string" && mergedPayload.projectPhotoUrl.startsWith("data:")
              ? quotaSanitized.projectPhotoDataUrl
              : mergedPayload.projectPhotoUrl,
          preInstallPhotos: mergePreInstallForStorage(
            stripDataUrlsFromPreInstall(Array.isArray((mergedPayload as any).preInstallPhotos) ? (mergedPayload as any).preInstallPhotos : []),
            quotaSanitized.preInstallPhotos
          )
        };
        store[id] = lite;
        try {
          writeDraftStore(store);
          localWriteOk = true;
          setSaveNotice("Saved without local photo cache (storage full on this device). ");
        } catch (e2) {
          if (!isQuotaError(e2)) {
            try {
              setSaveNotice("Saved remotely (local storage unavailable on this device). ");
            } catch {
            }
          } else {
          // As a last resort, clear older local drafts until it fits.
          try {
            const entries = Object.entries(store)
              .map(([k, v]) => ({ k, v }))
              .filter((x) => x.k !== id);
            entries.sort((a, b) => (Number((a.v as any)?.updatedAt) || 0) - (Number((b.v as any)?.updatedAt) || 0));
            let working: Record<string, any> = { ...store };
            for (const ent of entries) {
              delete working[ent.k];
              try {
                writeDraftStore(working);
                localWriteOk = true;
                setSaveNotice("Saved after clearing old local drafts (storage full on this device). ");
                break;
              } catch {
                // keep pruning
              }
            }
            // If we still can't write, keep only the current draft and continue (remote save still happens).
            try {
              writeDraftStore({ [id]: lite });
              localWriteOk = true;
              setSaveNotice("Saved without local history (storage full on this device). ");
            } catch {
              setSaveNotice("Saved remotely (local storage full on this device). ");
            }
          } catch {
            setSaveNotice("Saved remotely (local storage full on this device). ");
          }
          }
        }
        }
      }
      setDraftId(id);

      try {
        const res = await upsertDraft({ id, data: { ...(store[id] as any), _allowDestructiveUpdate: true }, fromEstimate: true });
        isShared = res.ok;
        if (!res.ok && isAddon) setSaveError("Saved on this phone only. Get a signal and tap it again before they sign.");
        if (!res.ok && !localWriteOk) {
          setSaveError(res.reason === "supabase_not_configured" ? "Failed to save: Remote saving is not configured." : "Failed to save.");
        }
        if (localWriteOk || res.ok) {
          clearUnsavedSnapshot();
          nothingEdited();
        }
      } catch {
        // ignore
      }
    } catch (e) {
      try {
        console.error(e);
      } catch {
      }
      const errAny = e as any;
      const name = typeof errAny?.name === "string" ? errAny.name : (e instanceof Error ? e.name : "");
      const msg = e instanceof Error ? e.message : String(e);
      const details = String(msg || "").trim() || String(name || "").trim();
      setSaveError(details ? `Failed to save: ${details}` : "Failed to save.");
    } finally {
      setSaving(false);
    }
    return isShared;
  }

  async function saveAsNew() {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setSavingAsNew(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      let localWriteOk = false;
      if (photoWorking || preInstallPendingCount > 0 || preInstallPhotos.some((p) => !String((p as any)?.src || "").trim())) {
        setSaveError("Photos are still processing. Please wait a moment and try saving again.");
        return;
      }
      const store = readDraftStore();
      const payload = buildDraftData(id);
      store[id] = payload;
      const tryWrite = (nextStore: Record<string, any>) => {
        writeDraftStore(nextStore);
      };

      const pruneAndWrite = (nextStore: Record<string, any>) => {
        const entries = Object.entries(nextStore)
          .map(([k, v]) => ({ k, v }))
          .filter((x) => x.k !== id);
        entries.sort((a, b) => (Number(a.v?.updatedAt) || 0) - (Number(b.v?.updatedAt) || 0));
        let working = { ...nextStore };
        for (const e of entries) {
          delete working[e.k];
          try {
            tryWrite(working);
            return working;
          } catch {
            // keep pruning
          }
        }
        tryWrite({ [id]: nextStore[id] });
        return { [id]: nextStore[id] };
      };

      try {
        tryWrite(store);
        localWriteOk = true;
        setSavedAluminum(null);
      } catch (e) {
        if (!isQuotaError(e)) {
          try {
            setSaveNotice("Saved remotely (local storage unavailable on this device). ");
          } catch {
          }
        } else {
        const quotaSanitized = sanitizePhotosForStorage({
          projectPhotoDataUrl:
            typeof (payload as any)?.projectPhotoDataUrl === "string" && String((payload as any).projectPhotoDataUrl).startsWith("data:")
              ? String((payload as any).projectPhotoDataUrl)
              : null,
          preInstallPhotos: normalizePreInstallPhotos((payload as any)?.preInstallPhotos)
        });
        const lite = {
          ...payload,
          projectPhotoInk: undefined,
          projectPhotoDataUrl: quotaSanitized.projectPhotoDataUrl,
          projectPhotoUrl:
            typeof payload.projectPhotoUrl === "string" && payload.projectPhotoUrl.startsWith("data:")
              ? quotaSanitized.projectPhotoDataUrl
              : payload.projectPhotoUrl,
          preInstallPhotos: mergePreInstallForStorage(
            stripDataUrlsFromPreInstall(Array.isArray((payload as any).preInstallPhotos) ? (payload as any).preInstallPhotos : []),
            quotaSanitized.preInstallPhotos
          )
        };
        store[id] = lite;
        try {
          tryWrite(store);
          localWriteOk = true;
          setSaveNotice("Saved without local photo cache (storage full on this device). ");
        } catch (e2) {
          if (!isQuotaError(e2)) {
            try {
              setSaveNotice("Saved remotely (local storage unavailable on this device). ");
            } catch {
            }
          } else {
            try {
              const pruned = pruneAndWrite(store);
              localWriteOk = true;
              if (Object.keys(pruned).length <= 1) {
                setSaveNotice("Saved without local history (storage full on this device). ");
              } else {
                setSaveNotice("Saved after clearing old local drafts (storage full on this device). ");
              }
            } catch {
              try {
                tryWrite({ [id]: lite });
                localWriteOk = true;
                setSaveNotice("Saved without local history (storage full on this device). ");
              } catch {
                setSaveNotice("Saved remotely (local storage full on this device). ");
              }
            }
          }
        }
        }
      }
      setDraftId(id);

      try {
        const res = await upsertDraft({ id, data: { ...(store[id] as any), _allowDestructiveUpdate: true }, fromEstimate: true });
        if (!res.ok && !localWriteOk) {
          setSaveError(res.reason === "supabase_not_configured" ? "Failed to save: Remote saving is not configured." : "Failed to save.");
        }
        if (localWriteOk || res.ok) {
          clearUnsavedSnapshot();
          nothingEdited();
        }
      } catch {
        // ignore
      }
      setSaveAsNewJustSaved(true);
      setTimeout(() => setSaveAsNewJustSaved(false), 900);
    } catch (e) {
      try {
        console.error(e);
      } catch {
      }
      const errAny = e as any;
      const name = typeof errAny?.name === "string" ? errAny.name : (e instanceof Error ? e.name : "");
      const msg = e instanceof Error ? e.message : String(e);
      const details = String(msg || "").trim() || String(name || "").trim();
      setSaveError(details ? `Failed to save: ${details}` : "Failed to save.");
    } finally {
      setSavingAsNew(false);
    }
  }

  function buildContractPayload(overrideDraftId?: string) {
    function computeSplitBreakdown() {
      try {
        if (!splitWithNeighborsEnabled) return null;
        const safeParties = (Array.isArray(parties) ? parties : [])
          .filter((p) => p && typeof p === "object")
          .map((p) => ({ id: String((p as any).id || "").trim(), name: String((p as any).name || "") }))
          .filter((p) => Boolean(p.id));
        if (safeParties.length < 2) return null;

        const primaryPartyId = safeParties[0]?.id || "";
        const partyIdSet = new Set(safeParties.map((p) => p.id));

        const eligibleSegments = (Array.isArray(segments) ? segments : [])
          .filter((s) => s && typeof s === "object")
          .filter((s) => !Boolean((s as any).removed))
          .filter((s) => (Number((s as any).length) || 0) > 0);

        const combo = Array.isArray(comboCards) ? comboCards : [];
        const baseCardId = combo[0]?.id ?? null;
        const resolveCardId = (seg: any) => {
          const cid = seg?.cardId ?? null;
          return cid === null ? baseCardId : cid;
        };
        const cardLabelFor = (seg: any) => {
          const cid = resolveCardId(seg);
          if (!cid) return "";
          const idx = combo.findIndex((c) => c.id === cid);
          const card = idx >= 0 ? combo[idx] : null;
          const label = card && typeof (card as any).label === "string" ? String((card as any).label || "") : "";
          const base = idx >= 0 ? `Card ${idx + 1}` : "Card";
          return label.trim() ? `${base} - ${label.trim()}` : base;
        };

        const lfShare: Record<string, number> = {};
        const removalLfShare: Record<string, number> = {};
        for (const p of safeParties) {
          lfShare[p.id] = 0;
          removalLfShare[p.id] = 0;
        }

        let sharedLfRaw = 0;
        let totalLfRaw = 0;
        let totalRemovalLfRaw = 0;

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

          const removal = Boolean(seg.removal) || Boolean(seg.removed);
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
            cardId: resolveCardId(seg),
            cardLabel: cardLabelFor(seg)
          };
        });

        const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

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
          for (const t of tmp) {
            base[t.id] = t.floored;
          }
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

          const expected = Math.round((Number(additionalFeesTotal) || 0) * 100);
          const actual = Object.values(base).reduce((a, b) => a + (Number(b) || 0), 0);
          const delta = expected - actual;
          if (delta !== 0) {
            const fallbackId = String(primaryPartyId || safeParties[0]?.id || "").trim();
            if (fallbackId) base[fallbackId] = (base[fallbackId] || 0) + delta;
          }

          return base;
        })();

        const { materialsCents } = computeGateAwareMaterialsBreakdown({
      markup: rates.markup,
          materialsDepositTotal,
          tenPercentDiscountEnabled,
          materialItems: takeoffMaterialsWithAdditional,
          segments: eligibleSegments,
          parties: safeParties,
          lfShare,
          comboCards: combo,
          selectedFenceType,
          selectedStyle,
          materialsDetails
        });
        const laborCents = allocateCents(laborBaseTotal, lfShare);
        const removalCents = allocateCents(removalTotal, totalRemovalLfRaw > 0 ? removalLfShare : Object.fromEntries(safeParties.map((p) => [p.id, 0])));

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
          parties: safeParties,
          segmentBreakdown,
          partyBreakdown: {
            totalLf: round2(totalLfRaw),
            sharedLf: round2(sharedLfRaw),
            removalLf: round2(totalRemovalLfRaw),
            parties: partiesOut
          }
        };
      } catch {
        return null;
      }
    }

    const splitBreakdown = computeSplitBreakdown();
    const materialsRows = items
      .filter((i) => i.section === "materials" && (Number(i.qty) || 0) > 0)
      .map((i) => ({
        name: i.name,
        qty: Number(i.qty) || 0,
        unit: i.unit,
        unitPrice: Number(i.unitPrice) || 0,
        price: Number(i.lineTotal) || 0
      }));

    const laborRows = items
      .filter((i) => i.section === "labor" && (Number(i.qty) || 0) > 0)
      .map((i) => ({
        name: i.name,
        qty: Number(i.qty) || 0,
        unit: i.unit,
        unitPrice: Number(i.unitPrice) || 0,
        price: Number(i.lineTotal) || 0
      }));

    const additionalRows = items
      .filter((i) => i.section === "additional" && (Number(i.qty) || 0) > 0)
      .map((i) => ({
        name: i.name,
        qty: Number(i.qty) || 0,
        unit: i.unit,
        unitPrice: Number(i.unitPrice) || 0,
        price: Number(i.lineTotal) || 0
      }));

    const contractId = String(overrideDraftId || draftId || "");
    const createdAt = Number(readDraftStore()[contractId]?.createdAt) || Date.now();
    const submittedOn = new Date(createdAt).toISOString();
    const contractEstimateName = String(estimateName || "").trim();
    const styleTitle = (() => {
      const fb = fenceBuilder && typeof fenceBuilder === "object" ? (fenceBuilder as any) : null;
      const selectedId = fb ? String(fb.selectedDesignId || "") : "";
      const designs = fb && Array.isArray(fb.designs) ? (fb.designs as any[]) : [];
      const fbDesign = selectedId ? (designs.find((d) => String((d as any)?.id || "") === selectedId) ?? null) : null;
      const fbName = fbDesign ? String((fbDesign as any).name || "").trim() : "";

      const cards = Array.isArray(comboCards) ? comboCards : [];
      const titles = cards
        .filter((c) => c && (c as any).selectedStyle && typeof (c as any).selectedStyle.name === "string")
        .map((c) => {
          const n = String((c as any).selectedStyle.name || "");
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

      const styleTitleBase = selectedStyle?.name ? String(selectedStyle.name) : "";
      if (String(styleTitleBase || "").trim().toLowerCase() !== "fence builder") return styleTitleBase;
      return fbName || styleTitleBase;
    })();
    const totalLfValue = Number(totalLf) || 0;
    const walkGatesValue = Math.max(0, Number(walkGateCount) || 0);
    const doubleGatesValue = Math.max(0, Number(effectiveDoubleGateCount) || 0);

    return {
      company: {
        name: "Vasseur Fencing",
        tagline: "Fencing Contractor",
        ...NATHAN,
        logoUrl: "/IMG_3454.JPG",
        contractText:
          "By signing below, the homeowner agrees to the scope of work and pricing described in this estimate."
      },
      estimate: {
        id: contractId,
        name: contractEstimateName || undefined,
        submittedOn,
        customer: { name: customerName, phone: phoneNumber, email },
        projectAddress,
        styleTitle,
        totalLf: totalLfValue,
        walkGateCount: walkGatesValue,
        doubleGateCount: doubleGatesValue,
        sharedLf: Number(sharedLf) || 0,
        sharedTotal: Number(sharedTotal) || 0,
        splitWithNeighborsEnabled: Boolean(splitWithNeighborsEnabled),
        parties: Array.isArray(parties) ? parties : [],
        segmentBreakdown: (splitBreakdown as any)?.segmentBreakdown,
        partyBreakdown: (splitBreakdown as any)?.partyBreakdown,
        depositTotal: Number(materialsDepositTotal) || 0,
        notes,
        disclaimer: "",
        contractText:
          "By signing below, the homeowner agrees to the scope of work and pricing described in this estimate."
      },
      sections: {
        materials: materialsRows,
        labor: laborRows,
        additional: additionalRows
      },
      totals: {
        materialsSubtotal: Number(materialsDepositTotal) || 0,
        laborSubtotal: Number(totals.laborSubtotal) || 0,
        additionalSubtotal: Number(additionalServicesSubtotal) || 0,
        removalTotal: Number(removalTotal) || 0,
        discount: Number(tenPercentDiscountValue) || 0,
        tax: 0,
        total: Number(grandTotal) || 0
      }
    };
  }

  function segmentOptions() {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const out: string[] = [];
    for (let i = 0; i < letters.length - 1; i++) {
      out.push(`${letters[i]}–${letters[i + 1]}`);
    }
    return out;
  }

  function dataUrlToBlob(dataUrl: string) {
    try {
      const m = String(dataUrl || "").match(/^data:([^;]+);base64,(.*)$/);
      if (!m) return null;
      const mime = m[1] || "application/octet-stream";
      const b64 = m[2] || "";
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    } catch {
      return null;
    }
  }

  function addSegment() {
    const opts = segmentOptions();
    const nextLabel = opts[Math.min(segments.length, opts.length - 1)] ?? "A–B";
    const primaryPartyId = parties[0]?.id;
    setSegments((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        label: nextLabel,
        length: 0,
        removed: false,
        removal: false,
        cardId: null,
        gateType: "none",
        payerType: splitWithNeighborsEnabled ? ("individual" as const) : undefined,
        payerPartyId: splitWithNeighborsEnabled && primaryPartyId ? primaryPartyId : undefined,
        payerPartyIds: undefined
      }
    ]);
  }

  // Only the latest scan may open the review; clearing or changing the photo
  // (including opening another estimate) cancels the one in progress.
  const photoScanFileRef = useRef<File | null>(null);
  const [photoScanBusy, setPhotoScanBusy] = useState(false);
  const [photoScanNote, setPhotoScanNote] = useState("");
  const [photoScanReview, setPhotoScanReview] = useState<{ photo: string; runs: PhotoRun[] } | null>(null);

  useEffect(() => {
    if (projectPhoto === photoScanFileRef.current) return;
    photoScanFileRef.current = null;
    setPhotoScanBusy(false);
    setPhotoScanNote("");
    setPhotoScanReview(null);
  }, [projectPhoto]);

  async function scanProjectPhoto(file: File) {
    photoScanFileRef.current = file;
    setPhotoScanBusy(true);
    setPhotoScanNote("");
    setPhotoScanReview(null);
    // Larger than the saved copy so small handwriting stays readable.
    const photo = await fileToCompressedDataUrl(file, 2000, 0.85);
    const result = photo ? await readPhotoDimensions(photo) : ({ ok: false, reason: "failed" } as const);
    if (photoScanFileRef.current !== file) return;
    setPhotoScanBusy(false);
    if (result.ok && result.runs.length && photo) setPhotoScanReview({ photo, runs: result.runs });
    else if (result.ok) setPhotoScanNote("No handwritten dimensions found.");
    else if (result.reason === "failed") setPhotoScanNote("Couldn't read the dimensions. Enter them below, or add the photo again to retry.");
  }

  function applyPhotoRuns(runs: Array<{ length: number; gate: PhotoRun["gate"] }>, mode: "replace" | "add") {
    const labels = segmentOptions();
    const primaryPartyId = parties[0]?.id;
    setSegments((prev) => {
      const kept = mode === "add" ? prev : [];
      return [
        ...kept,
        ...runs.map((run, i) => ({
          id: `${Date.now()}-${i}-${Math.random().toString(16).slice(2)}`,
          label: labels[Math.min(kept.length + i, labels.length - 1)],
          length: run.length,
          removed: false,
          removal: false,
          gate: run.gate === "walk",
          cardId: null,
          gateType: run.gate,
          payerType: splitWithNeighborsEnabled ? ("individual" as const) : undefined,
          payerPartyId: splitWithNeighborsEnabled && primaryPartyId ? primaryPartyId : undefined,
          payerPartyIds: undefined
        }))
      ];
    });
    setPhotoScanReview(null);
  }

  function patchSegment(
    id: string,
    patch: Partial<{
      label: string;
      length: number;
      removed: boolean;
      removal?: boolean;
      gate?: boolean;
      cardId?: string | null;
      gateType?: "none" | "walk" | "double";
      payerType?: SegmentPayerType;
      payerPartyId?: string;
      payerPartyIds?: string[];
    }>
  ) {
    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function deleteSegment(id: string) {
    setSegments((prev) => prev.filter((s) => s.id !== id));
  }

  function fileToCompressedDataUrl(file: File, maxSide = 1280, quality = 0.72): Promise<string | null> {
    if (typeof window === "undefined") return Promise.resolve(null);

    return new Promise((resolve) => {
      let objectUrl: string | null = null;
      try {
        objectUrl = window.URL.createObjectURL(file);
      } catch {
        objectUrl = null;
      }

      if (!objectUrl) {
        try {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        } catch {
          resolve(null);
        }
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        try {
          const w = Number(img.naturalWidth || img.width || 0);
          const h = Number(img.naturalHeight || img.height || 0);
          if (!w || !h) {
            resolve(null);
            return;
          }

          const scale = Math.min(1, maxSide / Math.max(w, h));
          const outW = Math.max(1, Math.round(w * scale));
          const outH = Math.max(1, Math.round(h * scale));

          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }

          ctx.drawImage(img, 0, 0, outW, outH);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(typeof dataUrl === "string" ? dataUrl : null);
        } catch {
          resolve(null);
        } finally {
          try {
            if (objectUrl) window.URL.revokeObjectURL(objectUrl);
          } catch {
            // ignore
          }
        }
      };
      img.onerror = () => {
        try {
          if (objectUrl) window.URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
        try {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        } catch {
          resolve(null);
        }
      };
      img.src = objectUrl;
    });
  }

  function fileToCompressedBlob(file: File, maxSide = 1280, quality = 0.72): Promise<Blob | null> {
    if (typeof window === "undefined") return Promise.resolve(null);

    return new Promise((resolve) => {
      let objectUrl: string | null = null;
      try {
        objectUrl = window.URL.createObjectURL(file);
      } catch {
        objectUrl = null;
      }

      if (!objectUrl) {
        resolve(null);
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        try {
          const w = Number(img.naturalWidth || img.width || 0);
          const h = Number(img.naturalHeight || img.height || 0);
          if (!w || !h) {
            resolve(null);
            return;
          }

          const scale = Math.min(1, maxSide / Math.max(w, h));
          const outW = Math.max(1, Math.round(w * scale));
          const outH = Math.max(1, Math.round(h * scale));

          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, outW, outH);
          canvas.toBlob(
            (blob) => resolve(blob ?? null),
            "image/jpeg",
            quality
          );
        } catch {
          resolve(null);
        } finally {
          try {
            if (objectUrl) window.URL.revokeObjectURL(objectUrl);
          } catch {
            // ignore
          }
        }
      };
      img.onerror = () => {
        try {
          if (objectUrl) window.URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
        resolve(null);
      };
      img.src = objectUrl;
    });
  }

  function recompressDataUrl(dataUrl: string, maxSide = 1280, quality = 0.72): Promise<string | null> {
    if (typeof window === "undefined") return Promise.resolve(null);
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return Promise.resolve(null);

    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        try {
          const w = Number(img.naturalWidth || img.width || 0);
          const h = Number(img.naturalHeight || img.height || 0);
          if (!w || !h) {
            resolve(null);
            return;
          }

          const scale = Math.min(1, maxSide / Math.max(w, h));
          const outW = Math.max(1, Math.round(w * scale));
          const outH = Math.max(1, Math.round(h * scale));

          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, outW, outH);
          const next = canvas.toDataURL("image/jpeg", quality);
          resolve(typeof next === "string" ? next : null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  function isQuotaError(e: unknown) {
    try {
      const anyErr = e as any;
      const name = typeof anyErr?.name === "string" ? anyErr.name : "";
      const code = typeof anyErr?.code === "number" ? anyErr.code : undefined;
      const msg = e instanceof Error ? e.message : String(e || "");
      const m = String(msg || "").toLowerCase();
      const n = String(name || "").toLowerCase();

      if (n.includes("quota")) return true;
      if (m.includes("quota") || m.includes("exceeded") || m.includes("storage") || m.includes("ns_error_dom_quota_reached")) return true;
      // WebKit/Safari variants
      if (code === 22 || code === 1014) return true;
      return false;
    } catch {
      return false;
    }
  }

  const MAX_PROJECT_PHOTO_CHARS = 650_000;
  const MAX_PREINSTALL_PHOTO_CHARS = 420_000;
  const MAX_TOTAL_PREINSTALL_CHARS = 1_200_000;

  // The copy kept inside the estimate. One over the limit would be dropped when
  // saving, so step down until it fits.
  async function photoForStorage(file: File, maxChars = MAX_PROJECT_PHOTO_CHARS) {
    let data: string | null = null;
    for (const [side, quality] of [[1280, 0.72], [1280, 0.55], [1024, 0.55], [800, 0.5]]) {
      data = await fileToCompressedDataUrl(file, side, quality);
      if (!data || data.length <= maxChars) break;
    }
    return data;
  }

  const [drawSource, setDrawSource] = useState<{ photo: File | string; ink: PhotoInk | null; justAdded: boolean; preInstall?: number } | null>(null);
  const latestProjectPhotoRef = useRef<File | null>(null);
  // A new photo or drawing isn't in the estimate until this is done.
  const [photoWorking, setPhotoWorking] = useState(false);
  const projectPhotoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    projectPhotoUrlRef.current = projectPhotoUrl;
  }, [projectPhotoUrl]);

  useEffect(() => {
    if (projectPhoto) return;
    latestProjectPhotoRef.current = null;
    setPhotoWorking(false);
  }, [projectPhoto]);

  function openProjectPhoto() {
    const photo = projectPhotoInk ? projectPhotoInk.file ?? projectPhotoInk.original : projectPhoto ?? (projectPhotoUrl || projectPhotoDataUrl);
    if (photo) setDrawSource({ photo, ink: projectPhotoInk, justAdded: false });
  }

  // drawn: what was drawn on it, and the photo from before.
  async function setProjectPhotoFile(file: File, drawn?: { ink: PhotoInk; original: File | string }) {
    latestProjectPhotoRef.current = file;
    setProjectPhoto(file);
    setProjectPhotoInk(null);
    const originalFile = drawn?.original instanceof File ? drawn.original : undefined;
    setPhotoWorking(true);
    const [data, original] = await Promise.all([
      photoForStorage(file),
      originalFile ? photoForStorage(originalFile) : (drawn?.original as string | undefined)
    ]);
    if (latestProjectPhotoRef.current !== file) return;
    setPhotoWorking(false);
    if (!data) return;
    setProjectPhotoDataUrl(data);
    setProjectPhotoUrl(data);
    setProjectPhotoPath(null);
    if (drawn && drawn.ink.strokes.length && original) setProjectPhotoInk({ ...drawn.ink, original, file: originalFile });
  }

  const lastPreInstallAtRef = useRef(0);
  const [cameraOpen, setCameraOpen] = useState(false);

  function addPreInstallPhotos(files: File[]) {
    if (!files.length) return;
    // Later than any before it, since photos are told apart by this.
    const baseTs = Math.max(Date.now(), lastPreInstallAtRef.current + 1);
    lastPreInstallAtRef.current = baseTs + files.length;
    const placeholders: PreInstallPhoto[] = files.map((_, i) => ({
      src: "",
      srcPath: undefined,
      note: "",
      createdAt: baseTs + i
    }));

    placeholders.forEach((p) => {
      preInstallPendingRef.current.add(p.createdAt);
    });
    setPreInstallPendingCount(preInstallPendingRef.current.size);

    setPreInstallPhotos((prev) => [...prev, ...placeholders]);

    const draftIdForPhoto = draftId || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    if (!draftId) setDraftId(draftIdForPhoto);

    files.forEach((file, i) => {
      const createdAt = baseTs + i;
      photoForStorage(file, MAX_TOTAL_PREINSTALL_CHARS / 8).then((data) => {
        if (!data) return;
        setPreInstallPhotos((prev) => prev.map((p) => (p.createdAt === createdAt && !p.src ? { ...p, src: data } : p)));
        if (preInstallPendingRef.current.has(createdAt)) {
          preInstallPendingRef.current.delete(createdAt);
          setPreInstallPendingCount(preInstallPendingRef.current.size);
        }
      });

      (async () => {
        const uploaded = await uploadDraftPhoto({
          draftId: draftIdForPhoto,
          file,
          filename: (file as any)?.name,
          kind: "preinstall"
        });
        if (uploaded.ok) {
          setPreInstallPhotos((prev) => prev.map((p) => (p.createdAt === createdAt && p.ink === undefined ? { ...p, src: uploaded.url, srcPath: uploaded.path } : p)));
          if (preInstallPendingRef.current.has(createdAt)) {
            preInstallPendingRef.current.delete(createdAt);
            setPreInstallPendingCount(preInstallPendingRef.current.size);
          }
          return;
        }
        const blob = await fileToCompressedBlob(file, 1280, 0.72);
        if (!blob) return;
        const uploaded2 = await uploadDraftPhoto({
          draftId: draftIdForPhoto,
          file: blob,
          filename: (file as any)?.name,
          kind: "preinstall"
        });
        if (!uploaded2.ok) return;
        setPreInstallPhotos((prev) => prev.map((p) => (p.createdAt === createdAt && p.ink === undefined ? { ...p, src: uploaded2.url, srcPath: uploaded2.path } : p)));
        if (preInstallPendingRef.current.has(createdAt)) {
          preInstallPendingRef.current.delete(createdAt);
          setPreInstallPendingCount(preInstallPendingRef.current.size);
        }
      })().catch(() => {
        // ignore
      });
    });
  }

  function openCamera() {
    // Set now so every photo from one trip lands on the same estimate.
    if (!draftId) setDraftId(`${Date.now()}-${Math.random().toString(16).slice(2)}`);
    setCameraOpen(true);
  }

  async function setPreInstallDrawing(idx: number, file: File, ink: PhotoInk, original: string) {
    const createdAt = preInstallPhotos[idx]?.createdAt;
    const change = (update: (p: PreInstallPhoto) => PreInstallPhoto) =>
      setPreInstallPhotos((prev) => prev.map((p, i) => (i === idx && p.createdAt === createdAt ? update(p) : p)));

    const originalBlob = original.startsWith("data:") ? dataUrlToBlob(original) : null;
    const [data, smallOriginal] = await Promise.all([
      photoForStorage(file, MAX_PREINSTALL_PHOTO_CHARS),
      originalBlob && original.length > MAX_PREINSTALL_PHOTO_CHARS
        ? photoForStorage(new File([originalBlob], "original.jpg", { type: originalBlob.type }), MAX_PREINSTALL_PHOTO_CHARS)
        : original
    ]);
    if (!data || !smallOriginal) {
      setSaveError("Couldn't add that drawing. Try drawing it again.");
      return;
    }
    change((p) => ({ ...p, src: data, srcPath: undefined, editedAt: Date.now(), ink: ink.strokes.length ? { ...ink, original: smallOriginal } : null }));

    if (!draftId) return;
    void uploadDraftPhoto({ draftId, file, filename: "drawing.jpg", kind: "preinstall" }).then((res) => {
      if (res.ok) change((p) => (p.src === data ? { ...p, src: res.url, srcPath: res.path } : p));
    });
    if (!originalBlob || !ink.strokes.length) return;
    void uploadDraftPhoto({ draftId, file: originalBlob, filename: "original.jpg", kind: "preinstall" }).then((res) => {
      if (res.ok) change((p) => (p.ink?.original === smallOriginal ? { ...p, ink: { ...p.ink, original: res.url } } : p));
    });
  }

  // Swap the original for a link once it uploads, which keeps the estimate small.
  const inkOriginal = projectPhotoInk?.original;
  useEffect(() => {
    if (!draftId || !inkOriginal?.startsWith("data:")) return;
    const blob = dataUrlToBlob(inkOriginal);
    if (!blob) return;
    let cancelled = false;
    void uploadDraftPhoto({ draftId, file: blob, filename: "original.jpg", kind: "project" }).then((res) => {
      if (cancelled || !res.ok) return;
      setProjectPhotoInk((prev) => (prev?.original === inkOriginal ? { ...prev, original: res.url } : prev));
    });
    return () => {
      cancelled = true;
    };
  }, [draftId, inkOriginal]);

  function sanitizePhotosForStorage(input: {
    projectPhotoDataUrl: string | null;
    preInstallPhotos: PreInstallPhoto[];
  }) {

    const project =
      typeof input.projectPhotoDataUrl === "string" && input.projectPhotoDataUrl.startsWith("data:")
        ? input.projectPhotoDataUrl
        : null;

    const projectOk = project && project.length <= MAX_PROJECT_PHOTO_CHARS ? project : null;

    const cleanedPre = Array.isArray(input.preInstallPhotos)
      ? input.preInstallPhotos.filter((p) => p && typeof (p as any).src === "string" && (p as any).src.startsWith("data:"))
      : [];

    const cappedEach = cleanedPre.filter((p) => String((p as any).src || "").length <= MAX_PREINSTALL_PHOTO_CHARS);
    const outPre: PreInstallPhoto[] = [];
    let total = 0;
    for (const p of cappedEach) {
      const src = String((p as any).src || "");
      if (total + src.length > MAX_TOTAL_PREINSTALL_CHARS) break;
      outPre.push({
        src,
        note: String((p as any).note || ""),
        createdAt: Number((p as any).createdAt) || Date.now(),
        editedAt: p.editedAt,
        ink: p.ink
      });
      total += src.length;
    }
    // Every photo comes first; what's left goes to keeping drawings erasable.
    for (const p of outPre) {
      const size = p.ink?.original.length ?? 0;
      if (total + size > MAX_TOTAL_PREINSTALL_CHARS) p.ink = undefined;
      else total += size;
    }

    return {
      projectPhotoDataUrl: projectOk,
      preInstallPhotos: outPre,
      droppedProject: Boolean(project && !projectOk),
      droppedPreInstallCount: Math.max(0, cleanedPre.length - outPre.length)
    };
  }

  // Photos that haven't uploaded are kept inside the estimate, which has limited room.
  const unsavablePhotos = useMemo(
    () => sanitizePhotosForStorage({ projectPhotoDataUrl: null, preInstallPhotos }).droppedPreInstallCount,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preInstallPhotos]
  );
  const unsavableText = unsavablePhotos
    ? `This estimate is out of room. ${unsavablePhotos === 1 ? "The last photo" : `The last ${unsavablePhotos} photos`} won't be saved unless you remove others.`
    : "";

  function normalizePreInstallPhotos(input: unknown) {
    if (!Array.isArray(input)) return [] as PreInstallPhoto[];

    const out: PreInstallPhoto[] = [];
    for (const v of input) {
      if (typeof v === "string") {
        const src = String(v || "");
        if (!src) continue;
        out.push({ src, srcPath: undefined, note: "", createdAt: Date.now() });
        continue;
      }
      if (v && typeof v === "object") {
        const src = typeof (v as any).src === "string" ? (v as any).src : "";
        if (!src) continue;
        out.push({
          src,
          srcPath: typeof (v as any).srcPath === "string" ? (v as any).srcPath : undefined,
          note: typeof (v as any).note === "string" ? (v as any).note : "",
          createdAt: Number((v as any).createdAt) || Date.now(),
          editedAt: Number((v as any).editedAt) || undefined,
          ink: inkFromStorage((v as any).ink, src)
        });
      }
    }
    return out;
  }

  useEffect(() => {
    let cancelled = false;

    if (projectPhoto) {
      const idForPhoto = draftId || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      if (!draftId) setDraftId(idForPhoto);

      uploadDraftPhoto({ draftId: idForPhoto, file: projectPhoto, filename: (projectPhoto as any)?.name, kind: "project" }).then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setProjectPhotoDataUrl(null);
          setProjectPhotoPath(res.path);
          setProjectPhotoUrl(res.url);
          return;
        }
        fileToCompressedBlob(projectPhoto, 1280, 0.72).then((blob) => {
          if (cancelled) return;
          if (!blob) return;
          uploadDraftPhoto({ draftId: idForPhoto, file: blob, filename: (projectPhoto as any)?.name, kind: "project" }).then((res2) => {
            if (cancelled) return;
            if (!res2.ok) return;
            setProjectPhotoDataUrl(null);
            setProjectPhotoPath(res2.path);
            setProjectPhotoUrl(res2.url);
          });
        });
      });
      return () => {
        cancelled = true;
      };
    }

    if (projectPhotoDataUrl) {
      setProjectPhotoUrl(projectPhotoDataUrl);
      return;
    }

    // An uploaded photo that came with a saved estimate has no local copy.
    setProjectPhotoUrl((prev) => (prev?.startsWith("http") ? prev : null));
    return () => {
      cancelled = true;
    };
  }, [draftId, projectPhoto, projectPhotoDataUrl]);

  useEffect(() => {
    let cancelled = false;
    const data = typeof projectPhotoDataUrl === "string" ? projectPhotoDataUrl : null;
    const needsUpload =
      Boolean(data && data.startsWith("data:")) &&
      Boolean(draftId) &&
      !projectPhotoPath &&
      (!projectPhotoUrl || String(projectPhotoUrl).startsWith("data:"));
    if (!needsUpload) return;

    const blob = dataUrlToBlob(data!);
    if (!blob) return;

    (async () => {
      try {
        const uploaded = await uploadDraftPhoto({
          draftId: String(draftId),
          file: blob,
          filename: "project-photo.jpg",
          kind: "project"
        });
        if (cancelled) return;
        if (!uploaded.ok) return;
        setProjectPhotoPath(uploaded.path);
        setProjectPhotoUrl(uploaded.url);
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [draftId, projectPhotoDataUrl, projectPhotoPath, projectPhotoUrl]);

  useEffect(() => {
    const read = () => {
      if (typeof window === "undefined") return;
      try {
        const q = new URLSearchParams(window.location.search);
        const id = q.get("draft");
        const clone = q.get("clone");
        setDraftParam(id ? String(id) : null);
        setCloneParam(clone ? String(clone) : null);
        setDebugTotals(q.get("debugTotals") === "1");
        setIsAddon(q.get("addon") === "1" && Boolean(id));
      } catch {
        setDraftParam(null);
        setCloneParam(null);
        setDebugTotals(false);
      }
    };
    read();
    if (typeof window === "undefined") return;
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  useEffect(() => {
    const id = draftParam;
    if (!id || resumeOnOpen?.draftParam === id) return;
    void loadDraft(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftParam]);

  useEffect(() => {
    if (!isAddon || !draftParam) return;
    let stopped = false;
    // Kept from before the first change, however many times it's saved.
    const kept = readAddon(draftParam);
    void (kept == null ? priceOf(draftParam) : Promise.resolve(kept)).then((was) => {
      if (stopped) return;
      if (was == null) return setSaveError("Couldn't load what this job costs now. Check your signal and open it again.");
      saveAddon(draftParam, was);
      setAddonWas(was);
    });
    return () => {
      stopped = true;
    };
  }, [draftParam, isAddon]);
  const signAddon = async () => {
    if (await save()) window.location.href = `/estimates/contract?draft=${encodeURIComponent(draftParam || draftId || "")}&sign=1`;
  };

  useEffect(() => {
    const id = cloneParam;
    if (!id || resumeOnOpen?.cloneParam === id) return;
    // Clone-lite: copy only customer fields, segments, and additional services.
    void loadDraftForClone(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloneParam]);

  useEffect(() => {
    clearEstimateResume();
    // The browser brought the page back as it was, so a saved copy is now old.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) clearEstimateResume();
    };
    window.addEventListener("pageshow", onPageShow);
    if (resumeOnOpen) void loadDraft("__resume__", { source: "resume" });
    const stop = resumeOnOpen?.scrollTop ? keepScrollTop(resumeOnOpen.scrollTop) : null;
    return () => {
      stop?.();
      window.removeEventListener("pageshow", onPageShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (resumeOnOpen && (resumeOnOpen.draftParam ?? null) === (draftParam ?? null)) return;
    if (resumeOnOpen && !draftParam) return;
    try {
      const raw = window.localStorage.getItem(unsavedSnapshotKey);
      if (!raw) return;
      const snap = JSON.parse(raw) as any;
      const snapDraftParam = typeof snap?.draftParam === "string" ? String(snap.draftParam) : null;
      const allow = (!draftParam && !snapDraftParam) || (draftParam && snapDraftParam === draftParam);
      if (!allow) return;
      // Skip a snapshot with no meaningful content — it restores nothing useful,
      // but it can wipe a freshly loaded draft if it finishes loading after the
      // draft does (e.g. when remote fetches are unavailable).
      const snapHasContent = Boolean(
        String(snap?.customerName || "").trim() ||
        String(snap?.projectAddress || "").trim() ||
        String(snap?.phoneNumber || "").trim() ||
        String(snap?.email || "").trim() ||
        String(snap?.title || snap?.estimateName || "").trim() ||
        String(snap?.notes || "").trim() ||
        (snap?.selectedStyle && typeof snap.selectedStyle === "object" && String((snap.selectedStyle as any).name || "").trim()) ||
        (snap?.fenceBuilder && typeof snap.fenceBuilder === "object" && Object.keys(snap.fenceBuilder).length > 0) ||
        (Array.isArray(snap?.comboCards) && snap.comboCards.length > 0) ||
        (Array.isArray(snap?.segments) && snap.segments.some((s: any) => (Number(s?.length) || 0) > 0 && !s?.removed)) ||
        (Array.isArray(snap?.items) && snap.items.some((it: any) => (Number(it?.qty) || 0) > 0 || (Number(it?.unitPrice) || 0) > 0))
      );
      if (!snapHasContent) return;
      void loadDraft("__snapshot__", { source: "snapshot" });
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftParam]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!photoViewerSrc) return;
    setPhotoViewerScale(1);
    setPhotoViewerX(0);
    setPhotoViewerY(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPhotoViewerSrc(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [photoViewerSrc]);

  const viewerPointersRef = useRef(new Map<number, { x: number; y: number }>());
  const viewerGestureRef = useRef<{
    startScale: number;
    startX: number;
    startY: number;
    startDist: number;
    startCenter: { x: number; y: number };
  } | null>(null);

  function clamp(n: number, min: number, max: number) {
    return Math.max(min, Math.min(max, n));
  }

  function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  const totals = useMemo(() => computeTotals(items, 0, 0, 0), [items]);
  const materialsSubtotal = useMemo(() => {
    return items
      .filter((i) => i.section === "materials")
      .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
  }, [items]);

  const additionalServicesSubtotal = useMemo(() => {
    const v = items
      .filter((i) => i.section === "additional")
      .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
    return Math.round(v * 100) / 100;
  }, [items]);

  const takeoffMaterialsWithAdditional = useMemo(() => {
    const base = takeoffMaterialsStable;
    const manual = Array.isArray(takeoffManualItems) ? takeoffManualItems : [];
    const addons = Array.isArray(takeoffPerPanelAddons) ? takeoffPerPanelAddons : [];

    const heavyDutyDoubleGateFlipLatchItems: QuoteItem[] = (() => {
      if (selectedFenceType !== "wood") return [];
      const qty = Math.max(0, Math.floor(Number(materialsDetails.heavyDutyDoubleGateFlipLatchQty) || 0));
      if (qty <= 0) return [];
      const unitPrice = 30.98;
      const lineTotal = Math.round((qty * unitPrice) * 100) / 100;
      return [
        {
          id: "heavy_duty_double_gate_flip_latch",
          section: "materials",
          name: "Heavy duty double gate flip latch",
          qty,
          unit: "ea",
          unitPrice,
          lineTotal
        } as any
      ];
    })();

    const heavyDutySlideBoltItems: QuoteItem[] = (() => {
      if (selectedFenceType !== "wood") return [];
      const qty = Math.max(0, Math.floor(Number(materialsDetails.heavyDutySlideBoltQty) || 0));
      if (qty <= 0) return [];
      const unitPrice = 10.98;
      const lineTotal = Math.round((qty * unitPrice) * 100) / 100;
      return [
        {
          id: "heavy_duty_slide_bolt",
          section: "materials",
          name: "Heavy duty slide bolt",
          qty,
          unit: "ea",
          unitPrice,
          lineTotal
        } as any
      ];
    })();

    const concretePostMount4x4Items: QuoteItem[] = (() => {
      if (selectedFenceType !== "wood") return [];
      const qty = Math.max(0, Math.floor(Number(materialsDetails.concretePostMount4x4Qty) || 0));
      if (qty <= 0) return [];
      const unitPrice = 31.86;
      const lineTotal = Math.round((qty * unitPrice) * 100) / 100;
      return [
        {
          id: "concrete_post_mount_4x4",
          section: "materials",
          name: "Concrete 4x4 post mount",
          qty,
          unit: "ea",
          unitPrice,
          lineTotal
        } as any
      ];
    })();

    const segmentLengths = segments
      .filter((s) => !s.removed)
      .map((s) => Number(s.length) || 0)
      .filter((n) => n > 0);

    const centerFt = (() => {
      if (selectedFenceType !== "wood") return null;
      if (selectedStyleKind === "wood_split_rail") return 10;
      if (selectedStyleKind === "wood_wire_mesh") {
        const normalizedWireMeshStyle = String(selectedStyle?.name || "")
          .trim()
          .toLowerCase()
          .replaceAll("/", ":")
          .replaceAll("-", " ")
          .replace(/\s+/g, " ");
        const isFiveQuarterTwoRailMesh = normalizedWireMeshStyle === "5:4 2 rail mesh";
        return isFiveQuarterTwoRailMesh ? 7.5 : 5.5;
      }
      if (useHorizontalCedarTakeoff) return 5.5;
      return 7.5;
    })();

    const panels = (() => {
      const c = Number(centerFt);
      if (!Number.isFinite(c) || c <= 0) return 0;
      if (segmentLengths.length) return segmentLengths.reduce((sum, len) => sum + Math.ceil(len / c), 0);
      const lf = Number(totalLf) || 0;
      return lf > 0 ? Math.ceil(lf / c) : 0;
    })();

    const derivedAddonItems: QuoteItem[] = addons
      .filter((a) => a && typeof a === "object")
      .filter((a) => String(a.desc || "").trim().length > 0)
      .filter(() => panels > 0)
      .map((a) => {
        const qtyPerPanel = Number(a.qtyPerPanel) || 0;
        const unitPrice = Number(a.unitPrice) || 0;
        const computedQty = qtyPerPanel * panels;
        const baseRow = {
          id: String(a.id || ""),
          section: "materials",
          name: String(a.desc || ""),
          qty: computedQty,
          unit: "ea",
          unitPrice,
          lineTotal: Math.round(computedQty * unitPrice * 100) / 100
        } as any;
        const lk = takeoffLineKeyForItem(baseRow);
        const qtyOverride = Number((takeoffQtyOverrides as any)[lk]);
        if (!Number.isFinite(qtyOverride)) return baseRow as any;
        const qty = qtyOverride;
        const lineTotal = Math.round(qty * unitPrice * 100) / 100;
        return { ...(baseRow as any), qty, lineTotal } as any;
      });

    const combinedBase = derivedAddonItems.length ? [...manual, ...derivedAddonItems] : manual;
    const withFlipLatch = heavyDutyDoubleGateFlipLatchItems.length ? [...combinedBase, ...heavyDutyDoubleGateFlipLatchItems] : combinedBase;
    const combined = heavyDutySlideBoltItems.length ? [...withFlipLatch, ...heavyDutySlideBoltItems] : withFlipLatch;
    const withPostMounts = concretePostMount4x4Items.length ? [...combined, ...concretePostMount4x4Items] : combined;
    return withPostMounts.length ? [...base, ...withPostMounts] : base;
  }, [materialsDetails.concretePostMount4x4Qty, materialsDetails.heavyDutyDoubleGateFlipLatchQty, materialsDetails.heavyDutySlideBoltQty, segments, selectedFenceType, selectedStyle?.name, selectedStyleKind, takeoffManualItems, takeoffMaterialsStable, takeoffPerPanelAddons, takeoffQtyOverrides, totalLf, useHorizontalCedarTakeoff]);

  const takeoffPerPanelAddonItems = useMemo(() => {
    const addons = Array.isArray(takeoffPerPanelAddons) ? takeoffPerPanelAddons : [];
    const segmentLengths = segments
      .filter((s) => !s.removed)
      .map((s) => Number(s.length) || 0)
      .filter((n) => n > 0);

    const centerFt = (() => {
      if (selectedFenceType !== "wood") return null;
      if (selectedStyleKind === "wood_split_rail") return 10;
      if (selectedStyleKind === "wood_wire_mesh") {
        const normalizedWireMeshStyle = String(selectedStyle?.name || "")
          .trim()
          .toLowerCase()
          .replaceAll("/", ":")
          .replaceAll("-", " ")
          .replace(/\s+/g, " ");
        const isFiveQuarterTwoRailMesh = normalizedWireMeshStyle === "5:4 2 rail mesh";
        return isFiveQuarterTwoRailMesh ? 7.5 : 5.5;
      }
      if (useHorizontalCedarTakeoff) return 5.5;
      return 7.5;
    })();

    const panels = (() => {
      const c = Number(centerFt);
      if (!Number.isFinite(c) || c <= 0) return 0;
      if (segmentLengths.length) return segmentLengths.reduce((sum, len) => sum + Math.ceil(len / c), 0);
      const lf = Number(totalLf) || 0;
      return lf > 0 ? Math.ceil(lf / c) : 0;
    })();

    return addons
      .filter((a) => a && typeof a === "object")
      .filter((a) => String(a.desc || "").trim().length > 0)
      .filter(() => panels > 0)
      .map((a) => {
        const qtyPerPanel = Number(a.qtyPerPanel) || 0;
        const unitPrice = Number(a.unitPrice) || 0;
        const computedQty = qtyPerPanel * panels;
        const baseRow = {
          id: String(a.id || ""),
          section: "materials",
          name: String(a.desc || ""),
          qty: computedQty,
          unit: "ea",
          unitPrice,
          lineTotal: Math.round(computedQty * unitPrice * 100) / 100
        } as any;
        const lk = takeoffLineKeyForItem(baseRow);
        const qtyOverride = Number((takeoffQtyOverrides as any)[lk]);
        if (!Number.isFinite(qtyOverride)) return baseRow as any;
        const qty = qtyOverride;
        const lineTotal = Math.round(qty * unitPrice * 100) / 100;
        return { ...(baseRow as any), qty, lineTotal } as any;
      });
  }, [segments, selectedFenceType, selectedStyle?.name, selectedStyleKind, takeoffPerPanelAddons, takeoffQtyOverrides, totalLf, useHorizontalCedarTakeoff]);

  const takeoffMaterialsTotal = useMemo(() => {
    const v = takeoffMaterialsWithAdditional.reduce((sum, m) => sum + (Number((m as any).lineTotal) || 0), 0);
    return Math.round(v * 100) / 100;
  }, [takeoffMaterialsWithAdditional]);

  const takeoffMaterialsAndExpensesBaseTotal = useMemo(() => {
    return computeMaterialsAndExpensesTotal(takeoffMaterialsWithAdditional, rates.markup);
  }, [rates.markup, takeoffMaterialsWithAdditional]);

  const takeoffMaterialsAndExpensesTotal = useMemo(() => {
    const v = Number(takeoffMaterialsAndExpensesBaseTotal) || 0;
    return Math.round(v * 100) / 100;
  }, [takeoffMaterialsAndExpensesBaseTotal]);

  const tenPercentDiscountValue = useMemo(() => {
    if (!tenPercentDiscountEnabled) return 0;
    const base = Number(takeoffMaterialsAndExpensesTotal) || 0;
    return Math.round((base * 0.1) * 100) / 100;
  }, [takeoffMaterialsAndExpensesTotal, tenPercentDiscountEnabled]);

  const takeoffMaterialsAndExpensesTotalDiscounted = useMemo(() => {
    const base = Number(takeoffMaterialsAndExpensesTotal) || 0;
    const discount = Number(tenPercentDiscountValue) || 0;
    const v = base - discount;
    return Math.round(v * 100) / 100;
  }, [takeoffMaterialsAndExpensesTotal, tenPercentDiscountValue]);

  const materialsDepositTotal = useMemo(() => {
    const v = Number(takeoffMaterialsAndExpensesTotalDiscounted) || 0;
    return Math.round(v * 100) / 100;
  }, [takeoffMaterialsAndExpensesTotalDiscounted]);

  const removalTotal = useMemo(() => {
    const lf = segments
      .filter((s: any) => Boolean((s as any).removal) || Boolean((s as any).removed))
      .reduce((sum: number, s: any) => sum + (Number(s.length) || 0), 0);
    const v = lf > 0 ? lf * rates.removal : 0;
    return Math.round(v * 100) / 100;
  }, [rates.removal, segments]);

  const removalLf = useMemo(() => {
    const lf = segments
      .filter((s: any) => Boolean((s as any).removal) || Boolean((s as any).removed))
      .reduce((sum: number, s: any) => sum + (Number(s.length) || 0), 0);
    return Math.round(lf * 100) / 100;
  }, [segments]);

  const laborBaseTotal = useMemo(() => {
    const base = items
      .filter((i) => i.section === "labor" && String(i.name || "") === "Days labor")
      .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
    return Math.round(base * 100) / 100;
  }, [items]);

  const laborFeeItems = useMemo(() => {
    return items
      .filter((i) => i.section === "labor" && String(i.name || "") !== "Days labor")
      .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number(i.lineTotal) || 0) * 100) / 100 }))
      .filter((i) => i.lineTotal !== 0);
  }, [items]);

  const additionalFeeItems = useMemo(() => {
    const additional = items
      .filter((i) => i.section === "additional")
      .map((i) => ({ name: String(i.name || ""), lineTotal: Math.round((Number(i.lineTotal) || 0) * 100) / 100 }))
      .filter((i) => i.lineTotal !== 0);
    return [...laborFeeItems, ...additional];
  }, [items, laborFeeItems]);

  const additionalFeesTotal = useMemo(() => {
    const v = additionalFeeItems.reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);
    return Math.round(v * 100) / 100;
  }, [additionalFeeItems]);

  const grandTotal = useMemo(() => {
    const v =
      (Number(materialsDepositTotal) || 0) +
      (Number(laborBaseTotal) || 0) +
      (Number(additionalFeesTotal) || 0) +
      (Number(removalTotal) || 0);
    return Math.round(v * 100) / 100;
  }, [additionalFeesTotal, laborBaseTotal, materialsDepositTotal, removalTotal]);

  const heightFix = wrongHeights.length && Math.abs(grandTotal - savedAluminum!.total) >= 0.01 ? { styles: wrongHeights.join(" and "), was: savedAluminum!.total } : null;

  const sharedTotal = useMemo(() => {
    const lf = Number(totalLf) || 0;
    const sLf = Number(sharedLf) || 0;
    if (lf <= 0 || sLf <= 0) return 0;

    const { baseDepositWithoutGates, sharedSegmentGateDepositTotal } = computeGateAwareMaterialsBreakdown({
      markup: rates.markup,
      materialsDepositTotal,
      tenPercentDiscountEnabled,
      materialItems: takeoffMaterialsWithAdditional,
      segments,
      parties: splitWithNeighborsEnabled && parties.length >= 2 ? parties : [],
      comboCards,
      selectedFenceType,
      selectedStyle,
      materialsDetails
    });

    const ratio = sLf / lf;
    const sharedMaterials = baseDepositWithoutGates * ratio + sharedSegmentGateDepositTotal;
    const sharedLabor = (Number(laborBaseTotal) || 0) * ratio;

    const sharedAdditional = (() => {
      if (splitWithNeighborsEnabled && parties.length >= 2) {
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
      return (Number(additionalFeesTotal) || 0) * ratio;
    })();

    const sharedRemoval = (() => {
      if (splitWithNeighborsEnabled && parties.length >= 2) {
        const validIds = new Set(parties.map((p) => String(p.id || "").trim()).filter(Boolean));
        const sharedRemLf = (Array.isArray(segments) ? segments : [])
          .filter((s: any) => s && !Boolean(s.removed) && (Boolean(s.removal) || Boolean(s.removed)))
          .filter((s: any) => {
            if (String(s.payerType || "").trim() !== "shared") return false;
            const ids = Array.isArray(s.payerPartyIds)
              ? s.payerPartyIds.map((x: any) => String(x || "").trim()).filter((id: string) => validIds.has(id))
              : [];
            return ids.length >= 2;
          })
          .reduce((sum: number, s: any) => sum + (Number(s.length) || 0), 0);
        return sharedRemLf * rates.removal;
      }
      return (Number(removalTotal) || 0) * ratio;
    })();

    return Math.round((sharedMaterials + sharedLabor + sharedAdditional + sharedRemoval) * 100) / 100;
  }, [
    rates.markup,
    rates.removal,
    additionalFeesTotal,
    comboCards,
    items,
    laborBaseTotal,
    materialsDepositTotal,
    materialsDetails,
    parties,
    removalTotal,
    segments,
    selectedFenceType,
    selectedStyle,
    sharedLf,
    splitWithNeighborsEnabled,
    takeoffMaterialsWithAdditional,
    tenPercentDiscountEnabled,
    totalLf
  ]);

  const depositTotal = useMemo(() => {
    return Math.round((Number(materialsDepositTotal) || 0) * 100) / 100;
  }, [materialsDepositTotal]);

  const laborItem = useMemo<QuoteItem>(() => {
    const manualDaysNum = Number(laborManualDays);
    const manualCostNum = Number(laborManualCost);
    const manualDaysOk = laborManualDays.trim() !== "" && Number.isFinite(manualDaysNum);
    const manualCostOk = laborManualCost.trim() !== "" && Number.isFinite(manualCostNum);
    const useManual = manualDaysOk || manualCostOk;

    const autoQty = Number(laborDays) || 0;
    const autoUnitPrice = rates.dayRate;
    const autoLineTotal = Math.round(autoQty * autoUnitPrice * 100) / 100;

    const qty = useManual ? (manualDaysOk ? manualDaysNum : autoQty) : autoQty;
    const lineTotal = useManual
      ? Math.round(((manualCostOk ? manualCostNum : autoLineTotal) || 0) * 100) / 100
      : autoLineTotal;
    const unitPrice = qty > 0 ? Math.round((lineTotal / qty) * 100) / 100 : lineTotal;
    return {
      section: "labor",
      name: "Days labor",
      qty,
      unit: "day",
      unitPrice,
      lineTotal
    };
  }, [laborDays, laborManualCost, laborManualDays, rates.dayRate]);

  const gradingItem = useMemo<QuoteItem>(() => {
    const unitPrice = Number(gradingPrice) || 0;
    const lineTotal = Math.round(unitPrice * 100) / 100;
    return {
      section: "labor",
      name: "Grading",
      qty: 1,
      unit: "ea",
      unitPrice: lineTotal,
      lineTotal
    };
  }, [gradingPrice]);

  const treeRemovalItem = useMemo<QuoteItem>(() => {
    const unitPrice = Number(treeRemovalPrice) || 0;
    const lineTotal = Math.round(unitPrice * 100) / 100;
    return {
      section: "labor",
      name: "Tree removal",
      qty: 1,
      unit: "ea",
      unitPrice: lineTotal,
      lineTotal
    };
  }, [treeRemovalPrice]);

  const surchargeRate = 0.05; // 5%

  const toughDigItem = useMemo<QuoteItem>(() => {
    const lineTotal = toughDigEnabled ? Math.round(laborItem.lineTotal * surchargeRate * 100) / 100 : 0;
    return {
      section: "labor",
      name: "Tough dig (5%)",
      qty: toughDigEnabled ? 1 : 0,
      unit: "ea",
      unitPrice: lineTotal,
      lineTotal
    };
  }, [laborItem.lineTotal, toughDigEnabled]);

  const gradeSurchargeItem = useMemo<QuoteItem>(() => {
    const lineTotal = gradeEnabled ? Math.round(laborItem.lineTotal * surchargeRate * 100) / 100 : 0;
    return {
      section: "labor",
      name: "Steep grade (5%)",
      qty: gradeEnabled ? 1 : 0,
      unit: "ea",
      unitPrice: lineTotal,
      lineTotal
    };
  }, [gradeEnabled, laborItem.lineTotal]);

  const laborDaysTotal = useMemo(() => {
    const v =
      (Number(laborItem.lineTotal) || 0) + (Number(toughDigItem.lineTotal) || 0) + (Number(gradeSurchargeItem.lineTotal) || 0);
    return Math.round(v * 100) / 100;
  }, [gradeSurchargeItem.lineTotal, laborItem.lineTotal, toughDigItem.lineTotal]);

  const stumpGrindingItem = useMemo<QuoteItem>(() => {
    const unitPrice = Number(stumpGrindingPrice) || 0;
    const lineTotal = Math.round(unitPrice * 100) / 100;
    return {
      section: "labor",
      name: "Stump grinding",
      qty: 1,
      unit: "ea",
      unitPrice: lineTotal,
      lineTotal
    };
  }, [stumpGrindingPrice]);

  function recalc(idx: number, patch: Partial<QuoteItem>) {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[idx], ...patch };
      const qty = Number(current.qty) || 0;
      const unitPrice = Number(current.unitPrice) || 0;
      current.lineTotal = Math.round((qty * unitPrice) * 100) / 100;
      next[idx] = current;
      return next;
    });
  }

  function setMaterialStyle(style: { name: string; thumb: string; distributor?: AluminumDistributor; saveThumb?: string }) {
    if (String(style?.name || "").trim().toLowerCase() === "fence builder") {
      setSelectedFenceType("wood");
      setSelectedStyle(style);
      setStylePickerIdx(false);
      return;
    }

    postSizeTouchedRef.current = false;
    setSelectedStyle({ name: style.name, thumb: style.saveThumb ?? style.thumb });

    setMaterialsDetails((p) => ({ ...styleDefaults(style.name), driveGates: p.driveGates, driveGatePrices: p.driveGatePrices, ...(selectedFenceType === "aluminum" ? { aluminumDistributor: style.distributor ?? p.aluminumDistributor } : {}), ...(selectedFenceType === "vinyl" ? { vinylDistributor: p.vinylDistributor } : {}) }));
    setStylePickerIdx(false);
    if (selectedFenceType === "vinyl") changeVinyl(style.name, {});
    if (selectedFenceType === "chainlink") setMaterialsDetails((p) => ({ ...p, chainLink: chainPick(style.name, materialsDetails.chainLink?.custom ? { custom: materialsDetails.chainLink.custom } : null) }));
    if (selectedFenceType === "vinyl" || selectedFenceType === "chainlink") setMaterialsDetailsOpen(true);
  }

  // The same fence from the other distributor, under its name there.
  function pickDistributor(d: AluminumDistributor) {
    const next = selectedStyle ? switchAluminum(selectedStyle.name, materialsDetails, gatesIn(activeCardSegments), d) : null;
    if (!next) return setMaterialsDetails((p) => ({ ...p, aluminumDistributor: d }));
    if (next.lost.length && !window.confirm(`${DISTRIBUTORS[d]} doesn't have ${listWords(next.lost)} in ${next.name}. Switch to the closest they have?`)) return;
    setSelectedStyle({ name: next.name, thumb: d === "afd" ? afdJobPicture(afdStyle(next.name)!) : materialStyles.find((m) => m.type === "aluminum" && m.name === next.name)?.thumb ?? "" });
    setMaterialsDetails(next.details);
  }

  // Which list is showing. A picked fence's own name says whose it is.
  const vinylMakerNow: VinylDistributor = selectedFenceType === "vinyl" && selectedStyle ? (isHomestead(selectedStyle.name) ? "homestead" : "weatherables") : materialsDetails.vinylDistributor ?? "weatherables";
  const [vinylListOf, setVinylListOf] = useState<VinylDistributor | null>(null);
  const vinylList = vinylListOf ?? vinylMakerNow;
  function pickVinylMaker(d: VinylDistributor) {
    setVinylListOf(null);
    if (!selectedStyle) return setMaterialsDetails((p) => ({ ...p, vinylDistributor: d }));
    const next = switchVinyl(selectedStyle.name, materialsDetails, d);
    if (!next) {
      // Nothing like it there, so their styles to pick from.
      setVinylListOf(d);
      return setStylePickerIdx(true);
    }
    if (next.lost.length && !window.confirm(`${VINYL_DISTRIBUTORS[d]} doesn't have ${next.lost.join(" or ")} in ${next.name.replace(/^Homestead /, "")}. Switch to the closest they have?`)) return;
    setSelectedStyle({ name: next.name, thumb: materialStyles.find((m) => m.type === "vinyl" && m.name === next.name)?.thumb ?? "" });
    setMaterialsDetails(next.details as MaterialsDetails);
  }

  const [stylePreview, setStylePreview] = useState<StyleOption | null>(null);
  const afdOptions = useMemo(
    () => AFD_STYLES.map((s): StyleOption => ({ name: s.name, thumb: afdImage(s), distributor: "afd", afd: s, saveThumb: afdJobPicture(s) })),
    []
  );


  const [chainTab, setChainTab] = useState<"residential" | "commercial">("residential");
  const visibleStyleOptions = useMemo((): StyleOption[] => {
    const filtered: StyleOption[] = materialStyles.filter((st) => {
      if (st.type !== selectedFenceType) return false;
      if (selectedFenceType === "chainlink") return chainStyle(st.name)?.group === chainTab;
      if (selectedFenceType !== "vinyl") return true;
      return (st as any).group === vinylStyleTab && isHomestead(st.name) === (vinylList === "homestead");
    });
    if (selectedFenceType === "aluminum") return filtered.map((st) => ({ ...st, distributor: "weatherables" as const }));
    if (selectedFenceType !== "wood") return filtered;
    const fb = filtered.find((s) => String((s as any).name || "").trim().toLowerCase() === "fence builder");
    if (!fb) return filtered;
    return [fb, ...filtered.filter((s) => s !== fb)];
  }, [chainTab, materialStyles, selectedFenceType, vinylList, vinylStyleTab]);

  // Swiping stays in the gallery it was opened from.
  const previewOptions = stylePreview?.afd ? afdOptions : visibleStyleOptions;

  useEffect(() => {
    const open = Boolean(stylePickerIdx || materialsDetailsOpen || measureOpen);
    if (!open) return;

    const scrollY = window.scrollY || 0;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevPosition = body.style.position;
    const prevTop = body.style.top;
    const prevLeft = body.style.left;
    const prevRight = body.style.right;
    const prevWidth = body.style.width;

    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    return () => {
      body.style.overflow = prevOverflow;
      body.style.position = prevPosition;
      body.style.top = prevTop;
      body.style.left = prevLeft;
      body.style.right = prevRight;
      body.style.width = prevWidth;
      window.scrollTo(0, scrollY);
    };
  }, [materialsDetailsOpen, measureOpen, stylePickerIdx]);

  useEffect(() => {
    // Keep generated materials + labor line in sync so totals work.
    setItems((prev) => {
      const manual = prev.filter((it) => it.section !== "materials" && it.section !== "labor");
      const validPartyIds = new Set(
        (Array.isArray(parties) ? parties : [])
          .map((p) => String((p as any)?.id || "").trim())
          .filter((id) => Boolean(id))
      );
      const primaryPartyId = String((Array.isArray(parties) ? parties : [])[0]?.id || "").trim();
      const prevLaborByName = new Map(
        (Array.isArray(prev) ? prev : [])
          .filter((it) => it && typeof it === "object")
          .filter((it: any) => String(it.section || "") === "labor")
          .map((it: any) => [String(it.name || ""), it] as const)
      );
      const mergePayer = (it: QuoteItem) => {
        const prevMatch: any = prevLaborByName.get(String((it as any).name || "")) || null;

        const payerTypeRaw = String(prevMatch?.payerType ?? (it as any).payerType ?? "").trim();
        const payerType: "individual" | "shared" = payerTypeRaw === "shared" ? "shared" : "individual";

        const payerPartyIdRaw = String(prevMatch?.payerPartyId ?? (it as any).payerPartyId ?? "").trim();
        const payerPartyIdsRaw = Array.isArray(prevMatch?.payerPartyIds)
          ? (prevMatch.payerPartyIds as any[]).map((x) => String(x || "").trim())
          : Array.isArray((it as any).payerPartyIds)
            ? (((it as any).payerPartyIds as any[]) || []).map((x) => String(x || "").trim())
            : [];
        const payerPartyIds = payerPartyIdsRaw.filter((id) => validPartyIds.has(id));

        const effectiveType = splitWithNeighborsEnabled ? payerType : undefined;
        const effectivePartyId = validPartyIds.has(payerPartyIdRaw) ? payerPartyIdRaw : primaryPartyId;
        const effectivePartyIds = payerPartyIds.length ? payerPartyIds : undefined;

        return {
          ...(it as any),
          payerType: effectiveType,
          payerPartyId: splitWithNeighborsEnabled ? effectivePartyId : undefined,
          payerPartyIds: splitWithNeighborsEnabled && payerType === "shared" ? (effectivePartyIds as any) : undefined
        } as QuoteItem;
      };
      const laborExtras = [
        toughDigItem,
        gradeSurchargeItem,
        gradingItem,
        treeRemovalItem,
        stumpGrindingItem
      ]
        .map(mergePayer)
        .filter((it) => it.lineTotal !== 0);
      return [...takeoffMaterialsWithAdditional, laborItem, ...laborExtras, ...manual];
    });
  }, [gradeSurchargeItem, gradingItem, laborItem, parties, splitWithNeighborsEnabled, stumpGrindingItem, takeoffMaterialsWithAdditional, toughDigItem, treeRemovalItem]);

  function addItem(section: SectionKey) {
    setItems((prev) => {
      const base = emptyItem(section);
      if (section === "additional" && splitWithNeighborsEnabled) {
        const primaryPartyId = parties[0]?.id || "";
        return [
          ...prev,
          {
            ...base,
            payerType: "individual",
            payerPartyId: primaryPartyId,
            payerPartyIds: undefined
          }
        ];
      }
      return [...prev, base];
    });
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function resetEstimate() {
    clearUnsavedSnapshot();

    const nextComboCardId =
      typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
        ? (crypto as any).randomUUID()
        : `card-${Date.now()}`;

    setEstimateName("");
    setCustomerName("");
    setProjectAddress("");
    setPhoneNumber("");
    setEmail("");
    setSplitWithNeighborsEnabled(false);
    setParties([]);
    setDraftId(null);
    setProjectPhoto(null);
    setProjectPhotoUrl(null);
    setProjectPhotoPath(null);
    setProjectPhotoDataUrl(null);
    setProjectPhotoInk(null);
    setPreInstallPhotos([]);
    setPreInstallRemoved([]);
    setNotePhotoIdx(null);
    preInstallPendingRef.current.clear();
    setPreInstallPendingCount(0);
    setNotes("");
    setLaborDays(0);
    loadedDaysRef.current = null;
    setLaborManualDays("");
    setLaborManualCost("");
    setGradingPrice(0);
    setTreeRemovalPrice(0);
    setToughDigEnabled(false);
    setGradeEnabled(false);
    setStumpGrindingPrice(0);
    setDoubleGateCount(0);
    // Materials and labor rows follow from the fields above.
    setItems((prev) => prev.filter((it) => it.section !== "additional"));
    setItemNumberDrafts({});
    setSaveError(null);
    // Off the saved quote this may have been opened from.
    setDraftParam(null);
    setCloneParam(null);
    window.history.replaceState(null, "", "/estimates");
    setTracePoints([]);
    setTenPercentDiscountEnabled(false);
    setOcrBusy(false);
    setOcrError(null);
    setOcrResults([]);
    setOcrEmpty(false);
    setOcrCenters({});
    setPickOcrForLabel(null);
    setReferenceLength(0);
    setSegments([]);

    setSelectedFenceType("wood");
    setVinylStyleTab("privacy");
    setSelectedStyle(null);
    setMaterialsDetails(DEFAULT_MATERIALS_DETAILS);
    setExtraPosts(0);
    setExtraPostSize(10);
    setComboCards([
      {
        id: nextComboCardId,
        fenceType: "wood",
        vinylStyleTab: "privacy",
        selectedStyle: null,
        materialsDetails: DEFAULT_MATERIALS_DETAILS,
        extraPosts: 0,
        extraPostSize: 10,
        shared: false,
        label: ""
      }
    ]);
    setActiveComboCardId(nextComboCardId);

    startWithTodaysPrices();
    setLoadedStatus("");
    setQuoted(null);
    setSavedAluminum(null);
    setIsUpdated(false);
    setTakeoffUnitPriceOverrides({});
    setTakeoffUnitPriceOverrideDrafts({});

    setTakeoffQtyOverrides({});
    setTakeoffQtyOverrideDrafts({});

    setTakeoffManualItems([]);
    setTakeoffManualDraft({ desc: "", qty: "", unitPrice: "" });

    setTakeoffPerPanelAddons([]);
    setTakeoffPerPanelDraft({ desc: "", qtyPerPanel: "", unitPrice: "" });

    setFenceBuilderOpen(false);
    setFenceBuilder({ version: 1, selectedDesignId: "", designs: [], catalog: [] });
  }

// ...

  async function loadDraftForClone(id: string) {
    let d: any = null;
    try {
      const store = readDraftStore();
      d = (store as any)[id] as any;
    } catch {
      d = null;
    }

    if (!d) {
      try {
        const canon = await fetchCanonicalQuoteById({ quoteId: id });
        if ((canon as any)?.ok && (canon as any)?.quote) {
          d = (canon as any).quote as any;
        }
      } catch {
      }
    }

    if (!d) {
      try {
        const remote = await fetchDraft({ id });
        if (remote.ok && remote.draft) {
          d = remote.draft as any;
        }
      } catch {
      }
    }

    if (!d) return;

    const nextComboCardId =
      typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
        ? (crypto as any).randomUUID()
        : `card-${Date.now()}`;

    restoringRef.current = true;
    nothingEdited();
    setTimeout(() => {
      restoringRef.current = false;
    }, 0);

    setStylePickerIdx(false);
    setMaterialsDetailsOpen(false);
    setDraftId(null);
    setEstimateName("");
    setCustomerName(String(d.customerName ?? ""));
    setProjectAddress(String(d.projectAddress ?? ""));
    setPhoneNumber(String(d.phoneNumber ?? ""));
    setEmail(String(d.email ?? ""));

    setSplitWithNeighborsEnabled(Boolean((d as any).splitWithNeighborsEnabled));
    setParties(Array.isArray((d as any).parties) ? ((d as any).parties as any[]) : []);

    setProjectPhoto(null);
    setProjectPhotoPath(null);
    setProjectPhotoUrl(null);
    setProjectPhotoDataUrl(null);
    setProjectPhotoInk(null);

    setMeasureOpen(false);
    setTracePoints([]);
    setReferenceLength(0);
    setPickOcrForLabel(null);

    setSegments(Array.isArray(d.segments) ? (d.segments as any[]) : []);

    setSelectedFenceType("wood");
    setVinylStyleTab("privacy");
    setSelectedStyle(null);
    setMaterialsDetails(DEFAULT_MATERIALS_DETAILS);
    setExtraPosts(0);
    setComboCards([
      {
        id: nextComboCardId,
        fenceType: "wood",
        vinylStyleTab: "privacy",
        selectedStyle: null,
        materialsDetails: DEFAULT_MATERIALS_DETAILS,
        extraPosts: 0,
        shared: false,
        label: ""
      }
    ]);
    setActiveComboCardId(nextComboCardId);

    startWithTodaysPrices();
    setLoadedStatus("");
    setQuoted(null);
    setSavedAluminum(null);
    setIsUpdated(false);
    setTakeoffUnitPriceOverrides({});
    setTakeoffUnitPriceOverrideDrafts({});

    setTakeoffQtyOverrides({});
    setTakeoffQtyOverrideDrafts({});

    const additionalItems = Array.isArray(d.items)
      ? (d.items as any[]).filter((it) => it && typeof it === "object" && (it as any).section === "additional")
      : [];
    setItems(additionalItems as QuoteItem[]);
  }

  async function loadDraft(id: string, opts?: { source?: "snapshot" | "draft" | "resume" }) {
    // Hold the restore flag for the whole load (including remote fetches) so the
    // debounced unsaved-snapshot writer can't persist a blank form mid-load and
    // later clobber the autofilled fields.
    restoringRef.current = true;
    let d: any = null;
    const source = opts?.source ?? "draft";
    const store = readDraftStore();
    const isLite = (x: any) => {
      if (!x || typeof x !== "object") return true;
      const segs = Array.isArray((x as any).segments) ? ((x as any).segments as any[]) : [];
      const items = Array.isArray((x as any).items) ? ((x as any).items as any[]) : [];
      const cards = Array.isArray((x as any).comboCards) ? ((x as any).comboCards as any[]) : [];
      const fenceBuilder = (x as any).fenceBuilder && typeof (x as any).fenceBuilder === "object" ? (x as any).fenceBuilder : null;

      const hasMeaningfulSegments = segs.some((s) => {
        if (!s || typeof s !== "object") return false;
        if ((s as any).removed) return false;
        const len = Number((s as any).length) || 0;
        return len > 0;
      });
      const hasMeaningfulItems = items.some((it) => it && typeof it === "object" && ((Number((it as any).qty) || 0) > 0 || (Number((it as any).unitPrice) || 0) > 0));
      const hasMeaningfulCards = cards.length > 0 && cards.some((c) => c && typeof c === "object" && Boolean((c as any).selectedStyle));
      const hasMeaningfulFenceBuilder = Boolean(fenceBuilder) && Object.keys(fenceBuilder || {}).length > 0;

      return !(hasMeaningfulSegments || hasMeaningfulItems || hasMeaningfulCards || hasMeaningfulFenceBuilder);
    };
    const ts = (x: any) => {
      const u = Number((x as any)?.updatedAt);
      if (Number.isFinite(u) && u > 0) return u;
      const c = Number((x as any)?.createdAt);
      if (Number.isFinite(c) && c > 0) return c;
      return 0;
    };
    const mergePreferNewer = (local: any, remote: any) => {
      if (!local) return remote;
      if (!remote) return local;
      const lt = ts(local);
      const rt = ts(remote);
      return rt > lt ? { ...(local as any), ...(remote as any) } : { ...(remote as any), ...(local as any) };
    };
    const mergePreferNewerWithTakeoff = (local: any, remote: any) => {
      const merged = mergePreferNewer(local, remote);
      if (!remote || typeof remote !== "object") return merged;
      try {
        const mergedAny: any = merged && typeof merged === "object" ? merged : {};
        const remoteAny: any = remote;

        if ((!Array.isArray(mergedAny.segments) || mergedAny.segments.length === 0) && Array.isArray(remoteAny.segments) && remoteAny.segments.length > 0) {
          mergedAny.segments = remoteAny.segments;
        }
        if ((!Array.isArray(mergedAny.items) || mergedAny.items.length === 0) && Array.isArray(remoteAny.items) && remoteAny.items.length > 0) {
          mergedAny.items = remoteAny.items;
        }
        if ((!Array.isArray(mergedAny.comboCards) || mergedAny.comboCards.length === 0) && Array.isArray(remoteAny.comboCards) && remoteAny.comboCards.length > 0) {
          mergedAny.comboCards = remoteAny.comboCards;
        }
        if (!mergedAny.fenceBuilder && remoteAny.fenceBuilder && typeof remoteAny.fenceBuilder === "object") {
          mergedAny.fenceBuilder = remoteAny.fenceBuilder;
        }
        return mergedAny;
      } catch {
        return merged;
      }
    };
    if (source === "snapshot") {
      try {
        const raw = window.localStorage.getItem(unsavedSnapshotKey);
        d = raw ? (JSON.parse(raw) as any) : null;
      } catch {
        d = null;
      }
    } else if (source === "resume") {
      d = resumeOnOpen;
    } else {
      d = store[id] as any;
    }

    const effectiveId = (() => {
      if (source !== "snapshot") return id;
      if (!d || typeof d !== "object") return "";
      const p = typeof (d as any).draftParam === "string" ? String((d as any).draftParam) : "";
      if (p) return p;
      const did = typeof (d as any).draftId === "string" ? String((d as any).draftId) : "";
      return did;
    })();

    const storageId = source === "resume" ? "" : source === "snapshot" ? String(effectiveId || "") : String(id || "");

    if (storageId && storageId !== "__snapshot__") {
      try {
        hydratingRemoteRef.current = true;
        // The canonical copy can be missing photos that the full draft has.
        const [canon, full] = await Promise.all([
          fetchCanonicalQuoteById({ quoteId: storageId }),
          fetchDraft({ id: storageId }).catch(() => null)
        ]);
        if ((canon as any)?.ok && (canon as any)?.quote) {
          const photos = combinePreInstall(d, full?.ok ? full.draft : null, (canon as any).quote, store[storageId]);
          const merged = { ...mergePreferNewerWithTakeoff(d, (canon as any).quote), ...photos };
          d = merged;
          try {
            const prev = store[storageId] as any;
            if (prev && typeof prev === "object") {
              const merged2: any = { ...prev, ...merged };

              // Guardrails: don't let a remote draft that is missing task-related fields wipe out
              // locally-entered task data.
              if ((merged as any).jobTasks == null && (prev as any).jobTasks != null) merged2.jobTasks = (prev as any).jobTasks;
              if ((merged as any).jobTaskSnooze == null && (prev as any).jobTaskSnooze != null) merged2.jobTaskSnooze = (prev as any).jobTaskSnooze;
              if ((merged as any).jobTaskLabels == null && (prev as any).jobTaskLabels != null) merged2.jobTaskLabels = (prev as any).jobTaskLabels;
              if ((merged as any).jobTaskHidden == null && (prev as any).jobTaskHidden != null) merged2.jobTaskHidden = (prev as any).jobTaskHidden;
              if ((merged as any).jobCustomTasks == null && (prev as any).jobCustomTasks != null) merged2.jobCustomTasks = (prev as any).jobCustomTasks;

              store[storageId] = merged2;
              d = merged2;
            } else {
              store[storageId] = merged;
            }
            writeDraftStore(store);
          } catch {
          }
        }
      } catch {
      }
      hydratingRemoteRef.current = false;
    }

    if (storageId && storageId !== "__snapshot__" && (!d || isLite(d))) {
      try {
        hydratingRemoteRef.current = true;
        const remote = await fetchDraft({ id: storageId });
        if (remote.ok && remote.draft) {
          const merged = mergePreferNewerWithTakeoff(d, remote.draft as any);
          d = merged;
          try {
            const prev = store[storageId] as any;
            if (prev && typeof prev === "object") {
              const merged2: any = { ...prev, ...merged };
              if ((merged as any).jobTasks == null && (prev as any).jobTasks != null) merged2.jobTasks = (prev as any).jobTasks;
              if ((merged as any).jobTaskSnooze == null && (prev as any).jobTaskSnooze != null) merged2.jobTaskSnooze = (prev as any).jobTaskSnooze;
              if ((merged as any).jobTaskLabels == null && (prev as any).jobTaskLabels != null) merged2.jobTaskLabels = (prev as any).jobTaskLabels;
              if ((merged as any).jobTaskHidden == null && (prev as any).jobTaskHidden != null) merged2.jobTaskHidden = (prev as any).jobTaskHidden;
              if ((merged as any).jobCustomTasks == null && (prev as any).jobCustomTasks != null) merged2.jobCustomTasks = (prev as any).jobCustomTasks;
              store[storageId] = merged2;
              d = merged2;
            } else {
              store[storageId] = merged;
            }
            writeDraftStore(store);
          } catch {
          }
        }
      } catch {
      }
      hydratingRemoteRef.current = false;
    }
    if (!d) {
      restoringRef.current = false;
      return;
    }

    restoringRef.current = true;
    // With a date, the saved one was put over the copy, so there's nothing of it left to save.
    nothingEdited(source !== "draft" && Boolean(d.isEdited) && !d.updatedAt);
    setTimeout(() => {
      restoringRef.current = false;
    }, 0);

    setStylePickerIdx(false);
    setMaterialsDetailsOpen(false);
    setMeasureOpen(false);

    const snapDraftId = source !== "draft" && typeof (d as any).draftId === "string" ? String((d as any).draftId) : null;
    setDraftId(source === "draft" ? id : snapDraftId);
    setEstimateName(String((d as any).title ?? (d as any).estimateName ?? ""));
    setCustomerName(String(d.customerName ?? ""));
    setProjectAddress(String(d.projectAddress ?? ""));
    setPhoneNumber(String(d.phoneNumber ?? ""));
    setEmail(String(d.email ?? ""));

    const nextSplitEnabled = Boolean((d as any).splitWithNeighborsEnabled);
    const nextPartiesRaw = Array.isArray((d as any).parties) ? ((d as any).parties as any[]) : [];
    const nextParties = nextPartiesRaw
      .filter((p) => p && typeof p === "object")
      .map((p) => ({
        id: String((p as any).id || "").trim(),
        name: String((p as any).name || ""),
        phone: typeof (p as any).phone === "string" ? String((p as any).phone || "") : undefined,
        email: typeof (p as any).email === "string" ? String((p as any).email || "") : undefined
      }))
      .filter((p) => Boolean(p.id));
    const primaryPartyId = (() => {
      const existing = nextParties[0];
      if (existing?.id) return existing.id;
      const pid =
        typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
          ? (crypto as any).randomUUID()
          : `party-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      return pid;
    })();
    const primaryPartyName = String(d.customerName ?? "") || "";
    const effectiveParties = nextSplitEnabled
      ? (nextParties.length
        ? nextParties
        : ([{ id: primaryPartyId, name: primaryPartyName }] as Party[]))
      : nextParties;
    setSplitWithNeighborsEnabled(nextSplitEnabled);
    setParties(effectiveParties);
    setProjectPhoto(null);
    setProjectPhotoPath(typeof (d as any).projectPhotoPath === "string" ? (d as any).projectPhotoPath : null);
    const loadedUrl = typeof (d as any).projectPhotoUrl === "string" ? (d as any).projectPhotoUrl : null;
    const loadedData = typeof (d as any).projectPhotoDataUrl === "string" ? (d as any).projectPhotoDataUrl : null;
    setProjectPhotoDataUrl(loadedData && loadedData.startsWith("data:") ? loadedData : null);
    const loadedPhoto = loadedUrl || (loadedData && loadedData.startsWith("data:") ? loadedData : null);
    setProjectPhotoUrl(loadedPhoto);
    const loadedInk = inkFromStorage((d as any).projectPhotoInk, loadedPhoto);
    setProjectPhotoInk(loadedInk);
    // Copies trimmed for the lists leave the strokes out; the full draft has them.
    const loadedPreInstall = normalizePreInstallPhotos((d as any).preInstallPhotos);
    const mayLackInk = (loadedPhoto && !loadedInk) || loadedPreInstall.some((p) => !p.ink);
    if (mayLackInk && storageId && storageId !== "__snapshot__") {
      void fetchDraft({ id: storageId }).then((res) => {
        const full = res.ok ? normalizePreInstallPhotos((res.draft as any)?.preInstallPhotos).filter((p) => p.ink) : [];
        if (full.length)
          setPreInstallPhotos((prev) => prev.map((p) => (p.ink ? p : { ...p, ink: full.find((f) => f.src === p.src)?.ink ?? p.ink })));
        const ink = res.ok ? inkFromStorage((res.draft as any)?.projectPhotoInk, loadedPhoto) : null;
        if (ink && projectPhotoUrlRef.current === loadedPhoto) setProjectPhotoInk((prev) => prev ?? ink);
      });
    }
    d = withoutDoubledStiffeners(withTheirNames(d));
    setTenPercentDiscountEnabled(Boolean((d as any).tenPercentDiscountEnabled));
    // Restore combo cards (if present). Falls back to legacy single-card fields.
    const incomingCardsRaw = (d as any).comboCards;
    const incomingActiveIdRaw = (d as any).activeComboCardId;
    const hasComboCards = Array.isArray(incomingCardsRaw) && incomingCardsRaw.length > 0;
    if (hasComboCards) {
      const legacyConcreteMix = (d as any)?.materialsDetails?.concreteMix === "fast_set" ? "fast_set" : "standard";
      const normalizedCards = incomingCardsRaw
        .filter((c: any) => c && typeof c === "object")
        .map((c: any, idx: number) => {
          const cid = typeof c.id === "string" && c.id ? c.id : `card-${Date.now()}-${idx}`;
          const fenceType = (c.fenceType ?? "wood") as "wood" | "vinyl" | "aluminum" | "chainlink";
          const vinylStyleTab = (c.vinylStyleTab ?? "privacy") as "privacy" | "semi-privacy" | "pool" | "picket" | "horse";
          const selectedStyle = c.selectedStyle && typeof c.selectedStyle === "object" && typeof c.selectedStyle.name === "string" && typeof c.selectedStyle.thumb === "string"
            ? { name: c.selectedStyle.name, thumb: c.selectedStyle.thumb }
            : null;
          const materialsDetailsBase = (c.materialsDetails && typeof c.materialsDetails === "object")
            ? ({ ...DEFAULT_MATERIALS_DETAILS, ...(c.materialsDetails as any) } as MaterialsDetails)
            : DEFAULT_MATERIALS_DETAILS;
          const concreteMix = (c as any)?.materialsDetails?.concreteMix === "fast_set" ? "fast_set" : legacyConcreteMix;
          const materialsDetails = { ...materialsDetailsBase, concreteMix } as MaterialsDetails;
          const extraPosts = Number(c.extraPosts) || 0;
          const extraPostSizeRaw = Number((c as any).extraPostSize);
          const extraPostSize = Number.isFinite(extraPostSizeRaw) ? extraPostSizeRaw : 10;
          const shared = typeof c.shared === "boolean" ? c.shared : false;
          const label = typeof (c as any).label === "string" ? String((c as any).label) : "";
          return { id: cid, fenceType, vinylStyleTab, selectedStyle, materialsDetails, extraPosts, extraPostSize, shared, label };
        });

      const normalizedActiveId =
        typeof incomingActiveIdRaw === "string" && normalizedCards.some((c: any) => c.id === incomingActiveIdRaw)
          ? incomingActiveIdRaw
          : normalizedCards[0].id;

      setComboCards(normalizedCards);
      setActiveComboCardId(normalizedActiveId);

      const active = normalizedCards.find((c: any) => c.id === normalizedActiveId) || normalizedCards[0];
      if (active) {
        setSelectedFenceType(active.fenceType);
        setVinylStyleTab(active.vinylStyleTab);
        setSelectedStyle(active.selectedStyle);
        setMaterialsDetails(active.materialsDetails);
        setExtraPosts(Number(active.extraPosts) || 0);
        setExtraPostSize(Number.isFinite(Number((active as any).extraPostSize)) ? Number((active as any).extraPostSize) : 10);
      }
    } else {
      const fenceType = (d.selectedFenceType ?? "wood") as "wood" | "vinyl" | "aluminum" | "chainlink";
      setSelectedFenceType(fenceType);

      const rawStyle = (d as any).selectedStyle;
      const rawName =
        typeof rawStyle === "string"
          ? rawStyle
          : rawStyle && typeof rawStyle === "object" && typeof rawStyle.name === "string"
            ? rawStyle.name
            : null;

      const resolved = rawName
        ? materialStyles.find((st) => st.type === fenceType && st.name === rawName) ?? materialStyles.find((st) => st.name === rawName)
        : null;

      setSelectedStyle(
        resolved
          ? { name: resolved.name, thumb: resolved.thumb }
          : (rawStyle && typeof rawStyle === "object" && typeof rawStyle.name === "string" && typeof rawStyle.thumb === "string")
            ? { name: rawStyle.name, thumb: rawStyle.thumb }
            : null
      );
      setExtraPosts(Number((d as any).extraPosts) || 0);
      setExtraPostSize(Number.isFinite(Number((d as any).extraPostSize)) ? Number((d as any).extraPostSize) : 10);
    }

    if (!hasComboCards && d.materialsDetails && typeof d.materialsDetails === "object") {
      const dd = d.materialsDetails as any;
      const woodType = (dd.woodType === "Cedar" || dd.woodType === "Rough sawn cedar" || dd.woodType === "Cedar tone" || dd.woodType === "Pressure treated")
        ? dd.woodType
        : "Pressure treated";

      const horizontalCedarBoardProfile = dd.horizontalCedarBoardProfile === "1x6" || dd.horizontalCedarBoardProfile === "5/4"
        ? dd.horizontalCedarBoardProfile
        : "5/4";

      const horizontalCedarBoardMaterial =
        dd.horizontalCedarBoardMaterial === "5/4 cedar" ||
        dd.horizontalCedarBoardMaterial === "1x6 cedar" ||
        dd.horizontalCedarBoardMaterial === "CedarTone" ||
        dd.horizontalCedarBoardMaterial === "Pressure Treated"
          ? dd.horizontalCedarBoardMaterial
          : "5/4 cedar";

      const shadowboxBoardMaterial = dd.shadowboxBoardMaterial === "Cedar" || dd.shadowboxBoardMaterial === "Rough sawn cedar" || dd.shadowboxBoardMaterial === "Pressure Treated"
        ? dd.shadowboxBoardMaterial
        : "Pressure Treated";

      const wireMeshCornerBoardsOverride = Number.isFinite(Number(dd.wireMeshCornerBoardsOverride))
        ? Math.max(-1, Math.floor(Number(dd.wireMeshCornerBoardsOverride)))
        : -1;
      const wireMeshVerticalBoardsOverride = Number.isFinite(Number(dd.wireMeshVerticalBoardsOverride))
        ? Math.max(-1, Math.floor(Number(dd.wireMeshVerticalBoardsOverride)))
        : -1;

      const railMaterial = (dd.railMaterial === "Cedar" || dd.railMaterial === "Rough sawn cedar" || dd.railMaterial === "Cedar tone" || dd.railMaterial === "Pressure treated")
        ? dd.railMaterial
        : woodType;
      const picketMaterial = (
        dd.picketMaterial === "Cedar" ||
        dd.picketMaterial === "Rough sawn cedar" ||
        dd.picketMaterial === "Rough sawn cedar 5/8" ||
        dd.picketMaterial === "Rough sawn cedar 3/4" ||
        dd.picketMaterial === "Cedar tone" ||
        dd.picketMaterial === "Pressure treated"
      )
        ? dd.picketMaterial
        : woodType;
      const trimMaterial = (dd.trimMaterial === "Cedar" || dd.trimMaterial === "Rough sawn cedar" || dd.trimMaterial === "Cedar tone" || dd.trimMaterial === "Pressure treated")
        ? dd.trimMaterial
        : woodType;
      const twoByTwoMaterial = (dd.twoByTwoMaterial === "Cedar" || dd.twoByTwoMaterial === "Rough sawn cedar" || dd.twoByTwoMaterial === "Cedar tone" || dd.twoByTwoMaterial === "Pressure treated")
        ? dd.twoByTwoMaterial
        : woodType;
      const splitRailMaterial = (dd.splitRailMaterial === "Cedar tone" || dd.splitRailMaterial === "Pressure treated")
        ? dd.splitRailMaterial
        : "Pressure treated";

      const postType = (dd.postType === "Cedar" || dd.postType === "Rough sawn cedar" || dd.postType === "Cedar tone" || dd.postType === "Pressure treated")
        ? dd.postType
        : "Pressure treated";

      let postCaps = typeof dd.postCaps === "boolean" ? dd.postCaps : false;
      let topCaps = typeof (dd as any).topCaps === "boolean" ? (dd as any).topCaps : Boolean(dd.topCap);
      if (postCaps && topCaps) {
        topCaps = false;
      }
      const arbor = typeof dd.arbor === "boolean" ? dd.arbor : String(dd.arbor).toLowerCase() === "yes";

      const splitRailRails = dd.splitRailRails === 2 || dd.splitRailRails === 3
        ? dd.splitRailRails
        : 3;
      const splitRailWireMesh = typeof dd.splitRailWireMesh === "boolean" ? dd.splitRailWireMesh : false;
      const fourRailPoplarWireMesh = typeof dd.fourRailPoplarWireMesh === "boolean" ? dd.fourRailPoplarWireMesh : false;
      const fourRailPoplarPostCaps = typeof dd.fourRailPoplarPostCaps === "boolean" ? dd.fourRailPoplarPostCaps : false;
      const fourRailPoplarThreeRail = typeof dd.fourRailPoplarThreeRail === "boolean" ? dd.fourRailPoplarThreeRail : false;
      const fourRailWireMeshWireMesh = typeof dd.fourRailWireMeshWireMesh === "boolean" ? dd.fourRailWireMeshWireMesh : false;
      const fourRailWireMeshPostCaps = typeof dd.fourRailWireMeshPostCaps === "boolean" ? dd.fourRailWireMeshPostCaps : false;
      const fourRailWireMeshThreeRail = typeof dd.fourRailWireMeshThreeRail === "boolean" ? dd.fourRailWireMeshThreeRail : false;
      const splitRailCornerPosts = Number.isFinite(Number(dd.splitRailCornerPosts))
        ? Math.max(0, Math.floor(Number(dd.splitRailCornerPosts)))
        : 0;
      const splitRailEndPosts = Number.isFinite(Number(dd.splitRailEndPosts))
        ? Math.max(0, Math.floor(Number(dd.splitRailEndPosts)))
        : 0;
      const pictureFrameTrimPieces = (dd.pictureFrameTrimPieces === 2 || dd.pictureFrameTrimPieces === 3)
        ? dd.pictureFrameTrimPieces
        : 3;
      const pictureFrameTrimMaterial = (dd.pictureFrameTrimMaterial === "Cedar" || dd.pictureFrameTrimMaterial === "Rough sawn cedar" || dd.pictureFrameTrimMaterial === "Cedar tone" || dd.pictureFrameTrimMaterial === "Pressure treated")
        ? dd.pictureFrameTrimMaterial
        : woodType;
      const takeoffPreset = dd.takeoffPreset === "horizontal_cedar" || dd.takeoffPreset === "standard"
        ? dd.takeoffPreset
        : "standard";
      const horizontalCedarVerticals = typeof dd.horizontalCedarVerticals === "boolean" ? dd.horizontalCedarVerticals : false;
      const horizontalCedarCornerAdjust = Number.isFinite(Number(dd.horizontalCedarCornerAdjust))
        ? Number(dd.horizontalCedarCornerAdjust)
        : 0;

      const railEndBracketPacks = Number.isFinite(Number(dd.railEndBracketPacks))
        ? Math.max(0, Math.floor(Number(dd.railEndBracketPacks)))
        : (typeof dd.railEndBrackets === "boolean" ? (dd.railEndBrackets ? 1 : 0) : 0);

      const heavyDutyDoubleGateFlipLatchQty = Number.isFinite(Number((dd as any).heavyDutyDoubleGateFlipLatchQty))
        ? Math.max(0, Math.floor(Number((dd as any).heavyDutyDoubleGateFlipLatchQty)))
        : 0;

      const heavyDutySlideBoltQty = Number.isFinite(Number((dd as any).heavyDutySlideBoltQty))
        ? Math.max(0, Math.floor(Number((dd as any).heavyDutySlideBoltQty)))
        : 0;

      const mansfieldWalkGateOptions = Array.isArray(dd.mansfieldWalkGateOptions)
        ? dd.mansfieldWalkGateOptions.map((x: any) => String(x))
        : [];
      const mansfieldDoubleGateOptions = Array.isArray(dd.mansfieldDoubleGateOptions)
        ? dd.mansfieldDoubleGateOptions.map((x: any) => String(x))
        : [];
      const atlanticWalkGateOptions = Array.isArray(dd.atlanticWalkGateOptions)
        ? dd.atlanticWalkGateOptions.map((x: any) => String(x))
        : [];
      const atlanticDoubleGateOptions = Array.isArray(dd.atlanticDoubleGateOptions)
        ? dd.atlanticDoubleGateOptions.map((x: any) => {
          const v = String(x);
          return v === "double_60_4_arched" ? "double_60_4" : v;
        })
        : [];
      const pacificWalkGateOptions = Array.isArray(dd.pacificWalkGateOptions)
        ? dd.pacificWalkGateOptions.map((x: any) => String(x))
        : [];
      const pacificDoubleGateOptions = Array.isArray(dd.pacificDoubleGateOptions)
        ? dd.pacificDoubleGateOptions.map((x: any) => String(x))
        : [];
      const toledoWalkGateOptions = Array.isArray(dd.toledoWalkGateOptions)
        ? dd.toledoWalkGateOptions.map((x: any) => {
          const v = String(x);
          if (v === "walk_48_5_arched") return "walk_48_5";
          if (v === "walk_60_5_arched") return "walk_60_5";
          return v;
        })
        : [];
      const toledoDoubleGateOptions = Array.isArray(dd.toledoDoubleGateOptions)
        ? dd.toledoDoubleGateOptions.map((x: any) => {
          const v = String(x);
          if (v === "double_60_4_arched") return "double_60_4";
          if (v === "double_60_5_arched") return "double_60_5";
          return v;
        })
        : [];
      const vinylColor = typeof dd.vinylColor === "string" ? dd.vinylColor : "White";
      const vinylPanelWidthFt = Number.isFinite(Number(dd.vinylPanelWidthFt)) ? Number(dd.vinylPanelWidthFt) : 6;
      const vinylPanelHeightFt = Number.isFinite(Number(dd.vinylPanelHeightFt)) ? Number(dd.vinylPanelHeightFt) : 6;
      const vinylCornerPosts = Number.isFinite(Number(dd.vinylCornerPosts))
        ? Math.max(0, Math.floor(Number(dd.vinylCornerPosts)))
        : (typeof dd.vinylCornerPosts === "boolean" ? (dd.vinylCornerPosts ? 1 : 0) : 0);
      const vinylEndPosts = Number.isFinite(Number(dd.vinylEndPosts))
        ? Math.max(0, Math.floor(Number(dd.vinylEndPosts)))
        : (typeof dd.vinylEndPosts === "boolean" ? (dd.vinylEndPosts ? 1 : 0) : 0);
      const vinylBlankPosts = Number.isFinite(Number(dd.vinylBlankPosts))
        ? Math.max(0, Math.floor(Number(dd.vinylBlankPosts)))
        : (typeof dd.vinylBlankPosts === "boolean" ? (dd.vinylBlankPosts ? 1 : 0) : 0);
      const vinylThreeWayPosts = Number.isFinite(Number(dd.vinylThreeWayPosts))
        ? Math.max(0, Math.floor(Number(dd.vinylThreeWayPosts)))
        : (typeof dd.vinylThreeWayPosts === "boolean" ? (dd.vinylThreeWayPosts ? 1 : 0) : 0);
      const vinylPostStiffeners = Number.isFinite(Number(dd.vinylPostStiffeners))
        ? Math.max(0, Math.floor(Number(dd.vinylPostStiffeners)))
        : (typeof dd.vinylPostStiffeners === "boolean" ? (dd.vinylPostStiffeners ? 1 : 0) : 0);
      const mansfieldBlankGatePost = typeof dd.mansfieldBlankGatePost === "boolean" ? dd.mansfieldBlankGatePost : false;
      const concreteMix = dd.concreteMix === "fast_set" ? "fast_set" : "standard";

      setMaterialsDetails((prev) => ({
        ...prev,
        vinylParts: {},
        vinylGateStyles: {},
        vinylCap: "Pyramid",
        vinylGatesAssembled: false,
        driveGates: {},
        driveGatePrices: {},
        chainLink: null,
        ...dd,
        woodType,
        railMaterial,
        picketMaterial,
        trimMaterial,
        twoByTwoMaterial,
        horizontalCedarBoardProfile,
        horizontalCedarBoardMaterial,
        shadowboxBoardMaterial,
        wireMeshCornerBoardsOverride,
        wireMeshVerticalBoardsOverride,
        postType,
        postCaps,
        topCaps,
        arbor,
        splitRailRails,
        splitRailWireMesh,
        splitRailMaterial,
        fourRailPoplarWireMesh,
        fourRailPoplarPostCaps,
        fourRailPoplarThreeRail,
        fourRailPoplarBoards: dd.fourRailPoplarBoards === true,
        fourRailPoplarNails: dd.fourRailPoplarNails === true,
        fourRailWireMeshWireMesh,
        fourRailWireMeshPostCaps,
        fourRailWireMeshThreeRail,
        splitRailCornerPosts,
        splitRailEndPosts,
        pictureFrameTrimPieces,
        pictureFrameTrimMaterial,
        takeoffPreset,
        horizontalCedarVerticals,
        horizontalCedarCornerAdjust,
        railEndBracketPacks,
        heavyDutyDoubleGateFlipLatchQty,
        heavyDutySlideBoltQty,
        concreteMix,
        mansfieldWalkGateOptions,
        mansfieldDoubleGateOptions,
        atlanticWalkGateOptions,
        atlanticDoubleGateOptions,
        pacificWalkGateOptions,
        pacificDoubleGateOptions,
        toledoWalkGateOptions,
        toledoDoubleGateOptions,
        vinylColor,
        vinylPanelWidthFt,
        vinylPanelHeightFt,
        vinylCornerPosts,
        vinylEndPosts,
        vinylBlankPosts,
        vinylThreeWayPosts,
        vinylPostStiffeners,
        vinylStiffenersAreExtra: true,
        mansfieldBlankGatePost
      }));
    }
    setLoadedStatus(String((d as any).loadedStatus ?? d.status ?? ""));
    {
      const names = (Array.isArray((d as any).takeoffMaterials) ? (d as any).takeoffMaterials : []).map((m: any) => String(m?.name || "")).filter((n: string) => matchOf(n));
      setSavedAluminum((d as any).savedAluminum ?? (names.length && Number(d.totals?.total) > 0 ? { names, total: Number(d.totals?.total) } : null));
    }
    {
      const incoming = savedPrices(d);
      const patch: Record<string, number> = {};
      for (const [k, v] of Object.entries(incoming)) {
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        // Prevent older drafts from wiping newer default prices.
        // If the incoming value is 0, only apply it when the current value is also 0/empty.
        if (n === 0 && !isRate(k) && Number(materialUnitPrices[k] ?? 0) !== 0) continue;
        patch[k] = n;
      }
      draftPricesRef.current = patch;
      rebuildMaterialUnitPrices();
      // Kept through leaving the page and coming back, so they can still be put back.
      setIsUpdated(Boolean((d as any).quoted) && !Object.keys({ ...patch, ...(d as any).quoted.prices }).every((k) => patch[k] === (d as any).quoted.prices[k]));
      setQuoted((d as any).quoted ?? {
        prices: patch,
        typed: numbersIn((d as any).takeoffUnitPriceOverrides),
        byHand: Object.fromEntries((Array.isArray(d.takeoffManualItems) ? d.takeoffManualItems : []).map((m: any) => [String(m?.id || m?.name), Number(m?.unitPrice) || 0]))
      });
    }

    if ((d as any).takeoffUnitPriceOverrides && typeof (d as any).takeoffUnitPriceOverrides === "object") {
      setTakeoffUnitPriceOverrides(() => {
        const incoming = (d as any).takeoffUnitPriceOverrides as Record<string, any>;
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(incoming)) {
          const n = Number(v);
          if (!Number.isFinite(n)) continue;
          out[String(k)] = n;
        }
        return out;
      });
    } else {
      setTakeoffUnitPriceOverrides({});
    }
    setTakeoffUnitPriceOverrideDrafts({});

    if ((d as any).takeoffQtyOverrides && typeof (d as any).takeoffQtyOverrides === "object") {
      setTakeoffQtyOverrides(() => {
        const incoming = (d as any).takeoffQtyOverrides as Record<string, any>;
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(incoming)) {
          const n = Number(v);
          if (!Number.isFinite(n)) continue;
          out[String(k)] = n;
        }
        return out;
      });
    } else {
      setTakeoffQtyOverrides({});
    }
    setTakeoffQtyOverrideDrafts({});

    setTakeoffManualItems(
      Array.isArray((d as any).takeoffManualItems)
        ? (((d as any).takeoffManualItems as any[]) as QuoteItem[]).filter((x) => x && typeof x === "object")
        : []
    );
    setTakeoffManualDraft((d as any).takeoffManualDraft ?? { desc: "", qty: "", unitPrice: "" });

    setTakeoffPerPanelAddons(
      Array.isArray((d as any).takeoffPerPanelAddons)
        ? (((d as any).takeoffPerPanelAddons as any[]) as Array<{ id: string; desc: string; qtyPerPanel: number; unitPrice: number }>).filter((x) => x && typeof x === "object")
        : []
    );

    if ((d as any).fenceBuilder && typeof (d as any).fenceBuilder === "object") {
      const fb = (d as any).fenceBuilder as any;
      const version = fb.version === 1 ? 1 : 1;
      const selectedDesignId = typeof fb.selectedDesignId === "string" ? fb.selectedDesignId : "";
      const designs = Array.isArray(fb.designs)
        ? fb.designs.filter((x: any) => x && typeof x === "object")
        : [];
      const catalog = Array.isArray(fb.catalog)
        ? fb.catalog.filter((x: any) => x && typeof x === "object")
        : [];
      setFenceBuilder({ version, selectedDesignId, designs, catalog } as any);
    }
    setTakeoffPerPanelDraft({ desc: "", qtyPerPanel: "", unitPrice: "" });
    setLaborDays(pricedDays(d));
    loadedDaysRef.current = d;
    setLaborManualDays(String((d as any).laborManualDays ?? ""));
    setLaborManualCost(String((d as any).laborManualCost ?? ""));
    setGradingPrice(Number(d.gradingPrice ?? 0));
    setTreeRemovalPrice(Number(d.treeRemovalPrice ?? 0));
    setToughDigEnabled(typeof d.toughDigEnabled === "boolean" ? d.toughDigEnabled : Number(d.toughDigFee ?? 0) > 0);
    setGradeEnabled(typeof d.gradeEnabled === "boolean" ? d.gradeEnabled : false);
    setStumpGrindingPrice(Number(d.stumpGrindingPrice ?? 0));
    setDoubleGateCount(Number(d.doubleGateCount ?? 0));
    setReferenceLength(Number(d.referenceLength ?? 0));
    setNotes(String(d.notes ?? ""));
    setPreInstallPhotos(loadedPreInstall);
    setPreInstallRemoved(Array.isArray((d as any).preInstallRemoved) ? (d as any).preInstallRemoved : []);
    setSegments(
      Array.isArray(d.segments)
        ? d.segments.map((s: any) => {
            const legacyGate = Boolean(s?.gate);
            const gateType = (s?.gateType === "walk" || s?.gateType === "double" || s?.gateType === "none")
              ? s.gateType
              : (legacyGate ? "walk" : "none");
            const cardId = (s?.cardId === null || typeof s?.cardId === "string") ? s.cardId : null;
            const legacyRemoved = Boolean(s?.removed);
            const removal = Boolean((s as any).removal) || legacyRemoved;
            const payerType = String((s as any).payerType || "").trim() === "shared" ? ("shared" as const) : ("individual" as const);
            const payerPartyId = typeof (s as any).payerPartyId === "string" ? String((s as any).payerPartyId) : "";
            const payerPartyIdsRaw = Array.isArray((s as any).payerPartyIds) ? ((s as any).payerPartyIds as any[]) : [];
            const payerPartyIds = payerPartyIdsRaw.map((x) => String(x || "").trim()).filter((x) => Boolean(x));
            const normalizedPartyIds = new Set(effectiveParties.map((p) => p.id));
            const payerPartyIdsFiltered = payerPartyIds.filter((pid) => normalizedPartyIds.has(pid));
            const effectivePayerPartyId = normalizedPartyIds.has(payerPartyId) ? payerPartyId : primaryPartyId;
            const effectivePayerType = nextSplitEnabled ? payerType : undefined;

            return {
              ...s,
              removed: false,
              removal,
              cardId,
              gateType,
              gate: gateType === "walk",
              payerType: effectivePayerType,
              payerPartyId: nextSplitEnabled ? effectivePayerPartyId : undefined,
              payerPartyIds: nextSplitEnabled && payerType === "shared" ? payerPartyIdsFiltered : undefined
            };
          })
        : []
    );
    setItems(Array.isArray(d.items) ? d.items : []);

    try {
      if (d.contract) {
        window.localStorage.setItem("vf_contract_preview_v1", JSON.stringify(d.contract));
      }
    } catch {
      // ignore
    }
  }

  function generateContract() {
    try {
      const STORAGE_KEY = "vf_contract_preview_v1";

      if (splitWithNeighborsEnabled && parties.length >= 2) {
        const validPartyIds = new Set(parties.map((p) => p.id));
        const invalidShared = (Array.isArray(segments) ? segments : [])
          .filter((s) => s && typeof s === "object")
          .filter((s) => !Boolean((s as any).removed))
          .filter((s) => (Number((s as any).length) || 0) > 0)
          .filter((s) => String((s as any).payerType || "").trim() === "shared")
          .filter((s) => {
            const idsRaw = Array.isArray((s as any).payerPartyIds) ? ((s as any).payerPartyIds as any[]) : [];
            const ids = idsRaw.map((x) => String(x || "").trim()).filter((x) => Boolean(x) && validPartyIds.has(x));
            return ids.length < 2;
          });
        if (invalidShared.length) {
          setSaveError("Shared segments must have at least 2 selected parties before generating a contract.");
          return;
        }
      }

      const id = String(draftParam || draftId || "").trim() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      if (!draftId) setDraftId(id);

      try {
        const comboPayload = {
          comboCards,
          activeComboCardId
        };

        const sanitized = sanitizePhotosForStorage({ projectPhotoDataUrl, preInstallPhotos });
        const projectDataBackup = sanitized.projectPhotoDataUrl;
        const projectUrlSafe = typeof projectPhotoUrl === "string" && projectPhotoUrl.startsWith("data:") ? null : projectPhotoUrl;
        const preInstallForStorage = mergePreInstallForStorage(preInstallPhotos, sanitized.preInstallPhotos);

        const snapshotPayload = {
          isEdited: isEdited(),
          draftId: id,
          draftParam: String(draftParam || "").trim() || id,
          title: estimateName,
          estimateName,
          customerName,
          projectAddress,
          phoneNumber,
          email,
          tenPercentDiscountEnabled,
          splitWithNeighborsEnabled,
          parties,
          projectPhotoUrl: projectUrlSafe || projectDataBackup,
          projectPhotoPath,
          projectPhotoDataUrl: projectDataBackup,
          selectedFenceType,
          selectedStyle,
          materialsDetails,
          extraPosts,
          ...comboPayload,
          fenceBuilder,
          materialUnitPrices: pricesForSave(),
          takeoffUnitPriceOverrides,
          takeoffQtyOverrides,
          laborDays,
          laborPriceDays: laborDays,
          laborManualDays,
          laborManualCost,
          gradingPrice,
          treeRemovalPrice,
          toughDigEnabled,
          gradeEnabled,
          stumpGrindingPrice,
          doubleGateCount: effectiveDoubleGateCount,
          referenceLength,
          notes,
          preInstallPhotos: preInstallForStorage,
          preInstallRemoved,
          segments,
          items
        };
        window.localStorage.setItem(unsavedSnapshotKey, JSON.stringify(snapshotPayload));
      } catch {
      }

      const payload = buildContractPayload(id);

      // Best-effort local preview cache (can fail on iOS when storage is full).
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        try {
          window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
        }
      }

      // For the contract's Back button.
      try {
        saveEstimateForReload({ ...captureEstimate(), draftId: id, scrollTop: pageScroller()?.scrollTop ?? 0 });
      } catch {
        // Back still restores the usual unsaved copy.
      }

      // Navigate with draft id so contract page can fetch even if localStorage is unavailable.
      try {
        window.location.href = `/estimates/contract?draft=${encodeURIComponent(id)}`;
      } catch {
        router.push(`/estimates/contract?draft=${encodeURIComponent(id)}`);
      }
    } catch {
      // ignore
    }
  }

  // Prices are also kept under a plain lowercase name for looking them up. Only
  // the name as it was typed belongs in a list.
  const pickableMaterials = useMemo(() => {
    const entries = Object.entries(materialUnitPrices).filter(([name]) => !isRate(name) && !/^afd[ _]/i.test(name));
    const typed = new Set(entries.flatMap(([name]) => (normalizeUnitPriceKey(name) === name ? [] : [normalizeUnitPriceKey(name)])));
    return entries.filter(([name]) => !typed.has(name)).sort((a, b) => a[0].localeCompare(b[0]));
  }, [materialUnitPrices]);
  const searchMaterialPrices = (query: string) => searchMaterials(pickableMaterials, query, ([name]) => name);

  const phoneDigits = String(phoneNumber || "").replace(/[^0-9+]/g, "");
  const canCall = phoneDigits.length >= 7;
  const canMessage = phoneDigits.length >= 7;
  const canNavigate = String(projectAddress || "").trim().length > 0;

  return (
    <div className="vf-sharp min-h-[100dvh] space-y-4 pb-[calc(env(safe-area-inset-bottom)+120px+var(--vf-keyboard,0px))]" onPointerDownCapture={beforeTouch} onKeyDownCapture={beforeTouch} onPointerUpCapture={afterTouch} onClickCapture={afterTouch} onInputCapture={afterTouch} onChangeCapture={afterTouch}>
      <PullToRefresh onUpdate={loadNewVersion} onCurrent={showUpToDate} />
      {portalReady && photoViewerSrc ? createPortal(
        <div className="vf-sharp fixed inset-0 z-[90] grid place-items-center p-3" data-no-swipe="true">
          <div
            className="absolute inset-0 bg-[rgba(0,0,0,.78)]"
            onClick={() => setPhotoViewerSrc(null)}
          />
          <div
            className="relative w-full max-w-[980px]"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <GlassCard className="p-3 overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black truncate">Photo</div>
                <SecondaryButton data-no-swipe="true" onClick={() => setPhotoViewerSrc(null)}>
                  Close
                </SecondaryButton>
              </div>
              <div className="mt-2 rounded-2xl overflow-hidden border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]">
                <div
                  className="relative w-full max-h-[78dvh] overflow-hidden"
                  style={{ touchAction: "none" }}
                  onPointerDown={(e) => {
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    viewerPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    const pts = Array.from(viewerPointersRef.current.values());
                    if (pts.length === 1) {
                      viewerGestureRef.current = {
                        startScale: photoViewerScale,
                        startX: photoViewerX,
                        startY: photoViewerY,
                        startDist: 0,
                        startCenter: { x: pts[0].x, y: pts[0].y }
                      };
                    }
                    if (pts.length >= 2) {
                      const a = pts[0];
                      const b = pts[1];
                      viewerGestureRef.current = {
                        startScale: photoViewerScale,
                        startX: photoViewerX,
                        startY: photoViewerY,
                        startDist: dist(a, b) || 1,
                        startCenter: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
                      };
                    }
                  }}
                  onPointerMove={(e) => {
                    if (!viewerPointersRef.current.has(e.pointerId)) return;
                    viewerPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    const pts = Array.from(viewerPointersRef.current.values());
                    const g = viewerGestureRef.current;
                    if (!g) return;

                    if (pts.length >= 2) {
                      const a = pts[0];
                      const b = pts[1];
                      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                      const dNow = dist(a, b) || 1;
                      const nextScale = clamp(g.startScale * (dNow / (g.startDist || 1)), 1, 5);
                      const dx = center.x - g.startCenter.x;
                      const dy = center.y - g.startCenter.y;
                      setPhotoViewerScale(nextScale);
                      setPhotoViewerX(g.startX + dx);
                      setPhotoViewerY(g.startY + dy);
                      return;
                    }

                    if (pts.length === 1) {
                      const p = pts[0];
                      const dx = p.x - g.startCenter.x;
                      const dy = p.y - g.startCenter.y;
                      setPhotoViewerX(g.startX + dx);
                      setPhotoViewerY(g.startY + dy);
                    }
                  }}
                  onPointerUp={(e) => {
                    viewerPointersRef.current.delete(e.pointerId);
                    const pts = Array.from(viewerPointersRef.current.values());
                    if (pts.length === 1) {
                      viewerGestureRef.current = {
                        startScale: photoViewerScale,
                        startX: photoViewerX,
                        startY: photoViewerY,
                        startDist: 0,
                        startCenter: { x: pts[0].x, y: pts[0].y }
                      };
                      return;
                    }
                    if (pts.length === 0) {
                      viewerGestureRef.current = null;
                    }
                  }}
                  onPointerCancel={(e) => {
                    viewerPointersRef.current.delete(e.pointerId);
                    if (viewerPointersRef.current.size === 0) viewerGestureRef.current = null;
                  }}
                  onDoubleClick={() => {
                    setPhotoViewerScale(1);
                    setPhotoViewerX(0);
                    setPhotoViewerY(0);
                  }}
                >
                  <img
                    src={photoViewerSrc}
                    alt=""
                    className="block w-full h-auto object-contain"
                    style={{
                      transform: `translate3d(${photoViewerX}px, ${photoViewerY}px, 0) scale(${photoViewerScale})`,
                      transformOrigin: "center center",
                      willChange: "transform"
                    }}
                    draggable={false}
                  />
                </div>
              </div>
              <div className="mt-2 text-[11px] text-[var(--muted)]">Pinch to zoom</div>
            </GlassCard>
          </div>
        </div>,
        document.body
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xl font-black tracking-tight">Estimate</div>
          <div className="text-[12px] text-[var(--muted)] capitalize">{selectedStyle?.name ? `${selectedStyle.name} · ` : ""}{totalLf.toFixed(0)} LF</div>
        </div>
        <div className="flex items-center gap-3">
          <SecondaryButton type="button" className="min-h-11 !px-3" onClick={generateContract}>Contract</SecondaryButton>
          <div className="text-right">
            <div className="text-xl font-black tracking-tight">{money(grandTotal)}</div>
            <div className="text-[12px] text-[var(--muted)]">Total</div>
          </div>
        </div>
      </div>
      {saveError ? <div role="alert" className="rounded-xl bg-[rgb(110,34,30)] px-3 py-2 text-sm font-extrabold">{saveError}</div> : null}

      <CustomerQuotes
        id={draftId ?? draftParam}
        name={estimateName}
        total={Number(grandTotal) || 0}
        customer={{ name: customerName, phone: phoneNumber, address: projectAddress }}
        isSold={loadedStatus === "sold" || loadedStatus === "complete"}
        isBusy={saving || savingAsNew || photoScanBusy || preInstallPendingCount > 0}
        isUnsaved={hasUnsavedChanges}
        save={saveBeforeLeaving}
        onOpen={(id) => {
          // Holds off keeping a copy of this one as it closes.
          restoringRef.current = true;
          clearUnsavedSnapshot();
          onOpen(id);
        }}
      />
      <LeadInfo draftId={draftId ?? draftParam} customer={{ name: customerName, phone: phoneNumber, address: projectAddress }} />
      <GlassCard className="p-0 overflow-hidden">
        <div className="p-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 md:col-span-1">
              <div className="text-[11px] text-[var(--muted)] mb-1">Estimate name</div>
              <Input value={estimateName} onChange={(e) => setEstimateName(e.target.value)} placeholder="Estimate name" />
            </div>
            <div className="col-span-2 md:col-span-1">
              <div className="text-[11px] text-[var(--muted)] mb-1">Customer</div>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" />
            </div>
            <div className="col-span-2 md:col-span-1">
              <div className="text-[11px] text-[var(--muted)] mb-1">Address</div>
              <Input value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} placeholder="Project address" />
              <County address={projectAddress} isTyped className="mt-1 text-[13px] font-extrabold" />
            </div>
            <div className="col-span-2 md:col-span-1">
              <div className="text-[11px] text-[var(--muted)] mb-1">Phone</div>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Phone number"
              />
            </div>
            <div className="col-span-2 md:col-span-1">
              <div className="text-[11px] text-[var(--muted)] mb-1">Email</div>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
            </div>

            <div className="col-span-2 border-t border-[rgba(255,255,255,.14)] pt-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold">Split with neighbors</div>
                  {splitWithNeighborsEnabled ? (
                    <div className="text-[11px] text-[var(--muted)]">Assign each segment to an individual party or mark it shared.</div>
                  ) : null}
                </div>
                <SecondaryButton
                  type="button"
                  data-no-swipe="true"
                  aria-pressed={splitWithNeighborsEnabled}
                  className={(splitWithNeighborsEnabled ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] " : "") + "shrink-0 w-16 px-3 py-2"}
                  onClick={() => {
                    const next = !splitWithNeighborsEnabled;
                    setSplitWithNeighborsEnabled(next);
                    if (next) {
                      ensurePartiesForSplitMode();
                      setSegments((prev) => {
                        const baseParties = parties.length ? parties : [{ id: makeId("party"), name: String(customerName || "") }];
                        const primaryPartyId = getPrimaryPartyId(baseParties as any);
                        return (Array.isArray(prev) ? prev : []).map((s) => {
                          const payerType = String((s as any).payerType || "").trim() === "shared" ? ("shared" as const) : ("individual" as const);
                          const payerPartyId = typeof (s as any).payerPartyId === "string" && String((s as any).payerPartyId).trim()
                            ? String((s as any).payerPartyId)
                            : primaryPartyId;
                          return {
                            ...s,
                            payerType: (s as any).payerType ? (s as any).payerType : payerType,
                            payerPartyId: (s as any).payerPartyId ? (s as any).payerPartyId : payerPartyId
                          };
                        });
                      });
                    }
                  }}
                >
                  {splitWithNeighborsEnabled ? "On" : "Off"}
                </SecondaryButton>
              </div>
            </div>

            {splitWithNeighborsEnabled ? (
              <div className="col-span-2 rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                <div className="text-[11px] text-[var(--muted)] mb-2">Parties</div>
                <div className="grid gap-2">
                  {(parties.length ? parties : [{ id: makeId("party"), name: String(customerName || "") }]).map((p, idx) => (
                    <div key={p.id} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-10">
                        <Input
                          value={String(p.name || "")}
                          onChange={(e) => {
                            const v = e.target.value;
                            setParties((prev) =>
                              (Array.isArray(prev) ? prev : []).map((x) => (x.id === p.id ? { ...x, name: v } : x))
                            );
                          }}
                          placeholder={idx === 0 ? "Primary party name" : "Party name"}
                        />
                      </div>
                      <div className="col-span-2">
                        <SecondaryButton
                          type="button"
                          data-no-swipe="true"
                          disabled={idx === 0 && parties.length <= 1}
                          onClick={() => {
                            setParties((prev) => {
                              const current = Array.isArray(prev) ? prev : [];
                              const next = current.filter((x) => x.id !== p.id);
                              return next.length ? next : current;
                            });
                            setSegments((prev) => {
                              const currentParties = parties.filter((x) => x.id !== p.id);
                              const fallbackPartyId = currentParties[0]?.id || parties[0]?.id || "";
                              return (Array.isArray(prev) ? prev : []).map((s) => {
                                const pt = String((s as any).payerType || "").trim();
                                const ind = pt !== "shared";
                                const payerPartyId = String((s as any).payerPartyId || "");
                                const sharedIds = Array.isArray((s as any).payerPartyIds) ? ((s as any).payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                if (ind) {
                                  if (payerPartyId === p.id) return { ...s, payerPartyId: fallbackPartyId };
                                  return s;
                                }
                                const filtered = sharedIds.filter((id) => id !== p.id);
                                if (filtered.length >= 2) return { ...s, payerPartyIds: filtered };
                                return { ...s, payerType: "individual" as any, payerPartyId: fallbackPartyId, payerPartyIds: undefined };
                              });
                            });
                          }}
                          className="w-full px-2 py-2 text-[12px]"
                        >
                          ✕
                        </SecondaryButton>
                      </div>
                    </div>
                  ))}
                  <PrimaryButton
                    type="button"
                    data-no-swipe="true"
                    onClick={() => {
                      const id = makeId("party");
                      setParties((prev) => [...(Array.isArray(prev) ? prev : []), { id, name: "" }]);
                    }}
                    className="px-3 py-2 text-[12px]"
                  >
                    Add party
                  </PrimaryButton>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="border-t border-[rgba(255,255,255,.12)] bg-[rgba(20,30,24,.55)] backdrop-blur-ios">
          <div className="p-3">
            <div className="grid grid-cols-3 gap-2">
              <SecondaryButton
                data-no-swipe="true"
                disabled={!canCall}
                onClick={() => {
                  if (!canCall) return;
                  window.location.href = `tel:${phoneDigits}`;
                }}
              >
                Call
              </SecondaryButton>
              <SecondaryButton
                data-no-swipe="true"
                disabled={!canMessage}
                onClick={() => {
                  if (!canMessage) return;
                  window.location.href = `sms:${phoneDigits}`;
                }}
              >
                Message
              </SecondaryButton>
              <SecondaryButton
                data-no-swipe="true"
                disabled={!canNavigate}
                onClick={() => {
                  if (!canNavigate) return;
                  openInMaps(String(projectAddress || ""));
                }}
              >
                Navigate
              </SecondaryButton>
            </div>
          </div>
        </div>
      </GlassCard>

      <SectionTitle title="Project photo" />
      <GlassCard className="p-4">
        {projectPhotoUrl || projectPhotoDataUrl ? (
          <button
            type="button"
            data-no-swipe="true"
            aria-label="Open project photo"
            onClick={openProjectPhoto}
            className="block w-full rounded-xl overflow-hidden border border-[rgba(255,255,255,.18)]"
          >
            <img
              src={String(projectPhotoUrl || projectPhotoDataUrl || "")}
              alt="Project photo"
              className="w-full h-[220px] object-cover"
            />
          </button>
        ) : null}

        <div className={projectPhotoUrl || projectPhotoDataUrl ? "mt-3 grid grid-cols-3 gap-2" : ""}>
          {projectPhotoUrl || projectPhotoDataUrl ? (
            <PrimaryButton
              data-no-swipe="true"
              onClick={openProjectPhoto}
            >
              Draw
            </PrimaryButton>
          ) : null}
          <label
            data-no-swipe="true"
            className={
              "flex items-center justify-center gap-2 rounded-xl border text-sm font-extrabold cursor-pointer focus-within:ring-2 focus-within:ring-[rgba(255,255,255,.55)] " +
              (projectPhotoUrl || projectPhotoDataUrl
                ? "px-4 py-2 border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)]"
                : "h-24 border-dashed border-[rgba(255,255,255,.32)] bg-[rgba(0,0,0,.12)]")
            }
          >
            <IconPhoto className="w-5 h-5" />
            {projectPhotoUrl || projectPhotoDataUrl ? "Replace" : "Add project photo"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                void setProjectPhotoFile(file);
                setDrawSource({ photo: file, ink: null, justAdded: true });
              }}
              className="sr-only"
            />
          </label>
          {projectPhotoUrl || projectPhotoDataUrl ? (
            <SecondaryButton
              onClick={() => {
                setProjectPhoto(null);
                setProjectPhotoDataUrl(null);
                setProjectPhotoInk(null);
                setProjectPhotoUrl(null);
                setProjectPhotoPath(null);
              }}
              data-no-swipe="true"
            >
              Remove
            </SecondaryButton>
          ) : null}
        </div>
        {photoScanBusy || photoScanNote ? (
          <div role="status" className="mt-3 flex items-center gap-2 text-[12px] text-[var(--muted)]">
            {photoScanBusy ? (
              <span className="h-4 w-4 shrink-0 rounded-full border-2 border-[rgba(255,255,255,.22)] border-t-[rgba(31,200,120,.95)] animate-spin" />
            ) : null}
            {photoScanBusy ? "Reading your handwritten dimensions…" : photoScanNote}
          </div>
        ) : null}
      </GlassCard>

      {portalReady && cameraOpen
        ? createPortal(
          <CameraCapture warning={unsavableText} onPhoto={(photo) => addPreInstallPhotos([photo])} onClose={() => setCameraOpen(false)} />,
          document.body
        )
        : null}

      {portalReady && drawSource
        ? createPortal(
          <PhotoDraw
            source={drawSource.photo}
            ink={drawSource.ink}
            onSave={(file, ink) => {
              setDrawSource(null);
              if (drawSource.preInstall !== undefined) {
                void setPreInstallDrawing(drawSource.preInstall, file, ink, drawSource.photo as string);
              } else {
                void setProjectPhotoFile(file, { ink, original: drawSource.photo });
                if (ink.strokes.length) void scanProjectPhoto(file);
              }
              setSaveNotice("Drawing added. Tap Save to keep it with this estimate.");
              window.setTimeout(() => setSaveNotice(null), 4000);
            }}
            onClose={() => {
              setDrawSource(null);
              // A photo marked up before it was added still has dimensions to read.
              if (drawSource.justAdded && drawSource.photo instanceof File) void scanProjectPhoto(drawSource.photo);
            }}
          />,
          document.body
        )
        : null}

      {portalReady && photoScanReview
        ? createPortal(
          <PhotoDimensionsReview
            photo={photoScanReview.photo}
            runs={photoScanReview.runs}
            hasSegments={segments.some((sg) => Number(sg.length) > 0)}
            onApply={applyPhotoRuns}
            onClose={() => setPhotoScanReview(null)}
          />,
          document.body
        )
        : null}

      <SectionTitle
        title="Fence segments"
        right={<PrimaryButton onClick={addSegment} className="px-3 py-2 text-[12px]">Add segment</PrimaryButton>}
      />
      <GlassCard className="p-3">
        {segments.length ? (
          <div className="grid grid-cols-12 gap-2 px-2 text-[11px] text-[var(--muted)]">
            <div className="col-span-3">Segment</div>
            <div className="col-span-2">Feet</div>
            <div className="col-span-5">Options</div>
          </div>
        ) : (
          <div className="py-2 text-center text-sm text-[var(--muted)]">Add a segment for each run of fence.</div>
        )}

        <div className="mt-2 grid gap-2">
          {segments.map((seg) => (
            <div
              key={seg.id}
              className={(() => {
                if (comboCards.length <= 1) {
                  return "rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-2 py-2";
                }
                const assignedId = resolveSegmentCardId(seg);
                const idx = comboCards.findIndex((c) => c.id === assignedId);
                const base = "rounded-2xl border px-2 py-2 ";
                if (idx === 0) {
                  return base + "border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.10)]";
                }
                if (idx === 1) {
                  return base + "border-[rgba(60,140,255,.70)] bg-[rgba(60,140,255,.14)]";
                }
                if (idx === 2) {
                  return base + "border-[rgba(170,90,255,.42)] bg-[rgba(170,90,255,.12)]";
                }
                if (idx === 3) {
                  return base + "border-[rgba(255,90,180,.40)] bg-[rgba(255,90,180,.10)]";
                }
                if (idx >= 4) {
                  return base + "border-[rgba(40,210,180,.40)] bg-[rgba(40,210,180,.10)]";
                }
                return "rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-2 py-2";
              })()}
            >
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-3">
                  <Select aria-label="Segment" className="!px-2" value={seg.label} onChange={(e) => patchSegment(seg.id, { label: e.target.value })}>
                    {segmentOptions().map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="col-span-2">
                  <Input
                    aria-label="Length in feet"
                    type="tel"
                    inputMode="decimal"
                    maxLength={3}
                    value={Number(seg.length) === 0 ? "" : String(seg.length)}
                    onChange={(e) => {
                      const raw = String(e.target.value ?? "");
                      const cleaned = raw.replace(/^0+(?=\d)/, "");
                      patchSegment(seg.id, { length: cleaned === "" ? 0 : Number(cleaned) });
                    }}
                    onBlur={(e) => {
                      const raw = String((e.target as HTMLInputElement).value ?? "").trim();
                      if (raw === "") patchSegment(seg.id, { length: 0 });
                    }}
                    className="text-center !px-1"
                  />
                </div>

                <div className="col-span-5 flex gap-2">
                  <SecondaryButton
                    type="button"
                    data-no-swipe="true"
                    onClick={() => nextGate(seg)}
                    aria-pressed={Boolean(gateKindOf(seg))}
                    aria-label="Gate"
                    title={driveOn(seg) ? "Driveway gate" : chainGateOn(seg) ? "Made to order gate" : gateKindOf(seg) === "walk" ? "Walk gate" : gateKindOf(seg) ? "Double gate" : "No gate"}
                    style={
                      driveOn(seg) || chainGateOn(seg)
                        ? { backgroundColor: "rgba(255,140,40,.28)", borderColor: "rgba(255,160,70,.75)", color: "rgba(255,244,232,.98)" }
                        : gateKindOf(seg) === "walk"
                          ? { backgroundColor: "rgba(31,200,120,.22)", borderColor: "rgba(31,200,120,.40)", color: "rgba(235,255,245,.98)" }
                          : gateKindOf(seg)
                            ? { backgroundColor: "rgba(60,140,255,.24)", borderColor: "rgba(60,140,255,.70)", color: "rgba(235,245,255,.98)" }
                            : undefined
                    }
                    className={
                      "w-full min-w-0 h-[42px] !px-0.5 py-0 !text-[12px] text-center whitespace-nowrap leading-none transition-none active:bg-[rgba(31,200,120,.22)] active:border-[rgba(31,200,120,.40)]"
                    }
                  >
                    {driveOn(seg) ? "Drive" : chainGateOn(seg) ? (chainGateOn(seg)!.type === "roll" ? "Roll" : "Swing") : gateKindOf(seg) === "walk" ? "Walk" : gateKindOf(seg) ? "Double" : "Gate"}
                  </SecondaryButton>
                  <SecondaryButton
                    type="button"
                    data-no-swipe="true"
                    onClick={() => patchSegment(seg.id, { removal: !Boolean((seg as any).removal) })}
                    aria-pressed={Boolean((seg as any).removal)}
                    aria-label="Tear out old fence"
                    title="Tear out old fence"
                    style={
                      Boolean((seg as any).removal)
                        ? {
                            backgroundColor: "rgba(255,214,10,.30)",
                            borderColor: "rgba(255,214,10,.55)",
                            color: "rgba(255,244,200,.98)"
                          }
                        : undefined
                    }
                    className={
                      "w-full min-w-0 h-[42px] !px-0.5 py-0 !text-[12px] text-center whitespace-nowrap leading-none transition-none active:bg-[rgba(255,214,10,.34)] active:border-[rgba(255,214,10,.65)]"
                    }
                  >
                    <IconTrash className="mx-auto h-5 w-5" />
                  </SecondaryButton>
                </div>

                <div className="col-span-2">
                  <SecondaryButton onClick={() => deleteSegment(seg.id)} className="w-full h-[42px] px-2 py-0 text-[12px]" aria-label="Delete segment">
                    ✕
                  </SecondaryButton>
                </div>
              </div>

              {(() => {
                const drive = driveOn(seg);
                const chain = chainGateOn(seg);
                if (!drive && !chain) return null;
                const cardId = resolveSegmentCardId(seg);
                const what = drive ? "Driveway gate" : chain!.type === "roll" ? "Rolling gate" : "Custom swing gate";
                const left = drive ? driveSizes(drive.gate, drive.kind, Number(seg.length) || 0).problems.length : chainGateSizes(chain!, gateKindOf(seg)!, 6, 0).problems.length;
                const hasStyle = Boolean(comboCards.find((c) => c.id === cardId)?.selectedStyle);
                return (
                  <button type="button" data-no-swipe="true" disabled={!hasStyle} onClick={() => {
                    if (cardId && cardId !== activeComboCardId) setActiveComboCardId(cardId);
                    setMaterialsDetailsOpen(true);
                    setGateToShow(String(seg.id));
                  }} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[rgba(255,160,70,.6)] bg-[rgba(255,140,40,.14)] px-3 text-left text-[13px] font-extrabold">
                    <span>{!hasStyle ? `${what}. Pick a fence style first` : left ? `${what}. Sizes still needed` : drive && isForPricing(drive.gate) ? `${what}. Needs post to post size` : what}</span>
                    {hasStyle ? <span className="shrink-0 underline underline-offset-2">{left ? "Build it" : "Change"}</span> : null}
                  </button>
                );
              })()}

              {splitWithNeighborsEnabled ? (
                <div className="mt-2 grid gap-2">
                  <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SecondaryButton
                      type="button"
                      data-no-swipe="true"
                      aria-pressed={String((seg as any).payerType || "individual") !== "shared"}
                      onClick={() => {
                        const primaryPartyId = parties[0]?.id || "";
                        patchSegment(seg.id, { payerType: "individual", payerPartyId: String((seg as any).payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                      }}
                      className={(String((seg as any).payerType || "individual") !== "shared" ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] " : "") + "px-3 py-2 text-[12px]"}
                    >
                      Individual
                    </SecondaryButton>
                    <SecondaryButton
                      type="button"
                      data-no-swipe="true"
                      disabled={parties.length < 2}
                      aria-pressed={String((seg as any).payerType || "") === "shared"}
                      onClick={() => {
                        if (parties.length < 2) return;
                        const ids = parties.map((p) => p.id);
                        const existing = Array.isArray((seg as any).payerPartyIds) ? ((seg as any).payerPartyIds as any[]).map((x) => String(x || "")) : [];
                        const next = existing.filter((id) => ids.includes(id));
                        patchSegment(seg.id, { payerType: "shared", payerPartyIds: next as any });
                      }}
                      className={(String((seg as any).payerType || "") === "shared" ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] " : "") + "px-3 py-2 text-[12px]"}
                    >
                      Shared
                    </SecondaryButton>
                  </div>

                  {String((seg as any).payerType || "individual") === "shared" ? (
                    <div className="grid gap-1">
                      {parties.map((p) => {
                        const current = Array.isArray((seg as any).payerPartyIds) ? ((seg as any).payerPartyIds as any[]).map((x) => String(x || "")) : [];
                        const selected = current.includes(p.id);
                        return (
                          <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? Array.from(new Set([...current, p.id]))
                                  : current.filter((id) => id !== p.id);
                                patchSegment(seg.id, { payerPartyIds: next as any });
                              }}
                            />
                            <span>{String(p.name || "(unnamed)")}</span>
                          </label>
                        );
                      })}
                      {(() => {
                        const current = Array.isArray((seg as any).payerPartyIds)
                          ? ((seg as any).payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                          : [];
                        if (current.length >= 2) return null;
                        return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared segment.</div>;
                      })()}
                      {parties.length < 2 ? (
                        <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                      ) : null}
                    </div>
                  ) : (
                    <div>
                      <Select
                        value={String((seg as any).payerPartyId || parties[0]?.id || "")}
                        onChange={(e) => patchSegment(seg.id, { payerPartyId: e.target.value })}
                      >
                        {parties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {String(p.name || "(unnamed)")}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ))}

      {measureOpen ? (
        <div className="vf-sharp fixed inset-0 z-[60] grid place-items-center p-4" data-no-swipe="true">
          <div className="absolute inset-0 bg-[rgba(0,0,0,.55)]" onClick={() => setMeasureOpen(false)} />
          <div className="relative w-full max-w-[980px]">
            <GlassCard className="p-4 max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold">Measure from photo</div>
                  <div className="text-[11px] text-[var(--muted)]">Tap points around the fence line to create segments.</div>
                  <div className="text-[11px] text-[var(--muted)] mt-1">Points: {tracePoints.length}  Segments: {tracedSegments.length}</div>
                </div>
                <SecondaryButton onClick={() => setMeasureOpen(false)}>Close</SecondaryButton>
              </div>

              <div className="mt-3 rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] overflow-hidden">
                {projectPhotoUrl ? (
                  <div
                    className="relative touch-none select-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      const clientX = (e as any).clientX ?? (e as any).nativeEvent?.clientX;
                      const clientY = (e as any).clientY ?? (e as any).nativeEvent?.clientY;
                      const x = (clientX - rect.left) / rect.width;
                      const y = (clientY - rect.top) / rect.height;
                      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                      if (x < 0 || x > 1 || y < 0 || y > 1) return;
                      if (pickOcrForLabel) {
                        setOcrCenters((prev) => ({ ...prev, [pickOcrForLabel]: { x, y } }));
                        setPickOcrForLabel(null);
                        return;
                      }
                      setTracePoints((p) => [...p, { x, y }]);
                    }}
                  >
                    <img src={projectPhotoUrl ?? undefined} alt="Sketch" className="w-full h-auto block" />
                    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1 1" preserveAspectRatio="none">
                      {tracePoints.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r={0.012} fill="rgba(255,255,255,.85)" />
                      ))}
                      {tracedSegments.map((s) => (
                        <line
                          key={s.label}
                          x1={s.a.x}
                          y1={s.a.y}
                          x2={s.b.x}
                          y2={s.b.y}
                          stroke="rgba(255,255,255,.75)"
                          strokeWidth={0.008}
                        />
                      ))}
                      {Object.entries(ocrCenters).map(([label, p]) => (
                        <g key={label}>
                          <circle cx={p.x} cy={p.y} r={0.016} fill="rgba(245,158,11,.55)" />
                          <circle cx={p.x} cy={p.y} r={0.007} fill="rgba(245,158,11,.95)" />
                        </g>
                      ))}
                    </svg>
                  </div>
                ) : null}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <SecondaryButton
                  onClick={() => setTracePoints((p) => p.slice(0, -1))}
                  disabled={tracePoints.length === 0}
                >
                  Undo
                </SecondaryButton>
                <SecondaryButton onClick={() => setTracePoints([])} disabled={tracePoints.length === 0}>
                  Clear
                </SecondaryButton>
                <SecondaryButton onClick={scanLengthsFromPhoto} disabled={!projectPhotoUrl || tracedSegments.length === 0 || ocrBusy}>
                  {ocrBusy ? "Scanning…" : "Scan lengths"}
                </SecondaryButton>
                <PrimaryButton onClick={applyTracedSegments} disabled={tracedSegments.length === 0}>
                  Apply segments
                </PrimaryButton>
              </div>

              {pickOcrForLabel ? (
                <div className="mt-2 text-sm text-[rgba(255,240,200,.92)]">
                  Tap on the photo near the handwritten number for <span className="font-extrabold">{pickOcrForLabel}</span>.
                </div>
              ) : null}

              {ocrError ? <div className="mt-2 text-sm text-[rgba(255,220,220,.92)]">{ocrError}</div> : null}
              {ocrEmpty ? <div className="mt-2 text-sm text-[var(--muted)]">OCR ran but didn’t find any numbers in the crops.</div> : null}

              {tracedSegments.length ? (
                <div className="mt-3 grid gap-2">
                  {tracedSegments.map((s, idx) => {
                    const current = ocrResults.find((r) => r.label === s.label);
                    const value = current?.value;
                    const hasCenter = Boolean(ocrCenters[s.label]);
                    return (
                      <div key={s.label} className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                        <div className="flex items-center justify-between">
                          <div className="text-sm font-extrabold">{s.label}</div>
                          <div className="text-[11px] text-[var(--muted)]">Segment {idx + 1}</div>
                        </div>
                        <div className="mt-2 grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-6">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Length (ft)</div>
                            <Input
                              type="tel"
                              inputMode="decimal"
                              value={value === null ? "" : String(value)}
                              onChange={(e) => {
                                const v = e.target.value === "" ? null : Number(e.target.value);
                                setOcrResults((prev) =>
                                  prev.map((r) => (r.label === s.label ? { ...r, value: Number.isFinite(v as any) ? (v as number) : null } : r))
                                );
                              }}
                              placeholder="(OCR)"
                            />
                          </div>
                          <div className="col-span-6">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Raw</div>
                            <div className="rounded-xl px-3 py-2 text-[12px] bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.12)] text-[rgba(255,255,255,.85)]">
                              {current?.raw || ""}
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-2">
                          <SecondaryButton
                            onClick={() => setPickOcrForLabel(s.label)}
                            disabled={!projectPhotoUrl || ocrBusy}
                          >
                            {hasCenter ? "Re-pick number spot" : "Pick number spot"}
                          </SecondaryButton>
                          {hasCenter ? (
                            <SecondaryButton
                              onClick={() =>
                                setOcrCenters((prev) => {
                                  const next = { ...prev };
                                  delete next[s.label];
                                  return next;
                                })
                              }
                              disabled={ocrBusy}
                            >
                              Clear spot
                            </SecondaryButton>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-3 text-sm text-[var(--muted)]">Tap at least 2 points to create segments.</div>
              )}
            </GlassCard>
          </div>
        </div>
      ) : null}
        </div>
      </GlassCard>

      {sectionOptions.map((s) => {
        const rows = items.filter((i) => i.section === s.key);
        const showCard = s.key !== "additional" || rows.length > 0;
        return (
          <div key={s.key}>
            {s.key === "additional" && rows.length === 0 ? (
              <div className="flex items-center justify-between mb-2 mt-4">
                <h2 className="text-sm font-extrabold tracking-tight">{s.label}</h2>
                <PrimaryButton onClick={() => addItem(s.key)} className="px-3 py-2 text-[12px]">Add service</PrimaryButton>
              </div>
            ) : (
              <SectionTitle
                title={s.label}
                right={
                  s.key === "materials" || s.key === "labor"
                    ? <span className="text-[12px] text-[var(--muted)]">{totalLf.toFixed(0)} LF</span>
                    : s.key === "additional"
                      ? <PrimaryButton onClick={() => addItem(s.key)} className="px-3 py-2 text-[12px]">Add service</PrimaryButton>
                      : <SecondaryButton onClick={() => addItem(s.key)}>Add</SecondaryButton>
                }
              />
            )}
            {showCard ? (
              <GlassCard className="p-3">
                <div className="grid gap-2">
                  {s.key === "materials" ? (
                    <>
                      <div className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Cards</div>
                        <div className="grid gap-2">
                          {comboCards.map((c, idx) => (
                            <div
                              key={c.id}
                              className={
                                "rounded-2xl border p-2 bg-[rgba(255,255,255,.05)] " +
                                (c.id === activeComboCardId && comboCards.length > 1
                                  ? ""
                                  : "border-[rgba(255,255,255,.12)]")
                              }
                              style={(() => {
                                if (c.id !== activeComboCardId || comboCards.length <= 1) return undefined;
                                if (Boolean((c as any).shared)) return { borderColor: "rgba(255,214,10,.55)", backgroundColor: "rgba(255,214,10,.08)" };
                                const accent = comboCardAccent(idx);
                                if (!accent) return { borderColor: "rgba(255,214,10,.55)", backgroundColor: "rgba(255,214,10,.08)" };
                                return { borderColor: accent.border, backgroundColor: accent.bg };
                              })()}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  data-no-swipe="true"
                                  onClick={() => setActiveComboCardId(c.id)}
                                  className="flex-1 text-left"
                                >
                                  <div className="text-sm font-black">{`Card ${idx + 1}`}</div>
                                  <div className="text-[11px] text-[var(--muted)] truncate">
                                    <span className="capitalize">{String(c.fenceType || "")}</span>
                                    {c.selectedStyle?.name ? ` · ${c.selectedStyle.name}` : ""}
                                  </div>
                                </button>

                                <div className="flex items-center gap-1">
                                  {idx > 0 ? (
                                    <SecondaryButton
                                      data-no-swipe="true"
                                      aria-pressed={Boolean(c.shared)}
                                      onClick={() =>
                                        setComboCards((prev) => prev.map((x) => (x.id === c.id ? { ...x, shared: !x.shared } : x)))
                                      }
                                      className={
                                        (c.shared
                                          ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                          : "") + "px-3 py-2 text-[12px]"
                                      }
                                      title="Shared"
                                    >
                                      Shared
                                    </SecondaryButton>
                                  ) : null}
                                  {idx > 0 ? (
                                    <SecondaryButton
                                      data-no-swipe="true"
                                      className="px-2 py-2 text-[12px]"
                                      aria-label={`Delete Card ${idx + 1}`}
                                      title={`Delete Card ${idx + 1}`}
                                      onClick={() => deleteComboCard(c.id)}
                                    >
                                      ✕
                                    </SecondaryButton>
                                  ) : null}
                                </div>
                              </div>

                              <div className="mt-2">
                                <div className="text-[11px] text-[var(--muted)] mb-1">Label</div>
                                <Input
                                  value={String((c as any).label || "")}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    setComboCards((prev) => prev.map((x) => (x.id === c.id ? { ...x, label: v } : x)));
                                  }}
                                  placeholder="(optional)"
                                />
                              </div>

                              {comboCards.length > 1 && segments.length ? (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {segments
                                    .filter((s) => !s.removed)
                                    .map((s) => {
                                      const assigned = resolveSegmentCardId(s);
                                      const onThis = assigned === c.id;
                                      const highlightClass =
                                        idx === 0
                                          ? "bg-[rgba(255,214,10,.30)] border-[rgba(255,214,10,.55)] text-[rgba(255,244,200,.98)]"
                                          : idx === 1
                                            ? "bg-[rgba(60,140,255,.24)] border-[rgba(60,140,255,.70)] text-[rgba(235,245,255,.98)]"
                                            : idx === 2
                                              ? "bg-[rgba(170,90,255,.22)] border-[rgba(170,90,255,.42)] text-[rgba(245,235,255,.98)]"
                                              : idx === 3
                                                ? "bg-[rgba(255,90,180,.20)] border-[rgba(255,90,180,.40)] text-[rgba(255,235,245,.98)]"
                                                : "bg-[rgba(40,210,180,.20)] border-[rgba(40,210,180,.40)] text-[rgba(235,255,252,.98)]";
                                      return (
                                        <button
                                          key={s.id}
                                          type="button"
                                          data-no-swipe="true"
                                          onClick={() => {
                                            const next = onThis ? null : c.id;
                                            patchSegment(s.id, { cardId: next });
                                          }}
                                          className={
                                            "rounded-xl px-3 py-2 text-[12px] font-black border transition-none " +
                                            (onThis
                                              ? highlightClass
                                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                          }
                                          aria-pressed={onThis}
                                          title={onThis ? "Assigned" : "Assign"}
                                        >
                                          {s.label}
                                        </button>
                                      );
                                    })}
                                </div>
                              ) : null}
                            </div>
                          ))}
                          <SecondaryButton
                            data-no-swipe="true"
                            onClick={() => {
                              const id =
                                typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                  ? (crypto as any).randomUUID()
                                  : `card-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                              setComboCards((prev) => [
                                ...prev,
                                {
                                  id,
                                  fenceType: selectedFenceType,
                                  vinylStyleTab,
                                  selectedStyle,
                                  materialsDetails,
                                  extraPosts,
                                  shared: false,
                                  label: ""
                                }
                              ]);
                              setActiveComboCardId(id);
                            }}
                            className="px-3 py-2 text-[12px]"
                          >
                            Add combo card
                          </SecondaryButton>
                        </div>

                        <div className="mt-2 text-[11px] text-[var(--muted)]">Mixing fence styles? Add a combo card, then assign segments to each card.</div>
                      </div>

                      <div className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Fence type</div>
                        <Select value={selectedFenceType} onChange={(e) => {
                          const next = e.target.value as "wood" | "vinyl" | "aluminum" | "chainlink";
                          setSelectedFenceType(next);
                          setSelectedStyle(null);
                          setMaterialsDetails((p) => ({ ...DEFAULT_MATERIALS_DETAILS, driveGates: p.driveGates, driveGatePrices: p.driveGatePrices }));
                          setVinylStyleTab("privacy");
                        }}>
                          <option value="wood">Wood</option>
                          <option value="vinyl">Vinyl</option>
                          <option value="aluminum">Aluminum</option>
                          <option value="chainlink">Chain link</option>
                        </Select>
                        {selectedFenceType === "aluminum" ? <div className="mt-3"><AluminumDistributorPicker value={!selectedStyle ? materialsDetails.aluminumDistributor : isAfdStyle(selectedStyle.name) ? "afd" : "weatherables"} style={selectedStyle?.name ?? ""} height={aluminumAllowedPanelHeights.includes(Number(materialsDetails.aluminumPanelHeight)) ? Number(materialsDetails.aluminumPanelHeight) : aluminumAllowedPanelHeights[0]} prices={materialUnitPrices} costs={aluminumCosts} onPick={pickDistributor} /></div> : null}
                        {selectedFenceType === "vinyl" ? <div className="mt-3"><VinylDistributorPicker value={vinylMakerNow} style={selectedStyle?.name ?? ""} costs={vinylCosts} onPick={pickVinylMaker} /></div> : null}
                      </div>

                      <div className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Style</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setStylePickerIdx(true)}
                          className="w-full text-left rounded-xl px-3 py-2 text-[16px] md:text-sm bg-[rgba(255,255,255,.08)] border border-[rgba(255,255,255,.14)] outline-none focus:ring-2 focus:ring-[rgba(138,90,43,.55)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={selectedStyle ? "font-extrabold capitalize" : "text-[var(--muted)]"}>{selectedStyle?.name || "Choose a style"}</span>
                            <IconChevronRight className="w-4 h-4 shrink-0 text-[var(--muted)]" />
                          </div>
                          {selectedFenceType === "vinyl" && selectedStyle && hasVinylSpec(selectedStyle.name) && !isVinylDrawn ? (
                            <div className={"mt-2 grid gap-2 " + (vinylPhoto(selectedStyle.name) ? "grid-cols-2" : "max-w-[420px]")}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {vinylPhoto(selectedStyle.name) ? <img src={vinylPhoto(selectedStyle.name)} alt={`${selectedStyle.name} photo`} className="aspect-[4/3] w-full rounded-xl border border-[rgba(255,255,255,.14)] bg-white object-cover" /> : null}
                              <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl border border-[rgba(255,255,255,.14)] bg-[#c9d9cf]"><VinylDrawing name={selectedStyle.name} pick={vinylPick(materialsDetails)} isSmall /></div>
                            </div>
                          ) : selectedStyle?.thumb ? (
                            <div className={"mt-2 w-full rounded-xl overflow-hidden border border-[rgba(255,255,255,.14)] " + (selectedFenceType === "chainlink" || isVinylDrawn ? "aspect-[4/3] max-w-[420px]" : "h-36")}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={selectedStyle.thumb} alt="" className={"h-full w-full object-center " + (selectedFenceType === "chainlink" ? "bg-[#dfe8e1] object-contain" : isVinylDrawn ? "bg-[#c9d9cf] object-contain" : "object-cover")} />
                            </div>
                          ) : null}
                        </button>

                        <div className={"mt-2 flex items-center justify-between gap-2 flex-nowrap min-h-[36px] " + (!tapReady ? "pointer-events-none" : "")}
                          aria-busy={!tapReady}
                        >
                          <div className="text-[11px] text-[var(--muted)]">LF {totalLf.toFixed(0)}</div>
                          <SecondaryButton
                            onClick={() => setMaterialsDetailsOpen(true)}
                            data-no-swipe="true"
                            className={
                              ((materialsDetailsOpen || materialUnitPricesActive || (selectedStyle?.name === "Horizontal Cedar" ? horizontalCedarDetailsActive : materialsDetailsActive))
                                ? "!bg-[rgba(255,214,10,.34)] !border-[rgba(255,214,10,.65)] !text-[rgba(255,244,200,.98)] hover:!bg-[rgba(255,214,10,.34)] "
                                : "") +
                              "inline-flex items-center justify-center h-[36px] px-4 py-0 text-[13px] transition-colors duration-0 active:bg-[rgba(255,214,10,.34)] active:border-[rgba(255,214,10,.65)]"
                            }
                          >
                            Details
                          </SecondaryButton>
                        </div>
                      </div>

                      {selectedStyle ? (
                        <div className="border-t border-[rgba(255,255,255,.14)] pt-3">
                          <div className="text-sm font-black mb-2">Takeoff</div>
                          {totalLf <= 0 ? (
                            <div className="text-sm text-[var(--muted)]">
                              Add segment lengths to generate the material list.
                            </div>
                          ) : (
                            <div className="grid gap-2">
                              <div className="rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-2 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-sm font-extrabold">Manual line items</div>
                                  <SecondaryButton
                                    data-no-swipe="true"
                                    className="px-3 py-2 text-[12px]"
                                    onClick={() => {
                                      setTakeoffManualMaterialPickerOpen((v) => !v);
                                      setTakeoffManualMaterialPickerQuery("");
                                    }}
                                  >
                                    Pick material
                                  </SecondaryButton>
                                </div>

                                {takeoffManualMaterialPickerOpen ? (
                                  <div className="mt-2 rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.12)] px-2 py-2">
                                    <div className="flex items-end justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[11px] text-[var(--muted)] mb-1">Search materials</div>
                                        <Input
                                          value={takeoffManualMaterialPickerQuery}
                                          onChange={(e) => setTakeoffManualMaterialPickerQuery(e.target.value)}
                                          placeholder="Type to filter"
                                        />
                                      </div>
                                      <SecondaryButton
                                        data-no-swipe="true"
                                        className="px-3 py-2 text-[12px]"
                                        onClick={() => {
                                          setTakeoffManualMaterialPickerOpen(false);
                                          setTakeoffManualMaterialPickerQuery("");
                                        }}
                                      >
                                        Close
                                      </SecondaryButton>
                                    </div>

                                    <div className="mt-2 max-h-[220px] overflow-auto rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.04)]">
                                      {searchMaterialPrices(takeoffManualMaterialPickerQuery)
                                        .slice(0, 200)
                                        .map(([name, price]) => (
                                          <button
                                            key={name}
                                            type="button"
                                            data-no-swipe="true"
                                            className="w-full text-left px-3 py-2 border-b border-[rgba(255,255,255,.08)] hover:bg-[rgba(255,255,255,.06)]"
                                            onClick={() => {
                                              const pickedName = String(name || "").trim();
                                              const pickedPrice = Number(price) || 0;
                                              setTakeoffManualDraft((p) => ({
                                                ...p,
                                                desc: pickedName,
                                                unitPrice: String(pickedPrice)
                                              }));
                                              setTakeoffManualDraft((p) => {
                                                const qty = String(p.qty || "").trim();
                                                if (qty) return p;
                                                return { ...p, qty: "1" };
                                              });
                                              setTakeoffManualMaterialPickerOpen(false);
                                              setTakeoffManualMaterialPickerQuery("");
                                            }}
                                          >
                                            <div className="flex items-center justify-between gap-3">
                                              <div className="text-sm font-extrabold truncate min-w-0">{name}</div>
                                              <div className="text-[12px] font-black">{money(Number(price) || 0)}</div>
                                            </div>
                                          </button>
                                        ))}
                                    </div>
                                  </div>
                                ) : null}

                                <div className="mt-2 grid grid-cols-12 gap-2 items-end">
                                  <div className="col-span-12">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Description</div>
                                    <div className="relative">
                                      <Input
                                        value={takeoffManualDraft.desc}
                                        onChange={(e) => {
                                          const next = e.target.value;
                                          setTakeoffManualDraft((p) => ({ ...p, desc: next }));
                                          if (takeoffManualDescSuggestCloseTimeoutRef.current) {
                                            clearTimeout(takeoffManualDescSuggestCloseTimeoutRef.current);
                                            takeoffManualDescSuggestCloseTimeoutRef.current = null;
                                          }
                                          setTakeoffManualDescSuggestOpen(Boolean(String(next || "").trim()));
                                        }}
                                        onFocus={() => {
                                          if (takeoffManualDescSuggestCloseTimeoutRef.current) {
                                            clearTimeout(takeoffManualDescSuggestCloseTimeoutRef.current);
                                            takeoffManualDescSuggestCloseTimeoutRef.current = null;
                                          }
                                          setTakeoffManualDescSuggestOpen(Boolean(String(takeoffManualDraft.desc || "").trim()));
                                        }}
                                        onBlur={() => {
                                          takeoffManualDescSuggestCloseTimeoutRef.current = setTimeout(() => {
                                            setTakeoffManualDescSuggestOpen(false);
                                          }, 140);
                                        }}
                                        placeholder="Description"
                                      />

                                      {takeoffManualDescSuggestOpen ? (
                                        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-[220px] overflow-auto rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.40)] backdrop-blur">
                                          {(String(takeoffManualDraft.desc || "").trim() ? searchMaterialPrices(takeoffManualDraft.desc) : [])
                                            .slice(0, 10)
                                            .map(([name, price]) => (
                                              <button
                                                key={name}
                                                type="button"
                                                data-no-swipe="true"
                                                className="w-full text-left px-3 py-2 border-b border-[rgba(255,255,255,.10)] hover:bg-[rgba(255,255,255,.08)]"
                                                onMouseDown={(e) => {
                                                  e.preventDefault();
                                                }}
                                                onClick={() => {
                                                  const pickedName = String(name || "").trim();
                                                  const pickedPrice = Number(price) || 0;
                                                  setTakeoffManualDraft((p) => ({
                                                    ...p,
                                                    desc: pickedName,
                                                    unitPrice: String(pickedPrice)
                                                  }));
                                                  setTakeoffManualDraft((p) => {
                                                    const qty = String(p.qty || "").trim();
                                                    if (qty) return p;
                                                    return { ...p, qty: "1" };
                                                  });
                                                  setTakeoffManualDescSuggestOpen(false);
                                                }}
                                              >
                                                <div className="flex items-center justify-between gap-3">
                                                  <div className="text-sm font-extrabold truncate min-w-0">{name}</div>
                                                  <div className="text-[12px] font-black">{money(Number(price) || 0)}</div>
                                                </div>
                                              </button>
                                            ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="col-span-4">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Qty</div>
                                    <Input
                                      type="tel"
                                      inputMode="decimal"
                                      value={takeoffManualDraft.qty}
                                      onChange={(e) => setTakeoffManualDraft((p) => ({ ...p, qty: e.target.value }))}
                                      placeholder="0"
                                    />
                                  </div>
                                  <div className="col-span-4">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Unit Price</div>
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      value={takeoffManualDraft.unitPrice}
                                      onChange={(e) => setTakeoffManualDraft((p) => ({ ...p, unitPrice: e.target.value }))}
                                      placeholder="$"
                                    />
                                  </div>
                                  <div className="col-span-4">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Total</div>
                                    <div className="rounded-xl px-3 py-2 text-[16px] md:text-sm bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.12)] text-right font-black">
                                      {money(
                                        Math.round(
                                          ((Number(String(takeoffManualDraft.qty || "").trim()) || 0) *
                                            (Number(String(takeoffManualDraft.unitPrice || "").trim()) || 0)) *
                                            100
                                        ) / 100
                                      )}
                                    </div>
                                  </div>
                                  <div className="col-span-12">
                                    <PrimaryButton
                                      data-no-swipe="true"
                                      className="w-full px-3 py-2 text-[12px]"
                                      onClick={() => {
                                        const desc = String(takeoffManualDraft.desc || "").trim();
                                        const qty = Number(String(takeoffManualDraft.qty || "").trim());
                                        const unitPrice = Number(String(takeoffManualDraft.unitPrice || "").trim());
                                        const safeQty = Number.isFinite(qty) ? qty : 0;
                                        const safeUnitPrice = Number.isFinite(unitPrice) ? unitPrice : 0;
                                        if (!desc) return;
                                        const unit = desc.toLowerCase().includes("concrete") || desc.toLowerCase().includes("fast set") || desc.toLowerCase().includes("bag") ? "bag" : "ea";
                                        const lineTotal = Math.round(safeQty * safeUnitPrice * 100) / 100;
                                        const id =
                                          typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                            ? (crypto as any).randomUUID()
                                            : `manual-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                                        setTakeoffManualItems((prev) => [
                                          ...(Array.isArray(prev) ? prev : []),
                                          {
                                            id,
                                            section: "materials",
                                            name: desc,
                                            qty: safeQty,
                                            unit,
                                            unitPrice: safeUnitPrice,
                                            lineTotal
                                          } as any
                                        ]);
                                        setTakeoffManualDraft({ desc: "", qty: "", unitPrice: "" });
                                      }}
                                    >
                                      Add line item
                                    </PrimaryButton>
                                  </div>
                                </div>
                              </div>

                              {selectedStyleKind === "wood_shadowbox_pickets" ? (
                                <div className="rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-2 py-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="text-sm font-extrabold">Rails</div>
                                    <div className="rounded-full border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.10)] px-2 py-1 text-[11px] font-extrabold text-[rgba(255,255,255,.90)]">
                                      {materialsDetails.shadowboxUse16FtRails ? "2x4x16" : "2x4x8"}
                                    </div>
                                  </div>
                                  <div className="mt-2 grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, shadowboxUse16FtRails: false }))}
                                      className={
                                        "rounded-xl px-3 py-2 text-[14px] md:text-sm border transition-none font-extrabold " +
                                        (!materialsDetails.shadowboxUse16FtRails
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                      aria-pressed={!materialsDetails.shadowboxUse16FtRails}
                                    >
                                      2x4x8
                                    </button>
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, shadowboxUse16FtRails: true }))}
                                      className={
                                        "rounded-xl px-3 py-2 text-[14px] md:text-sm border transition-none font-extrabold " +
                                        (materialsDetails.shadowboxUse16FtRails
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                      aria-pressed={materialsDetails.shadowboxUse16FtRails}
                                    >
                                      2x4x16
                                    </button>
                                  </div>
                                </div>
                              ) : null}

                              {(Array.isArray(takeoffManualItems) ? takeoffManualItems : []).length ? (
                                <div className="grid gap-2">
                                  {(Array.isArray(takeoffManualItems) ? takeoffManualItems : []).map((m, mi) => (
                                    <div
                                      key={String((m as any).id || mi)}
                                      className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-3"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="text-sm font-extrabold truncate min-w-0">{String((m as any).name || "")}{changedPrice(m as QuoteItem).sheetKey in materialUnitPrices && isOldPrice(m) ? <OldMark /> : null}</div>
                                        <div className="flex items-center gap-2">
                                          <div className="text-sm font-black">{money(Number((m as any).lineTotal) || 0)}</div>
                                          <SecondaryButton
                                            data-no-swipe="true"
                                            className="px-3 py-2 text-[12px] !border-[rgba(255,80,80,.55)] !bg-[rgba(255,80,80,.22)] !text-white"
                                            onClick={() => setTakeoffManualItems((prev) => (Array.isArray(prev) ? prev : []).filter((_, i) => i !== mi))}
                                          >
                                            ✕
                                          </SecondaryButton>
                                        </div>
                                      </div>
                                      <div className="mt-1 grid grid-cols-12 gap-2 items-end">
                                        <div className="col-span-6">
                                          <div className="text-[11px] text-[var(--muted)] mb-1">{`Qty${(m as any).unit ? ` (${(m as any).unit})` : ""}`}</div>
                                          <Input
                                            type="text"
                                            inputMode="decimal"
                                            value={String((m as any).qty ?? "")}
                                            onChange={(e) => {
                                              const raw = e.target.value;
                                              const qty = Number(String(raw || "").trim());
                                              setTakeoffManualItems((prev) =>
                                                (Array.isArray(prev) ? prev : []).map((row, i) => {
                                                  if (i !== mi) return row;
                                                  const safeQty = Number.isFinite(qty) ? qty : 0;
                                                  const unitPrice = Number((row as any).unitPrice) || 0;
                                                  const lineTotal = Math.round(safeQty * unitPrice * 100) / 100;
                                                  return { ...(row as any), qty: safeQty, lineTotal } as any;
                                                })
                                              );
                                            }}
                                          />
                                        </div>
                                        <div className="col-span-6">
                                          <div className="text-[11px] text-[var(--muted)] mb-1">Unit price</div>
                                          <Input
                                            type="text"
                                            inputMode="decimal"
                                            value={String((m as any).unitPrice ?? "")}
                                            onChange={(e) => {
                                              const raw = e.target.value;
                                              const unitPrice = Number(String(raw || "").trim());
                                              setTakeoffManualItems((prev) =>
                                                (Array.isArray(prev) ? prev : []).map((row, i) => {
                                                  if (i !== mi) return row;
                                                  const safeUnitPrice = Number.isFinite(unitPrice) ? unitPrice : 0;
                                                  const qty = Number((row as any).qty) || 0;
                                                  const lineTotal = Math.round(qty * safeUnitPrice * 100) / 100;
                                                  return { ...(row as any), unitPrice: safeUnitPrice, lineTotal } as any;
                                                })
                                              );
                                            }}
                                          />
                                        </div>
                                      </div>
                                      {(() => {
                                        const c = changedPrice(m as QuoteItem);
                                        const isListed = c.sheetKey in materialUnitPrices;
                                        return (
                                          <>
                                            {isListed && isOldPrice(m) && c.isChanged ? <PrimaryButton type="button" data-no-swipe="true" className="mt-2 min-h-11 w-full" disabled={Boolean(priceSheetSyncSaving)} onClick={() => void savePriceToSheet(c)}>{priceSheetSyncSaving === c.sheetKey ? "Saving…" : "Save this price to the Price Sheet"}</PrimaryButton> : null}
                                            {isListed && !c.isChanged ? oldPrice(m) : null}
                                            {newPrice(m)}
                                          </>
                                        );
                                      })()}
                                    </div>
                                  ))}
                                </div>
                              ) : null}

                              {(Array.isArray(takeoffPerPanelAddonItems) ? takeoffPerPanelAddonItems : []).length ? (
                                <div className="grid gap-2">
                                  {(Array.isArray(takeoffPerPanelAddonItems) ? takeoffPerPanelAddonItems : []).map((m, mi) => (
                                    <div
                                      key={String((m as any).id || `addon-${mi}`)}
                                      className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-3"
                                      style={(() => {
                                        const idx = comboCards.findIndex((c) => c.id === activeComboCardId);
                                        if (comboCards.length <= 1) return undefined;
                                    const isSharedCard = Boolean(comboCards[idx]?.shared);
                                        if (isSharedCard) return undefined;
                                        const accent = comboCardAccent(idx);
                                        if (!accent) return undefined;
                                        return {
                                          borderColor: accent.border,
                                          backgroundColor: accent.bg
                                        };
                                      })()}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="text-sm font-extrabold truncate min-w-0">{String((m as any).name || "")}{isOldPrice(m) ? <OldMark /> : null}</div>
                                        <div className="text-sm font-black">{money(Number((m as any).lineTotal) || 0)}</div>
                                      </div>
                                      <div className="mt-1 grid grid-cols-12 gap-2 items-end">
                                        <div className="col-span-6">
                                          <div className="text-[11px] text-[var(--muted)] mb-1">{`Qty${(m as any).unit ? ` (${(m as any).unit})` : ""}`}</div>
                                          <div className="grid gap-1">
                                            <div className="flex items-center gap-2">
                                              <div className="flex-1 min-w-0">
                                                <Input
                                                  className="w-full"
                                                  type="tel"
                                                  inputMode="decimal"
                                                  value={
                                                    takeoffQtyOverrideDrafts[takeoffLineKeyForItem(m)] ??
                                                    (() => {
                                                      const k = takeoffLineKeyForItem(m);
                                                      const override = Number((takeoffQtyOverrides as any)[k]);
                                                      if (Number.isFinite(override)) return String(override);
                                                      return String(Number((m as any).qty) || 0);
                                                    })()
                                                  }
                                                  onChange={(e) =>
                                                    setTakeoffQtyOverrideDrafts((prev) => ({
                                                      ...prev,
                                                      [takeoffLineKeyForItem(m)]: e.target.value
                                                    }))
                                                  }
                                                  onBlur={() => {
                                                    const k = takeoffLineKeyForItem(m);
                                                    const raw = takeoffQtyOverrideDrafts[k];
                                                    if (raw === undefined) return;
                                                    const trimmed = String(raw || "").trim();
                                                    const parsed = trimmed === "" ? NaN : Number(trimmed);
                                                    setTakeoffQtyOverrides((prev) => {
                                                      const next = { ...prev };
                                                      if (trimmed === "") {
                                                        delete next[k];
                                                      } else {
                                                        next[k] = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
                                                      }
                                                      return next;
                                                    });
                                                    setTakeoffQtyOverrideDrafts((prev) => {
                                                      const next = { ...prev };
                                                      delete next[k];
                                                      return next;
                                                    });
                                                  }}
                                                />
                                              </div>
                                              {(() => {
                                                const k = takeoffLineKeyForItem(m);
                                                const override = Number((takeoffQtyOverrides as any)[k]);
                                                if (!Number.isFinite(override)) return null;
                                                return (
                                                  <SecondaryButton
                                                    type="button"
                                                    data-no-swipe="true"
                                                    className="px-3 py-3"
                                                    aria-label="Reset quantity"
                                                    title="Reset quantity"
                                                    onClick={() => {
                                                      setTakeoffQtyOverrides((prev) => {
                                                        const next = { ...prev };
                                                        delete next[k];
                                                        return next;
                                                      });
                                                      setTakeoffQtyOverrideDrafts((prev) => {
                                                        const next = { ...prev };
                                                        delete next[k];
                                                        return next;
                                                      });
                                                      setTakeoffMaterialsStable((prev) =>
                                                        (Array.isArray(prev) ? prev : []).map((row) => {
                                                          const rk = takeoffLineKeyForItem(row);
                                                          if (rk !== k) return row;
                                                          const auto = takeoffPerPanelAddonItems.find((x) => takeoffLineKeyForItem(x) === k);
                                                          if (!auto) return row;
                                                          const qty = Number((auto as any).qty) || 0;
                                                          const unitPrice = Number((row as any).unitPrice) || 0;
                                                          const lineTotal = Math.round(qty * unitPrice * 100) / 100;
                                                          return { ...(row as any), qty, lineTotal } as QuoteItem;
                                                        })
                                                      );
                                                    }}
                                                  >
                                                    <IconRefresh className="w-4 h-4" />
                                                  </SecondaryButton>
                                                );
                                              })()}
                                            </div>
                                          </div>
                                        </div>
                                        <div className="col-span-6">
                                          <div className="text-[11px] text-[var(--muted)] mb-1">Unit price</div>
                                          <div className="rounded-xl px-3 py-2 text-[16px] md:text-sm bg-[rgba(255,255,255,.06)] border border-[rgba(255,255,255,.12)] text-right font-black">
                                            {money(Number((m as any).unitPrice) || 0)}
                                          </div>
                                        </div>
                                      </div>
                                      {oldPrice(m)}
                                      {newPrice(m)}
                                    </div>
                                  ))}
                                </div>
                              ) : null}

                              {generatedMaterials.map((m) => (
                                <div
                                  key={takeoffLineKeyForItem(m)}
                                  className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-3"
                                  style={(() => {
                                    const hasFenceBuilder = comboCards.some((c) => String((c as any)?.selectedStyle?.name || "").trim().toLowerCase() === "fence builder");
                                    if (comboCards.length > 1 && hasFenceBuilder && isFeeName(m.name)) return undefined;
                                    const ids = Array.isArray((m as any).__cardIds) ? ((m as any).__cardIds as string[]) : [];
                                    const shared = Boolean((m as any).__shared);
                                    if (shared) return undefined;
                                    if (ids.length !== 1) return undefined;
                                    const idx = comboCards.findIndex((c) => c.id === ids[0]);
                                    if (comboCards.length <= 1) return undefined;
                                    const isSharedCard = Boolean(comboCards[idx]?.shared);
                                    if (isSharedCard) return undefined;
                                    const accent = comboCardAccent(idx);
                                    if (!accent) return undefined;
                                    return {
                                      borderColor: accent.border,
                                      backgroundColor: accent.bg
                                    };
                                  })()}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="text-sm font-extrabold">{m.name}{isOldPrice(m) ? <OldMark /> : null}</div>
                                    <div className="text-sm font-black">{money(m.lineTotal)}</div>
                                  </div>
                                  {otherAluminum(m) ? <div className="text-[12px] text-[rgba(255,255,255,.8)]">{otherAluminum(m)}</div> : null}
                                  {((m as any).__vinyl || isListedKey(m.priceKey)) && !(Number(m.unitPrice) > 0) ? (
                                    <div role="alert" className="text-[12px] font-extrabold text-[rgb(255,214,10)]">No price. Type one in below.</div>
                                  ) : (m as any).__vinyl?.isEstimate && Math.abs(Number(m.unitPrice) - (m as any).__vinyl.base) < 0.005 ? (
                                    <div className="text-[12px] font-extrabold text-[rgb(255,214,10)]">Estimated, confirm the price</div>
                                  ) : isEstimated(m.priceKey, m.unitPrice) ? (
                                    <div className="text-[12px] font-extrabold text-[rgb(255,214,10)]">{ESTIMATED}</div>
                                  ) : null}
                                  <div className="mt-1 grid grid-cols-12 gap-2 items-end">
                                    <div className="col-span-6">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">{`Qty${(m as any).unit ? ` (${(m as any).unit})` : ""}`}</div>
                                      <div className="grid gap-1">
                                        <div className="flex items-center gap-2">
                                          <div className="flex-1 min-w-0">
                                            <Input
                                              className="w-full"
                                              type="tel"
                                              inputMode="decimal"
                                              value={
                                                takeoffQtyOverrideDrafts[takeoffLineKeyForItem(m)] ??
                                                (() => {
                                                  const k = takeoffLineKeyForItem(m);
                                                  const override = Number((takeoffQtyOverrides as any)[k]);
                                                  if (Number.isFinite(override)) return String(override);
                                                  return String(m.qty ?? 0);
                                                })()
                                              }
                                              onChange={(e) =>
                                                setTakeoffQtyOverrideDrafts((prev) => ({
                                                  ...prev,
                                                  [takeoffLineKeyForItem(m)]: e.target.value
                                                }))
                                              }
                                              onBlur={() => {
                                                const k = takeoffLineKeyForItem(m);
                                                const raw = takeoffQtyOverrideDrafts[k];
                                                if (raw === undefined) return;
                                                const trimmed = String(raw || "").trim();
                                                const parsed = trimmed === "" ? NaN : Number(trimmed);
                                                setTakeoffQtyOverrides((prev) => {
                                                  const next = { ...prev };
                                                  if (trimmed === "") {
                                                    delete next[k];
                                                  } else {
                                                    next[k] = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
                                                  }
                                                  return next;
                                                });
                                                setTakeoffMaterialsStable((prev) =>
                                                  (Array.isArray(prev) ? prev : []).map((row) => {
                                                    const rk = takeoffLineKeyForItem(row);
                                                    if (rk !== k) return row;
                                                    const qty = trimmed === "" ? Number((row as any).qty) || 0 : (Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                                                    const unitPrice = Number((row as any).unitPrice) || 0;
                                                    const lineTotal = Math.round(qty * unitPrice * 100) / 100;
                                                    return { ...(row as any), qty, lineTotal } as QuoteItem;
                                                  })
                                                );
                                                setTakeoffQtyOverrideDrafts((prev) => {
                                                  const next = { ...prev };
                                                  delete next[k];
                                                  return next;
                                                });
                                              }}
                                            />
                                          </div>
                                          {(() => {
                                            const k = takeoffLineKeyForItem(m);
                                            const override = Number((takeoffQtyOverrides as any)[k]);
                                            if (!Number.isFinite(override)) return null;
                                            return (
                                              <SecondaryButton
                                                type="button"
                                                data-no-swipe="true"
                                                className="px-3 py-3"
                                                aria-label="Reset quantity"
                                                title="Reset quantity"
                                                onClick={() => {
                                                  setTakeoffQtyOverrides((prev) => {
                                                    const next = { ...prev };
                                                    delete next[k];
                                                    return next;
                                                  });
                                                  setTakeoffQtyOverrideDrafts((prev) => {
                                                    const next = { ...prev };
                                                    delete next[k];
                                                    return next;
                                                  });
                                                  setTakeoffMaterialsStable((prev) =>
                                                    (Array.isArray(prev) ? prev : []).map((row) => {
                                                      const rk = takeoffLineKeyForItem(row);
                                                      if (rk !== k) return row;
                                                      const auto = generatedMaterials.find((x) => takeoffLineKeyForItem(x) === k);
                                                      if (!auto) return row;
                                                      const qty = Number((auto as any).qty) || 0;
                                                      const unitPrice = Number((row as any).unitPrice) || 0;
                                                      const lineTotal = Math.round(qty * unitPrice * 100) / 100;
                                                      return { ...(row as any), qty, lineTotal } as QuoteItem;
                                                    })
                                                  );
                                                }}
                                              >
                                                <IconRefresh className="w-4 h-4" />
                                              </SecondaryButton>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="col-span-6">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Unit price</div>
                                      <div className="flex items-center gap-2">
                                        <div className="min-w-0 flex-1">
                                      <Input
                                        type="tel"
                                        inputMode="decimal"
                                        value={
                                          takeoffUnitPriceOverrideDrafts[takeoffLineKeyForItem(m)] ??
                                          (() => {
                                            const k = takeoffLineKeyForItem(m);
                                            const override = Number((takeoffUnitPriceOverrides as any)[k]);
                                            if (Number.isFinite(override)) return String(override);
                                            return String(m.unitPrice ?? 0);
                                          })()
                                        }
                                        onChange={(e) =>
                                          setTakeoffUnitPriceOverrideDrafts((prev) => ({
                                            ...prev,
                                            [takeoffLineKeyForItem(m)]: e.target.value
                                          }))
                                        }
                                        onBlur={() => {
                                          const k = takeoffLineKeyForItem(m);
                                          const raw = takeoffUnitPriceOverrideDrafts[k];
                                          if (raw === undefined) return;
                                          const trimmed = String(raw || "").trim();
                                          const parsed = trimmed === "" ? NaN : Number(trimmed);
                                          setTakeoffUnitPriceOverrides((prev) => {
                                            const next = { ...prev };
                                            if (trimmed === "") {
                                              delete next[k];
                                            } else {
                                              next[k] = Number.isFinite(parsed) ? parsed : 0;
                                            }
                                            return next;
                                          });
                                          setTakeoffMaterialsStable((prev) =>
                                            (Array.isArray(prev) ? prev : []).map((row) => {
                                              const rk = takeoffLineKeyForItem(row);
                                              if (rk !== k) return row;
                                              const unitPrice = trimmed === "" ? Number((row as any).unitPrice) || 0 : (Number.isFinite(parsed) ? parsed : 0);
                                              const qty = Number((row as any).qty) || 0;
                                              const lineTotal = Math.round(qty * unitPrice * 100) / 100;
                                              return { ...(row as any), unitPrice, lineTotal } as QuoteItem;
                                            })
                                          );
                                          setTakeoffUnitPriceOverrideDrafts((prev) => {
                                            const next = { ...prev };
                                            delete next[k];
                                            return next;
                                          });
                                        }}
                                      />
                                        </div>
                                        {(() => {
                                          const c = changedPrice(m);
                                          // Shipping is different every time, and white goes by the black price.
                                          return c.isChanged && m.name !== SHIPPING && !isWhiteKey(m.priceKey) ? (
                                            <PrimaryButton type="button" data-no-swipe="true" className="min-h-11 shrink-0 !px-3" aria-label={`Save ${m.name} price to the Price Sheet`} disabled={Boolean(priceSheetSyncSaving)} onClick={() => void savePriceToSheet(c)}>
                                              {priceSheetSyncSaving === c.sheetKey ? "Saving…" : "Save"}
                                            </PrimaryButton>
                                          ) : null;
                                        })()}
                                      </div>
                                      {priceSheetSyncNote && priceSheetSyncNote.sheetKey === changedPrice(m).sheetKey ? <div role="status" className="mt-1 text-[11px] font-extrabold">{priceSheetSyncNote.text}</div> : null}
                                    </div>
                                  </div>
                                  {oldPrice(m, changedPrice(m))}
                                  {newPrice(m)}
                                </div>
                              ))}

                              {(() => {
                                const unpriced = generatedMaterials.filter((m) => isListedKey(m.priceKey) && Number(m.qty) > 0 && !(Number(m.unitPrice) > 0));
                                const blank = unpriced.length;
                                const from = [unpriced.some((m) => isAfdKey(m.priceKey)) && DISTRIBUTORS.afd, unpriced.some((m) => !isAfdKey(m.priceKey)) && DISTRIBUTORS.weatherables].filter(Boolean).join(" and ");
                                return blank ? <div role="alert" className="mb-2 rounded-xl border-2 border-[rgb(255,214,10)] p-3 text-[13px] font-extrabold text-[rgb(255,225,90)]">{blank === 1 ? "1 item above has" : `${blank} items above have`} no price, so this total is too low. Get the price from {from} and type it in.</div> : null;
                              })()}
                              {(() => {
                                const lines = [...generatedMaterials, ...takeoffManualItems, ...takeoffPerPanelAddonItems].filter((m) => newPriceOf(m) !== null);
                                return lines.length || isRepriced ? (
                                  <div className="mb-2 rounded-xl border border-[rgba(255,255,255,.25)] p-3 text-[13px]">
                                    {lines.length ? <><b>{lines.length} price{lines.length === 1 ? " here is" : "s here are"} different on your Price Sheet now.</b> {loadedStatus === "sold" || loadedStatus === "complete" ? "This job is sold, so it keeps what you quoted. Updating a price and saving changes what they owe." : "This quote keeps its prices unless you update them."}</> : <b>Prices here have been changed since it was quoted.</b>}
                                    <div className="mt-2 grid gap-2">
                                      {lines.length > 1 ? <SecondaryButton type="button" data-no-swipe="true" className="min-h-11 w-full" onClick={() => window.confirm(`Update all ${lines.length} prices on this estimate? The total changes when you save.`) && applyNewPrices(lines)}>Update all {lines.length}</SecondaryButton> : null}
                                      {isRepriced ? <SecondaryButton type="button" data-no-swipe="true" className="min-h-11 w-full" onClick={putBackPrices}>Put back the quoted prices</SecondaryButton> : null}
                                    </div>
                                  </div>
                                ) : null;
                              })()}
                              {(() => {
                                const old = [...generatedMaterials, ...takeoffManualItems, ...takeoffPerPanelAddonItems].filter((m) => isOldPrice(m)).length;
                                return old ? (
                                  <div className="px-3 text-[13px] text-[rgb(255,225,90)]">
                                    <b>* {old === 1 ? "This product's price hasn't" : `These ${old} products' prices haven't`} been updated in a month.</b> If you checked and it&apos;s the same, tap No change. If it went up or down, type the new price and tap Save. You can also leave it as is.
                                  </div>
                                ) : null;
                              })()}

                              <div className="border-t border-[rgba(255,255,255,.30)] px-3 pt-3">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-sm font-extrabold">Materials &amp; expenses total</div>
                                  <div className="text-base font-black">
                                    {money(takeoffMaterialsAndExpensesTotal)}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-sm text-[var(--muted)] px-1">Select a style to generate materials.</div>
                      )}

                    </>
                  ) : s.key === "labor" ? (
                    <div>
                      <div className="grid gap-2">
                        <div className="flex items-center justify-between gap-3 px-3 py-2">
                          <div>
                            <div className="text-sm font-extrabold">Fence removal</div>
                            <div className="text-[11px] text-[var(--muted)]">
                              {removalLf > 0 ? `${removalLf.toFixed(0)} LF at $${rates.removal}/LF` : `$${rates.removal}/LF. Tap the trash can on a segment to include it.`}
                            </div>
                          </div>
                          <div className="text-sm font-black">{money(removalTotal)}</div>
                        </div>

                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-3">
                          <div className="grid md:grid-cols-12 gap-2">
                            <div className="md:col-span-12 flex items-center justify-between gap-3">
                              <div className="text-sm font-extrabold">Days labor</div>
                              <div className="text-sm font-black">{money(laborDaysTotal)}</div>
                            </div>
                            <div className="md:col-span-12">
                              <div className="text-[11px] text-[var(--muted)] mb-1">Days</div>
                              <Select value={String(laborDays)} onChange={(e) => setLaborDays(Number(e.target.value))}>
                                {Array.from({ length: 41 }).map((_, i) => {
                                  const v = i * 0.25;
                                  return (
                                    <option key={v} value={String(v)}>
                                      {v.toFixed(2)}
                                    </option>
                                  );
                                })}
                              </Select>
                              <div className="mt-2 grid grid-cols-12 gap-2 items-end">
                                <div className="col-span-5">
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Manual days</div>
                                  <Input
                                    type="tel"
                                    inputMode="decimal"
                                    value={laborManualDays}
                                    onChange={(e) => setLaborManualDays(e.target.value)}
                                    placeholder="0"
                                  />
                                </div>
                                <div className="col-span-5">
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Manual cost</div>
                                  <Input
                                    type="tel"
                                    inputMode="decimal"
                                    value={laborManualCost}
                                    onChange={(e) => setLaborManualCost(e.target.value)}
                                    placeholder="$"
                                  />
                                </div>
                                <div className="col-span-2">
                                  <div className="text-[11px] text-[var(--muted)] mb-1"> </div>
                                  <SecondaryButton
                                    data-no-swipe="true"
                                    className="w-full px-2 py-2 text-[12px]"
                                    aria-label="Clear manual override"
                                    title="Clear manual override"
                                    onClick={() => {
                                      setLaborManualDays("");
                                      setLaborManualCost("");
                                    }}
                                  >
                                    ✕
                                  </SecondaryButton>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <SecondaryButton
                            aria-pressed={toughDigEnabled}
                            onClick={() => setToughDigEnabled((v) => !v)}
                            data-no-swipe="true"
                            className={
                              (toughDigEnabled
                                ? "!bg-[rgba(255,214,10,.34)] !border-[rgba(255,214,10,.65)] hover:!bg-[rgba(255,214,10,.34)] "
                                : "") +
                              "w-full flex items-center justify-between gap-3 px-3 py-3 text-sm transition-none active:bg-[rgba(255,214,10,.34)] active:border-[rgba(255,214,10,.65)]"
                            }
                          >
                            <span>Tough dig (adds 5%)</span>
                            <span>{money(toughDigItem.lineTotal)}</span>
                          </SecondaryButton>

                          {splitWithNeighborsEnabled && toughDigEnabled ? (() => {
                            const idx = items.findIndex((it) => String((it as any)?.section || "") === "labor" && String((it as any)?.name || "") === "Tough dig (5%)");
                            if (idx < 0) return null;
                            const row = items[idx] as any;
                            return (
                              <div className="mt-2 grid gap-2">
                                <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={String(row.payerType || "individual") !== "shared"}
                                    onClick={() => {
                                      const primaryPartyId = parties[0]?.id || "";
                                      recalc(idx, { payerType: "individual", payerPartyId: String(row.payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                                    }}
                                    className={
                                      (String(row.payerType || "individual") !== "shared"
                                        ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Individual
                                  </SecondaryButton>
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    disabled={parties.length < 2}
                                    aria-pressed={String(row.payerType || "") === "shared"}
                                    onClick={() => {
                                      if (parties.length < 2) return;
                                      const ids = parties.map((p) => p.id);
                                      const existing = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const next = existing.filter((id) => ids.includes(id));
                                      recalc(idx, { payerType: "shared", payerPartyId: undefined, payerPartyIds: next as any });
                                    }}
                                    className={
                                      (String(row.payerType || "") === "shared"
                                        ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Shared
                                  </SecondaryButton>
                                </div>

                                {String(row.payerType || "individual") === "shared" ? (
                                  <div className="grid gap-1">
                                    {parties.map((p) => {
                                      const current = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const selected = current.includes(p.id);
                                      return (
                                        <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                          <input
                                            type="checkbox"
                                            checked={selected}
                                            onChange={(e) => {
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, p.id]))
                                                : current.filter((id) => id !== p.id);
                                              recalc(idx, { payerPartyIds: next as any });
                                            }}
                                          />
                                          <span>{String(p.name || "(unnamed)")}</span>
                                        </label>
                                      );
                                    })}
                                    {(() => {
                                      const current = Array.isArray(row.payerPartyIds)
                                        ? (row.payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                                        : [];
                                      if (current.length >= 2) return null;
                                      return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                    })()}
                                    {parties.length < 2 ? (
                                      <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div>
                                    <Select value={String(row.payerPartyId || parties[0]?.id || "")} onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}>
                                      {parties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {String(p.name || "(unnamed)")}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                )}
                              </div>
                            );
                          })() : null}
                        </div>

                        <div>
                          <SecondaryButton
                            aria-pressed={gradeEnabled}
                            onClick={() => setGradeEnabled((v) => !v)}
                            data-no-swipe="true"
                            className={
                              (gradeEnabled
                                ? "!bg-[rgba(255,214,10,.34)] !border-[rgba(255,214,10,.65)] hover:!bg-[rgba(255,214,10,.34)] "
                                : "") +
                              "w-full flex items-center justify-between gap-3 px-3 py-3 text-sm transition-none active:bg-[rgba(255,214,10,.34)] active:border-[rgba(255,214,10,.65)]"
                            }
                          >
                            <span>Steep grade (adds 5%)</span>
                            <span>{money(gradeSurchargeItem.lineTotal)}</span>
                          </SecondaryButton>

                          {splitWithNeighborsEnabled && gradeEnabled ? (() => {
                            const idx = items.findIndex((it) => String((it as any)?.section || "") === "labor" && String((it as any)?.name || "") === "Steep grade (5%)");
                            if (idx < 0) return null;
                            const row = items[idx] as any;
                            return (
                              <div className="mt-2 grid gap-2">
                                <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={String(row.payerType || "individual") !== "shared"}
                                    onClick={() => {
                                      const primaryPartyId = parties[0]?.id || "";
                                      recalc(idx, { payerType: "individual", payerPartyId: String(row.payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                                    }}
                                    className={
                                      (String(row.payerType || "individual") !== "shared"
                                        ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Individual
                                  </SecondaryButton>
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    disabled={parties.length < 2}
                                    aria-pressed={String(row.payerType || "") === "shared"}
                                    onClick={() => {
                                      if (parties.length < 2) return;
                                      const ids = parties.map((p) => p.id);
                                      const existing = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const next = existing.filter((id) => ids.includes(id));
                                      recalc(idx, { payerType: "shared", payerPartyId: undefined, payerPartyIds: next as any });
                                    }}
                                    className={
                                      (String(row.payerType || "") === "shared"
                                        ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Shared
                                  </SecondaryButton>
                                </div>

                                {String(row.payerType || "individual") === "shared" ? (
                                  <div className="grid gap-1">
                                    {parties.map((p) => {
                                      const current = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const selected = current.includes(p.id);
                                      return (
                                        <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                          <input
                                            type="checkbox"
                                            checked={selected}
                                            onChange={(e) => {
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, p.id]))
                                                : current.filter((id) => id !== p.id);
                                              recalc(idx, { payerPartyIds: next as any });
                                            }}
                                          />
                                          <span>{String(p.name || "(unnamed)")}</span>
                                        </label>
                                      );
                                    })}
                                    {(() => {
                                      const current = Array.isArray(row.payerPartyIds)
                                        ? (row.payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                                        : [];
                                      if (current.length >= 2) return null;
                                      return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                    })()}
                                    {parties.length < 2 ? (
                                      <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div>
                                    <Select value={String(row.payerPartyId || parties[0]?.id || "")} onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}>
                                      {parties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {String(p.name || "(unnamed)")}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                )}
                              </div>
                            );
                          })() : null}
                        </div>

                        {splitWithNeighborsEnabled ? (() => {
                          const idx = items.findIndex((it) => String((it as any)?.section || "") === "labor" && String((it as any)?.name || "") === "Grading");
                          if (idx < 0) return null;
                          const row = items[idx] as any;
                          if (Math.round((Number(row.lineTotal) || 0) * 100) === 0) return null;
                          return (
                            <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[12px] font-black">Grading</div>
                                <div className="text-[11px] text-[var(--muted)]">{money(Number(row.lineTotal) || 0)}</div>
                              </div>

                              <div className="mt-2 grid gap-2">
                                <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={String(row.payerType || "individual") !== "shared"}
                                    onClick={() => {
                                      const primaryPartyId = parties[0]?.id || "";
                                      recalc(idx, { payerType: "individual", payerPartyId: String(row.payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                                    }}
                                    className={
                                      (String(row.payerType || "individual") !== "shared"
                                        ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Individual
                                  </SecondaryButton>
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    disabled={parties.length < 2}
                                    aria-pressed={String(row.payerType || "") === "shared"}
                                    onClick={() => {
                                      if (parties.length < 2) return;
                                      const ids = parties.map((p) => p.id);
                                      const existing = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const next = existing.filter((id) => ids.includes(id));
                                      recalc(idx, { payerType: "shared", payerPartyId: undefined, payerPartyIds: next as any });
                                    }}
                                    className={
                                      (String(row.payerType || "") === "shared"
                                        ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Shared
                                  </SecondaryButton>
                                </div>

                                {String(row.payerType || "individual") === "shared" ? (
                                  <div className="grid gap-1">
                                    {parties.map((p) => {
                                      const current = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const selected = current.includes(p.id);
                                      return (
                                        <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                          <input
                                            type="checkbox"
                                            checked={selected}
                                            onChange={(e) => {
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, p.id]))
                                                : current.filter((id) => id !== p.id);
                                              recalc(idx, { payerPartyIds: next as any });
                                            }}
                                          />
                                          <span>{String(p.name || "(unnamed)")}</span>
                                        </label>
                                      );
                                    })}
                                    {(() => {
                                      const current = Array.isArray(row.payerPartyIds)
                                        ? (row.payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                                        : [];
                                      if (current.length >= 2) return null;
                                      return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                    })()}
                                    {parties.length < 2 ? (
                                      <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div>
                                    <Select value={String(row.payerPartyId || parties[0]?.id || "")} onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}>
                                      {parties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {String(p.name || "(unnamed)")}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })() : null}

                        {splitWithNeighborsEnabled ? (() => {
                          const idx = items.findIndex((it) => String((it as any)?.section || "") === "labor" && String((it as any)?.name || "") === "Tree removal");
                          if (idx < 0) return null;
                          const row = items[idx] as any;
                          if (Math.round((Number(row.lineTotal) || 0) * 100) === 0) return null;
                          return (
                            <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[12px] font-black">Tree removal</div>
                                <div className="text-[11px] text-[var(--muted)]">{money(Number(row.lineTotal) || 0)}</div>
                              </div>

                              <div className="mt-2 grid gap-2">
                                <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={String(row.payerType || "individual") !== "shared"}
                                    onClick={() => {
                                      const primaryPartyId = parties[0]?.id || "";
                                      recalc(idx, { payerType: "individual", payerPartyId: String(row.payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                                    }}
                                    className={
                                      (String(row.payerType || "individual") !== "shared"
                                        ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Individual
                                  </SecondaryButton>
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    disabled={parties.length < 2}
                                    aria-pressed={String(row.payerType || "") === "shared"}
                                    onClick={() => {
                                      if (parties.length < 2) return;
                                      const ids = parties.map((p) => p.id);
                                      const existing = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const next = existing.filter((id) => ids.includes(id));
                                      recalc(idx, { payerType: "shared", payerPartyId: undefined, payerPartyIds: next as any });
                                    }}
                                    className={
                                      (String(row.payerType || "") === "shared"
                                        ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Shared
                                  </SecondaryButton>
                                </div>

                                {String(row.payerType || "individual") === "shared" ? (
                                  <div className="grid gap-1">
                                    {parties.map((p) => {
                                      const current = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const selected = current.includes(p.id);
                                      return (
                                        <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                          <input
                                            type="checkbox"
                                            checked={selected}
                                            onChange={(e) => {
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, p.id]))
                                                : current.filter((id) => id !== p.id);
                                              recalc(idx, { payerPartyIds: next as any });
                                            }}
                                          />
                                          <span>{String(p.name || "(unnamed)")}</span>
                                        </label>
                                      );
                                    })}
                                    {(() => {
                                      const current = Array.isArray(row.payerPartyIds)
                                        ? (row.payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                                        : [];
                                      if (current.length >= 2) return null;
                                      return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                    })()}
                                    {parties.length < 2 ? (
                                      <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div>
                                    <Select value={String(row.payerPartyId || parties[0]?.id || "")} onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}>
                                      {parties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {String(p.name || "(unnamed)")}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })() : null}

                        {splitWithNeighborsEnabled ? (() => {
                          const idx = items.findIndex((it) => String((it as any)?.section || "") === "labor" && String((it as any)?.name || "") === "Stump grinding");
                          if (idx < 0) return null;
                          const row = items[idx] as any;
                          if (Math.round((Number(row.lineTotal) || 0) * 100) === 0) return null;
                          return (
                            <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[12px] font-black">Stump grinding</div>
                                <div className="text-[11px] text-[var(--muted)]">{money(Number(row.lineTotal) || 0)}</div>
                              </div>

                              <div className="mt-2 grid gap-2">
                                <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    aria-pressed={String(row.payerType || "individual") !== "shared"}
                                    onClick={() => {
                                      const primaryPartyId = parties[0]?.id || "";
                                      recalc(idx, { payerType: "individual", payerPartyId: String(row.payerPartyId || "") || primaryPartyId, payerPartyIds: undefined });
                                    }}
                                    className={
                                      (String(row.payerType || "individual") !== "shared"
                                        ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Individual
                                  </SecondaryButton>
                                  <SecondaryButton
                                    type="button"
                                    data-no-swipe="true"
                                    disabled={parties.length < 2}
                                    aria-pressed={String(row.payerType || "") === "shared"}
                                    onClick={() => {
                                      if (parties.length < 2) return;
                                      const ids = parties.map((p) => p.id);
                                      const existing = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const next = existing.filter((id) => ids.includes(id));
                                      recalc(idx, { payerType: "shared", payerPartyId: undefined, payerPartyIds: next as any });
                                    }}
                                    className={
                                      (String(row.payerType || "") === "shared"
                                        ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                        : "") + "px-3 py-2 text-[12px]"
                                    }
                                  >
                                    Shared
                                  </SecondaryButton>
                                </div>

                                {String(row.payerType || "individual") === "shared" ? (
                                  <div className="grid gap-1">
                                    {parties.map((p) => {
                                      const current = Array.isArray(row.payerPartyIds) ? (row.payerPartyIds as any[]).map((x) => String(x || "")) : [];
                                      const selected = current.includes(p.id);
                                      return (
                                        <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                          <input
                                            type="checkbox"
                                            checked={selected}
                                            onChange={(e) => {
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, p.id]))
                                                : current.filter((id) => id !== p.id);
                                              recalc(idx, { payerPartyIds: next as any });
                                            }}
                                          />
                                          <span>{String(p.name || "(unnamed)")}</span>
                                        </label>
                                      );
                                    })}
                                    {(() => {
                                      const current = Array.isArray(row.payerPartyIds)
                                        ? (row.payerPartyIds as any[]).map((x) => String(x || "").trim()).filter((x) => Boolean(x))
                                        : [];
                                      if (current.length >= 2) return null;
                                      return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                    })()}
                                    {parties.length < 2 ? (
                                      <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div>
                                    <Select value={String(row.payerPartyId || parties[0]?.id || "")} onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}>
                                      {parties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {String(p.name || "(unnamed)")}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })() : null}

                      </div>
                    </div>
                  ) : (
                    rows.map((row) => {
                      const idx = items.findIndex((it) => it === row);
                      const isAdditional = s.key === "additional";
                      return (
                        <div key={idx} className="rounded-2xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-3">
                          <div className="grid md:grid-cols-12 gap-2">
                            <div className="md:col-span-5">
                              {isAdditional ? null : <div className="text-[11px] text-[var(--muted)] mb-1">Item</div>}
                              <Input
                                value={row.name}
                                onChange={(e) => recalc(idx, { name: e.target.value })}
                                placeholder={isAdditional ? "Service" : "Line item name"}
                              />
                            </div>
                            <div className="md:col-span-2">
                              {isAdditional ? null : <div className="text-[11px] text-[var(--muted)] mb-1">Qty</div>}
                              <Input
                                type="tel"
                                inputMode="decimal"
                                value={
                                  itemNumberDrafts[`${idx}:qty`] ??
                                  (isAdditional && (Number(row.qty) || 0) === 0 ? "" : String(row.qty))
                                }
                                onChange={(e) =>
                                  setItemNumberDrafts((prev) => ({
                                    ...prev,
                                    [`${idx}:qty`]: e.target.value
                                  }))
                                }
                                onBlur={() => {
                                  const raw = itemNumberDrafts[`${idx}:qty`];
                                  if (raw === undefined) return;
                                  recalc(idx, { qty: raw === "" ? 0 : Number(raw) });
                                  setItemNumberDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[`${idx}:qty`];
                                    return next;
                                  });
                                }}
                                placeholder={isAdditional ? "Quantity" : ""}
                              />
                            </div>
                            <div className="md:col-span-2">
                              {isAdditional ? null : <div className="text-[11px] text-[var(--muted)] mb-1">Unit</div>}
                              <Select value={row.unit} onChange={(e) => recalc(idx, { unit: e.target.value })}>
                                <option value="ea">ea</option>
                                <option value="ft">ft</option>
                                <option value="lf">lf</option>
                                <option value="yd">yd</option>
                              </Select>
                            </div>
                            <div className="md:col-span-2">
                              {isAdditional ? null : <div className="text-[11px] text-[var(--muted)] mb-1">Unit Price</div>}
                              <Input
                                type="tel"
                                inputMode="decimal"
                                value={
                                  itemNumberDrafts[`${idx}:unitPrice`] ??
                                  (isAdditional && (Number(row.unitPrice) || 0) === 0 ? "" : String(row.unitPrice))
                                }
                                onChange={(e) =>
                                  setItemNumberDrafts((prev) => ({
                                    ...prev,
                                    [`${idx}:unitPrice`]: e.target.value
                                  }))
                                }
                                onBlur={() => {
                                  const raw = itemNumberDrafts[`${idx}:unitPrice`];
                                  if (raw === undefined) return;
                                  recalc(idx, { unitPrice: raw === "" ? 0 : Number(raw) });
                                  setItemNumberDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[`${idx}:unitPrice`];
                                    return next;
                                  });
                                }}
                                placeholder={isAdditional ? "Unit price" : ""}
                              />
                            </div>
                            <div className="md:col-span-1">
                              {isAdditional ? (
                                <div className="text-[11px] text-[var(--muted)] mb-1"> </div>
                              ) : (
                                <div className="text-[11px] text-[var(--muted)] mb-1"> </div>
                              )}
                              <SecondaryButton onClick={() => removeItem(idx)} className="w-full">✕</SecondaryButton>
                            </div>
                          </div>

                          {splitWithNeighborsEnabled && isAdditional ? (
                            <div className="mt-2 grid gap-2">
                              <div className="text-[11px] text-[var(--muted)]">Paid by</div>
                              <div className="flex flex-wrap items-center gap-2">
                                <SecondaryButton
                                  type="button"
                                  data-no-swipe="true"
                                  aria-pressed={String((row as any).payerType || "individual") !== "shared"}
                                  onClick={() => {
                                    const primaryPartyId = parties[0]?.id || "";
                                    recalc(idx, {
                                      payerType: "individual",
                                      payerPartyId: String((row as any).payerPartyId || "") || primaryPartyId,
                                      payerPartyIds: undefined
                                    });
                                  }}
                                  className={
                                    (String((row as any).payerType || "individual") !== "shared"
                                      ? "!bg-[rgba(60,140,255,.24)] !border-[rgba(60,140,255,.70)] !text-[rgba(235,245,255,.98)] "
                                      : "") + "px-3 py-2 text-[12px]"
                                  }
                                >
                                  Individual
                                </SecondaryButton>
                                <SecondaryButton
                                  type="button"
                                  data-no-swipe="true"
                                  disabled={parties.length < 2}
                                  aria-pressed={String((row as any).payerType || "") === "shared"}
                                  onClick={() => {
                                    if (parties.length < 2) return;
                                    const ids = parties.map((p) => p.id);
                                    const existing = Array.isArray((row as any).payerPartyIds)
                                      ? (((row as any).payerPartyIds as any[]) || []).map((x) => String(x || ""))
                                      : [];
                                    const next = existing.filter((id) => ids.includes(id));
                                    recalc(idx, {
                                      payerType: "shared",
                                      payerPartyId: undefined,
                                      payerPartyIds: next as any
                                    });
                                  }}
                                  className={
                                    (String((row as any).payerType || "") === "shared"
                                      ? "!bg-[rgba(255,214,10,.30)] !border-[rgba(255,214,10,.55)] !text-[rgba(255,244,200,.98)] "
                                      : "") + "px-3 py-2 text-[12px]"
                                  }
                                >
                                  Shared
                                </SecondaryButton>
                              </div>

                              {String((row as any).payerType || "individual") === "shared" ? (
                                <div className="grid gap-1">
                                  {parties.map((p) => {
                                    const current = Array.isArray((row as any).payerPartyIds)
                                      ? (((row as any).payerPartyIds as any[]) || []).map((x) => String(x || ""))
                                      : [];
                                    const selected = current.includes(p.id);
                                    return (
                                      <label key={p.id} className="flex items-center gap-2 text-[12px] font-black">
                                        <input
                                          type="checkbox"
                                          checked={selected}
                                          onChange={(e) => {
                                            const next = e.target.checked
                                              ? Array.from(new Set([...current, p.id]))
                                              : current.filter((id) => id !== p.id);
                                            recalc(idx, { payerPartyIds: next as any });
                                          }}
                                        />
                                        <span>{String(p.name || "(unnamed)")}</span>
                                      </label>
                                    );
                                  })}
                                  {(() => {
                                    const current = Array.isArray((row as any).payerPartyIds)
                                      ? (((row as any).payerPartyIds as any[]) || [])
                                          .map((x) => String(x || "").trim())
                                          .filter((x) => Boolean(x))
                                      : [];
                                    if (current.length >= 2) return null;
                                    return <div className="text-[11px] text-[var(--muted)]">Select at least 2 parties to split this shared item.</div>;
                                  })()}
                                  {parties.length < 2 ? (
                                    <div className="text-[11px] text-[var(--muted)]">Add at least 2 parties to use Shared.</div>
                                  ) : null}
                                </div>
                              ) : (
                                <div>
                                  <Select
                                    value={String((row as any).payerPartyId || parties[0]?.id || "")}
                                    onChange={(e) => recalc(idx, { payerPartyId: e.target.value })}
                                  >
                                    {parties.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {String(p.name || "(unnamed)")}
                                      </option>
                                    ))}
                                  </Select>
                                </div>
                              )}
                            </div>
                          ) : null}
                          <div className="mt-2 text-right text-sm font-black">{money(row.lineTotal)}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </GlassCard>
            ) : null}
          </div>
        );
      })}

      <SectionTitle title="Notes" />
      <GlassCard className="p-4">
        <textarea
          aria-label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Gate codes, access, special requests"
          className={
            "w-full min-h-[120px] rounded-xl px-3 py-2 text-[16px] md:text-sm " +
            "bg-[rgba(255,255,255,.08)] border border-[rgba(255,255,255,.14)] " +
            "outline-none focus:ring-2 focus:ring-[rgba(138,90,43,.55)]"
          }
        />

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="text-sm font-extrabold">Pre-install photos</div>
          <SecondaryButton
            data-no-swipe="true"
            onClick={() => {
              preInstallPhotoInputRef.current?.click();
            }}
          >
            Add photo
          </SecondaryButton>
        </div>

        <input
          ref={preInstallPhotoInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) setNotePhotoIdx((cur) => cur ?? preInstallPhotos.length);
            addPreInstallPhotos(files);
            e.target.value = "";
          }}
        />

        {unsavableText ? (
          <div role="alert" className="mt-3 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[12px] font-extrabold">{unsavableText}</div>
        ) : null}

        {preInstallPhotos.length ? (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {preInstallPhotos.map((p, idx) => (
              <div key={`${idx}`} className="grid gap-1 content-start">
              <div className="relative rounded-xl overflow-hidden border border-[rgba(255,255,255,.14)] bg-[rgba(255,255,255,.06)]">
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => setPhotoViewerSrc(p.src)}
                  className="relative block w-full text-left"
                >
                  <div className="relative w-full aspect-square">
                    <NextImage src={p.src} alt="" fill sizes="120px" className="object-cover" />
                  </div>
                </button>
                <button
                  type="button"
                  data-no-swipe="true"
                  onClick={() => {
                    setPreInstallRemoved((prev) => [...prev, ...removedPhotoKeys(p)]);
                    setPreInstallPhotos((prev) => prev.filter((_, i) => i !== idx));
                    setNotePhotoIdx((cur) => (cur === idx ? null : cur != null && cur > idx ? cur - 1 : cur));
                  }}
                  className="absolute top-1 right-1 rounded-full border border-[rgba(255,255,255,.18)] bg-[rgba(20,30,24,.72)] backdrop-blur-ios px-2 py-1 text-[11px] font-extrabold"
                >
                  ✕
                </button>

                {p.note ? (
                  <div className="absolute left-1 bottom-1 right-1 rounded-lg border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.72)] backdrop-blur-ios px-2 py-1 text-[10px] font-extrabold truncate">
                    {p.note}
                  </div>
                ) : (
                  <button
                    type="button"
                    data-no-swipe="true"
                    onClick={() => setNotePhotoIdx(idx)}
                    className="absolute left-1 bottom-1 rounded-lg border border-[rgba(255,255,255,.14)] bg-[rgba(20,30,24,.72)] backdrop-blur-ios px-2 py-1 text-[10px] font-extrabold"
                  >
                    Add note
                  </button>
                )}
              </div>
              <SecondaryButton
                data-no-swipe="true"
                className="w-full px-2 py-2 text-[12px]"
                disabled={!p.src}
                aria-label={`Draw on pre-install photo ${idx + 1}`}
                onClick={() => setDrawSource({ photo: p.ink?.original ?? p.src, ink: p.ink ?? null, justAdded: false, preInstall: idx })}
              >
                Draw
              </SecondaryButton>
              </div>
            ))}
          </div>
        ) : null}
      </GlassCard>

      {portalReady && notePhotoIdx != null && preInstallPhotos[notePhotoIdx] ? createPortal(
        <div className="vf-sharp fixed inset-0 z-[70] grid place-items-center p-4" data-no-swipe="true">
          <div
            className="absolute inset-0 bg-[rgba(0,0,0,.45)]"
            onClick={() => setNotePhotoIdx(null)}
          />
          <div className="relative w-full max-w-[520px]" onClick={(e) => e.stopPropagation()}>
            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-black">Photo note</div>
                <SecondaryButton onClick={() => setNotePhotoIdx(null)}>Close</SecondaryButton>
              </div>

              <div className="mt-3 relative w-full aspect-[4/3] rounded-2xl overflow-hidden border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]">
                <NextImage src={preInstallPhotos[notePhotoIdx].src} alt="" fill sizes="520px" className="object-cover" />
              </div>

              <div className="mt-3">
                <div className="text-[11px] text-[var(--muted)] mb-1">Comment</div>
                <Input
                  value={preInstallPhotos[notePhotoIdx].note}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPreInstallPhotos((prev) => prev.map((p, i) => (i === notePhotoIdx ? { ...p, note: v, editedAt: Date.now() } : p)));
                  }}
                  placeholder=""
                />
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <SecondaryButton
                  data-no-swipe="true"
                  onClick={() => {
                    const next = notePhotoIdx + 1;
                    if (next < preInstallPhotos.length) setNotePhotoIdx(next);
                    else setNotePhotoIdx(null);
                  }}
                >
                  Next
                </SecondaryButton>
                <PrimaryButton
                  data-no-swipe="true"
                  onClick={() => setNotePhotoIdx(null)}
                >
                  Done
                </PrimaryButton>
              </div>
            </GlassCard>
          </div>
        </div>,
        document.body
      ) : null}

      {portalReady && stylePickerIdx
        ? createPortal(
          <div className="vf-sharp fixed inset-0 z-[60] flex items-center justify-center p-4" data-no-swipe="true">
            <div
              className="absolute inset-0 touch-none bg-[rgba(0,0,0,.45)]"
              onClick={() => setStylePickerIdx(false)}
            />
            <div className="relative w-full max-w-[520px]">
              <GlassCard className="p-4 max-h-[80dvh] overflow-y-auto overscroll-contain backdrop-blur-none [-webkit-backdrop-filter:none]">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-extrabold">Choose style</div>
                  <SecondaryButton onClick={() => setStylePickerIdx(false)}>Close</SecondaryButton>
                </div>

                {selectedFenceType === "vinyl" ? (
                  <div className="mt-3">
                    <div className="mb-2 grid grid-cols-2 gap-2" role="group" aria-label="Styles from">
                      {(Object.keys(VINYL_DISTRIBUTORS) as VinylDistributor[]).map((d) => <button key={d} type="button" data-no-swipe="true" aria-pressed={vinylList === d} onClick={() => setVinylListOf(d)} className={"min-h-11 rounded-xl border px-2 text-[15px] font-extrabold " + (vinylList === d ? "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.34)]" : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]")}>{VINYL_DISTRIBUTORS[d]}</button>)}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {([["privacy", "Privacy"], ["semi-privacy", "Semi-privacy"], ["pool", "Pool"], ["horse", "Horse"], ["picket", "Picket"]] as const).map(([tab, label]) => (
                        <button
                          key={tab}
                          type="button"
                          data-no-swipe="true"
                          aria-pressed={vinylStyleTab === tab}
                          onClick={() => setVinylStyleTab(tab)}
                          className={
                            "min-h-11 flex-auto whitespace-nowrap rounded-xl px-3 text-[15px] border transition-none font-extrabold " +
                            (vinylStyleTab === tab
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {selectedFenceType === "chainlink" ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {([["residential", "Residential"], ["commercial", "Commercial"]] as const).map(([tab, label]) => (
                      <button
                        key={tab}
                        type="button"
                        data-no-swipe="true"
                        aria-pressed={chainTab === tab}
                        onClick={() => setChainTab(tab)}
                        className={
                          "min-h-11 rounded-xl px-1 text-[15px] border transition-none font-extrabold " +
                          (chainTab === tab
                            ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                            : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {(() => {
                  const isPicked = (st: StyleOption) => selectedStyle?.name === st.name;
                  const card = (st: StyleOption) => (
                    <div key={st.name} className="relative grid min-w-0">
                    <button
                      type="button"
                      onClick={() => setStylePreview(st)}
                      className={
                        "rounded-2xl border p-2 text-left transition-none " +
                        (isPicked(st)
                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)]"
                          : "border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)]")
                      }
                    >
                      {selectedFenceType === "vinyl" && hasVinylSpec(st.name) ? <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-[#c9d9cf]"><VinylDrawing name={st.name} pick={usualPick(st.name)} isSmall /></div> : chainStyle(st.name) ? <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-[#dfe8e1]"><ChainDrawing name={st.name} isSmall /></div> : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedFenceType === "wood" && hasWoodSpec(st.name) ? woodPhoto(st.name) : st.thumb}
                        alt=""
                        className="w-full aspect-[4/3] rounded-xl object-cover"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallbackDone === "1") return;
                          img.dataset.fallbackDone = "1";
                          img.src =
                            "data:image/svg+xml;charset=utf-8," +
                            encodeURIComponent(
                              `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 60'>
                                <rect width='80' height='60' rx='12' fill='rgba(255,255,255,.08)'/>
                                <rect x='10' y='10' width='60' height='40' rx='10' fill='rgba(0,0,0,.18)'/>
                                <path d='M18 40l10-10 10 10 10-12 14 18H18z' fill='rgba(255,255,255,.22)'/>
                                <circle cx='28' cy='24' r='5' fill='rgba(255,255,255,.22)'/>
                              </svg>`
                            );
                        }}
                      />
                      )}
                      <div className="mt-2 text-sm font-extrabold">{st.name.replace(/^Homestead /, "")}</div>
                      {homesteadStyle(st.name) ? <div className="text-[12px]">{homesteadStyle(st.name)!.about}</div> : null}
                      {chainStyle(st.name) ? <div className="text-[12px]">{chainStyle(st.name)!.about}</div> : null}
                      {st.afd?.ours ? <div className="text-[12px]">Matches our {st.afd.ours}</div> : null}
                      {st.afd?.isSimilar ? <div className="text-[12px] text-[var(--muted)]">Picture is a similar style</div> : null}
                    </button>
                    {selectedFenceType === "wood" && hasWoodSpec(st.name) ? <SpecsButton spec={() => ({ title: woodTitle(st.name), rows: [] })} picture={<WoodSheet name={st.name} hasPhoto />} /> : null}
                    {selectedFenceType === "vinyl" && hasVinylSpec(st.name) ? <SpecsButton spec={() => ({ title: st.name, rows: [] })} picture={<VinylSheet name={st.name} hasPhoto priceOf={vinylPriceOf} />} /> : null}
                    {chainStyle(st.name) ? <SpecsButton spec={() => ({ title: st.name, rows: [] })} picture={<ChainSheet name={st.name} />} /> : null}
                    {st.distributor ? <SpecsButton spec={() => styleSpec(st.name)} picture={<Schematic style={afdStyle(st.name)!} name={st.name} height={aluminumHeights(st.name).includes(48) ? 48 : aluminumHeights(st.name)[0]} />} /> : null}
                    </div>
                  );
                  if (selectedFenceType !== "aluminum") return <div className="mt-3 grid grid-cols-2 gap-2">{visibleStyleOptions.map(card)}</div>;
                  const sections = [...new Set(AFD_STYLES.map((s) => s.section))];
                  return (
                    <>
                      <div className="mt-3 rounded-2xl border border-[rgba(255,255,255,.25)] p-3">
                        <div className="text-lg font-black">{DISTRIBUTORS.weatherables}</div>
                        <div className="mt-2 grid grid-cols-2 gap-2">{visibleStyleOptions.map(card)}</div>
                      </div>
                      <div className="mt-4 rounded-2xl border border-[rgba(255,255,255,.25)] p-3">
                        <div className="text-lg font-black">{DISTRIBUTORS.afd}</div>
                        {sections.map((section) => (
                          <div key={section}>
                            <div className="mt-3 text-[13px] font-extrabold text-[rgb(255,225,90)]">{section}</div>
                            <div className="mt-1 grid grid-cols-2 gap-2">{afdOptions.filter((st) => st.afd?.section === section).map(card)}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}

                {portalReady && stylePreview
                  ? createPortal(
                    <div className="vf-sharp fixed inset-0 z-[70]" data-no-swipe="true">
                      <div
                        className="absolute inset-0 z-[70] bg-[rgba(12,15,9,.95)]"
                        onClick={() => setStylePreview(null)}
                      />
                      <div className="absolute inset-0 z-[80]">
                        <SwipeGallery
                          items={previewOptions}
                          drawn={(name) => (chainStyle(name) ? <ChainDrawing name={name} isSmall /> : selectedFenceType === "vinyl" && hasVinylSpec(name) ? <VinylDrawing name={name} pick={usualPick(name)} isSmall /> : null)}
                          index={previewOptions.findIndex((st) => st.name === stylePreview.name)}
                          onIndexChange={(i) => setStylePreview(previewOptions[i])}
                          onTap={() => setStylePreview(null)}
                        />

                        <div className="absolute left-0 right-0 top-0 z-[85] flex items-center justify-between gap-3 p-4 pointer-events-auto" style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}>
                          <SecondaryButton
                            data-no-swipe="true"
                            onClick={() => setStylePreview(null)}
                          >
                            Back
                          </SecondaryButton>
                          <div className="min-w-0 text-center">
                            <div className="text-sm font-extrabold truncate capitalize">{stylePreview.name}</div>
                            <div className="text-[11px] text-[var(--muted)]">
                              {previewOptions.findIndex((st) => st.name === stylePreview.name) + 1} of {previewOptions.length}
                            </div>
                          </div>
                          <PrimaryButton
                            data-no-swipe="true"
                            onClick={() => {
                              setMaterialStyle(stylePreview);
                              setStylePreview(null);
                            }}
                          >
                            OK
                          </PrimaryButton>
                        </div>
                      </div>
                    </div>,
                    document.body
                  )
                  : null}

              </GlassCard>
            </div>
          </div>,
          document.body
        )
        : null}

      {isVinylDrawn ? <div ref={mixDrawingRef} hidden aria-hidden="true">{upgradedGate ? <VinylGateDrawing fence={selectedStyle!.name} pick={vinylPick(materialsDetails)} style={upgradedGate.style} kind={upgradedGate.kind} /> : <VinylDrawing name={selectedStyle!.name} pick={vinylPick(materialsDetails)} isSmall />}</div> : null}
      {askDetailsSave ? (
        <SavePrompt
          title="Save your changes?"
          note={`You changed the details on ${estimateName.trim() || "this estimate"}.${loadedStatus === "sold" || loadedStatus === "complete" ? " This job is sold, so saving can change what they owe." : ""} If you close without saving, they're still here, but you could lose them when you leave this estimate.`}
          saveLabel="Save and close"
          skipLabel="Close without saving"
          save={saveBeforeLeaving}
          then={leaveDetails}
          onStay={() => setAskDetailsSave(false)}
        />
      ) : null}
      {portalReady && materialsDetailsOpen
        ? createPortal(
          <div className="vf-sharp fixed inset-0 z-[60] grid place-items-center p-4" data-no-swipe="true" onPointerDownCapture={beforeDetailsTouch} onKeyDownCapture={beforeDetailsTouch}>
            <div
              className="absolute inset-0 touch-none bg-[rgba(0,0,0,.45)]"
              onClick={closeDetails}
            />
            <div className="relative w-full max-w-[980px]">
              <GlassCard className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-32px)] flex-col p-4 backdrop-blur-none [-webkit-backdrop-filter:none]">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <div className="text-sm font-extrabold">Materials details</div>
                  <div className="flex items-center gap-2">
                    {selectedFenceType === "wood" && selectedStyle && hasWoodSpec(selectedStyle.name) ? <SecondaryButton onClick={() => openSpecs({ title: woodTitle(selectedStyle.name), rows: [] }, <WoodSheet name={selectedStyle.name} details={materialsDetails} hasPhoto />)}>Specs</SecondaryButton> : null}
                    {selectedFenceType === "vinyl" && selectedStyle && hasVinylSpec(selectedStyle.name) ? <SecondaryButton onClick={() => openSpecs({ title: selectedStyle.name, rows: [] }, <VinylSheet name={selectedStyle.name} pick={vinylPick(materialsDetails)} hasPhoto />)}>Specs</SecondaryButton> : null}
                    {selectedFenceType === "chainlink" && selectedStyle && chainStyle(selectedStyle.name) ? <SecondaryButton onClick={() => openSpecs({ title: selectedStyle.name, rows: [] }, <ChainSheet name={selectedStyle.name} pick={materialsDetails.chainLink} />)}>Specs</SecondaryButton> : null}
                    <button type="button" data-no-swipe="true" aria-label="Close details" onClick={closeDetails} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[rgba(255,255,255,.35)] bg-[rgb(20,30,24)] text-white"><CloseX /></button>
                  </div>
                </div>

                <div className="min-h-0 overflow-y-auto overscroll-contain">
                <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {(selectedFenceType === "wood" || selectedFenceType === "aluminum" || selectedFenceType === "chainlink") ? (
                    <div className="lg:col-span-2 rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Concrete mix</div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, concreteMix: "standard" }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                            (String(materialsDetails.concreteMix || "standard") === "standard"
                              ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                        >
                          Standard (60lb bag)
                        </button>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, concreteMix: "fast_set" }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                            (String(materialsDetails.concreteMix || "standard") === "fast_set"
                              ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                        >
                          Fast Set (50lb bag)
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {selectedFenceType === "wood" && String(selectedStyle?.name || "").trim().toLowerCase() === "fence builder" ? (
                    <>
                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Posts + Layout</div>

                        {(() => {
                          const ensureDesign = () => {
                            const id = String((fenceBuilder as any)?.selectedDesignId || "");
                            const designs = Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : [];
                            if (id && designs.find((d: any) => String(d?.id || "") === id)) return id;
                            const nextId =
                              typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                ? (crypto as any).randomUUID()
                                : `fb-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                            const nextDesign: FenceBuilderDesign = {
                              id: nextId,
                              name: "Fence Builder",
                              postCentersFt: 7.5,
                              postMaterialKey: "",
                              panelComponents: [],
                              postComponents: [],
                              fastenersPerPanel: [],
                              wireMeshEnabled: false
                            };
                            const next: FenceBuilderState = {
                              ...(fenceBuilder as any),
                              selectedDesignId: nextId,
                              designs: [nextDesign]
                            };
                            persistFenceBuilder(next);
                            setFenceBuilderEditingId(nextId);
                            return nextId;
                          };
                          const designId = ensureDesign();
                          const designs = Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : [];
                          const design = designs.find((d: any) => String(d?.id || "") === String(designId || "")) ?? null;
                          if (!design) return null;

                          return (
                            <>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Post centers (ft)</div>
                                  <Input
                                    value={String((design as any)?.postCentersFt ?? "")}
                                    onChange={(e) => {
                                      const n = Number(e.target.value);
                                      const v = Number.isFinite(n) ? n : 0;
                                      const nextDesigns = designs.map((d: any) =>
                                        String(d?.id || "") === String(designId) ? { ...(d as any), postCentersFt: v } : d
                                      );
                                      persistFenceBuilder({ ...(fenceBuilder as any), designs: nextDesigns } as any);
                                    }}
                                    placeholder="7.5"
                                    inputMode="decimal"
                                  />
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Extra posts</div>
                                  <Input
                                    value={String(extraPosts ?? "")}
                                    onChange={(e) => setExtraPosts(Math.max(0, Number(e.target.value) || 0))}
                                    inputMode="numeric"
                                  />
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="text-[11px] text-[var(--muted)] mb-1">Post type</div>
                                <div className="grid grid-cols-[140px_1fr] gap-2 items-center">
                                  <Select value={fenceBuilderPostFilter} onChange={(e) => setFenceBuilderPostFilter(e.target.value as any)}>
                                    <option value="all">All</option>
                                    <option value="pressure">Pressure treated</option>
                                    <option value="cedar">Cedar</option>
                                    <option value="cedartone">CedarTone</option>
                                    <option value="rough">Rough sawn</option>
                                  </Select>
                                  <Select
                                    value={String((design as any)?.postMaterialKey || "")}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      const nextDesigns = designs.map((d: any) =>
                                        String(d?.id || "") === String(designId) ? { ...(d as any), postMaterialKey: v } : d
                                      );
                                      persistFenceBuilder({ ...(fenceBuilder as any), designs: nextDesigns } as any);
                                    }}
                                  >
                                    <option value="">Select post type</option>
                                    {fenceBuilderPostOptionsFiltered.map((o) => (
                                      <option key={o.key} value={o.key}>{o.label}</option>
                                    ))}
                                  </Select>
                                </div>
                              </div>

                              <div className="mt-3 rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                                <div className="text-[11px] text-[var(--muted)] mb-2">Add post (not in list)</div>
                                <div className="grid grid-cols-12 gap-2 items-end">
                                  <div className="col-span-12 md:col-span-7">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Post name</div>
                                    <Input value={fenceBuilderQuickPostName} onChange={(e) => setFenceBuilderQuickPostName(e.target.value)} placeholder="e.g. 4x4 x 12' Pressure Treated Post" />
                                  </div>
                                  <div className="col-span-8 md:col-span-3">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Unit price</div>
                                    <Input value={fenceBuilderQuickPostUnitPrice} onChange={(e) => setFenceBuilderQuickPostUnitPrice(e.target.value)} inputMode="decimal" placeholder="0" />
                                  </div>
                                  <div className="col-span-4 md:col-span-2">
                                    <PrimaryButton
                                      data-no-swipe="true"
                                      onClick={() => {
                                        const name = String(fenceBuilderQuickPostName || "").trim();
                                        const unitPrice = Number(fenceBuilderQuickPostUnitPrice);
                                        if (!name || !Number.isFinite(unitPrice)) return;
                                        const key =
                                          typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                            ? (crypto as any).randomUUID()
                                            : `cat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                                        const nextItem: FenceBuilderCatalogItem = { key, name, unit: "ea", unitPrice };
                                        const nextCatalog = [...(Array.isArray((fenceBuilder as any)?.catalog) ? (fenceBuilder as any).catalog : []), nextItem];
                                        const nextDesigns = designs.map((d: any) =>
                                          String(d?.id || "") === String(designId) ? { ...(d as any), postMaterialKey: `catalog:${key}` } : d
                                        );
                                        persistFenceBuilder({ ...(fenceBuilder as any), catalog: nextCatalog, designs: nextDesigns } as any);
                                        setFenceBuilderQuickPostName("");
                                        setFenceBuilderQuickPostUnitPrice("");
                                      }}
                                      disabled={!String(fenceBuilderQuickPostName || "").trim()}
                                    >
                                      Add
                                    </PrimaryButton>
                                  </div>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>

                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Fence Builder</div>

                        {(() => {
                          const id = String((fenceBuilder as any)?.selectedDesignId || fenceBuilderEditingId || "");
                          const designs = Array.isArray((fenceBuilder as any)?.designs) ? (fenceBuilder as any).designs : [];
                          const design = designs.find((d: any) => String(d?.id || "") === id) ?? null;
                          if (!design) return <div className="text-xs opacity-70">No active Fence Builder design.</div>;

                          const updateDesign = (patch: any) => {
                            const nextDesigns = designs.map((d: any) => (String(d?.id || "") === id ? { ...(d as any), ...patch } : d));
                            persistFenceBuilder({ ...(fenceBuilder as any), selectedDesignId: id, designs: nextDesigns } as any);
                            setFenceBuilderEditingId(id);
                          };

                          return (
                            <>
                              <div className="grid grid-cols-1 gap-2">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Title</div>
                                  <Input
                                    value={String((design as any)?.name || "")}
                                    onChange={(e) => updateDesign({ name: e.target.value })}
                                    placeholder="Fence name"
                                  />
                                </div>

                                <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                                  <div className="text-[11px] text-[var(--muted)] mb-2">Caps + Arbor</div>
                                  <div className="grid grid-cols-3 gap-2">
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, postCaps: !p.postCaps }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                                        (materialsDetails.postCaps
                                          ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      Post caps
                                    </button>
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, topCaps: !p.topCaps }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                                        (materialsDetails.topCaps
                                          ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      Top caps
                                    </button>
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, arbor: !p.arbor }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                                        (materialsDetails.arbor
                                          ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      Arbor
                                    </button>
                                  </div>

                                  {materialsDetails.topCaps ? (
                                    <div className="mt-3">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Top cap material</div>
                                      <Select
                                        value={materialsDetails.topCapMaterial}
                                        onChange={(e) => setMaterialsDetails((p) => ({ ...p, topCapMaterial: e.target.value as any }))}
                                      >
                                        <option value="Pressure treated">Pressure treated</option>
                                        <option value="Cedar">Cedar</option>
                                        <option value="Rough sawn cedar">Rough sawn cedar</option>
                                        <option value="Cedar tone">Cedar tone</option>
                                      </Select>
                                    </div>
                                  ) : null}
                                </div>

                                <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                                  <div className="text-[11px] text-[var(--muted)] mb-2">Pickets</div>

                                  <div>
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Use picket math</div>
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => updateDesign({ picketsEnabled: !Boolean((design as any)?.picketsEnabled) })}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                                        (Boolean((design as any)?.picketsEnabled)
                                          ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      {Boolean((design as any)?.picketsEnabled) ? "On" : "Off"}
                                    </button>
                                  </div>

                                  {Boolean((design as any)?.picketsEnabled) ? (
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                      <div>
                                        <div className="text-[11px] text-[var(--muted)] mb-1">Pickets</div>
                                        <Select
                                          value={String((design as any)?.picketMaterial || "Pressure treated")}
                                          onChange={(e) => updateDesign({ picketMaterial: e.target.value })}
                                        >
                                          <option value="Pressure treated">Pressure treated</option>
                                          <option value="Cedar">Cedar</option>
                                          <option value="Rough sawn cedar">Rough sawn cedar</option>
                                          <option value="Rough sawn cedar 5/8">Rough sawn cedar (5/8)</option>
                                          <option value="Rough sawn cedar 3/4">Rough sawn cedar (3/4)</option>
                                          <option value="Cedar tone">Cedar tone</option>
                                        </Select>
                                      </div>
                                      <div>
                                        <div className="text-[11px] text-[var(--muted)] mb-1">Spacing (in)</div>
                                        <Input
                                          type="tel"
                                          inputMode="decimal"
                                          value={String((design as any)?.picketSpacingIn ?? "5.5")}
                                          onChange={(e) => {
                                            const n = Number(String(e.target.value || "").trim());
                                            const safe = Number.isFinite(n) ? n : 5.5;
                                            updateDesign({ picketSpacingIn: safe });
                                          }}
                                          placeholder="5.5"
                                        />
                                      </div>
                                    </div>
                                  ) : null}
                                </div>

                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Per panel components</div>
                                  <div className="mt-2 space-y-2">
                                    {(Array.isArray((design as any)?.panelComponents) ? (design as any).panelComponents : []).map((row: any, idx: number) => {
                                      const filter = (fenceBuilderPanelRowFilters[idx] || "all") as any;
                                      const opts = fenceBuilderOptionsForFilter(filter);
                                      return (
                                        <div key={idx} className="grid grid-cols-[110px_1fr_120px_36px] gap-2 items-center">
                                          <Select
                                            value={filter}
                                            onChange={(e) => {
                                              const v = e.target.value as any;
                                              setFenceBuilderPanelRowFilters((p) => ({ ...p, [idx]: v }));
                                            }}
                                          >
                                            <option value="all">All</option>
                                            <option value="2x4">2x4</option>
                                            <option value="1x4">1x4</option>
                                            <option value="pickets">Pickets</option>
                                            <option value="5_4">5/4</option>
                                            <option value="misc">Misc</option>
                                          </Select>
                                          <Select
                                            value={String(row?.materialKey || "")}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              const nextPanels = (Array.isArray((design as any).panelComponents) ? (design as any).panelComponents : []).map((r: any, i: number) => i === idx ? { ...r, materialKey: v } : r);
                                              updateDesign({ panelComponents: nextPanels });
                                            }}
                                          >
                                            <option value="">Select material</option>
                                            {opts.map((o) => (
                                              <option key={o.key} value={o.key}>{o.label}</option>
                                            ))}
                                          </Select>
                                          <Input
                                            type="number"
                                            step="0.01"
                                            value={String(row?.qtyPerPanel ?? "")}
                                            onChange={(e) => {
                                              const n = Number(e.target.value);
                                              const v = Number.isFinite(n) ? n : 0;
                                              const nextPanels = (Array.isArray((design as any).panelComponents) ? (design as any).panelComponents : []).map((r: any, i: number) => i === idx ? { ...r, qtyPerPanel: v } : r);
                                              updateDesign({ panelComponents: nextPanels });
                                            }}
                                            placeholder="qty"
                                            inputMode="decimal"
                                          />
                                          <button
                                            type="button"
                                            data-no-swipe="true"
                                            className="h-9 w-9 rounded-lg border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.12)] font-black"
                                            onClick={() => {
                                              const nextPanels = (Array.isArray((design as any).panelComponents) ? (design as any).panelComponents : []).filter((_: any, i: number) => i !== idx);
                                              updateDesign({ panelComponents: nextPanels });
                                              setFenceBuilderPanelRowFilters((prev) => {
                                                const next: any = { ...prev };
                                                delete next[idx];
                                                return next;
                                              });
                                            }}
                                          >
                                            ×
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <div className="mt-2">
                                    <SecondaryButton
                                      data-no-swipe="true"
                                      onClick={() => {
                                        const nextPanels = [...(Array.isArray((design as any).panelComponents) ? (design as any).panelComponents : []), { materialKey: "", qtyPerPanel: 0 }];
                                        updateDesign({ panelComponents: nextPanels });
                                      }}
                                    >
                                      Add material
                                    </SecondaryButton>
                                  </div>
                                </div>

                                <div className="mt-4">
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Per post components</div>
                                  <div className="mt-2 space-y-2">
                                    {(Array.isArray((design as any)?.postComponents) ? (design as any).postComponents : []).map((row: any, idx: number) => (
                                      <div key={idx} className="grid grid-cols-[1fr,120px,36px] gap-2 items-center">
                                        <Select
                                          value={String(row?.materialKey || "")}
                                          onChange={(e) => {
                                            const v = e.target.value;
                                            const nextRows = (Array.isArray((design as any).postComponents) ? (design as any).postComponents : []).map((r: any, i: number) => i === idx ? { ...r, materialKey: v } : r);
                                            updateDesign({ postComponents: nextRows });
                                          }}
                                        >
                                          <option value="">Select material</option>
                                          {fenceBuilderMaterialOptions.map((o) => (
                                            <option key={o.key} value={o.key}>{o.label}</option>
                                          ))}
                                        </Select>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={String(row?.qtyPerPost ?? "")}
                                          onChange={(e) => {
                                            const n = Number(e.target.value);
                                            const v = Number.isFinite(n) ? n : 0;
                                            const nextRows = (Array.isArray((design as any).postComponents) ? (design as any).postComponents : []).map((r: any, i: number) => i === idx ? { ...r, qtyPerPost: v } : r);
                                            updateDesign({ postComponents: nextRows });
                                          }}
                                          placeholder="qty"
                                          inputMode="decimal"
                                        />
                                        <button
                                          type="button"
                                          data-no-swipe="true"
                                          className="h-9 w-9 rounded-lg border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.12)] font-black"
                                          onClick={() => {
                                            const nextRows = (Array.isArray((design as any).postComponents) ? (design as any).postComponents : []).filter((_: any, i: number) => i !== idx);
                                            updateDesign({ postComponents: nextRows });
                                          }}
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="mt-2">
                                    <SecondaryButton
                                      data-no-swipe="true"
                                      onClick={() => {
                                        const nextRows = [...(Array.isArray((design as any).postComponents) ? (design as any).postComponents : []), { materialKey: "", qtyPerPost: 0 }];
                                        updateDesign({ postComponents: nextRows });
                                      }}
                                    >
                                      Add per-post material
                                    </SecondaryButton>
                                  </div>
                                </div>

                                <div className="mt-4">
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Fasteners per panel</div>
                                  <div className="mt-2 space-y-2">
                                    {(Array.isArray((design as any)?.fastenersPerPanel) ? (design as any).fastenersPerPanel : []).map((row: any, idx: number) => (
                                      <div key={idx} className="grid grid-cols-[1fr,120px,36px] gap-2 items-center">
                                        <Select
                                          value={String(row?.fastenerKey || "")}
                                          onChange={(e) => {
                                            const v = e.target.value;
                                            const nextRows = (Array.isArray((design as any).fastenersPerPanel) ? (design as any).fastenersPerPanel : []).map((r: any, i: number) => i === idx ? { ...r, fastenerKey: v } : r);
                                            updateDesign({ fastenersPerPanel: nextRows });
                                          }}
                                        >
                                          <option value="">Select fastener</option>
                                          {fastenerOptions.map((o) => (
                                            <option key={o.key} value={o.key}>{o.label}</option>
                                          ))}
                                        </Select>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={String(row?.qtyPerPanel ?? "")}
                                          onChange={(e) => {
                                            const n = Number(e.target.value);
                                            const v = Number.isFinite(n) ? n : 0;
                                            const nextRows = (Array.isArray((design as any).fastenersPerPanel) ? (design as any).fastenersPerPanel : []).map((r: any, i: number) => i === idx ? { ...r, qtyPerPanel: v } : r);
                                            updateDesign({ fastenersPerPanel: nextRows });
                                          }}
                                          placeholder="qty"
                                          inputMode="decimal"
                                        />
                                        <button
                                          type="button"
                                          data-no-swipe="true"
                                          className="h-9 w-9 rounded-lg border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.12)] font-black"
                                          onClick={() => {
                                            const nextRows = (Array.isArray((design as any).fastenersPerPanel) ? (design as any).fastenersPerPanel : []).filter((_: any, i: number) => i !== idx);
                                            updateDesign({ fastenersPerPanel: nextRows });
                                          }}
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="mt-2">
                                    <SecondaryButton
                                      data-no-swipe="true"
                                      onClick={() => {
                                        const nextRows = [...(Array.isArray((design as any).fastenersPerPanel) ? (design as any).fastenersPerPanel : []), { fastenerKey: "", qtyPerPanel: 0 }];
                                        updateDesign({ fastenersPerPanel: nextRows });
                                      }}
                                    >
                                      Add fastener
                                    </SecondaryButton>
                                  </div>
                                </div>

                                <div className="mt-4">
                                  <label className="flex items-center gap-2 text-sm">
                                    <input
                                      type="checkbox"
                                      checked={Boolean((design as any)?.wireMeshEnabled)}
                                      onChange={(e) => updateDesign({ wireMeshEnabled: Boolean(e.target.checked) })}
                                    />
                                    <span className="font-extrabold">Wire mesh</span>
                                  </label>
                                </div>

                                <div className="mt-4">
                                  <div className="text-[11px] text-[var(--muted)] mb-2">Catalog</div>
                                  <div className="grid grid-cols-12 gap-2 items-end">
                                    <div className="col-span-12 md:col-span-6">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Name</div>
                                      <Input value={fenceBuilderCatalogName} onChange={(e) => setFenceBuilderCatalogName(e.target.value)} placeholder="Material name" />
                                    </div>
                                    <div className="col-span-6 md:col-span-2">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Unit</div>
                                      <Select value={fenceBuilderCatalogUnit} onChange={(e) => setFenceBuilderCatalogUnit(e.target.value as any)}>
                                        <option value="ea">ea</option>
                                        <option value="box">box</option>
                                      </Select>
                                    </div>
                                    <div className="col-span-6 md:col-span-2">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Unit price</div>
                                      <Input value={fenceBuilderCatalogUnitPrice} onChange={(e) => setFenceBuilderCatalogUnitPrice(e.target.value)} inputMode="decimal" placeholder="0" />
                                    </div>
                                    <div className="col-span-12 md:col-span-2">
                                      <PrimaryButton
                                        data-no-swipe="true"
                                        onClick={() => {
                                          const name = String(fenceBuilderCatalogName || "").trim();
                                          const unitPrice = Number(fenceBuilderCatalogUnitPrice);
                                          if (!name || !Number.isFinite(unitPrice)) return;
                                          const key =
                                            typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                              ? (crypto as any).randomUUID()
                                              : `cat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                                          const nextItem: FenceBuilderCatalogItem = { key, name, unit: fenceBuilderCatalogUnit, unitPrice };
                                          const nextCatalog = [...(Array.isArray((fenceBuilder as any)?.catalog) ? (fenceBuilder as any).catalog : []), nextItem];
                                          persistFenceBuilder({ ...(fenceBuilder as any), catalog: nextCatalog } as any);
                                          setFenceBuilderCatalogName("");
                                          setFenceBuilderCatalogUnitPrice("");
                                          setFenceBuilderCatalogUnit("ea");
                                        }}
                                        disabled={!String(fenceBuilderCatalogName || "").trim()}
                                      >
                                        Add
                                      </PrimaryButton>
                                    </div>
                                  </div>

                                  <div className="mt-2 space-y-1">
                                    {(Array.isArray((fenceBuilder as any)?.catalog) ? (fenceBuilder as any).catalog : []).map((c: any) => (
                                      <div key={String(c?.key || "")} className="flex items-center justify-between gap-2 text-xs">
                                        <div className="min-w-0 truncate font-extrabold">{String(c?.name || "")}</div>
                                        <div className="shrink-0 opacity-80">{String(c?.unit || "ea")} @ {money(Number(c?.unitPrice) || 0)}</div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </>
                  ) : selectedFenceType === "aluminum" ? (
                  <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                    <div className="text-[11px] text-[var(--muted)] mb-2">Aluminum details</div>
                      <div className="mb-3"><AluminumDistributorPicker value={!selectedStyle ? materialsDetails.aluminumDistributor : isAfdStyle(selectedStyle.name) ? "afd" : "weatherables"} style={selectedStyle?.name ?? ""} height={aluminumAllowedPanelHeights.includes(Number(materialsDetails.aluminumPanelHeight)) ? Number(materialsDetails.aluminumPanelHeight) : aluminumAllowedPanelHeights[0]} prices={materialUnitPrices} costs={aluminumCosts} onPick={pickDistributor} /></div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Panel height</div>
                          <Select
                            value={String(materialsDetails.aluminumPanelHeight)}
                            onChange={(e) =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                aluminumPanelHeight: Math.max(0, Number(e.target.value) || 0)
                              }))
                            }
                          >
                            {aluminumAllowedPanelHeights.map((h) => (
                              <option key={h} value={String(h)}>
                                {h === 54 ? "4.5'" : `${Math.round(h / 12)}'`}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Panel width</div>
                          <div className="rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] px-3 py-2 text-[13px] font-black">
                            {panelFeet(selectedStyle?.name ?? "", materialsDetails)} ft
                          </div>
                        </div>
                      </div>

                      {selectedStyle && isAfdStyle(selectedStyle.name) ? (
                        <AfdOptions style={afdStyle(selectedStyle.name)!} panels={activeCardSegments.reduce((n, s) => n + Math.ceil((Number(s.length) || 0) / panelFeet(selectedStyle.name, materialsDetails)), 0)} height={aluminumAllowedPanelHeights.includes(Number(materialsDetails.aluminumPanelHeight)) ? Number(materialsDetails.aluminumPanelHeight) : aluminumAllowedPanelHeights[0]} details={materialsDetails} gates={gatesIn(activeCardSegments)} prices={materialUnitPrices} onChange={(patch) => setMaterialsDetails((p) => ({ ...p, ...patch }))} />
                      ) : selectedStyle && afdStyle(selectedStyle.name) ? (
                        <WxOptions style={selectedStyle.name} height={aluminumAllowedPanelHeights.includes(Number(materialsDetails.aluminumPanelHeight)) ? Number(materialsDetails.aluminumPanelHeight) : aluminumAllowedPanelHeights[0]} details={materialsDetails} gates={gatesIn(activeCardSegments)} prices={materialUnitPrices} onChange={(patch) => setMaterialsDetails((p) => ({ ...p, ...patch }))} />
                      ) : null}

                      <div className="mt-3 grid gap-2">
                        <div className="text-[11px] text-[var(--muted)]">Post selectors</div>

                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, aluminumGateAuto: !p.aluminumGateAuto }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold text-left " +
                            (materialsDetails.aluminumGateAuto
                              ? "bg-[rgba(255,214,10,.20)] border-[rgba(255,214,10,.55)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.aluminumGateAuto}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>Auto-fill gate posts</div>
                            <div className="text-[11px] text-[var(--muted)]">{materialsDetails.aluminumGateAuto ? "On" : "Off"}</div>
                          </div>
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Corner posts</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumCornerPosts: Math.max(0, (Number(p.aluminumCornerPosts) || 0) - 1)
                                  }))
                                }
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {Math.max(0, Number(materialsDetails.aluminumCornerPosts) || 0)}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumCornerPosts: Math.max(0, (Number(p.aluminumCornerPosts) || 0) + 1)
                                  }))
                                }
                              >
                                +
                              </PrimaryButton>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                            <div className="text-[11px] text-[var(--muted)] mb-1">End posts</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumEndPosts: Math.max(0, (Number(p.aluminumEndPosts) || 0) - 1)
                                  }))
                                }
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {Math.max(0, Number(materialsDetails.aluminumEndPosts) || 0)}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumEndPosts: Math.max(0, (Number(p.aluminumEndPosts) || 0) + 1)
                                  }))
                                }
                              >
                                +
                              </PrimaryButton>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Gate posts</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumGatePosts: Math.max(0, (Number(p.aluminumGatePosts) || 0) - 1)
                                  }))
                                }
                                disabled={materialsDetails.aluminumGateAuto}
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {materialsDetails.aluminumGateAuto ? aluminumPostsSummary.gateDerived : Math.max(0, Number(materialsDetails.aluminumGatePosts) || 0)}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumGatePosts: Math.max(0, (Number(p.aluminumGatePosts) || 0) + 1)
                                  }))
                                }
                                disabled={materialsDetails.aluminumGateAuto}
                              >
                                +
                              </PrimaryButton>
                            </div>
                            <div className="mt-1 text-[10px] text-[var(--muted)]">Auto = 2 posts per gate (incl. doubles)</div>
                          </div>

                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Blank posts</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumBlankPosts: Math.max(0, (Number(p.aluminumBlankPosts) || 0) - 1)
                                  }))
                                }
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {Math.max(0, Number(materialsDetails.aluminumBlankPosts) || 0)}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    aluminumBlankPosts: Math.max(0, (Number(p.aluminumBlankPosts) || 0) + 1)
                                  }))
                                }
                              >
                                +
                              </PrimaryButton>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2">
                          <div className="text-[11px] text-[var(--muted)]">Total posts</div>
                          <div className="text-[14px] font-black">{aluminumPostsSummary.total}</div>
                        </div>
                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2">
                          <div className="text-[11px] text-[var(--muted)]">Line posts</div>
                          <div className="text-[14px] font-black">{aluminumPostsSummary.line}</div>
                        </div>
                      </div>
                    </div>
                  ) : selectedFenceType === "vinyl" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <VinylOptions
                        style={selectedStyle?.name ?? ""}
                        styleKey={vinylStyle}
                        details={materialsDetails}
                        allowed={vinylAllowed}
                        runs={gateRuns}
                        tools={driveTools}
                        otherGates={segments.filter((s) => !s.removed && !activeCardSegments.includes(s) && (isWalkGateSegment(s) || isDoubleGateSegment(s))).map((s) => `The ${isDoubleGateSegment(s) ? "double" : "walk"} gate on ${s.label}`)}
                        panels={vinylPartCount("panel")}
                        posts={vinylPartCount("post") + (isRanchRail(vinylStyle) ? vinylPartCount("panel") : 0)}
                        unpriced={vinylUnpriced.map((m) => m.name)}
                        priceOf={vinylPriceOf}
                        costs={vinylCosts}
                        openGate={gateToShow}
                        onMaker={pickVinylMaker}
                        change={(patch) => changeVinyl(selectedStyle?.name ?? "", patch)}
                        set={(patch) => setMaterialsDetails((p) => ({ ...p, ...patch }))}
                      />
                    </div>
                  ) : selectedFenceType === "chainlink" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <ChainOptions
                        style={selectedStyle?.name ?? ""}
                        pick={materialsDetails.chainLink}
                        gates={activeCardSegments.filter((s) => isWalkGateSegment(s) || isDoubleGateSegment(s)).map((s) => ({ id: String(s.id), label: s.label, feet: Number(s.length) || 0, kind: isDoubleGateSegment(s) ? "double" : "walk" }))}
                        tools={driveTools}
                        openGate={gateToShow}
                        takeoff={chainTakeoff(selectedStyle?.name ?? "", materialsDetails.chainLink, chainRuns(String(activeComboCardId)), Number(extraPosts) || 0)}
                        unpriced={vinylUnpriced.map((m) => m.name)}
                        hasEstimates={vinylRows.some((m) => (m as any).__vinyl.isEstimate)}
                        onChange={(chainLink) => setMaterialsDetails((p) => ({ ...p, chainLink }))}
                      />
                    </div>
                  ) : null}

                  {selectedStyleKind === "wood_four_rail_poplar" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Four rail poplar</div>

                      <div>
                        <div className="text-[11px] text-[var(--muted)] mb-1">Wire mesh</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailPoplarWireMesh: !p.fourRailPoplarWireMesh }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailPoplarWireMesh
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailPoplarWireMesh}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailPoplarWireMesh ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>

                      <div className="mt-2">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Post caps</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailPoplarPostCaps: !p.fourRailPoplarPostCaps }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailPoplarPostCaps
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailPoplarPostCaps}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailPoplarPostCaps ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>

                      <div className="mt-2">
                        <div className="text-[11px] text-[var(--muted)] mb-1">3 rail</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailPoplarThreeRail: !p.fourRailPoplarThreeRail }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailPoplarThreeRail
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailPoplarThreeRail}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailPoplarThreeRail ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {selectedStyleKind === "wood_4_rail_wire_mesh" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">4 rail wire mesh</div>

                      <div>
                        <div className="text-[11px] text-[var(--muted)] mb-1">Wire mesh</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailWireMeshWireMesh: !p.fourRailWireMeshWireMesh }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailWireMeshWireMesh
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailWireMeshWireMesh}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailWireMeshWireMesh ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>

                      <div className="mt-2">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Post caps</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailWireMeshPostCaps: !p.fourRailWireMeshPostCaps }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailWireMeshPostCaps
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailWireMeshPostCaps}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailWireMeshPostCaps ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>

                      <div className="mt-2">
                        <div className="text-[11px] text-[var(--muted)] mb-1">3 rail</div>
                        <button
                          type="button"
                          data-no-swipe="true"
                          onClick={() => setMaterialsDetails((p) => ({ ...p, fourRailWireMeshThreeRail: !p.fourRailWireMeshThreeRail }))}
                          className={
                            "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                            (materialsDetails.fourRailWireMeshThreeRail
                              ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                              : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                          }
                          aria-pressed={materialsDetails.fourRailWireMeshThreeRail}
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-extrabold">{materialsDetails.fourRailWireMeshThreeRail ? "On" : "Off"}</div>
                            <div className="text-[11px] text-[var(--muted)]">Tap</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {selectedStyleKind === "wood_wire_mesh" && String(selectedStyle?.name || "")
                    .trim()
                    .toLowerCase()
                    .replaceAll("/", ":")
                    .replaceAll("-", " ")
                    .replace(/\s+/g, " ") === "5:4 2 rail mesh" ? (
                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">5:4 2 rail mesh</div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] text-[var(--muted)] mb-1">Verticals</div>
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => setMaterialsDetails((p) => ({ ...p, fiveQuarterTwoRailMeshVerticals: !p.fiveQuarterTwoRailMeshVerticals }))}
                              className={
                                "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                                (materialsDetails.fiveQuarterTwoRailMeshVerticals
                                  ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                  : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                              }
                              aria-pressed={materialsDetails.fiveQuarterTwoRailMeshVerticals}
                            >
                              <div className="flex items-center justify-between">
                                <div className="font-extrabold">{materialsDetails.fiveQuarterTwoRailMeshVerticals ? "On" : "Off"}</div>
                                <div className="text-[11px] text-[var(--muted)]">Adds posts/3</div>
                              </div>
                            </button>
                          </div>

                          <div>
                            <div className="text-[11px] text-[var(--muted)] mb-1">Corners</div>
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => setMaterialsDetails((p) => ({ ...p, fiveQuarterTwoRailMeshCorners: !p.fiveQuarterTwoRailMeshCorners }))}
                              className={
                                "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                                (materialsDetails.fiveQuarterTwoRailMeshCorners
                                  ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                  : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                              }
                              aria-pressed={materialsDetails.fiveQuarterTwoRailMeshCorners}
                            >
                              <div className="flex items-center justify-between">
                                <div className="font-extrabold">{materialsDetails.fiveQuarterTwoRailMeshCorners ? "On" : "Off"}</div>
                                <div className="text-[11px] text-[var(--muted)]">Adds corners</div>
                              </div>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                  {selectedStyleKind === "wood_wire_mesh" && String(selectedStyle?.name || "")
                    .trim()
                    .toLowerCase()
                    .replaceAll("/", ":")
                    .replaceAll("-", " ")
                    .replace(/\s+/g, " ") !== "5:4 2 rail mesh" ? (
                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Wire mesh</div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] text-[var(--muted)] mb-1">Corners</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    wireMeshCornerBoardsOverride: Math.max(
                                      -1,
                                      Math.floor((Number(p.wireMeshCornerBoardsOverride) || -1) - 1)
                                    )
                                  }))
                                }
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {(Number(materialsDetails.wireMeshCornerBoardsOverride) || -1) < 0
                                  ? "Auto"
                                  : String(Math.max(0, Math.floor(Number(materialsDetails.wireMeshCornerBoardsOverride) || 0)))}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    wireMeshCornerBoardsOverride: Math.max(0, Math.floor((Number(p.wireMeshCornerBoardsOverride) || -1) + 1))
                                  }))
                                }
                              >
                                +
                              </PrimaryButton>
                            </div>
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => setMaterialsDetails((p) => ({ ...p, wireMeshCornerBoardsOverride: -1 }))}
                              className="mt-2 w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]"
                            >
                              <div className="flex items-center justify-between">
                                <div className="font-extrabold">Auto</div>
                                <div className="text-[11px] text-[var(--muted)]">Reset</div>
                              </div>
                            </button>
                          </div>

                          <div>
                            <div className="text-[11px] text-[var(--muted)] mb-1">Verticals</div>
                            <div className="grid grid-cols-3 gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    wireMeshVerticalBoardsOverride: Math.max(
                                      -1,
                                      Math.floor((Number(p.wireMeshVerticalBoardsOverride) || -1) - 1)
                                    )
                                  }))
                                }
                              >
                                -
                              </PrimaryButton>
                              <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                {(Number(materialsDetails.wireMeshVerticalBoardsOverride) || -1) < 0
                                  ? "Auto"
                                  : String(Math.max(0, Math.floor(Number(materialsDetails.wireMeshVerticalBoardsOverride) || 0)))}
                              </div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() =>
                                  setMaterialsDetails((p) => ({
                                    ...p,
                                    wireMeshVerticalBoardsOverride: Math.max(0, Math.floor((Number(p.wireMeshVerticalBoardsOverride) || -1) + 1))
                                  }))
                                }
                              >
                                +
                              </PrimaryButton>
                            </div>
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => setMaterialsDetails((p) => ({ ...p, wireMeshVerticalBoardsOverride: -1 }))}
                              className="mt-2 w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]"
                            >
                              <div className="flex items-center justify-between">
                                <div className="font-extrabold">Auto</div>
                                <div className="text-[11px] text-[var(--muted)]">Reset</div>
                              </div>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                  {selectedFenceType === "wood" && gateRuns.some((r) => r.kind && driveTools.gateAt(r.id)) ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3 pt-0 lg:col-span-2">
                      <GateRuns runs={gateRuns} tools={driveTools} openId={gateToShow} />
                    </div>
                  ) : null}
                  {selectedFenceType === "wood" ? (
                    <>
                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3 lg:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] text-[var(--muted)] mb-2">Per-panel add-ons</div>
                          <SecondaryButton
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() => {
                              setTakeoffPerPanelMaterialPickerOpen((v) => !v);
                              setTakeoffPerPanelMaterialPickerQuery("");
                            }}
                          >
                            Pick material
                          </SecondaryButton>
                        </div>

                        {takeoffPerPanelMaterialPickerOpen ? (
                          <div className="mt-2 rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.12)] px-2 py-2">
                            <div className="flex items-end justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] text-[var(--muted)] mb-1">Search materials</div>
                                <Input
                                  value={takeoffPerPanelMaterialPickerQuery}
                                  onChange={(e) => setTakeoffPerPanelMaterialPickerQuery(e.target.value)}
                                  placeholder="Type to filter"
                                />
                              </div>
                              <SecondaryButton
                                data-no-swipe="true"
                                className="px-3 py-2 text-[12px]"
                                onClick={() => {
                                  setTakeoffPerPanelMaterialPickerOpen(false);
                                  setTakeoffPerPanelMaterialPickerQuery("");
                                }}
                              >
                                Close
                              </SecondaryButton>
                            </div>

                            <div className="mt-2 max-h-[220px] overflow-auto rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.04)]">
                              {searchMaterialPrices(takeoffPerPanelMaterialPickerQuery)
                                .slice(0, 200)
                                .map(([name, price]) => (
                                  <button
                                    key={name}
                                    type="button"
                                    data-no-swipe="true"
                                    className="w-full text-left px-3 py-2 border-b border-[rgba(255,255,255,.08)] hover:bg-[rgba(255,255,255,.06)]"
                                    onClick={() => {
                                      const pickedName = String(name || "").trim();
                                      const pickedPrice = Number(price) || 0;
                                      setTakeoffPerPanelDraft((p) => ({
                                        ...p,
                                        desc: pickedName,
                                        unitPrice: String(pickedPrice)
                                      }));
                                      setTakeoffPerPanelDraft((p) => {
                                        const qty = String(p.qtyPerPanel || "").trim();
                                        if (qty) return p;
                                        return { ...p, qtyPerPanel: "1" };
                                      });
                                      setTakeoffPerPanelMaterialPickerOpen(false);
                                      setTakeoffPerPanelMaterialPickerQuery("");
                                    }}
                                  >
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="text-sm font-extrabold truncate min-w-0">{name}</div>
                                      <div className="text-[12px] font-black">{money(Number(price) || 0)}</div>
                                    </div>
                                  </button>
                                ))}
                            </div>
                          </div>
                        ) : null}

                        <div className="mt-2 grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-12">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Description</div>
                            <div className="relative">
                              <Input
                                value={takeoffPerPanelDraft.desc}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setTakeoffPerPanelDraft((p) => ({ ...p, desc: next }));
                                  if (takeoffPerPanelDescSuggestCloseTimeoutRef.current) {
                                    clearTimeout(takeoffPerPanelDescSuggestCloseTimeoutRef.current);
                                    takeoffPerPanelDescSuggestCloseTimeoutRef.current = null;
                                  }
                                  setTakeoffPerPanelDescSuggestOpen(Boolean(String(next || "").trim()));
                                }}
                                onFocus={() => {
                                  if (takeoffPerPanelDescSuggestCloseTimeoutRef.current) {
                                    clearTimeout(takeoffPerPanelDescSuggestCloseTimeoutRef.current);
                                    takeoffPerPanelDescSuggestCloseTimeoutRef.current = null;
                                  }
                                  setTakeoffPerPanelDescSuggestOpen(Boolean(String(takeoffPerPanelDraft.desc || "").trim()));
                                }}
                                onBlur={() => {
                                  takeoffPerPanelDescSuggestCloseTimeoutRef.current = setTimeout(() => {
                                    setTakeoffPerPanelDescSuggestOpen(false);
                                  }, 140);
                                }}
                                placeholder="Description"
                              />

                              {takeoffPerPanelDescSuggestOpen ? (
                                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-[220px] overflow-auto rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(0,0,0,.40)] backdrop-blur">
                                  {(String(takeoffPerPanelDraft.desc || "").trim() ? searchMaterialPrices(takeoffPerPanelDraft.desc) : [])
                                    .slice(0, 10)
                                    .map(([name, price]) => (
                                      <button
                                        key={name}
                                        type="button"
                                        data-no-swipe="true"
                                        className="w-full text-left px-3 py-2 border-b border-[rgba(255,255,255,.10)] hover:bg-[rgba(255,255,255,.08)]"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                        }}
                                        onClick={() => {
                                          const pickedName = String(name || "").trim();
                                          const pickedPrice = Number(price) || 0;
                                          setTakeoffPerPanelDraft((p) => ({
                                            ...p,
                                            desc: pickedName,
                                            unitPrice: String(pickedPrice)
                                          }));
                                          setTakeoffPerPanelDraft((p) => {
                                            const qty = String(p.qtyPerPanel || "").trim();
                                            if (qty) return p;
                                            return { ...p, qtyPerPanel: "1" };
                                          });
                                          setTakeoffPerPanelDescSuggestOpen(false);
                                        }}
                                      >
                                        <div className="flex items-center justify-between gap-3">
                                          <div className="text-sm font-extrabold truncate min-w-0">{name}</div>
                                          <div className="text-[12px] font-black">{money(Number(price) || 0)}</div>
                                        </div>
                                      </button>
                                    ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="col-span-4">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Qty / panel</div>
                            <Input
                              type="tel"
                              inputMode="decimal"
                              value={takeoffPerPanelDraft.qtyPerPanel}
                              onChange={(e) => setTakeoffPerPanelDraft((p) => ({ ...p, qtyPerPanel: e.target.value }))}
                              placeholder="0"
                            />
                          </div>
                          <div className="col-span-4">
                            <div className="text-[11px] text-[var(--muted)] mb-1">Unit Price</div>
                            <Input
                              type="tel"
                              inputMode="decimal"
                              value={takeoffPerPanelDraft.unitPrice}
                              onChange={(e) => setTakeoffPerPanelDraft((p) => ({ ...p, unitPrice: e.target.value }))}
                              placeholder="$"
                            />
                          </div>
                          <div className="col-span-4">
                            <div className="text-[11px] text-[var(--muted)] mb-1"> </div>
                            <PrimaryButton
                              data-no-swipe="true"
                              className="w-full px-3 py-2 text-[12px]"
                              onClick={() => {
                                const desc = String(takeoffPerPanelDraft.desc || "").trim();
                                if (!desc) return;
                                const qtyPerPanel = Number(String(takeoffPerPanelDraft.qtyPerPanel || "").trim());
                                const unitPrice = Number(String(takeoffPerPanelDraft.unitPrice || "").trim());
                                const safeQtyPerPanel = Number.isFinite(qtyPerPanel) ? qtyPerPanel : 0;
                                const safeUnitPrice = Number.isFinite(unitPrice) ? unitPrice : 0;
                                const id =
                                  typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function"
                                    ? (crypto as any).randomUUID()
                                    : `pp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                                setTakeoffPerPanelAddons((prev) => [
                                  ...(Array.isArray(prev) ? prev : []),
                                  { id, desc, qtyPerPanel: safeQtyPerPanel, unitPrice: safeUnitPrice }
                                ]);
                                setTakeoffPerPanelDraft({ desc: "", qtyPerPanel: "", unitPrice: "" });
                              }}
                            >
                              Add
                            </PrimaryButton>
                          </div>
                        </div>

                        {(Array.isArray(takeoffPerPanelAddons) ? takeoffPerPanelAddons : []).length ? (
                          <div className="mt-2 grid gap-2">
                            {(Array.isArray(takeoffPerPanelAddons) ? takeoffPerPanelAddons : []).map((a, ai) => (
                              <div
                                key={String((a as any).id || ai)}
                                className="rounded-2xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-sm font-extrabold truncate min-w-0">{String((a as any).desc || "")}</div>
                                  <SecondaryButton
                                    data-no-swipe="true"
                                    className="px-3 py-2 text-[12px] !border-[rgba(255,80,80,.55)] !bg-[rgba(255,80,80,.22)] !text-white"
                                    onClick={() => setTakeoffPerPanelAddons((prev) => (Array.isArray(prev) ? prev : []).filter((_, i) => i !== ai))}
                                  >
                                    ✕
                                  </SecondaryButton>
                                </div>
                                <div className="mt-1 grid grid-cols-12 gap-2 items-end">
                                  <div className="col-span-12">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Description</div>
                                    <Input
                                      value={String((a as any).desc || "")}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setTakeoffPerPanelAddons((prev) =>
                                          (Array.isArray(prev) ? prev : []).map((row, i) => (i === ai ? ({ ...(row as any), desc: v } as any) : row))
                                        );
                                      }}
                                    />
                                  </div>
                                  <div className="col-span-6">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Qty / panel</div>
                                    <Input
                                      type="tel"
                                      inputMode="decimal"
                                      value={String((a as any).qtyPerPanel ?? "")}
                                      onChange={(e) => {
                                        const qtyPerPanel = Number(String(e.target.value || "").trim());
                                        const safe = Number.isFinite(qtyPerPanel) ? qtyPerPanel : 0;
                                        setTakeoffPerPanelAddons((prev) =>
                                          (Array.isArray(prev) ? prev : []).map((row, i) => (i === ai ? ({ ...(row as any), qtyPerPanel: safe } as any) : row))
                                        );
                                      }}
                                    />
                                  </div>
                                  <div className="col-span-6">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Unit Price</div>
                                    <Input
                                      type="tel"
                                      inputMode="decimal"
                                      value={String((a as any).unitPrice ?? "")}
                                      onChange={(e) => {
                                        const unitPrice = Number(String(e.target.value || "").trim());
                                        const safe = Number.isFinite(unitPrice) ? unitPrice : 0;
                                        setTakeoffPerPanelAddons((prev) =>
                                          (Array.isArray(prev) ? prev : []).map((row, i) => (i === ai ? ({ ...(row as any), unitPrice: safe } as any) : row))
                                        );
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {selectedFenceType === "wood" && selectedStyle && isHeightLookOnly(selectedStyle.name) ? (
                        <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                          <div className="text-[11px] text-[var(--muted)] mb-2">Height, for the build drawing. It doesn&apos;t change the price.</div>
                          <Select aria-label="Height" value={String(Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6))))} onChange={(e) => setMaterialsDetails((p) => ({ ...p, vinylPanelHeightFt: Number(e.target.value) }))}>
                            {[4, 5, 6].map((h) => <option key={h} value={String(h)}>{h}&apos;</option>)}
                          </Select>
                        </div>
                      ) : null}
                      {selectedStyleKind === "wood_basket_weave" || selectedStyleKind.startsWith("wood_shadowbox") ? (
                        <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                          <div className="text-[11px] text-[var(--muted)] mb-2">Height</div>
                          <Select aria-label="Height" value={String(Math.max(4, Math.min(6, Math.floor(Number(materialsDetails.vinylPanelHeightFt) || 6))))} onChange={(e) => {
                            const height = Number(e.target.value);
                            setMaterialsDetails((p) => ({ ...p, vinylPanelHeightFt: height, ...(selectedStyleKind === "wood_basket_weave" ? { postSize: weavePost(height) } : {}) }));
                          }}>
                            {[4, 5, 6].map((h) => <option key={h} value={String(h)}>{h}&apos;</option>)}
                          </Select>
                          {selectedStyleKind === "wood_basket_weave" ? <div className="mt-2 text-[12px]">Full boards, 2&quot; off the ground: {weaveBoards(materialsDetails.vinylPanelHeightFt)} woven and one flat on top. The height also sets the posts: 8&apos; for 4&apos; and 5&apos;, 10&apos; for 6&apos;.</div> : <div className="mt-2 text-[12px]">4&apos; has no middle rail.{selectedStyleKind === "wood_shadowbox_top_cap" ? "" : " Post caps add a third 2x4."}</div>}
                        </div>
                      ) : null}
                      {useHorizontalCedarTakeoff || selectedStyleKind === "wood_scalloped" || selectedStyleKind === "wood_standard" ? (
                        <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                          <div className="text-[11px] text-[var(--muted)] mb-2">Height</div>
                          <Select
                            value={String(
                              Math.max(
                                4,
                                Math.min(
                                  selectedStyleKind === "wood_standard" && !useHorizontalCedarTakeoff ? 8 : 6,
                                  Math.floor(
                                    Number(materialsDetails.vinylPanelHeightFt) || (selectedStyleKind === "wood_scalloped" ? 5 : 6)
                                  )
                                )
                              )
                            )}
                            onChange={(e) => setMaterialsDetails((p) => ({ ...p, vinylPanelHeightFt: Number(e.target.value) }))}
                            disabled={!selectedStyle}
                          >
                            {(selectedStyleKind === "wood_scalloped"
                              ? [4, 5, 6]
                              : (selectedStyleKind === "wood_standard" && !useHorizontalCedarTakeoff ? [4, 5, 6, 8] : [4, 5, 6])).map((h) => (
                              <option key={h} value={String(h)}>{h}'</option>
                            ))}
                          </Select>

                          {selectedStyleKind === "wood_scalloped" ? (
                            <button
                              type="button"
                              data-no-swipe="true"
                              onClick={() => setMaterialsDetails((p) => ({ ...p, scallopedUse16FtRails: !(p as any).scallopedUse16FtRails }))}
                              className={
                                "mt-2 w-full rounded-xl px-3 py-2 text-[14px] md:text-sm border transition-none font-extrabold " +
                                ((materialsDetails as any).scallopedUse16FtRails
                                  ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                  : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                              }
                              aria-pressed={Boolean((materialsDetails as any).scallopedUse16FtRails)}
                            >
                              Use 16' rails
                            </button>
                          ) : null}
                        </div>
                      ) : null}

                      {selectedFenceType === "wood" &&
                      String(selectedStyle?.name || "").trim().toLowerCase() !== "fence builder" &&
                      selectedStyleKind !== "wood_split_rail" ? (
                        <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                          <div className="text-[11px] text-[var(--muted)] mb-2">Wood material set</div>
                          <div>
                            <div className="text-[11px] text-[var(--muted)] mb-1">Material set</div>
                            <Select
                              value={materialsDetails.woodType}
                              onChange={(e) => {
                                const next = e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone";
                                setMaterialsDetails((p) => {
                                  const postWasSynced = p.postType === p.woodType;
                                  const topCapWasSynced = (p.topCapMaterial || p.woodType) === p.woodType;
                                  return {
                                    ...p,
                                    woodType: next,
                                    postType: postWasSynced ? next : p.postType,
                                    railMaterial: next,
                                    topCapMaterial: topCapWasSynced ? next : p.topCapMaterial,
                                    picketMaterial: next,
                                    trimMaterial: next,
                                    twoByTwoMaterial: next,
                                    pictureFrameTrimMaterial: next,
                                    horizontalCedarBoardMaterial:
                                      next === "Cedar tone"
                                        ? "CedarTone"
                                        : next === "Pressure treated"
                                          ? "Pressure Treated"
                                          : (p.horizontalCedarBoardProfile === "1x6" ? "1x6 cedar" : "5/4 cedar"),
                                    shadowboxBoardMaterial: (next === "Pressure treated" ? "Pressure Treated" : next)
                                  };
                                });
                              }}
                            >
                              <option value="Pressure treated">Pressure treated</option>
                              <option value="Cedar">Cedar</option>
                              <option value="Rough sawn cedar">Rough sawn cedar</option>
                              <option value="Cedar tone">Cedar tone</option>
                            </Select>
                          </div>
                        </div>
                      ) : null}

                      {String(selectedStyle?.name || "").trim().toLowerCase() !== "fence builder" && selectedStyleKind !== "wood_split_rail" ? (
                      <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Posts</div>
                        <div className="grid grid-cols-3 gap-3">
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Size</div>
                          <Select
                            value={materialsDetails.postDim}
                            onChange={(e) => {
                              const next = e.target.value as "4x4" | "6x6";
                              setMaterialsDetails((p) => ({
                                ...p,
                                postDim: next,
                                topCaps: selectedStyleKind === "wood_casto" && next !== "4x4" ? false : p.topCaps
                              }));
                            }}
                          >
                            <option value="4x4">4x4</option>
                            <option value="6x6">6x6</option>
                          </Select>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Post size</div>
                          <Select
                            value={String(materialsDetails.postSize)}
                            onChange={(e) => {
                              postSizeTouchedRef.current = true;
                              setMaterialsDetails((p) => ({ ...p, postSize: Number(e.target.value) as 8 | 10 | 12 | 14 }));
                            }}
                          >
                            <option value="8">8</option>
                            <option value="10">10</option>
                            <option value="12">12</option>
                            <option value="14">14</option>
                          </Select>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Post material</div>
                          <Select
                            value={materialsDetails.postType}
                            onChange={(e) =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                postType: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone"
                              }))
                            }
                          >
                            <option value="Pressure treated">Pressure treated</option>
                            <option value="Cedar">Cedar</option>
                            <option value="Rough sawn cedar">Rough sawn cedar</option>
                            <option value="Cedar tone">Cedar tone</option>
                          </Select>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="text-[11px] text-[var(--muted)] mb-2">Extra posts</div>
                        <div className="grid grid-cols-2 gap-3 items-end">
                          <div>
                            <div className="flex items-center gap-2">
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="w-11 h-11 min-w-[44px] min-h-[44px] px-0 py-0 text-[16px] leading-none flex items-center justify-center touch-manipulation select-none"
                                onClick={() => setExtraPosts((v) => Math.max(0, (Number(v) || 0) - 1))}
                              >
                                -
                              </PrimaryButton>
                              <div className="min-w-8 text-center font-black">{extraPosts}</div>
                              <PrimaryButton
                                type="button"
                                data-no-swipe="true"
                                className="w-11 h-11 min-w-[44px] min-h-[44px] px-0 py-0 text-[16px] leading-none flex items-center justify-center touch-manipulation select-none"
                                onClick={() => setExtraPosts((v) => (Number(v) || 0) + 1)}
                              >
                                +
                              </PrimaryButton>
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[var(--muted)] mb-1">Extra post height</div>
                            <Select
                              value={String(extraPostSize)}
                              onChange={(e) => setExtraPostSize(Number(e.target.value))}
                            >
                              <option value="8">8</option>
                              <option value="10">10</option>
                              <option value="12">12</option>
                              <option value="14">14</option>
                            </Select>
                          </div>
                        </div>
                      </div>
                      </div>
                      ) : null}

                      {selectedFenceType === "wood" && String(selectedStyle?.name || "").trim().toLowerCase() !== "fence builder" ? (
                        <>
                          {useHorizontalCedarTakeoff ? (
                            <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                              <div className="text-[11px] text-[var(--muted)] mb-2">Rails & board profile</div>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Rails</div>
                                  <Select
                                    value={materialsDetails.railMaterial}
                                    onChange={(e) =>
                                      setMaterialsDetails((p) => ({
                                        ...p,
                                        railMaterial: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone"
                                      }))
                                    }
                                  >
                                    <option value="Pressure treated">Pressure treated</option>
                                    <option value="Cedar">Cedar</option>
                                    <option value="Rough sawn cedar">Rough sawn cedar</option>
                                    <option value="Cedar tone">Cedar tone</option>
                                  </Select>
                                </div>

                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Board profile</div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, horizontalCedarBoardProfile: "5/4" }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[12px] font-extrabold border transition-none " +
                                        (materialsDetails.horizontalCedarBoardProfile === "5/4"
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                      aria-pressed={materialsDetails.horizontalCedarBoardProfile === "5/4"}
                                    >
                                      5/4
                                    </button>

                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, horizontalCedarBoardProfile: "1x6" }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[12px] font-extrabold border transition-none " +
                                        (materialsDetails.horizontalCedarBoardProfile === "1x6"
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                      aria-pressed={materialsDetails.horizontalCedarBoardProfile === "1x6"}
                                    >
                                      1x6
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : selectedStyleKind === "wood_split_rail" ? null : (
                            <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                              <div className="text-[11px] text-[var(--muted)] mb-2">Rails & pickets</div>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Rails</div>
                                  <Select
                                    value={materialsDetails.railMaterial}
                                    onChange={(e) =>
                                      setMaterialsDetails((p) => ({
                                        ...p,
                                        railMaterial: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone"
                                      }))
                                    }
                                  >
                                    <option value="Pressure treated">Pressure treated</option>
                                    <option value="Cedar">Cedar</option>
                                    <option value="Rough sawn cedar">Rough sawn cedar</option>
                                    <option value="Cedar tone">Cedar tone</option>
                                  </Select>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Pickets</div>
                                  <Select
                                    value={materialsDetails.picketMaterial}
                                    onChange={(e) =>
                                      setMaterialsDetails((p) => ({
                                        ...p,
                                        picketMaterial: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4" | "Cedar tone"
                                      }))
                                    }
                                  >
                                    <option value="Pressure treated">Pressure treated</option>
                                    <option value="Cedar">Cedar</option>
                                    <option value="Rough sawn cedar">Rough sawn cedar</option>
                                    <option value="Rough sawn cedar 5/8">Rough sawn cedar (5/8)</option>
                                    <option value="Rough sawn cedar 3/4">Rough sawn cedar (3/4)</option>
                                    <option value="Cedar tone">Cedar tone</option>
                                  </Select>
                                </div>
                              </div>

                              {selectedFenceType === "wood" &&
                              selectedStyleKind !== "wood_shadowbox" &&
                              selectedStyleKind !== "wood_shadowbox_pickets" &&
                              selectedStyleKind !== "wood_shadowbox_top_cap" &&
                              selectedStyleKind !== "wood_board_on_board" &&
                              selectedStyleKind !== "wood_board_on_board_fence" ? (
                                selectedStyleKind === "wood_niko" || selectedStyleKind === "wood_casto" ? (
                                  <div className="mt-3 grid grid-cols-2 gap-3">
                                    <div className="rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-2">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">2x2x8 material</div>
                                      <Select
                                        value={materialsDetails.twoByTwoMaterial}
                                        onChange={(e) =>
                                          setMaterialsDetails((p) => ({
                                            ...p,
                                            twoByTwoMaterial: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone"
                                          }))
                                        }
                                      >
                                        <option value="Pressure treated">Pressure treated</option>
                                        <option value="Cedar">Cedar</option>
                                        <option value="Rough sawn cedar">Rough sawn cedar</option>
                                        <option value="Cedar tone">Cedar tone</option>
                                      </Select>
                                    </div>

                                    <div className="rounded-xl border border-[rgba(255,255,255,.12)] bg-[rgba(255,255,255,.06)] p-2">
                                      <div className="text-[11px] text-[var(--muted)] mb-1">Picket spacing</div>
                                      <Select
                                        value={String((materialsDetails as any).picketSpacingIn === 8 ? 8 : (materialsDetails as any).picketSpacingIn === 7 ? 7 : 5.5)}
                                        onChange={(e) => {
                                          const n = Number(e.target.value);
                                          setMaterialsDetails((p) => ({ ...p, picketSpacingIn: (n === 8 ? 8 : n === 7 ? 7 : 5.5) as 5.5 | 7 | 8 }));
                                        }}
                                      >
                                        <option value="5.5">Standard (5.5" on-center)</option>
                                        <option value="7">1.5" gap (7" on-center)</option>
                                        <option value="8">2.5" gap (8" on-center)</option>
                                      </Select>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="mt-3">
                                    <div className="text-[11px] text-[var(--muted)] mb-1">Picket spacing</div>
                                    <Select
                                      value={String((materialsDetails as any).picketSpacingIn === 8 ? 8 : (materialsDetails as any).picketSpacingIn === 7 ? 7 : 5.5)}
                                      onChange={(e) => {
                                        const n = Number(e.target.value);
                                        setMaterialsDetails((p) => ({ ...p, picketSpacingIn: (n === 8 ? 8 : n === 7 ? 7 : 5.5) as 5.5 | 7 | 8 }));
                                      }}
                                    >
                                      <option value="5.5">Standard (5.5" on-center)</option>
                                      <option value="7">1.5" gap (7" on-center)</option>
                                      <option value="8">2.5" gap (8" on-center)</option>
                                    </Select>
                                  </div>
                                )
                              ) : null}
                            </div>
                          )}

                          {(
                            selectedStyleKind === "wood_picture_framed" ||
                            selectedStyleKind === "wood_niko" ||
                            selectedStyleKind === "wood_casto" ||
                            selectedStyleKind === "wood_picture_framed_4ft" ||
                            selectedStyleKind === "wood_picture_framed_lattice" ||
                            selectedStyleKind === "wood_board_on_board_fence"
                          ) ? (
                            <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                              <div className="text-[11px] text-[var(--muted)] mb-2">Trim</div>

                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Material</div>
                                  <Select
                                    value={materialsDetails.pictureFrameTrimMaterial}
                                    onChange={(e) =>
                                      setMaterialsDetails((p) => ({
                                        ...p,
                                        pictureFrameTrimMaterial: e.target.value as "Pressure treated" | "Cedar" | "Rough sawn cedar" | "Cedar tone"
                                      }))
                                    }
                                  >
                                    <option value="Pressure treated">Pressure treated</option>
                                    <option value="Cedar">Cedar</option>
                                    <option value="Rough sawn cedar">Rough sawn cedar</option>
                                    <option value="Cedar tone">Cedar tone</option>
                                  </Select>
                                </div>

                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Qty</div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, pictureFrameTrimPieces: 2, ...(selectedStyleKind === "wood_picture_framed_4ft" ? { pictureFrameMiddle: undefined } : {}) }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold " +
                                        (materialsDetails.pictureFrameTrimPieces === 2
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      2x
                                    </button>
                                    <button
                                      type="button"
                                      data-no-swipe="true"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, pictureFrameTrimPieces: 3, ...(selectedStyleKind === "wood_picture_framed_4ft" ? { pictureFrameMiddle: "center" as const } : {}) }))}
                                      className={
                                        "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none font-extrabold " +
                                        (materialsDetails.pictureFrameTrimPieces === 3
                                          ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                          : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                      }
                                    >
                                      3x
                                    </button>
                                  </div>
                                </div>
                              </div>
                              {selectedStyleKind === "wood_picture_framed_4ft" ? (
                                <div className="mt-3" role="group" aria-label="Middle rail and trim">
                                  <div className="text-[13px] font-extrabold mb-1">Middle rail and trim</div>
                                  <div className="grid grid-cols-2 gap-2">
                                    {([[false, "None"], [true, "Add, centered"]] as const).map(([on, label]) => {
                                      const isOn = hasShortMiddle(materialsDetails) === on;
                                      return <button key={label} type="button" data-no-swipe="true" aria-pressed={isOn} onClick={() => setMaterialsDetails((p) => ({ ...p, pictureFrameMiddle: on ? "center" : undefined, pictureFrameTrimPieces: on ? 3 : 2 }))} className={"min-h-11 w-full rounded-xl px-2 text-[15px] border font-extrabold " + (isOn ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]" : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")}>{label}</button>;
                                    })}
                                  </div>
                                  <div className="mt-1 text-[12px]">Adds one 2x4x8 and one piece of trim to each panel, so the price goes up.</div>
                                </div>
                              ) : null}
                              {selectedStyle && canPickMiddle(selectedStyle.name, materialsDetails) ? (
                                <div className="mt-3" role="group" aria-label="Middle rail">
                                  <div className="text-[13px] font-extrabold mb-1">Middle rail</div>
                                  <div className="grid grid-cols-2 gap-2">
                                    {([["22", '22" from the top'], ["center", "Centered"]] as const).map(([key, label]) => {
                                      const isOn = (materialsDetails.pictureFrameMiddle ?? "22") === key;
                                      return <button key={key} type="button" data-no-swipe="true" aria-pressed={isOn} onClick={() => setMaterialsDetails((p) => ({ ...p, pictureFrameMiddle: key }))} className={"min-h-11 w-full rounded-xl px-2 text-[15px] border font-extrabold " + (isOn ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]" : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")}>{label}</button>;
                                    })}
                                  </div>
                                  <div className="mt-1 text-[12px]">The Specs drawing and rail spacing follow this. It doesn&apos;t change the price.</div>
                                </div>
                              ) : null}
                            </div>
                          ) : null}

                          {useHorizontalCedarTakeoff ? (
                            <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3 lg:col-span-2">
                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Verticals</div>
                                  <button
                                    type="button"
                                    data-no-swipe="true"
                                    onClick={() => setMaterialsDetails((p) => ({ ...p, horizontalCedarVerticals: !p.horizontalCedarVerticals }))}
                                    className={
                                      "w-full rounded-xl px-3 py-2 text-[12px] font-extrabold border transition-none " +
                                      (materialsDetails.horizontalCedarVerticals
                                        ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                        : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                                    }
                                    aria-pressed={materialsDetails.horizontalCedarVerticals}
                                  >
                                    {materialsDetails.horizontalCedarVerticals ? "On" : "Off"}
                                  </button>
                                </div>

                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Corners</div>
                                  <div className="grid grid-cols-3 gap-2">
                                    <PrimaryButton
                                      type="button"
                                      data-no-swipe="true"
                                      className="px-3 py-2 text-[12px]"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, horizontalCedarCornerAdjust: (Number(p.horizontalCedarCornerAdjust) || 0) - 1 }))}
                                    >
                                      -
                                    </PrimaryButton>
                                    <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                                      {(Number(materialsDetails.horizontalCedarCornerAdjust) || 0) >= 0 ? "+" : ""}{Number(materialsDetails.horizontalCedarCornerAdjust) || 0}
                                    </div>
                                    <PrimaryButton
                                      type="button"
                                      data-no-swipe="true"
                                      className="px-3 py-2 text-[12px]"
                                      onClick={() => setMaterialsDetails((p) => ({ ...p, horizontalCedarCornerAdjust: (Number(p.horizontalCedarCornerAdjust) || 0) + 1 }))}
                                    >
                                      +
                                    </PrimaryButton>
                                  </div>
                                </div>

                                <div>
                                  <div className="text-[11px] text-[var(--muted)] mb-1">Extra boards</div>
                                  <Input
                                    type="tel"
                                    inputMode="numeric"
                                    value={String(Math.max(0, Math.floor(Number(materialsDetails.horizontalCedarExtraBoards) || 0)))}
                                    onChange={(e) => {
                                      const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                      setMaterialsDetails((p) => ({ ...p, horizontalCedarExtraBoards: n }));
                                    }}
                                    placeholder="0"
                                  />
                                </div>
                              </div>
                            </div>
                          ) : null}
                        </>
                      ) : null}

                      {selectedFenceType === "wood" && selectedStyleKind === "wood_split_rail" ? (
                        <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                          <div className="text-[11px] text-[var(--muted)] mb-1">Split rail material</div>
                          <Select
                            value={materialsDetails.splitRailMaterial}
                            onChange={(e) => setMaterialsDetails((p) => ({ ...p, splitRailMaterial: e.target.value as any }))}
                          >
                            <option value="Pressure treated">Pressure treated</option>
                            <option value="Cedar tone">Cedar tone</option>
                          </Select>
                        </div>
                      ) : null}

                    </>
                  ) : null}

                  {selectedFenceType === "aluminum" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Hardware</div>
                      <div>
                        <div className="text-[11px] text-[var(--muted)] mb-1">Rail end bracket packs (3 per pack @ $4.50 ea)</div>
                        <div className="grid grid-cols-3 gap-2">
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                railEndBracketPacks: Math.max(0, Math.floor(Number(p.railEndBracketPacks) || 0) - 1)
                              }))
                            }
                          >
                            -
                          </PrimaryButton>
                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                            {Math.max(0, Math.floor(Number(materialsDetails.railEndBracketPacks) || 0))}
                          </div>
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                railEndBracketPacks: Math.max(0, Math.floor(Number(p.railEndBracketPacks) || 0) + 1)
                              }))
                            }
                          >
                            +
                          </PrimaryButton>
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--muted)]">
                          Total brackets: {Math.max(0, Math.floor(Number(materialsDetails.railEndBracketPacks) || 0)) * 3}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedFenceType === "wood" &&
                  String(selectedStyle?.name || "").trim().toLowerCase() !== "fence builder" &&
                  selectedStyleKind !== "wood_wire_mesh" &&
                  selectedStyleKind !== "wood_split_rail" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3 lg:col-span-2">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Caps & arbor</div>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Post caps</div>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                postCaps: !p.postCaps,
                                topCaps: !p.postCaps ? false : p.topCaps
                              }))
                            }
                            className={
                              "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                              (materialsDetails.postCaps
                                ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                            }
                          >
                            <div className="flex items-center justify-between">
                              <div className="font-extrabold">{materialsDetails.postCaps ? "On" : "Off"}</div>
                              <div className="text-[11px] text-[var(--muted)]">Tap</div>
                            </div>
                          </button>
                        </div>

                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Top caps</div>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() => {
                              if (castoTopCapsLocked) return;
                              setMaterialsDetails((p) => ({
                                ...p,
                                topCaps: !p.topCaps,
                                postCaps: !p.topCaps ? false : p.postCaps
                              }));
                            }}
                            className={
                              "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                              (castoTopCapsLocked ? "opacity-50 cursor-not-allowed " : "") +
                              (materialsDetails.topCaps
                                ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                            }
                            aria-disabled={castoTopCapsLocked}
                          >
                            <div className="flex items-center justify-between">
                              <div className="font-extrabold">{materialsDetails.topCaps ? "On" : "Off"}</div>
                              <div className="text-[11px] text-[var(--muted)]">Tap</div>
                            </div>
                          </button>

                          {materialsDetails.topCaps ? (
                            <div className="mt-2">
                              <div className="text-[11px] text-[var(--muted)] mb-1">2x4x16 top cap wood type</div>
                              <Select
                                value={materialsDetails.topCapMaterial}
                                onChange={(e) => setMaterialsDetails((p) => ({ ...p, topCapMaterial: e.target.value as any }))}
                              >
                                <option value="Pressure treated">Pressure treated</option>
                                <option value="Cedar">Cedar</option>
                                <option value="Rough sawn cedar">Rough sawn cedar</option>
                                <option value="Cedar tone">Cedar tone</option>
                              </Select>
                            </div>
                          ) : null}
                        </div>

                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Arbor</div>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() => setMaterialsDetails((p) => ({ ...p, arbor: !p.arbor }))}
                            className={
                              "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                              (materialsDetails.arbor
                                ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                            }
                          >
                            <div className="flex items-center justify-between">
                              <div className="font-extrabold">{materialsDetails.arbor ? "Yes" : "No"}</div>
                              <div className="text-[11px] text-[var(--muted)]">Tap</div>
                            </div>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedStyleKind === "wood_split_rail" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Split rail details</div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Rails</div>
                          <Select
                            value={String(materialsDetails.splitRailRails)}
                            onChange={(e) =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                splitRailRails: (Number(e.target.value) === 2 ? 2 : 3) as 2 | 3
                              }))
                            }
                          >
                            <option value="3">3 rail</option>
                            <option value="2">2 rail</option>
                          </Select>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--muted)] mb-1">Wire mesh</div>
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() => setMaterialsDetails((p) => ({ ...p, splitRailWireMesh: !p.splitRailWireMesh }))}
                            className={
                              "w-full rounded-xl px-3 py-2 text-[16px] md:text-sm border transition-none " +
                              (materialsDetails.splitRailWireMesh
                                ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                                : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
                            }
                            aria-pressed={materialsDetails.splitRailWireMesh}
                          >
                            <div className="flex items-center justify-between">
                              <div className="font-extrabold">{materialsDetails.splitRailWireMesh ? "On" : "Off"}</div>
                              <div className="text-[11px] text-[var(--muted)]">Tap</div>
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                          <div className="text-[11px] text-[var(--muted)] mb-1">Corner posts</div>
                          <div className="grid grid-cols-3 gap-2">
                            <PrimaryButton
                              type="button"
                              data-no-swipe="true"
                              className="px-3 py-2 text-[12px]"
                              onClick={() =>
                                setMaterialsDetails((p) => ({
                                  ...p,
                                  splitRailCornerPosts: Math.max(0, (Number(p.splitRailCornerPosts) || 0) - 1)
                                }))
                              }
                            >
                              -
                            </PrimaryButton>
                            <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                              {Math.max(0, Number(materialsDetails.splitRailCornerPosts) || 0)}
                            </div>
                            <PrimaryButton
                              type="button"
                              data-no-swipe="true"
                              className="px-3 py-2 text-[12px]"
                              onClick={() =>
                                setMaterialsDetails((p) => ({
                                  ...p,
                                  splitRailCornerPosts: Math.max(0, (Number(p.splitRailCornerPosts) || 0) + 1)
                                }))
                              }
                            >
                              +
                            </PrimaryButton>
                          </div>
                        </div>

                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] p-2">
                          <div className="text-[11px] text-[var(--muted)] mb-1">End posts</div>
                          <div className="grid grid-cols-3 gap-2">
                            <PrimaryButton
                              type="button"
                              data-no-swipe="true"
                              className="px-3 py-2 text-[12px]"
                              onClick={() =>
                                setMaterialsDetails((p) => ({
                                  ...p,
                                  splitRailEndPosts: Math.max(0, (Number(p.splitRailEndPosts) || 0) - 1)
                                }))
                              }
                            >
                              -
                            </PrimaryButton>
                            <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                              {Math.max(0, Number(materialsDetails.splitRailEndPosts) || 0)}
                            </div>
                            <PrimaryButton
                              type="button"
                              data-no-swipe="true"
                              className="px-3 py-2 text-[12px]"
                              onClick={() =>
                                setMaterialsDetails((p) => ({
                                  ...p,
                                  splitRailEndPosts: Math.max(0, (Number(p.splitRailEndPosts) || 0) + 1)
                                }))
                              }
                            >
                              +
                            </PrimaryButton>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2">
                          <div className="text-[11px] text-[var(--muted)]">Total posts</div>
                          <div className="text-[14px] font-black">{splitRailPostsSummary.total}</div>
                        </div>
                        <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2">
                          <div className="text-[11px] text-[var(--muted)]">Line posts</div>
                          <div className="text-[14px] font-black">{splitRailPostsSummary.line}</div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedFenceType === "wood" && String(selectedStyle?.name || "").trim().toLowerCase() !== "fence builder" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Hardware</div>
                      <div>
                        <div className="text-[11px] text-[var(--muted)] mb-1">Heavy duty double gate flip latch ($30.98)</div>
                        <div className="grid grid-cols-3 gap-2">
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                heavyDutyDoubleGateFlipLatchQty: Math.max(0, Math.floor(Number(p.heavyDutyDoubleGateFlipLatchQty) || 0) - 1)
                              }))
                            }
                          >
                            -
                          </PrimaryButton>
                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                            {Math.max(0, Math.floor(Number(materialsDetails.heavyDutyDoubleGateFlipLatchQty) || 0))}
                          </div>
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                heavyDutyDoubleGateFlipLatchQty: Math.max(0, Math.floor(Number(p.heavyDutyDoubleGateFlipLatchQty) || 0) + 1)
                              }))
                            }
                          >
                            +
                          </PrimaryButton>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Heavy duty slide bolt ($10.98)</div>
                        <div className="grid grid-cols-3 gap-2">
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                heavyDutySlideBoltQty: Math.max(0, Math.floor(Number(p.heavyDutySlideBoltQty) || 0) - 1)
                              }))
                            }
                          >
                            -
                          </PrimaryButton>
                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                            {Math.max(0, Math.floor(Number(materialsDetails.heavyDutySlideBoltQty) || 0))}
                          </div>
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                heavyDutySlideBoltQty: Math.max(0, Math.floor(Number(p.heavyDutySlideBoltQty) || 0) + 1)
                              }))
                            }
                          >
                            +
                          </PrimaryButton>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="text-[11px] text-[var(--muted)] mb-1">Concrete 4x4 post mount ($31.86)</div>
                        <div className="grid grid-cols-3 gap-2">
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                concretePostMount4x4Qty: Math.max(0, Math.floor(Number(p.concretePostMount4x4Qty) || 0) - 1)
                              }))
                            }
                          >
                            -
                          </PrimaryButton>
                          <div className="rounded-xl border border-[rgba(255,255,255,.10)] bg-[rgba(255,255,255,.05)] px-3 py-2 text-center font-black">
                            {Math.max(0, Math.floor(Number(materialsDetails.concretePostMount4x4Qty) || 0))}
                          </div>
                          <PrimaryButton
                            type="button"
                            data-no-swipe="true"
                            className="px-3 py-2 text-[12px]"
                            onClick={() =>
                              setMaterialsDetails((p) => ({
                                ...p,
                                concretePostMount4x4Qty: Math.max(0, Math.floor(Number(p.concretePostMount4x4Qty) || 0) + 1)
                              }))
                            }
                          >
                            +
                          </PrimaryButton>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedStyleKind === "wood_shadowbox" ? (
                    <div className="rounded-2xl border border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.07)] p-3">
                      <div className="text-[11px] text-[var(--muted)] mb-2">Shadowbox details</div>
                      <div>
                        <div className="text-[11px] text-[var(--muted)] mb-1">1x4 material</div>
                        <Select
                          value={materialsDetails.shadowboxBoardMaterial}
                          onChange={(e) =>
                            setMaterialsDetails((p) => ({
                              ...p,
                              shadowboxBoardMaterial: (e.target.value === "Pressure Treated" || e.target.value === "Cedar" || e.target.value === "Rough sawn cedar" || e.target.value === "Cedar tone")
                                ? (e.target.value as any)
                                : ("Pressure Treated" as any)
                            }))
                          }
                        >
                          <option value="Pressure Treated">Pressure treated</option>
                          <option value="Cedar">Cedar</option>
                          <option value="Rough sawn cedar">Rough sawn cedar</option>
                        </Select>
                      </div>
                    </div>
                  ) : null}
                </div>
                </div>
                <DetailsBar
                  name={estimateName.trim() || "this estimate"}
                  style={selectedStyle?.name ?? ""}
                  isSold={loadedStatus === "sold" || loadedStatus === "complete"}
                  save={saveDetails}
                  onSaved={leaveDetails}
                  undo={isDetailsChanged ? undoDetails : undefined}
                  usual={selectedStyle && !isBuilderStyle ? usualDetails : undefined}
                />
              </GlassCard>
            </div>
          </div>,
          document.body
        )
        : null}

      <SectionTitle title="Totals" />
      <GlassCard className="p-4">
        <div className="flex items-baseline justify-between gap-3 pb-2 mb-2 border-b border-[rgba(255,255,255,.12)]">
          <div className={"text-sm font-extrabold truncate capitalize " + (selectedStyle?.name ? "" : "text-[var(--muted)]")}>{selectedStyle?.name ?? "No style chosen"}</div>
          <div className="text-[11px] text-[var(--muted)] whitespace-nowrap">{totalLf.toFixed(0)} LF</div>
        </div>
        <div className="grid gap-2 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted)]">Materials &amp; expenses</span>
            <span className="font-black">{money(takeoffMaterialsAndExpensesTotalDiscounted)}</span>
          </div>

          {tenPercentDiscountEnabled ? (
            <div className="flex justify-between gap-2">
              <span className="text-[var(--muted)]">10% discount</span>
              <span className="font-black">-{money(tenPercentDiscountValue)}</span>
            </div>
          ) : null}

          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted)]">Additional fees</span>
            <span className="font-black">{money(additionalFeesTotal)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted)]">Fence removal</span>
            <span className="font-black">{money(removalTotal)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted)]">Labor</span>
            <span className="font-black">{money(laborBaseTotal)}</span>
          </div>

          {sharedLf > 0 ? (
            <div className="mt-1 grid gap-1">
              <div className="text-[11px] font-extrabold text-[var(--muted)]">Shared portion</div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--muted)]">LF</span>
                <span className="font-black">{sharedLf.toFixed(0)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--muted)]">Total</span>
                <span className="font-black">{money(sharedTotal)}</span>
              </div>
            </div>
          ) : null}

          <div className="h-px bg-[rgba(255,255,255,.12)] my-1" />
          <div className="flex items-baseline justify-between text-xl">
            <span className="font-black">Total</span>
            <span className="font-black">{money(grandTotal)}</span>
          </div>
        </div>

        {heightFix ? (
          <div role="alert" className="mt-3 rounded-xl border-2 border-[rgb(255,214,10)] p-3 text-[13px]">
            <b>{heightFix.styles} was priced at the wrong height before.</b> This was saved at {money(heightFix.was)}. With the right height, it&apos;s {money(grandTotal)}. Nothing changes unless you save.
          </div>
        ) : null}
        {hasOldRates ? (
          <div className="mt-3 rounded-xl border border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.10)] p-3 text-[13px]">
            <div className="font-extrabold">Priced with your old rates</div>
            <div>{rates.markup}% on materials, {money(rates.dayRate)} a day. Today&apos;s are {todaysRates.markup}% and {money(todaysRates.dayRate)}.</div>
            <SecondaryButton type="button" data-no-swipe="true" className="mt-2 min-h-11 w-full" onClick={startWithTodaysPrices}>Use today&apos;s prices</SecondaryButton>
          </div>
        ) : null}

        <div className="mt-3">
          <button
            type="button"
            data-no-swipe="true"
            onClick={() => setTenPercentDiscountEnabled((v) => !v)}
            className={
              "w-full rounded-xl px-3 py-2 text-[14px] md:text-sm border transition-none font-extrabold " +
              (tenPercentDiscountEnabled
                ? "bg-[rgba(255,214,10,.34)] border-[rgba(255,214,10,.65)] text-[rgba(255,244,200,.98)]"
                : "bg-[rgba(255,255,255,.06)] border-[rgba(255,255,255,.12)]")
            }
            aria-pressed={tenPercentDiscountEnabled}
          >
            10% discount
          </button>
        </div>

      {debugTotals ? (
        <div className="mt-3 text-[11px] text-[var(--muted)]">
          takeoffMaterialsTotal={String(takeoffMaterialsTotal)} takeoffMaterialsAndExpensesTotal={String(takeoffMaterialsAndExpensesTotal)} materialsDepositTotal={String(materialsDepositTotal)} materialsSubtotal(items)={String(materialsSubtotal)}
        </div>
      ) : null}
      </GlassCard>

      <div>
        <PrimaryButton onClick={generateContract} className="w-full py-3">Generate contract</PrimaryButton>
      </div>

      {portalReady
        ? createPortal(
          <>
            {(!takeoffError && (generatedMaterials?.length || 0) === 0 && takeoffDiagnostics) || takeoffError || saveError || saveNotice ? (
              <div
                className="vf-not-typing vf-sharp fixed left-0 right-0 z-50 transform-gpu will-change-transform isolate px-4"
                style={{ bottom: "calc(env(safe-area-inset-bottom) + 112px)" }}
                aria-label="Estimate notices"
              >
                <div className="mx-auto max-w-[980px] grid gap-2">
                  {(!takeoffError && (generatedMaterials?.length || 0) === 0 && takeoffDiagnostics) ? (
                    <div className="rounded-2xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.16)] px-4 py-3 text-[12px] font-black text-[rgba(255,244,200,.98)] shadow-glass">
                      <div>
                        {(() => {
                          if (!takeoffDiagnostics.hasStyledCards) return "No takeoff yet: pick a style.";
                          if (!takeoffDiagnostics.hasEligibleSegments) return "No takeoff yet: enter at least one segment length.";
                          if (!takeoffDiagnostics.hasAnyAssignedToStyled) return "No takeoff: your measured segments are not assigned to a styled card. Assign segments to Card 1 (or pick a style on the card they’re assigned to).";
                          return "No takeoff yet.";
                        })()}
                      </div>
                      {debugTotals ? (<>
                      <div className="mt-1 text-[11px] font-extrabold text-[rgba(255,244,200,.92)]">
                        {`segments=${takeoffDiagnostics.eligibleSegments} styledCards=${takeoffDiagnostics.perCard.filter((p) => p.hasStyle).length} active=${takeoffDiagnostics.activeId.slice(0, 6)}`}
                      </div>
                      <div className="mt-1 text-[11px] font-extrabold text-[rgba(255,244,200,.92)]">
                        {takeoffDiagnostics.perCard
                          .map((p, idx) => {
                            const active = p.id === takeoffDiagnostics.activeId ? "*" : "";
                            const style = p.hasStyle ? "style" : "no-style";
                            return `C${idx + 1}${active}(${style},seg=${p.assignedSegments})`;
                          })
                          .join(" ")}
                      </div>
                      </>) : null}
                    </div>
                  ) : null}
                  {takeoffError ? (
                    <div className="rounded-2xl border border-[rgba(255,80,80,.45)] bg-[rgba(255,80,80,.14)] px-4 py-3 text-[12px] font-black text-[rgba(255,240,240,.95)] shadow-glass">
                      {takeoffError}
                    </div>
                  ) : null}
                  {saveError ? (
                    <div className="rounded-2xl border border-[rgba(255,80,80,.45)] bg-[rgba(255,80,80,.14)] px-4 py-3 text-[12px] font-black text-[rgba(255,240,240,.95)] shadow-glass">
                      {saveError}
                    </div>
                  ) : null}
                  {saveNotice ? (
                    <div className="rounded-2xl border border-[rgba(255,214,10,.45)] bg-[rgba(255,214,10,.10)] px-4 py-3 text-[12px] font-black text-[rgba(255,244,200,.95)] shadow-glass">
                      {saveNotice}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <nav
              className="vf-not-typing vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate"
              aria-label="Estimate actions"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
                {isAddon && addonWas != null ? (
                  <div className="mx-auto mb-2 w-full max-w-[560px] rounded-2xl border border-[rgba(255,214,10,.6)] bg-[rgb(76,64,16)] p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px]"><b>Add-on work</b><span>Was {money(addonWas)}, now <b>{money(Number(grandTotal) || 0)}</b></span></div>
                    <PrimaryButton type="button" data-no-swipe="true" className="mt-2 min-h-12 w-full" disabled={saving || savingAsNew || Math.abs((Number(grandTotal) || 0) - addonWas) < 0.005} onClick={() => void signAddon()}>{saving ? "Saving…" : Math.abs((Number(grandTotal) || 0) - addonWas) < 0.005 ? "Add the work, then get it signed here" : "Save and get it signed"}</PrimaryButton>
                  </div>
                ) : null}
                <SwipeBar page="/estimates" onLeave={leaveBySwipe}>
                  <div className="mx-auto w-full max-w-[560px] grid grid-cols-[1fr_1.3fr_1fr_48px] gap-2">
                    <PrimaryButton
                      type="button"
                      data-no-swipe="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={() => void save()}
                      disabled={saving || savingAsNew}
                      style={{ touchAction: "manipulation" }}
                      className="min-h-12 w-full px-1 text-[14px] whitespace-nowrap"
                    >
                      {saving ? "Saving…" : "Save"}
                    </PrimaryButton>
                    <SecondaryButton
                      type="button"
                      data-no-swipe="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={saveAsNew}
                      disabled={saving || savingAsNew}
                      style={{ touchAction: "manipulation" }}
                      className="min-h-12 w-full px-1 text-[14px] whitespace-nowrap"
                    >
                      {savingAsNew ? "Saving…" : saveAsNewJustSaved ? "Saved" : "Save as new"}
                    </SecondaryButton>
                    <SecondaryButton
                      type="button"
                      data-no-swipe="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={resetEstimate}
                      disabled={saving || savingAsNew}
                      style={{ touchAction: "manipulation" }}
                      className="min-h-12 w-full px-1 text-[14px] whitespace-nowrap"
                    >
                      Reset
                    </SecondaryButton>
                    <SecondaryButton
                      type="button"
                      data-no-swipe="true"
                      aria-label="Take pre-install photos"
                      onClick={openCamera}
                      style={{ touchAction: "manipulation", paddingInline: 0 }}
                      className="grid min-h-12 w-full place-items-center"
                    >
                      <IconCamera className="h-5 w-5" />
                    </SecondaryButton>
                  </div>
                </SwipeBar>
              </div>
            </nav>
          </>,
          document.body
        )
        : null}
    </div>
  );
}
