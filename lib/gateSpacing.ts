import { afdStyle, aluminumHeights, gateLatch, gateShape, gateWidth, isAfdStyle, isArched, optionsKey, type Gate, type GateKind, type GateShape } from "@/lib/aluminumDistributors";
import type { Spec } from "@/lib/aluminumSpecs";
import { driveAt, gateKindOf } from "@/lib/driveGate";
import { isHomestead } from "@/lib/homestead";
import { fencesOf, type JobPhoto } from "@/lib/jobPhotos";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { inches } from "@/lib/tape";
import { fenceGate } from "@/lib/vinylMix";
import { hasVinylSpec, vinylBuild, vinylPick, type VinylPick } from "@/lib/vinylSpecs";

// How far apart a gate's posts go, by each maker's own rule. They don't measure gates the same way:
//   Weatherables vinyl is sold by the gate. The opening is 2" more, or 3" more than both sides of a double.
//   Weatherables aluminum, Aluminum Fences Direct and Homestead are sold by the opening, so the gate's already smaller.
// leaf: the gate itself, or each side. Missing where they don't say. gaps: missing where they don't say.
// look: which gate it is, for drawing it.
export type GateLook = { style: string; fence: string; pick?: VinylPick; shape: GateShape; height: number };
export type GateSpacing = { title: string; look: GateLook; fenceType: "vinyl" | "aluminum"; kind: GateKind; color: string; opening: number; post: number; leaf?: number; isLeafAbout?: boolean; hinge?: number; latch?: number; rows: Spec["rows"]; note: string };

export type JobGate = GateSpacing & { id: string; run: string };

const between = (from: number, to: number) => `${inches(from)} to ${inches(to)}`;
const HINGE = "Hinge gap";
const LATCH = "Latch gap";
const MIDDLE = "Gap in the middle";

// For the gate and posts a fence has. isPool: it comes with the tall pool latch.
function wxVinyl(width: number, kind: GateKind, isPool: boolean) {
  const isDouble = kind === "double";
  const opening = isDouble ? width * 2 + 3 : width + 2;
  // What both of their adjustable hinges can do, and then both of their two-sided latches.
  const [hinge, latch] = [[0.625, 1.625], isPool ? [0.375, 1.5] : [0.75, 1.75]];
  const rows: Spec["rows"] = [
    ["Sold by", "The gate, not the opening"],
    [HINGE, `1"${isDouble ? " on each side" : ""}. The hinges adjust from ${between(hinge[0], hinge[1])}`],
    [isDouble ? MIDDLE : LATCH, `1". The latch works from ${between(latch[0], latch[1])}`],
    ["Widest", `${inches(opening)}. The gate can be cut down for less, but not made wider`]
  ];
  return { opening, leaf: width, hinge: 1, latch: 1, rows, note: "Put the gate together and measure it before you set the posts." };
}

function wxAluminum(style: string, width: number, kind: GateKind, latchId: string | undefined) {
  const isDouble = kind === "double";
  const isTrident = latchId === "trident20" || latchId === "signal" || (!latchId && /^(Atlantic|Pacific)$/.test(style));
  const isKnown = isTrident || latchId === "advantage" || style !== "Terrier";
  const rows: Spec["rows"] = [
    ["Sold by", "The opening. The gate's already made smaller to fit"],
    [HINGE, `1/4"${isDouble ? " on each side" : ""}. It doesn't adjust sideways`],
    [isDouble ? MIDDLE : LATCH, isKnown ? `What's left. The latch works from ${isTrident ? between(0.375, 1.5) : between(0.5, 1.625)}` : "What's left. They don't list what this latch needs"]
  ];
  return { opening: isDouble ? width * 2 : width, hinge: 0.25, rows, note: "They don't list how wide the gate itself is, so measure it before you set the posts." };
}

function afdAluminum(style: string, width: number, kind: GateKind, latchId: string | undefined) {
  const isDouble = kind === "double";
  const isPrivacy = afdStyle(style)?.section === "Privacy";
  const isListed = !isPrivacy && !isDouble;
  const rows: Spec["rows"] = [
    ["Sold by", "The opening. The gate's already made smaller to fit"],
    ...(isDouble ? [] : ([["Extra", `They say to add 1/4" on a single gate, so ${inches(width)} becomes ${inches(width + 0.25)}`]] as Spec["rows"])),
    ...(isListed ? ([[HINGE, '1/2"'], [LATCH, `1/2", plus the extra 1/4"${latchId === "magna" ? `. A Magna Latch works from ${between(0.5, 1.5)}` : latchId ? ". Check the sheet that comes with your latch" : ""}`]] as Spec["rows"]) : [])
  ];
  return { opening: isDouble ? width * 2 : width + 0.25, ...(isListed ? { leaf: width - 1, hinge: 0.5, latch: 0.75 } : {}), rows, note: isListed ? "Measure the gate before you set the posts." : "They don't list the gaps or how wide the gate itself is, so measure it before you set the posts." };
}

