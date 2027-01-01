import { openerLines, type Load, type OpenerPick } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

// Chain link gates made to order: ones that roll on posts beside the opening, and swing gates. Inches, left and
// right as seen from the street. The frame, post and tail rules are ASTM F1184 (rolling) and F900 (swing), with
// half the opening for the tail, which is what gate makers use. Nobody's prices are in here: the crew gets this.
export type ChainGateKind = "walk" | "double";
export type ChainGate = {
  type: "roll" | "swing";
  opening: number | null;
  // To the top of the frame, off the ground. Null: even with the fence.
  top: number | null;
  groundGap: number | null;
  // Rolling: at the latch post. Swing: at each post.
  endGap: number | null;
  middleGap: number | null;
  // A single swing gate's other side. Missing: the same as at the hinges.
  latchGap?: number | null;
  // hardware: the hinges and latch set the gaps. Missing on ones saved before that.
  gapsBy?: "hardware" | "typed";
  // Which way a single rolls.
  rolls: "left" | "right";
  // Between the two roller posts, center to center. Null: figured.
  rollerSpan: number | null;
  swing: "in" | "out";
  hinge: "left" | "right";
  hingeKind: "offset" | "bulldog";
  postDepth: number | null;
  spot: "middle" | "left" | "right";
  opener?: OpenerPick | null;
  // The fabricator puts the mesh on. True: with mesh from us, so it's on the materials list. Otherwise it's in his price.
  isOurMesh?: boolean;
  notes: string;
};
export const newChainGate = (type: ChainGate["type"], isBig: boolean): ChainGate => ({
  type, opening: null, top: null, groundGap: type === "roll" ? 6 : 3, endGap: type === "roll" ? 1 : 2, middleGap: 1, latchGap: 2, gapsBy: "hardware", rolls: "right", rollerSpan: null,
  swing: "in", hinge: "left", hingeKind: "offset", postDepth: type === "roll" || isBig ? 48 : 42, spot: "middle", opener: null, notes: ""
});
export const withType = (g: ChainGate, type: ChainGate["type"]): ChainGate => {
  const usual = newChainGate(type, g.postDepth === 48);
  return g.type === type ? g : { ...g, type, groundGap: usual.groundGap, endGap: usual.endGap };
};

// Hinges: 2" for both kinds, by ShopChainLink and Fence Supply. Hoover Fence has about 2" for a fork latch, and 2 1/4" to
// 6" for the double one. Nobody lists one for a rolling gate's latch, and there's no latch with an opener.
export const chainHardwareGaps = (g: ChainGate, kind: ChainGateKind): { post: number | null; latch: number | null } => (g.type === "roll" ? { post: null, latch: null } : { post: 2, latch: g.opener ? null : kind === "double" ? 2.25 : 2 });

// Outside, wall and pounds a foot, schedule 40.
export type Pipe = { name: string; out: number; wall: number; lb: number };
export const PIPES = {
  rail: { name: '2 3/8" x .154" round pipe', out: 2.375, wall: 0.154, lb: 3.65 },
  upright: { name: '1 7/8" x .145" round pipe', out: 1.9, wall: 0.145, lb: 2.72 }
} satisfies Record<string, Pipe>;
// Gate posts, as chain link names them, with their real outside.
export type GatePost = "2-1/2" | "3" | "4" | "6-5/8" | "8-5/8";
export const POST_OUT: Record<GatePost, number> = { "2-1/2": 2.375, "3": 2.875, "4": 4, "6-5/8": 6.625, "8-5/8": 8.625 };
// F900, table 2: by how wide one side is and how tall.
export const swingPost = (leaf: number, tall: number): GatePost | null => {
  const at = (list: Array<[number, GatePost]>) => list.find(([feet]) => leaf <= feet * 12 + 0.01)?.[1] ?? null;
  return tall <= 72 ? at([[4, "2-1/2"], [10, "3"], [18, "4"]]) : at([[6, "3"], [12, "4"], [18, "6-5/8"], [24, "8-5/8"]]);
};
// Nine gauge fabric with its ties, a square foot.
const MESH_LB = 0.62;
export const STOCK_IN = 252;
const KERF = 0.125;
const WELD_MAX = 72;
// Past the back rollers, so the end of the frame never rolls off them.
export const REAR_PAST = 6;
// Above the top of the frame, for the top rollers and their covers.
const ROLLER_ABOVE = 10;
const LEAST_SPAN = 48;

