import { afdStyle, aluminumHeights, gateLatch, gateShape, gateWidth, isAfdStyle, isArched, optionsKey, type Gate, type GateKind, type GateShape } from "@/lib/aluminumDistributors";
import type { Spec } from "@/lib/aluminumSpecs";
import { chainGatePosts, chainGateSizes, chainGateTitle, newChainGate, POST_OUT, type ChainGate } from "@/lib/chainGate";
import { chainFt, chainHoles, chainPick, chainStyle, gateFt, MEASURES, postFt, type ChainPick } from "@/lib/chainLink";
import { driveAt, gateKindOf } from "@/lib/driveGate";
import { isHomestead } from "@/lib/homestead";
import { fencesOf, type JobPhoto } from "@/lib/jobPhotos";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { inches, sixteenths } from "@/lib/tape";
import { fenceGate } from "@/lib/vinylMix";
import { hasVinylSpec, vinylBuild, vinylPick, type VinylPick } from "@/lib/vinylSpecs";

// How far apart a gate's posts go, by each maker's own rule. They don't measure gates the same way:
//   Weatherables vinyl is sold by the gate. The opening is 2" more, or 3" more than both sides of a double.
//   Chain link, Weatherables aluminum, Aluminum Fences Direct and Homestead are sold by the opening, so the gate's already smaller.
// leaf: the gate itself, or each side. Missing where they don't say. gaps: missing where they don't say.
// look: which gate it is, for drawing it.
// roll: one that rolls, drawn from its own sizes. braces: [x, y, x, y] on a side, from its hinges.
export type ChainLook = { pick: ChainPick; weave: number; hasScreen: boolean; frame: number; offGround: number; mid: number | null; braces: Array<[number, number, number, number]>; isHingedRight?: boolean; roll?: { gate: ChainGate; fence: number } };
export type GateLook = { style: string; fence: string; pick?: VinylPick; chain?: ChainLook; shape: GateShape; height: number };
export type GateSpacing = { title: string; look: GateLook; fenceType: "vinyl" | "aluminum" | "chainlink"; kind: GateKind; color: string; opening: number; post: number; leaf?: number; isLeafAbout?: boolean; hinge?: number; latch?: number; rows: Spec["rows"]; note: string };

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
    ["Between posts", `${sixteenths(s.opening)}, inside to inside`],
    ["Post centers", `${sixteenths(s.opening + s.post)}, with ${inches(s.post)} posts`],
    ...(s.leaf ? ([[s.kind === "double" ? "Each side" : "The gate", `${s.isLeafAbout ? "About " : ""}${sixteenths(s.leaf)} wide`]] as Spec["rows"]) : []),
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

// A ready-made one is sold by the opening and made smaller for the usual hinges and latch. Hoover Fence: 3 3/4" less on a
// house gate, 4" on a commercial one. Doubles: YardGard has 6" less for both sides together, ShopChainLink 8" on commercial.
function readyChain(style: string, p: ChainPick, gate: Gate): GateSpacing {
  const s = chainStyle(style)!;
  const isBig = s.group === "commercial";
  const isDouble = gate.kind === "double";
  const opening = gateFt(p, gate.id, gate.kind) * 12;
  const tall = p.height * 12 - 2;
  const hinge = isBig ? 2 : 1.75;
  const latch = isDouble ? (isBig ? 4 : 2.5) : 2;
  const hole = chainHoles(s).gate;
  const leaf = isDouble ? (opening - hinge * 2 - latch) / 2 : opening - hinge - latch;
  return finish({
    fenceType: "chainlink", kind: gate.kind, color: p.color, opening, post: MEASURES[p.gatePost], leaf, isLeafAbout: true, hinge, latch,
    look: { style, fence: style, shape: "flat", height: tall, chain: { pick: p, weave: s.weave, hasScreen: Boolean(s.hasScreen), frame: isBig ? 1.625 : 1.375, offGround: 2, mid: isBig && tall > 60 ? tall / 2 : null, braces: [] } },
    rows: [
      ["Sold by", "The opening. The gate's already made smaller to fit"],
      [HINGE, `About ${inches(hinge)}${isDouble ? " on each side" : ""}`],
      [isDouble ? MIDDLE : LATCH, `About ${inches(latch)}${isDouble ? "" : ", so the fork can swing up"}`],
      ["Height", `About ${inches(tall)} tall, 2" off the ground, with its top even with the fence`],
      ["Gate posts", `${inches(MEASURES[p.gatePost])} across, ${postFt(p.height, hole)}' long`],
      ["Holes", `${hole[0]}" across, ${hole[1]}" deep`],
      ...(isBig ? [] : ([["Hinge pins", "Top one points down, bottom one points up, so it can't be lifted off"]] as Spec["rows"])),
      ...(isDouble ? ([["Drop rod", "On the side that stays shut"]] as Spec["rows"]) : [])
    ],
    note: `These are the usual sizes, and they change with the hinges and latch. Put them on the gate and measure it before you set the posts.${/^Pool/.test(style) ? " A pool gate has to close and latch by itself, which the usual hinges and fork latch don't do." : ""}`
  }, `${chainFt(p.height)} ${p.color.toLowerCase()} chain link`);
}