const finish = (s: Omit<GateSpacing, "title">, name: string): GateSpacing => ({
  ...s,
  title: `${name.replace(/^Homestead /, "")} ${s.kind === "double" ? "double gate" : "gate"}`,
  rows: [
    ["Between posts", `${inches(s.opening)}, inside to inside`],
    ["Post centers", `${inches(s.opening + s.post)}, with ${s.post}" posts`],
    ...(s.leaf ? ([[s.kind === "double" ? "Each side" : "The gate", `${inches(s.leaf)} wide`]] as Spec["rows"]) : []),
    ...s.rows
  ]
});

export function vinylGateSpacing(fence: string, details: Partial<MaterialsDetails>, gate: Gate): GateSpacing | null {
  if (!hasVinylSpec(fence)) return null;
  const d = { vinylColor: "White", vinylPanelHeightFt: 6, vinylPanelWidthFt: 6, vinylTop: "Spade", ...details } as MaterialsDetails;
  const { width, style } = fenceGate(fence, d, gate);
  if (!width) return null;
  const pick = vinylPick(d);
  const base = { fenceType: "vinyl" as const, kind: gate.kind, color: pick.color, post: vinylBuild(fence, pick).post, look: { style, fence, pick, shape: "flat" as const, height: pick.height * 12 } };
  if (!isHomestead(fence)) return finish({ ...base, ...wxVinyl(width, gate.kind, vinylBuild(style, pick).style.kind === "pool") }, style);
  return finish({ ...base, opening: width, rows: [["Sold by", "The opening. The gate's made smaller to fit"]], note: "Homestead doesn't list the gaps for these. Put the gate together, check the sheet with the hinges and latch, and measure before you set the posts." }, style);
}

// at: which one it is of its kind on the fence. Weatherables' sizes are saved in that order.
export function aluminumGateSpacing(style: string, details: Partial<MaterialsDetails>, gate: Gate, at: number): GateSpacing | null {
  if (!afdStyle(style)) return null;
  const latch = gateLatch(style, details, gate)?.id;
  const heights = aluminumHeights(style);
  const wanted = Number(details.aluminumPanelHeight);
  const shape: GateShape = isAfdStyle(style) ? gateShape(afdStyle(style)!, details, gate) : !isArched(style, details, gate) ? "flat" : gate.kind === "walk" ? "arch" : "rainbow";
  const base = { fenceType: "aluminum" as const, kind: gate.kind, post: 2, look: { style, fence: style, shape, height: heights.includes(wanted) ? wanted : heights[0] } };
  if (isAfdStyle(style)) return finish({ ...base, color: details.aluminumColor || "Black", ...afdAluminum(style, gateWidth(details, gate), gate.kind, latch) }, style);
  const saved = (details as Record<string, unknown>)[optionsKey(style, gate.kind)];
  const option = String((Array.isArray(saved) && saved[at]) || (style === "Atlantic" && gate.kind === "double" ? "_60_" : ""));
  return finish({ ...base, color: "Black", ...wxAluminum(style, style !== "Terrier" && option.includes("_60_") ? 60 : 48, gate.kind, latch) }, style);
}

// Every vinyl and aluminum gate on a job, without its driveway gates, which have their own print.
// isCrew: skip one whose size hasn't been sent to them, instead of showing the usual one.
export function jobGateSpacings(draft: any, isCrew = false): JobGate[] {
  const fences = fencesOf(draft);
  const saved = (Array.isArray(draft?.comboCards) ? draft.comboCards : []).filter((c: any) => c?.selectedStyle?.name);
  const cards = saved.length ? saved : fences.map((f) => ({ id: null, fenceType: f.fenceType, selectedStyle: { name: f.style }, materialsDetails: f.details }));
  const counts = new Map<string, number>();
  return (Array.isArray(draft?.segments) ? draft.segments : []).flatMap((s: any) => {
    const kind = gateKindOf(s);
    const at = Math.max(0, cards.findIndex((c: any) => c.id === s.cardId));
    const card = cards[at];
    if (!kind || s.removed || !card) return [];
    const nth = counts.get(`${at}|${kind}`) ?? 0;
    counts.set(`${at}|${kind}`, nth + 1);
    const [id, style, details] = [String(s.id), String(card.selectedStyle.name).trim(), card.materialsDetails ?? {}];
    if (driveAt(cards, s.cardId, id, "driveGates") && card.fenceType === "vinyl") return [];
    if (isCrew && (card.fenceType === "vinyl" ? !details.vinylGateWidths : isAfdStyle(style) && !details.aluminumGateWidths)) return [];
    const spacing = card.fenceType === "vinyl" ? vinylGateSpacing(style, details, { id, kind }) : card.fenceType === "aluminum" ? aluminumGateSpacing(style, details, { id, kind }, nth) : null;
    return spacing ? [{ ...spacing, id, run: String(s.label || "") }] : [];
  });
}

// Those as pages for the swipe, from the first copy of the job that has them.
export const gateSlides = (drafts: any[], isCrew = false): JobPhoto[] => (drafts.map((d) => jobGateSpacings(d, isCrew)).find((list) => list.length) ?? []).map((gatePosts) => ({ src: `gate:${gatePosts.id}`, note: "", isFront: true, part: "spec", gatePosts }));