export type ChainCut = { piece: string; size: string; each: number; total: number; length: number; ends: string };
// x: from the front of one leaf.
export type ChainGateSizes = {
  sides: 1 | 2;
  opening: number;
  // One leaf's frame, front to back.
  long: number;
  frameHigh: number;
  groundGap: number;
  endGap: number;
  middleGap: number;
  latchGap: number;
  // Left edge to left edge of each upright, and the horizontal one's top edge.
  uprights: number[];
  mid: number | null;
  braces: Array<[number, number, number, number]>;
  // How much of it has mesh, from the front.
  mesh: number;
  // Rolling: both roller posts' centers, from the front of the frame when it's closed.
  rollers: [number, number] | null;
  span: number;
  tail: number;
  // Fence it needs to roll along, past the opening.
  room: number;
  post: GatePost;
  postLength: number;
  guideLength: number;
  cuts: ChainCut[];
  steel: Array<{ size: string; feet: number; sticks: number }>;
  steelEach: number;
  weight: number;
  // Rolling, closed: what the front bottom roller carries and how hard the back pushes up on the top one.
  loads: { front: number; back: number } | null;
  problems: string[];
  warnings: string[];
};

// Sticks to buy. Anything longer than one is spliced, so it takes full ones and a piece.
export function pipeSticks(lengths: number[]) {
  const pieces = lengths.flatMap((l) => [...Array.from({ length: Math.floor(l / STOCK_IN) }, () => STOCK_IN), l % STOCK_IN]).filter((l) => l > 0.01).sort((a, b) => b - a);
  const left: number[] = [];
  for (const p of pieces) {
    const at = left.findIndex((room) => room >= p - 0.01);
    if (at < 0) left.push(STOCK_IN - p - KERF);
    else left[at] -= p + KERF;
  }
  return left.length;
}