// One made to order, from the same sizes as its print.
function customChain(style: string, p: ChainPick, saved: ChainGate, kind: GateKind, feet: number): GateSpacing | null {
  const s = chainStyle(style)!;
  const g: ChainGate = { ...newChainGate(saved.type, true), gapsBy: undefined, latchGap: undefined, ...saved };
  const z = chainGateSizes(g, kind, p.height, feet);
  if (z.problems.length) return null;
  const isDouble = kind === "double";
  const isRoll = g.type === "roll";
  const posts = chainGatePosts(g, z).map((x): [string, string] => [x.what, `(${x.qty}) ${inches(POST_OUT[x.post])} across, ${sixteenths(x.length)} long. Hole ${x.hole[0]}" across, ${inches(x.hole[1])} deep`]);
  const done = finish({
    fenceType: "chainlink", kind, color: p.color, opening: z.opening, post: POST_OUT[z.post], leaf: z.long, hinge: isRoll ? undefined : z.endGap, latch: isRoll ? undefined : isDouble ? z.middleGap : z.latchGap,
    look: { style, fence: style, shape: "flat", height: z.frameHigh, chain: { pick: p, weave: s.weave, hasScreen: Boolean(s.hasScreen), frame: 1.9, offGround: z.groundGap, mid: z.mid, braces: z.braces, isHingedRight: !isRoll && !isDouble && g.hinge === "right", ...(isRoll ? { roll: { gate: g, fence: p.height } } : {}) } },
    rows: [
      ...(isRoll
        ? ([
            [isDouble ? MIDDLE : LATCH, sixteenths(isDouble ? z.middleGap : z.endGap)],
            ["Roller posts", `${sixteenths(z.span)} center to center`],
            ["Rolls", `${isDouble ? "One each way" : `To the ${g.rolls}`}, seen from the street. ${isDouble ? "Each side needs" : "It needs"} ${sixteenths(z.room)} of straight, level room`]
          ] as Spec["rows"])
        : ([
            [HINGE, `${sixteenths(z.endGap)}${isDouble ? " on each side" : ""}`],
            [isDouble ? MIDDLE : LATCH, sixteenths(isDouble ? z.middleGap : z.latchGap)],
            ["Swings", `${g.swing === "in" ? "In" : "Out"}${isDouble ? "" : `, with the hinges on the ${g.hinge} from the street`}`]
          ] as Spec["rows"])),
      ["Height", `${sixteenths(z.frameHigh)} tall, ${sixteenths(z.groundGap)} off the ground`],
      ...posts
    ],
    note: `Same sizes as the fabricator's print. ${isRoll ? "Use the print to set the posts, since it shows where each one goes." : "Measure the finished gate before you set the posts."}`
  }, "");
  return { ...done, title: chainGateTitle(g, kind), ...(isRoll ? { rows: done.rows.map(([a, b]) => (a === "Between posts" ? [a, `${b}, ${isDouble ? "at the first roller posts" : "latch post to first roller post"}`] : [a, b])) } : {}) };
}

export function chainGateSpacing(style: string, saved: Partial<ChainPick> | null | undefined, gate: Gate, feet = 0): GateSpacing | null {
  if (!chainStyle(style)) return null;
  const p = chainPick(style, saved);
  const custom = p.custom?.[gate.id];
  return custom ? customChain(style, p, custom, gate.kind, feet) : readyChain(style, p, gate);
}

// Every vinyl, aluminum and chain link gate on a job, without its driveway gates, which have their own print.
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
    if (isCrew && card.fenceType === "chainlink" && !details.chainLink) return [];
    const spacing = card.fenceType === "chainlink" ? chainGateSpacing(style, details.chainLink, { id, kind }, Number(s.length) || 0) : card.fenceType === "vinyl" ? vinylGateSpacing(style, details, { id, kind }) : card.fenceType === "aluminum" ? aluminumGateSpacing(style, details, { id, kind }, nth) : null;
    return spacing ? [{ ...spacing, id, run: String(s.label || "") }] : [];
  });
}

// Those as pages for the swipe, from the first copy of the job that has them.
export const gateSlides = (drafts: any[], isCrew = false): JobPhoto[] => (drafts.map((d) => jobGateSpacings(d, isCrew)).find((list) => list.length) ?? []).map((gatePosts) => ({ src: `gate:${gatePosts.id}`, note: "", isFront: true, part: "spec", gatePosts }));
