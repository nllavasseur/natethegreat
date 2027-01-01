import { gapText, hingeOf, LATCHES, type HingeKey, type Latch, type LatchKey } from "@/lib/hinges";
import { woodStyleKind, type MaterialsDetails } from "@/lib/materialsDetails";
import { openerLines, wiringPriceId, withWiring, type Load, type OpenerPick } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

// Custom driveway gates, welded by a fabricator. The sizes and steel are Nate's, from 2026-12-31. All in
// inches, left and right as seen from the street. No prices are in here: the crew's app gets this too.
export type DriveBuild = "wood" | "rail" | "vinyl";
export type DriveKind = "walk" | "double";
export type DriveGate = {
  build: DriveBuild;
  // Which one was measured. The other's worked out.
  by: "opening" | "size";
  opening: number | null;
  leaf: number | null;
  height: number | null;
  postGap: number | null;
  middleGap: number | null;
  // A single's other side. Missing: the same as at the hinges.
  latchGap?: number | null;
  // hardware: the hinges and latch set the gaps, where their makers list one. Missing on ones saved before that.
  gapsBy?: "hardware" | "typed";
  latch?: LatchKey;
  groundGap: number | null;
  swing: "in" | "out";
  // A single's hinges, and which side of a double opens first.
  hinge: "left" | "right";
  first: "left" | "right";
  frameFaces: "house" | "street";
  // Vinyl's side that comes off, so the panel slides in.
  removable: "top" | "latch" | "hinge";
  hinges: "weld" | "bolt";
  // Which one, on a galvanized gate. Missing on ones saved before there was a choice.
  hingeKind?: HingeKey;
  // To the middle of each hinge.
  hingeTop: number | null;
  hingeBottom: number | null;
  // The wood one's middle rail: its center, up from the bottom. Null: centered.
  midRail: number | null;
  // On a picture framed fence, its top edge down from the top instead, to line up with the fence's middle trim.
  isFramed?: boolean;
  midTop?: number | null;
  slot: number | null;
  postWall: number | null;
  frameWall: number | null;
  postDepth: number | null;
  // How far the post stands above the gate.
  postAbove: number | null;
  // Posts go in first, and the gate's made to what's measured between them. That's only for the print: the
  // planned opening is still what was priced. measuredTo: on vinyl, whether the sleeves were on yet.
  postsFirst?: boolean;
  measured?: number | null;
  measuredTo?: "steel" | "sleeve";
  // Where it sits on its run, which decides the short pieces of fence beside it. typed: spotLeft is how
  // much is on its left. Missing on ones saved before those were counted, and those keep their math.
  spot?: "middle" | "end" | "typed";
  spotLeft?: number | null;
  // What goes on a wood one's steel frame: 2x4s on each side, and picture framing's top cap and trim. Missing
  // on ones saved before these were asked, and those keep their math.
  woodRails?: number;
  topCap?: boolean;
  trim?: boolean;
  postsIncluded: boolean;
  // Vinyl's frame. Missing on ones saved before this was priced, and those keep their price.
  coat?: "add" | "included" | "none";
  coatColor?: string;
  opener?: OpenerPick | null;
  notes: string;
};

export const BUILDS: Record<DriveBuild, { name: string; about: string }> = {
  wood: { name: "Wood privacy", about: "4x4 galvanized posts, 2x2 galvanized frame" },
  rail: { name: "Split rail with mesh", about: "4x4 galvanized posts, 2x2 galvanized frame" },
  vinyl: { name: "Vinyl", about: "4x4 steel posts, 1x1 frame, 2x2 L" }
};
export const POST = 4;
// The vinyl post that slides over the steel one.
export const SLEEVE = 5;
// It's pushed tight to the steel on the gate's side, so only its wall is in the opening: .150" by Weatherables.
export const SLEEVE_WALL = 0.15;
// Both posts', to the sixteenth.
const SLEEVES_ON = 0.3125;
const STICK_IN = 240;
const KERF = 0.125;
export const PANEL_ROOM = 0.5;
const L_LEG = 2;
export const SCREW_IN = 3;
// Picture framing's middle trim, down from the top. The same as on the fence (lib/woodSpecs.ts).
export const MID_TRIM = 22;
export const isPictureFramedKind = (kind: unknown) => /^wood_(picture_framed|am$|niko$|casto$)/.test(String(kind || ""));