// fence: how tall the fence is, in feet. feet: how long its run is.
export function chainGateSizes(g: ChainGate, kind: ChainGateKind, fence: number, feet = 0): ChainGateSizes {
  const sides = kind === "double" ? 2 : 1;
  const problems: string[] = [];
  const warnings: string[] = [];
  const need = (n: number | null, what: string, stand: number, least = 0) => {
    if (n === null || !Number.isFinite(n)) problems.push(`Type in ${what}.`);
    else if (n < least) problems.push(`Check ${what}.`);
    return n === null || !Number.isFinite(n) || n < least ? stand : n;
  };
  const isRoll = g.type === "roll";
  const opening = need(g.opening, "the opening between the posts", sides === 2 ? 288 : isRoll ? 192 : 144, 36);
  const groundGap = need(g.groundGap, "the gap at the ground", isRoll ? 6 : 3);
  const spec = chainHardwareGaps(g, kind);
  const isSet = g.gapsBy === "hardware";
  const endGap = need((isSet ? spec.post : null) ?? g.endGap, isRoll ? "the gap at the latch post" : "the gap at each post", 1);
  const middleGap = sides === 2 ? need((isSet ? spec.latch : null) ?? g.middleGap, "the gap in the middle", 1) : 0;
  const latchGap = sides === 1 && !isRoll ? need((isSet ? spec.latch : null) ?? g.latchGap ?? g.endGap, "the gap at the latch", 1) : 0;
  const postDepth = need(g.postDepth, "how deep the posts go", 48, 1);
  const top = g.top ?? fence * 12;
  let frameHigh = top - groundGap;
  if (frameHigh < 24) {
    problems.push("Check the height and the gap at the ground.");
    frameHigh = 66;
  }
  const { rail, upright } = PIPES;
  const cuts: ChainCut[] = [];
  const cut = (piece: string, p: Pipe, each: number, length: number, ends: string) => each > 0 && cuts.push({ piece, size: p.name, each, total: each * sides, length, ends });
  const uprights: number[] = [];
  const braces: ChainGateSizes["braces"] = [];
  let [long, mesh, span, tail, room] = [0, 0, 0, 0, 0];
  let rollers: ChainGateSizes["rollers"] = null;
  let loads: ChainGateSizes["loads"] = null;
  let mid: number | null = null;
  let post: GatePost = "4";
  const isPowered = Boolean(g.opener);

  // Evenly spaced from one upright's center to another's, none more than the most.
  const between = (a: number, b: number, most: number) => {
    const n = Math.max(1, Math.ceil((b - a) / most - 1e-6));
    return Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 1)) / n);
  };
  const r = upright.out / 2;

  if (isRoll) {
    // What this leaf covers, from its front to the near face of its first roller post.
    const reach = sides === 2 ? (opening - middleGap) / 2 : opening - endGap;
    const cover = sides === 2 ? opening / 2 : opening;
    const first = reach + POST_OUT["4"] / 2;
    const usual = Math.max(LEAST_SPAN, cover / 2);
    span = g.rollerSpan ?? usual;
    if (span < 24) {
      problems.push("Check how far apart the roller posts are.");
      span = usual;
    }
    long = first + span + REAR_PAST;
    tail = long - reach - POST_OUT["4"];
    room = long;
    rollers = [first, first + span];
    if (tail < cover * 0.4 - 0.01) warnings.push(`The tail is ${sixteenths(tail)}. The standard's least is 40% of the opening, ${sixteenths(cover * 0.4)}.`);
    if (cover > 360) warnings.push("The standard these sizes come from stops at a 30' opening for each side. Get this one engineered.");
    if (top > 96) warnings.push("The standard these sizes come from stops at 8' tall. Get this one engineered.");
    if (groundGap < 5) warnings.push("The bottom rollers hang under the frame and need about 5\" or more at the ground.");
    if (isPowered && (sides === 2 ? middleGap : endGap) > 2.25) warnings.push("With an opener, no gap between the gate and a post can be over 2 1/4\".");
    // An upright lands just past the first roller post, where the mesh stops.
    const meshAt = first + POST_OUT["4"] / 2 + 2;
    uprights.push(r, ...between(r, meshAt, WELD_MAX), ...between(meshAt, long - r, WELD_MAX));
    mesh = isPowered ? long : meshAt + r;
    const inHigh = frameHigh - rail.out * 2;
    cut("Top and bottom rails", rail, 2, long, `Square${long > STOCK_IN ? ". Spliced, see note" : ". Cap the open ends"}`);
    cut("End uprights", upright, 2, inHigh, "Coped to the rails");
    cut("Inside uprights", upright, uprights.length - 2, inHigh, "Coped to the rails");
    const lengths = new Map<string, { n: number; length: number }>();
    for (let i = 1; i < uprights.length; i++) {
      const [a, b] = [uprights[i - 1] + r, uprights[i] - r];
      // In front of the post they rise to the front. Behind it they fall to the back.
      const isTail = uprights[i - 1] >= meshAt - 0.01;
      braces.push(isTail ? [a, rail.out + inHigh, b, rail.out] : [a, rail.out, b, rail.out + inHigh]);
      const length = Math.hypot(b - a, inHigh);
      const key = length.toFixed(2);
      lengths.set(key, { n: (lengths.get(key)?.n ?? 0) + 1, length });
    }
    for (const { n, length } of lengths.values()) cut("Diagonal braces", upright, n, length, "Coped to the corner");
  } else {
    const gaps = endGap * sides + middleGap + latchGap;
    long = (opening - gaps) / sides;
    if (long < 24) {
      problems.push(`That makes ${sides === 2 ? "each side" : "the gate"} too narrow. Check the width and gaps.`);
      long = 69;
    }
    mesh = long;
    const size = swingPost(long, top);
    if (!size) warnings.push(`${sixteenths(long)} is wider than the standard goes for a swing gate this tall. Roll it instead, or get it engineered.`);
    post = size ?? "8-5/8";
    if (endGap < 2) warnings.push("These hinges need 2\" between the post and the gate.");
    if (spec.latch && (sides === 2 ? middleGap < 2.25 || middleGap > 6 : Math.abs(latchGap - 2) > 0.5)) warnings.push(sides === 2 ? "The double latch works with a 2 1/4\" to 6\" gap in the middle." : "The fork latch needs about 2\".");
    if (isPowered && g.hingeKind === "offset") warnings.push("With an opener, use the bulldog hinges. They're the ones listed for it.");
    uprights.push(r, ...between(r, long - r, 96));
    if (top >= 96 || (isPowered && frameHigh >= 36)) mid = frameHigh / 2 - r;
    cut("Uprights, both ends", upright, 2, frameHigh, "Square, capped");
    cut("Top and bottom", upright, 2, long - upright.out * 2, "Coped to the uprights");
    const inHigh = frameHigh - upright.out * 2;
    const bays = uprights.length - 1;
    const bay = uprights[1] - uprights[0] - upright.out;
    cut("Inside uprights", upright, bays - 1, inHigh, "Coped");
    if (mid !== null) cut(isPowered ? "Middle rail, for the opener too" : "Middle rails", upright, bays, bay, "Coped to the uprights");
    // From the bottom on the hinge side up to the latch side. hinge side is the front here.
    const low = mid !== null ? mid + upright.out : upright.out;
    for (let i = 1; i < uprights.length; i++) braces.push([uprights[i - 1] + r, frameHigh - upright.out, uprights[i] - r, low]);
    cut("Diagonal braces", upright, bays, Math.hypot(bay, frameHigh - upright.out - low), "Coped to the corner");
  }

  const totals = new Map<string, { feet: number; lengths: number[] }>();
  let steelEach = 0;
  for (const c of cuts) {
    const p = Object.values(PIPES).find((x) => x.name === c.size)!;
    steelEach += (c.each * c.length * p.lb) / 12;
    const was = totals.get(c.size) ?? { feet: 0, lengths: [] };
    totals.set(c.size, { feet: was.feet + (c.length * c.total) / 12, lengths: [...was.lengths, ...Array.from({ length: c.total }, () => c.length)] });
  }
  const steel = [...totals].map(([size, v]) => ({ size, feet: v.feet, sticks: pipeSticks(v.lengths) }));
  const meshLb = ((mesh * frameHigh) / 144) * MESH_LB;
  const weight = steelEach + meshLb;
  if (rollers) {
    // Around the first roller post: what hangs in front of it against what's behind.
    const center = (steelEach * (long / 2) + meshLb * (mesh / 2)) / weight;
    const back = (weight * (rollers[0] - center)) / span;
    loads = { front: weight + Math.max(0, back), back };
  }
  const postOut = POST_OUT[post];
  const wide = opening + postOut * 2;
  if (feet > 0 && wide > feet * 12 + 0.01) warnings.push(`The opening and posts are ${sixteenths(wide)}, which is wider than this ${feet}' run.`);
  const beside = besideChainGate(g, opening, postOut, feet);
  if (isRoll && beside) for (const side of sides === 2 ? (["left", "right"] as const) : [g.rolls]) {
    const has = beside[side] * 12 + postOut;
    if (has < room - postOut - 0.5) warnings.push(`It rolls ${side}, and needs ${sixteenths(room)} of straight, level room there. This run only has ${sixteenths(has)} on that side, so check what's past it.`);
  }
  const postLength = postDepth + (isRoll ? top + ROLLER_ABOVE : Math.max(top, fence * 12) + 2);
  return { sides, opening, long, frameHigh, groundGap, endGap, middleGap, latchGap, uprights, mid, braces, mesh, rollers, span, tail, room, post, postLength, guideLength: postDepth - 6 + top, cuts, steel, steelEach, weight, loads, problems, warnings };
}

// Feet of fence on each side of the opening and its posts.
export function besideChainGate(g: ChainGate, opening: number, postOut: number, feet: number) {
  if (!(feet > 0)) return null;
  const over = Math.max(0, feet - (opening + postOut * 2) / 12);
  return g.spot === "middle" ? { left: over / 2, right: over / 2 } : g.spot === "left" ? { left: 0, right: over } : { left: over, right: 0 };
}

export const chainLoad = (g: ChainGate, z: ChainGateSizes): Load => ({ move: g.type === "roll" ? "slide" : "swing", long: z.long, pounds: z.weight, sides: z.sides, isSolid: false, isOut: g.swing === "out" });
export const chainGateTitle = (g: ChainGate, kind: ChainGateKind) => (g.type === "roll" ? (kind === "double" ? "Rolling gate pair" : "Rolling gate") : kind === "double" ? "Custom double swing gate" : "Custom swing gate");

// The hardware, by the names on the Price Sheet. price 0: nobody publishes one.
export const GATE_PARTS = {
  roller: { name: `Cantilever gate roller with cover, nylon, 4" post, 2 3/8" frame`, price: 86.15 },
  rollLatch: { name: `Cantilever gate latch, 4" post, 1 7/8" frame`, price: 27.15 },
  pairLatch: { name: `Cantilever gate latch for a pair, 1 7/8" frames`, price: 12.49 },
  bulldog3: { name: `Chain link bulldog gate hinge, 2 7/8" post, 1 7/8" frame`, price: 11.78, isEstimate: true },
  bulldog4: { name: `Chain link bulldog gate hinge, 4" post, 1 7/8" frame`, price: 11.78 },
  offset3: { name: `Chain link 180° gate hinge, 2 7/8" post, 1 7/8" frame`, price: 16.51, isEstimate: true },
  offset4: { name: `Chain link 180° gate hinge, 4" post, 1 7/8" frame`, price: 16.51 },
  bulldog2: { name: `Chain link bulldog gate hinge, 2 3/8" post, 1 7/8" frame`, price: 11.78, isEstimate: true },
  offset2: { name: `Chain link 180° gate hinge, 2 3/8" post, 1 7/8" frame`, price: 16.51, isEstimate: true },
  hingeBig: { name: `Chain link gate hinge for a 6 5/8" or 8 5/8" post`, price: 0 },
  fork: { name: `Chain link fork latch, 1 7/8" frame`, price: 9.8 },
  double: { name: `Chain link double gate latch, locks, 1 7/8" frames`, price: 28.45 },
  rod: { name: "Chain link gate drop rod", price: 46 },
  stop: { name: "Chain link gate stop for a drop rod", price: 8.5 },
  hold: { name: "Chain link gate holdback, duckbill", price: 10.2 }
} satisfies Record<string, { name: string; price: number; isEstimate?: boolean }>;