export function newDriveGate(build: DriveBuild): DriveGate {
  const isVinyl = build === "vinyl";
  return {
    build, by: "opening", opening: null, leaf: null, height: null, postGap: 1, middleGap: 1, latchGap: 1, gapsBy: isVinyl ? "typed" : "hardware", latch: isVinyl ? undefined : "lokk", groundGap: null,
    swing: "in", hinge: "left", first: "right", frameFaces: "house", removable: "top",
    hinges: isVinyl ? "weld" : "bolt", hingeKind: isVinyl ? undefined : build === "rail" ? "plate" : "strap", hingeTop: isVinyl ? 6 : null, hingeBottom: isVinyl ? 6 : null,
    midRail: null, slot: 1.625, postWall: 0.1875, frameWall: 0.125, postDepth: 36, postAbove: 2, spot: "middle", spotLeft: null, woodRails: 3, topCap: false, trim: false, postsIncluded: true, coat: isVinyl ? "add" : "none", coatColor: "Black", notes: ""
  };
}
// Another build keeps the measurements, with that build's own hinges.
export const withBuild = (g: DriveGate, build: DriveBuild): DriveGate => {
  const usual = newDriveGate(build);
  return (g.build === "vinyl") === (build === "vinyl") ? { ...g, build } : { ...g, build, hinges: usual.hinges, hingeKind: usual.hingeKind, hingeTop: usual.hingeTop, hingeBottom: usual.hingeBottom, gapsBy: usual.gapsBy, latch: usual.latch, coat: usual.coat, coatColor: g.coatColor || usual.coatColor };
};
export const latchesFor = (kind: DriveKind) => LATCHES.filter((l) => kind === "double" || !l.isDoubleOnly);
// What's picked. Nothing with an opener: that holds the gate shut. Vinyl's hinges and latch are custom, so Nate types its gaps.
export const latchOf = (g: DriveGate, kind: DriveKind): Latch | null => (g.build === "vinyl" || g.opener || !g.latch ? null : latchesFor(kind).find((l) => l.key === g.latch) ?? latchesFor(kind)[0]);
export const driveHinge = (g: DriveGate) => (g.build === "vinyl" ? undefined : hingeOf(g.hingeKind));
// The gaps its hardware needs. Null where no maker lists one.
export const hardwareGaps = (g: DriveGate, kind: DriveKind) => ({ post: driveHinge(g)?.gap ?? null, latch: latchOf(g, kind)?.gap ?? null });
export const usualBuild = (fenceType: string, style: string): DriveBuild => (fenceType === "vinyl" ? "vinyl" : /rail|mesh|hog/i.test(style) ? "rail" : "wood");

export type Box = { x: number; y: number; w: number; h: number };
// length 0: sized to fit by the fabricator.
export type Cut = { piece: string; size: string; each: number; total: number; length: number; ends: string };
export type DriveSizes = {
  sides: 1 | 2;
  opening: number;
  leaf: number;
  height: number;
  postGap: number;
  middleGap: number;
  latchGap: number;
  groundGap: number;
  // Outside of what's seen: the vinyl sleeve, or the steel.
  postWide: number;
  postLength: number;
  midRail: number;
  // Something gets welded at each hinge.
  hasSpots: boolean;
  hingeTop: number;
  hingeBottom: number;
  // One side's steel, hinges on the left, from its top left corner.
  tubes: Box[];
  brace: { points: Array<[number, number]>; length: number; angle: number } | null;
  // Vinyl only.
  panel: { w: number; h: number } | null;
  overlap: number;
  cuts: Cut[];
  // What to buy of each, and what one side's frame weighs without the wood or vinyl.
  steel: Array<{ size: string; feet: number; pounds: number; sticks: number }>;
  steelEach: number;
  // What's blank or can't be built. Nothing's sent with any of these.
  problems: string[];
  warnings: string[];
};

const wall = (n: number) => sixteenths(n);
// 1 1/2 as 1.5.
const inchesOf = (s: string) => s.trim().split(" ").reduce((n, p) => n + (p.includes("/") ? Number(p.split("/")[0]) / Number(p.split("/")[1]) : Number(p)), 0);