// What goes on one gate besides its frame and posts.
export function chainHardware(g: ChainGate, z: ChainGateSizes): Array<{ name: string; qty: number }> {
  const isPair = z.sides === 2;
  if (g.type === "roll") return [{ name: GATE_PARTS.roller.name, qty: 4 * z.sides }, { name: isPair ? GATE_PARTS.pairLatch.name : GATE_PARTS.rollLatch.name, qty: 1 }];
  const hinge = z.post === "6-5/8" || z.post === "8-5/8" ? GATE_PARTS.hingeBig : GATE_PARTS[`${g.hingeKind}${z.post === "2-1/2" ? 2 : z.post}` as "bulldog3"];
  return [
    // A third on the tall ones.
    { name: hinge.name, qty: (z.frameHigh > 84 ? 3 : 2) * z.sides },
    // An opener holds it shut, and can't fight a latch.
    { name: isPair ? GATE_PARTS.double.name : GATE_PARTS.fork.name, qty: g.opener ? 0 : 1 },
    { name: GATE_PARTS.rod.name, qty: isPair && !g.opener ? 1 : 0 }, { name: GATE_PARTS.stop.name, qty: isPair && !g.opener ? 1 : 0 },
    { name: GATE_PARTS.hold.name, qty: z.long > 60 && !g.opener ? z.sides : 0 }
  ].filter((x) => x.qty > 0);
}
export const chainOpenerLines = (g: ChainGate, z: ChainGateSizes) => (g.opener ? openerLines(g.opener, chainLoad(g, z)) : []);

// Its posts: how many, which, how long, and the hole.
export function chainGatePosts(g: ChainGate, z: ChainGateSizes): Array<{ what: string; post: GatePost; length: number; qty: number; hole: [number, number] }> {
  const deep = g.postDepth ?? 48;
  if (g.type === "swing") return [{ what: "Gate posts", post: z.post, length: z.postLength, qty: 2, hole: [Math.max(12, Math.ceil(POST_OUT[z.post] * 4)), deep] }];
  return [
    { what: "Roller posts", post: "4", length: z.postLength, qty: 2 * z.sides, hole: [18, deep] },
    ...(z.sides === 1 ? [{ what: "Latch post", post: "4" as const, length: z.postLength, qty: 1, hole: [18, deep] as [number, number] }] : []),
    { what: "Guide posts", post: "3", length: z.guideLength, qty: 2 * z.sides, hole: [12, Math.max(1, deep - 6)] }
  ];
}