// A brace from the bottom left corner of a space to its top right, on center, with each end cut to fit the corner.
function braceIn(space: Box, thick: number) {
  const angle = Math.atan2(space.h, space.w);
  const [up, over] = [thick / 2 / Math.cos(angle), thick / 2 / Math.sin(angle)];
  const { x, y, w, h } = space;
  const points: Array<[number, number]> = [[x, y + h], [x, y + h - up], [x + w - over, y], [x + w, y], [x + w, y + up], [x + over, y + h]];
  return { points, length: Math.hypot(w, h), angle: (angle * 180) / Math.PI };
}

// feet: how long its run is, when that's known.
export function driveSizes(g: DriveGate, kind: DriveKind, feet = 0): DriveSizes {
  const sides = kind === "double" ? 2 : 1;
  const problems: string[] = [];
  const warnings: string[] = [];
  // Something to draw with until it's typed.
  const need = (n: number | null, what: string, stand: number, least = 0) => {
    if (n === null || !Number.isFinite(n)) problems.push(`Type in ${what}.`);
    else if (n < least) problems.push(`Check ${what}.`);
    return n === null || !Number.isFinite(n) || n < least ? stand : n;
  };
  const isVinyl = g.build === "vinyl";
  const byOpening = g.by === "opening";
  const typed = byOpening ? need(g.opening, "the opening between the posts", sides === 2 ? 144 : 120, 1) : need(g.leaf, sides === 2 ? "the width of each side" : "the gate's width", 70.5, 1);
  const height = need(g.height, "the gate's height", g.build === "rail" ? 48 : 72, 12);
  const spec = hardwareGaps(g, kind);
  const isSet = g.gapsBy === "hardware";
  const postGap = need((isSet ? spec.post : null) ?? g.postGap, "the gap at each post", 1);
  const middleGap = sides === 2 ? need((isSet ? spec.latch : null) ?? g.middleGap, "the gap in the middle", 1) : 0;
  const latchGap = sides === 1 ? need((isSet ? spec.latch : null) ?? g.latchGap ?? g.postGap, "the gap at the latch", 1) : 0;
  const groundGap = need(g.groundGap, "the gap at the ground", 3);
  const postDepth = need(g.postDepth, "how deep the posts go", 36, 1);
  const postAbove = need(g.postAbove, "how far the posts stand above the gate", 2);
  const postWall = need(g.postWall, "the post wall", 0.1875, 0.01);
  const frameWall = need(g.frameWall, "the frame wall", 0.125, 0.01);
  const gaps = postGap * sides + middleGap + latchGap;
  let leaf = byOpening ? (typed - gaps) / sides : typed;
  const opening = byOpening ? typed : typed * sides + gaps;
  if (leaf < 18) {
    problems.push(`That makes ${sides === 2 ? "each side" : "the gate"} too narrow. Check the width and gaps.`);
    leaf = 70.5;
  }
  const isWelded = g.hinges === "weld";
  const hinge = driveHinge(g);
  const hasSpots = isWelded || Boolean(hinge?.needsSpot);
  if (hinge && spec.post && (hinge.gapIs === "exact" ? Math.abs(postGap - spec.post) > 0.01 : postGap < spec.post - 0.01)) warnings.push(`${hinge.name} hinges need ${gapText(hinge)} at ${sides === 2 ? "each" : "the"} post. This has ${sixteenths(postGap)}.`);
  if (hinge?.gapIs === "about") warnings.push("The 1 7/8\" for strap and pin hinges is Hoover Fence's, for round ones. Nobody lists it for square ones, so measure yours before he cuts.");
  if (hinge?.key === "plate") warnings.push("J-bolts on a plate adjust, so no maker lists a gap. Measure yours before he cuts.");
  const latch = latchOf(g, kind);
  const atLatch = sides === 2 ? middleGap : latchGap;
  if (latch && (latch.key === "lokk" ? atLatch < 0.374 || atLatch > 1.501 : latch.key === "strong" ? atLatch < 0.99 : Math.abs(atLatch - latch.gap) > 0.01)) warnings.push(`${latch.name}: ${latch.gapText}. This has ${sixteenths(atLatch)}.`);
  const hingeTop = hasSpots ? need(g.hingeTop, "where the top hinge goes", 6) : 8;
  const hingeBottom = hasSpots ? need(g.hingeBottom, "where the bottom hinge goes", 6) : 8;
  if (hasSpots && hingeTop + hingeBottom >= height) problems.push("The hinges overlap. Check where they go.");

  const postLength = postDepth + groundGap + height + postAbove;
  if (postLength > STICK_IN) problems.push("The posts are longer than a 20' stick.");
  const postWide = isVinyl ? SLEEVE : POST;
  if (feet > 0 && opening + postWide * 2 > feet * 12 + 0.01) warnings.push(`The opening and posts are ${sixteenths(opening + postWide * 2)}, which is wider than this ${feet * 12}" run.`);

  const tubes: Box[] = [];
  const cuts: Cut[] = [];
  const cut = (piece: string, size: string, each: number, length: number, ends = "Square") => cuts.push({ piece, size, each, total: each * sides, length, ends });
  const degrees = (a: number) => `${a.toFixed(1)}° and ${(90 - a).toFixed(1)}°, to fit the corner`;
  let midRail = 0;
  let brace: DriveSizes["brace"] = null;
  let panel: DriveSizes["panel"] = null;
  let overlap = 0;
  if (isVinyl) {
    const slot = need(g.slot, "the slot for the panel", 1.625, 0.01);
    overlap = L_LEG - frameWall - slot;
    if (overlap < 0.0625) problems.push(`A ${sixteenths(slot)} slot is too deep for a 2" L to reach the 1x1 frame.`);
    if (slot < 1.5) warnings.push(`A full panel's rails are 1 1/2" thick, so they won't fit a ${sixteenths(slot)} slot.`);
    // The 1x1 frame sits just inside the L.
    const t = 1;
    const [w, h] = [leaf - frameWall * 2, height - frameWall * 2];
    const at = frameWall;
    tubes.push({ x: at, y: at, w: t, h }, { x: at + w - t, y: at, w: t, h }, { x: at + t, y: at, w: w - t * 2, h: t }, { x: at + t, y: at + h - t, w: w - t * 2, h: t });
    brace = braceIn({ x: at + t, y: at + t, w: w - t * 2, h: h - t * 2 }, t);
    const tube = `1" x 1" x ${wall(frameWall)} square tube`;
    const angle = `2" x 2" x ${wall(frameWall)} L`;
    const off = g.removable;
    const miter = "45° both ends, long point";
    cut("Back frame, uprights", tube, 2, h, miter);
    cut("Back frame, top and bottom", tube, 2, w, miter);
    cut("Brace", tube, 1, brace.length, degrees(brace.angle));
    cut(off === "top" ? "L, bottom" : "L, top and bottom", angle, off === "top" ? 1 : 2, leaf, miter);
    cut(off === "top" ? "L, both sides" : off === "latch" ? "L, hinge side" : "L, latch side", angle, off === "top" ? 2 : 1, height, miter);
    cut(`L, removable ${off === "top" ? "top" : `${off} side`}`, angle, 1, off === "top" ? leaf : height, `${miter}. Comes off`);
    cut("Plates for the removable piece", `${wall(frameWall)} flat plate`, 3, 0, "Drilled for screws");
    panel = { w: leaf - PANEL_ROOM, h: height - PANEL_ROOM };
    if (panel.w > 96) warnings.push(`The panel would be ${sixteenths(panel.w)} wide. Weatherables panels stop at 96".`);
    if (off === "hinge" && isWelded) warnings.push("The hinge side comes off, so the hinges have to be welded to the 1x1 frame and not to the L.");
  } else {
    const t = 2;
    const tube = `2" x 2" x ${wall(frameWall)} galvanized square tube`;
    tubes.push({ x: 0, y: 0, w: t, h: height }, { x: leaf - t, y: 0, w: t, h: height }, { x: t, y: 0, w: leaf - t * 2, h: t }, { x: t, y: height - t, w: leaf - t * 2, h: t });
    cut("Uprights", tube, 2, height);
    if (g.build === "wood") {
      const usual = g.isFramed && height > 36 ? height - MID_TRIM - 1 : height / 2;
      midRail = g.isFramed ? (g.midTop == null ? usual : height - g.midTop - 1) : g.midRail ?? usual;
      if (midRail < 8 || midRail > height - 5) {
        problems.push("Check where the middle rail goes.");
        midRail = usual;
      }
      tubes.push({ x: t, y: height - midRail - 1, w: leaf - t * 2, h: t });
      cut("Top, middle and bottom rails", tube, 3, leaf - t * 2);
      brace = braceIn({ x: t, y: height - midRail + 1, w: leaf - t * 2, h: midRail - 1 - t }, t);
      cut("Brace", tube, 1, brace.length, degrees(brace.angle));
    } else {
      cut("Top and bottom rails", tube, 2, leaf - t * 2);
      tubes.push({ x: leaf / 2 - 1, y: t, w: t, h: height - t * 2 });
      cut("Center upright", tube, 1, height - t * 2);
    }
  }
  cuts.push({ piece: "Posts", size: `4" x 4" x ${wall(postWall)} ${isVinyl ? "steel" : "galvanized"} tube`, each: 0, total: 2, length: postLength, ends: "Square" });
  // By the steel in each piece: 3.4 lb a foot for every square inch.
  const area = (size: string) => {
    const [wide, , t] = size.match(/[\d ]*\d(?:\/\d+)?(?=")/g)?.map(inchesOf) ?? [];
    return !t ? 0 : / L$/.test(size) ? (wide * 2 - t) * t : wide * wide - (wide - t * 2) ** 2;
  };
  const bySize = new Map<string, { feet: number; pounds: number }>();
  let steelEach = 0;
  for (const c of cuts) {
    const pounds = (area(c.size) * 3.4 * c.length) / 12;
    if (!pounds) continue;
    if (c.each) steelEach += pounds * c.each;
    const was = bySize.get(c.size) ?? { feet: 0, pounds: 0 };
    bySize.set(c.size, { feet: was.feet + (c.length * c.total) / 12, pounds: was.pounds + pounds * c.total });
  }
  const steel = [...bySize].map(([size, v]) => ({ size, ...v, sticks: sticksFor(cuts.filter((c) => c.size === size).flatMap((c) => Array.from({ length: c.total }, () => c.length))) }));
  return { steel, steelEach, sides, opening, leaf, height, postGap, middleGap, latchGap, groundGap, postWide, postLength, midRail, hasSpots, hingeTop, hingeBottom, tubes, brace, panel, overlap, cuts, problems, warnings };
}

// The gate to make: to fit the posts once they're measured.
export const toMake = (g: DriveGate): DriveGate =>
  g.postsFirst && g.measured != null ? { ...g, by: "opening", opening: g.measured - (g.build === "vinyl" && g.measuredTo !== "sleeve" ? SLEEVES_ON : 0) } : g;
// Good for a price, but not to cut from yet.
export const isForPricing = (g: DriveGate) => Boolean(g.postsFirst) && g.measured == null;

// How many 20' sticks these posts come out of.
export function sticksFor(lengths: number[]) {
  const left: number[] = [];
  for (const l of [...lengths].sort((a, b) => b - a)) {
    const i = left.findIndex((room) => room >= l);
    if (i < 0) left.push(STICK_IN - l - KERF);
    else left[i] -= l + KERF;
  }
  return left.length;
}

type Card = { id?: unknown; fenceType?: unknown; selectedStyle?: { name?: string } | null; materialsDetails?: any };
type Run = { id?: unknown; label?: unknown; length?: unknown; removed?: unknown; gate?: unknown; gateType?: unknown; cardId?: unknown };
export type DriveRun = { id: string; label: string; feet: number; kind: DriveKind; gate: DriveGate; price: number; hingePrice?: number; wiringPrice?: number };
export const gateKindOf = (s: Run): DriveKind | null => (s.gateType === "double" ? "double" : s.gateType === "walk" || (s.gateType == null && s.gate) ? "walk" : null);

// From the run's own fence, or whichever one it was on when it was built. Null there: it's a regular gate again.
export function driveAt<T>(cards: Card[], cardId: unknown, id: string, key: "driveGates" | "driveGatePrices"): T | null {
  const own = cards.find((c) => c.id === cardId) ?? cards[0];
  for (const c of [own, ...cards.filter((x) => x !== own)]) {
    const list = c?.materialsDetails?.[key];
    if (list && id in list) return list[id] ?? null;
  }
  return null;
}
// The gate, knowing the fence it's in. A picture framed one with its middle rail centered has the gate's centered too.
export function driveGateAt(cards: Card[], cardId: unknown, id: string): DriveGate | null {
  const gate = driveAt<DriveGate>(cards, cardId, id, "driveGates");
  const own = cards.find((c) => c.id === cardId) ?? cards[0];
  return gate && { ...gate, isFramed: own?.fenceType === "wood" && isPictureFramedKind(woodStyleKind(own.selectedStyle?.name)) && (own.materialsDetails as Partial<MaterialsDetails> | undefined)?.pictureFrameMiddle !== "center" };
}
// Every driveway gate on a job. cards: its fences, the first one being where a run with no card goes.
export function driveRuns(segments: unknown, cards: Card[]): DriveRun[] {
  return (Array.isArray(segments) ? (segments as Run[]) : []).flatMap((s) => {
    const kind = gateKindOf(s);
    const own = cards.find((c) => c.id === s.cardId) ?? cards[0];
    if (!kind || s.removed || !own || !takesDriveGates(own.fenceType)) return [];
    const id = String(s.id);
    const gate = driveGateAt(cards, own.id, id);
    return gate ? [{ id, label: String(s.label || ""), feet: Number(s.length) || 0, kind, gate: { ...newDriveGate(gate.build), coat: undefined, spot: undefined, hingeKind: undefined, gapsBy: undefined, latchGap: undefined, latch: undefined, ...gate }, price: Number(driveAt<number>(cards, own.id, id, "driveGatePrices")) || 0, hingePrice: Number(driveAt<number>(cards, own.id, hingePriceId(id), "driveGatePrices")) || 0, wiringPrice: Number(driveAt<number>(cards, own.id, wiringPriceId(id), "driveGatePrices")) || 0 }] : [];
  });
}
export const takesDriveGates = (fenceType: unknown) => fenceType === "wood" || fenceType === "vinyl";
export const driveRunsOf = (draft: any) => driveRuns(draft?.segments, Array.isArray(draft?.comboCards) && draft.comboCards.length ? draft.comboCards : [{ fenceType: draft?.selectedFenceType ?? "wood", selectedStyle: draft?.selectedStyle, materialsDetails: draft?.materialsDetails }]);

// What one side weighs, for its opener: the steel, then the boards, panel or rails and mesh at about what a square
// foot of them weighs. Three 2x4s are in the wood one's.
const COVER_LB: Record<DriveBuild, number> = { wood: 3.4, rail: 1.6, vinyl: 2 };
export const driveLoad = (g: DriveGate, z: DriveSizes): Load => ({ move: "swing", long: z.leaf, pounds: z.steelEach + ((z.leaf * z.height) / 144) * COVER_LB[g.build], sides: z.sides, isSolid: g.build !== "rail", isOut: g.swing === "out" });

export const DRIVE_STICK = "Driveway gate steel post, 4x4 x 20' stick";
export const DRIVE_STICK_PRICE = 400;
export const DRIVE_COAT = "Driveway gate powder coating, per set";
export const DRIVE_COAT_PRICE = 800;
// Nate only knows what a double costs, so a single starts there and is marked as an estimate.
export const DRIVE_COAT_SINGLE = "Driveway gate powder coating, single";
const KEY = "DRIVE_GATE_";
export const drivePriceKey = (id: string) => `${KEY}${id}`;
// What he pays for a gate's hinges, kept with the fabricator's price. Zero when they're in it.
export const hingePriceId = (id: string) => `${id}:hinges`;
// These go to the fabricator, not a fence supplier.
export const isDriveLine = (name: unknown) => /^(driveway (gate|single gate|double gate)|rolling gate|custom (double )?swing gate|gate opener)\b/i.test(String(name || ""));

export const wiringLine = (id: string, label: string, price: number): DriveLine => ({ name: `Gate opener wiring, electrician${label ? `, ${label}` : ""}`, qty: 1, id, priceId: wiringPriceId(id), price });
// price: what was typed. Missing on the ones that come from the Price Sheet.
// from: whose run it's for, on ones that can be added together.
export type DriveLine = { name: string; qty: number; id?: string; priceId?: string; price?: number; from?: string; priceName?: string };
export function driveLines(runs: DriveRun[]): DriveLine[] {
  const posts: number[] = [];
  const lines: DriveLine[] = [];
  const galvanized = new Map<string, number>();
  for (const r of runs) {
    const s = driveSizes(r.gate, r.kind);
    const wide = (r.gate.by === "opening" ? r.gate.opening : r.gate.leaf) ? `, ${sixteenths(s.opening)} opening` : "";
    lines.push({ name: `Driveway ${r.kind === "double" ? "double" : "single"} gate, ${BUILDS[r.gate.build].name.toLowerCase()}${wide}${r.label ? `, ${r.label}` : ""}`, qty: 1, id: r.id, priceId: r.id, price: r.price });
    if (r.hingePrice) lines.push({ name: `Driveway gate hinges${r.label ? `, ${r.label}` : ""}`, qty: 1, id: r.id, priceId: hingePriceId(r.id), price: r.hingePrice });
    if (r.gate.build === "vinyl") posts.push(s.postLength, s.postLength);
    else if (!r.gate.postsIncluded) {
      const name = `Driveway gate galvanized post, 4x4 x ${Math.ceil(s.postLength)}"`;
      galvanized.set(name, (galvanized.get(name) ?? 0) + 2);
    }
  }
  for (const r of runs) if (r.gate.opener) {
    lines.push(...withWiring(openerLines(r.gate.opener, driveLoad(r.gate, driveSizes(r.gate, r.kind))), r.wiringPrice).map((l) => ({ ...l, from: r.id })));
    if (r.wiringPrice) lines.push(wiringLine(r.id, r.label, r.wiringPrice));
  }
  if (posts.length) lines.push({ name: DRIVE_STICK, qty: sticksFor(posts) });
  for (const [name, kind] of [[DRIVE_COAT, "double"], [DRIVE_COAT_SINGLE, "walk"]] as const) {
    const coated = runs.filter((r) => r.kind === kind && r.gate.build === "vinyl" && r.gate.coat === "add").length;
    if (coated) lines.push({ name, qty: coated });
  }
  return [...lines, ...[...galvanized].map(([name, qty]) => ({ name, qty }))];
}

// Feet of fence on each side of a gate. Null until its width is typed, or on one from before this was counted.
export function besideGate(g: DriveGate, kind: DriveKind, feet: number): { left: number; right: number } | null {
  if (!g.spot || (g.by === "opening" ? g.opening : g.leaf) === null || !(feet > 0)) return null;
  const z = driveSizes(g, kind);
  const over = Math.max(0, feet - (z.opening + z.postWide * 2) / 12);
  const left = g.spot === "end" ? 0 : g.spot === "typed" && g.spotLeft != null ? Math.min(over, g.spotLeft / 12) : over / 2;
  return { left, right: over - left };
}

type Stretch = { id: string; length: number };
export type Around<T> = {
  // The fence without the gates, and the same with each gate's width as a stretch of its own.
  pieces: T[];
  covered: T[];
  // Feet of fence between one gate and the next. A gate at the very end leaves a 0.
  groups: number[];
  drives: Array<{ gate: DriveGate; kind: DriveKind; leaf: number }>;
  // How many times fence stops at a gate and starts again past it.
  breaks: number;
  // Between the runs themselves, not the short pieces.
  corners: number;
};
// Connected runs, broken at their driveway gates. Null when there aren't any to break at.
export function fenceAround<T extends Stretch>(runs: T[], gateOf: (run: T) => { gate: DriveGate; kind: DriveKind } | null): Around<T> | null {
  const out: Around<T> = { pieces: [], covered: [], groups: [0], drives: [], breaks: 0, corners: Math.max(0, runs.length - 1) };
  const put = (run: T, key: string, length: number, isGate = false) => {
    if (length < 0.05) return;
    const piece = { ...run, id: `${run.id}:${key}`, length, gate: false, gateType: "none" as const };
    out.covered.push(piece);
    if (isGate) return;
    out.pieces.push(piece);
    out.groups[out.groups.length - 1] += length;
  };
  for (const run of runs) {
    const g = gateOf(run);
    const beside = g && besideGate(g.gate, g.kind, run.length);
    if (!g || !beside) {
      out.pieces.push(run);
      out.covered.push(run);
      out.groups[out.groups.length - 1] += run.length;
      continue;
    }
    const z = driveSizes(g.gate, g.kind);
    put(run, "left", beside.left);
    put(run, "gate", (z.leaf * z.sides) / 12, true);
    out.groups.push(0);
    put(run, "right", beside.right);
    out.drives.push({ ...g, leaf: z.leaf });
  }
  out.breaks = Math.max(0, out.groups.filter((n) => n > 0).length - 1);
  return out.drives.length ? out : null;
}
// What covers the gate too. Its frame is steel, so the 2x4s, posts and what goes with them stop at it.
export const coversGate = (name: string) => !/post|2x4|concrete|fast set|screw|bracket|gate|hinge|arbor|disposal|delivery|equipment|shipping/i.test(name);
