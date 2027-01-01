import { besideChainGate, chainGatePosts, chainGateSizes, chainHardware, GATE_PARTS, POST_OUT, type ChainGate, type GatePost } from "@/lib/chainGate";
import data from "./chainLinkPrices.json";

// Chain link: what each style is, what it takes to build, and starting prices. From the package Nate
// sent on 2026-12-31. The sizes are its starting points, not engineered, and the prices are what stores
// publish, not his cost. Rebuild the price data with scripts/build-chain-link-prices.mjs.
const catalog = data as { date: string; fabric: Record<string, number>; posts: Record<string, number> };
export const CHAIN_PRICES_DATE = new Date(catalog.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export type ChainColor = "Galvanized" | "Black" | "Green" | "Brown";
export type ChainPost = "1-5/8" | "2" | "2-1/2" | "3" | "4";
export type ChainBottom = "wire" | "rail" | "none";
// What's picked on the estimate. No prices: the crew's app gets this too.
export type ChainPick = {
  height: number;
  color: ChainColor;
  gauge: number;
  bottom: ChainBottom;
  hasMiddleRail: boolean;
  // "" for none.
  slats: string;
  linePost: ChainPost;
  terminalPost: ChainPost;
  gatePost: ChainPost;
  // Extra terminals partway down a long stretch.
  pullPosts: number;
  // In feet, by segment.
  gateWidths: Record<string, number>;
  // Ones made to order, by their run. See lib/chainGate.ts.
  custom?: Record<string, ChainGate | null>;
};

type Style = {
  name: string;
  group: "residential" | "commercial";
  about: string;
  heights: number[];
  colors: ChainColor[];
  weave: number;
  usual: Partial<ChainPick>;
  hasBarbs?: boolean;
  hasScreen?: boolean;
  // Shown where it's picked.
  check?: string;
};
const COLORS: ChainColor[] = ["Galvanized", "Black", "Green", "Brown"];
const COATED: ChainColor[] = ["Black", "Green", "Brown"];
const HOME = [3, 3.5, 4, 5, 6];
export const CHAIN_STYLES: Style[] = [
  { name: "Galvanized chain link", group: "residential", about: "Lighter 11.5 gauge", heights: [4, 5, 6], colors: ["Galvanized"], weave: 2.375, usual: { gauge: 11.5 } },
  { name: "Heavy galvanized chain link", group: "residential", about: "Heavier 9 gauge", heights: HOME, colors: ["Galvanized"], weave: 2, usual: {} },
  { name: "Black chain link", group: "residential", about: "Black coated", heights: HOME, colors: ["Black"], weave: 2, usual: { color: "Black" } },
  { name: "Green chain link", group: "residential", about: "Green coated", heights: HOME, colors: ["Green"], weave: 2, usual: { color: "Green" } },
  { name: "Brown chain link", group: "residential", about: "Brown coated", heights: HOME, colors: ["Brown"], weave: 2, usual: { color: "Brown" } },
  { name: "Chain link with privacy slats", group: "residential", about: "Slats woven in", heights: [4, 5, 6], colors: COLORS, weave: 2, usual: { color: "Black", height: 6, slats: "Black" }, check: "Slats catch a lot of wind. Check the post size, spacing and depth." },
  { name: "Pool chain link", group: "residential", about: 'Small 1 1/4" weave', heights: [4, 5, 6], colors: COATED, weave: 1.25, usual: { color: "Black" }, check: "Check the local pool rules for height, gaps and a self-closing, self-latching gate." },
  { name: "Light commercial chain link", group: "commercial", about: "9 gauge, bigger posts", heights: [4, 5, 6, 7, 8], colors: ["Galvanized"], weave: 2, usual: { height: 6 } },
  { name: "Heavy commercial chain link", group: "commercial", about: "6 gauge, bigger posts", heights: [6, 7, 8, 10, 12], colors: COLORS, weave: 2, usual: { height: 8, gauge: 6 } },
  { name: "Commercial color chain link", group: "commercial", about: "Coated, bigger posts", heights: [4, 5, 6, 7, 8, 10, 12], colors: COATED, weave: 2, usual: { color: "Black", height: 6 } },
  { name: "Barbed wire chain link", group: "commercial", about: "Three strands on top", heights: [6, 7, 8, 10, 12], colors: COLORS, weave: 2, usual: { height: 6 }, hasBarbs: true, check: "Make sure barbed wire is allowed there." },
  { name: "High security chain link", group: "commercial", about: 'Tiny 1/2" weave', heights: [6, 8, 10, 12], colors: COLORS, weave: 0.5, usual: { height: 8 }, check: "It needs its own fittings. Get the supplier's list." },
  { name: "Commercial chain link with slats", group: "commercial", about: "Slats, bigger posts", heights: [6, 8, 10, 12], colors: COLORS, weave: 2, usual: { color: "Black", height: 6, slats: "Black" }, check: "Slats catch a lot of wind. Check the post size, spacing and depth." },
  { name: "Sports court chain link", group: "commercial", about: "Tall, for courts", heights: [8, 10, 12], colors: COLORS, weave: 2, usual: { color: "Black", height: 10 } },
  { name: "Chain link with windscreen", group: "commercial", about: "Screen fastened on", heights: [6, 8, 10, 12], colors: COLORS, weave: 2, usual: { color: "Black", height: 6 }, hasScreen: true, check: "A screen catches a lot of wind. Check the post size, spacing and depth." }
];
export const chainStyle = (name: unknown) => CHAIN_STYLES.find((s) => s.name === name);
export const chainThumb = (name: string) => `/style-thumbs/chainlink/${name.toLowerCase().replace(/\s+/g, "-")}.jpg`;

export const CHAIN_POSTS: ChainPost[] = ["1-5/8", "2", "2-1/2", "3", "4"];
// What's sold as 2 1/2" measures 2 3/8", and so on.
export const MEASURES: Record<ChainPost, number> = { "1-5/8": 1.625, "2": 1.9, "2-1/2": 2.375, "3": 2.875, "4": 4 };
export const SLAT_COLORS = ["Black", "Green", "White", "Brown"];
export const WALK_WIDTHS = [3, 4, 5, 6];
export const DOUBLE_WIDTHS = [8, 10, 12, 14, 16];
const SPACING_FT = 10;
const ROLL_FT = 50;
const WIRE_FT = 360;
const WASTE = 1.05;

// Heavier fabric costs more, and not every kind comes in every color.
export function chainGauges(s: Style, color: ChainColor) {
  if (s.usual.gauge === 11.5) return [11.5];
  if (s.weave !== 2) return [9];
  return color === "Galvanized" ? [9, 6] : [9, 8, 6];
}
// Always something the style comes in, whatever was picked before.
export function chainPick(name: unknown, saved?: Partial<ChainPick> | null): ChainPick {
  const s = chainStyle(name) ?? CHAIN_STYLES[0];
  const isBig = s.group === "commercial";
  const p: ChainPick = {
    height: 4, color: "Galvanized", gauge: 9, bottom: "wire", hasMiddleRail: false, slats: "", pullPosts: 0, gateWidths: {},
    linePost: isBig ? "2-1/2" : "1-5/8", terminalPost: isBig ? "3" : "2-1/2", gatePost: isBig ? "4" : "2-1/2",
    ...s.usual, ...(saved ?? {})
  };
  const color = s.colors.includes(p.color) ? p.color : s.colors[0];
  const gauges = chainGauges(s, color);
  return { ...p, color, height: s.heights.includes(p.height) ? p.height : s.usual.height ?? s.heights[0], gauge: gauges.includes(p.gauge) ? p.gauge : s.usual.gauge && gauges.includes(s.usual.gauge) ? s.usual.gauge : gauges[0] };
}
export const gateFt = (p: ChainPick, id: string, kind: "walk" | "double") => {
  const list = kind === "walk" ? WALK_WIDTHS : DOUBLE_WIDTHS;
  return list.includes(p.gateWidths[id]) ? p.gateWidths[id] : kind === "walk" ? 4 : 10;
};

// Holes in inches: across, then deep.
type Hole = [number, number];
export function chainHoles(s: Style): { line: Hole; terminal: Hole; gate: Hole } {
  return s.group === "commercial" ? { line: [12, 36], terminal: [15, 42], gate: [18, 48] } : { line: [8, 30], terminal: [10, 36], gate: [12, 36] };
}
export const postFt = (height: number, [, deep]: Hole) => Math.ceil(height + deep / 12);
export const bandsPerEnd = (height: number) => Math.max(2, Math.ceil(height) - 1);
export const railSize = (s: Style) => (s.group === "commercial" ? "1-5/8" : "1-3/8");

// Names have no parentheses or dashes: the takeoff ignores them when it decides what's the same item.
const size = (s: string) => `${s.replace("-", " ")}"`;
const ft = (n: number) => `${n === 3.5 ? "3 1/2" : n}'`;
const low = (c: string) => c.toLowerCase();
const weaveText = (w: number) => ({ 2.375: '2 3/8"', 2: '2"', 1.25: '1 1/4"', 0.5: '1/2"' })[w] ?? `${w}"`;

const names = {
  fabric: (h: number, c: ChainColor, gauge: number, weave: number) => `Chain link fabric ${ft(h)} x ${ROLL_FT}' roll, ${gauge} gauge ${weaveText(weave)} weave, ${low(c)}`,
  post: (what: string, s: ChainPost, l: number, c: ChainColor) => `Chain link ${what ? `${what} ` : ""}post ${size(s)} x ${l}' ${low(c)}`,
  rail: (s: string, c: ChainColor) => `Chain link rail ${size(s)} x 21' ${low(c)}`,
  bar: (h: number, c: ChainColor) => `Chain link tension bar for ${ft(h)} ${low(c)}`,
  band: (s: ChainPost, c: ChainColor) => `Chain link tension band ${size(s)} ${low(c)}`,
  brace: (s: ChainPost, c: ChainColor) => `Chain link brace band ${size(s)} ${low(c)}`,
  bolt: `Chain link carriage bolt and nut 5/16" x 1 1/4"`,
  railEnd: (s: string, c: ChainColor) => `Chain link rail end ${size(s)} ${low(c)}`,
  loop: (s: ChainPost, r: string, c: ChainColor) => `Chain link loop cap ${size(s)} post, ${size(r)} rail ${low(c)}`,
  dome: (s: ChainPost, c: ChainColor) => `Chain link dome cap ${size(s)} ${low(c)}`,
  clamp: (s: ChainPost, r: string, c: ChainColor) => `Chain link rail clamp ${size(s)} post, ${size(r)} rail ${low(c)}`,
  ties: (c: ChainColor) => `Chain link ties, bag of 100 ${low(c)}`,
  wire: (c: ChainColor) => `Chain link tension wire ${WIRE_FT}' coil ${low(c)}`,
  rings: `Chain link hog rings, 1 lb bag`,
  slats: (h: number, c: string) => `Chain link privacy slats ${ft(h)} high, covers 10' ${low(c)}`,
  screen: (h: number) => `Chain link windscreen ${ft(h)} high, by the foot`,
  arm: (s: ChainPost) => `Chain link barbed wire arm ${size(s)}`,
  barbs: `Chain link barbed wire 1320' roll`,
  gate: (kind: "walk" | "double", w: number, h: number, c: ChainColor, isBig: boolean) => `Chain link ${isBig ? "commercial " : ""}${kind} gate ${w}' x ${ft(h)} ${low(c)}`,
  postHinge: (s: ChainPost) => `Chain link gate post hinge ${size(s)}`,
  frameHinge: `Chain link gate frame hinge 1 3/8"`,
  latch: `Chain link gate fork latch 1 3/8"`,
  rod: `Chain link gate drop rod`,
  stop: `Chain link double gate center stop`
};

// Ones with a published price, wide x high. Fence Deck Supply also lists a black 4 x 6 at $181,
// less than any shorter one, so that's left out.
const GATES: Record<"plain" | "black", Record<string, number>> = { plain: { "4x4": 151.67, "5x4": 173.6, "3x5": 151, "3x6": 173.5 }, black: { "4x4": 204, "10x4": 374, "10x5": 536 } };
export type ChainPrice = { price: number; isEstimate: boolean };
// isEstimate: nobody publishes that exact one, so it's the closest that is.
const PRICES: Map<string, ChainPrice> = (() => {
  const out = new Map<string, ChainPrice>();
  const put = (name: string, price: number | undefined, isEstimate = false) => price && out.set(name, { price: Math.round(price * 100) / 100, isEstimate });
  const finish = (c: ChainColor) => (c === "Brown" ? "black" : low(c));
  // Theirs cost the same in black and green, so brown goes by that.
  for (const h of [3, 3.5, 4, 5, 6, 7, 8, 10, 12])
    for (const c of COLORS) {
      for (const g of [9, 8, 6]) put(names.fabric(h, c, g, 2), catalog.fabric[[finish(c), 2, g, h].join("|")] * ROLL_FT, c === "Brown");
      put(names.fabric(h, c, 9, 1.25), catalog.fabric[[finish(c), 1.25, 9, h].join("|")] * ROLL_FT, c === "Brown");
    }
  // Fencer Wire's, by the roll.
  for (const [h, price] of [[4, 160.19], [5, 190.79], [6, 223.19]]) put(names.fabric(h, "Galvanized", 11.5, 2.375), price);

  const bands: Record<string, [number, number]> = { "1-5/8": [4.25, 0], "2": [4.06, 4.06], "2-1/2": [4.06, 3.01], "3": [3.6, 4.86], "4": [0, 0] };
  const braces: Record<string, [number, number]> = { "1-5/8": [0, 0], "2": [4.79, 4.75], "2-1/2": [4.79, 0], "3": [0, 5.29], "4": [0, 0] };
  const domes: Record<string, number> = { "1-5/8": 0, "2": 2.75, "2-1/2": 3.14, "3": 5.75, "4": 12.95 };
  for (const c of COLORS) {
    const at = c === "Galvanized" ? 0 : 1;
    const isOther = c === "Green" || c === "Brown";
    for (const s of CHAIN_POSTS) {
      for (let l = 5; l <= 16; l++) put(names.post("", s, l, c), catalog.posts[[at ? "black" : "galvanized", s, l].join("|")], isOther);
      const either = (pair: [number, number], rest: number) => [pair[at] || pair[1 - at] || rest, !pair[at] || isOther] as const;
      put(names.band(s, c), ...either(bands[s], 4.86));
      put(names.brace(s, c), ...either(braces[s], s === "4" ? 5.29 : 4.79));
      put(names.dome(s, c), domes[s] || 2.75, !domes[s]);
      put(names.postHinge(s), { "1-5/8": 7.11, "2": 7.11, "2-1/2": 8.16, "3": 10.01, "4": 0 }[s], s === "1-5/8");
      for (const r of ["1-3/8", "1-5/8"]) {
        const exact = s === "1-5/8" && r === "1-3/8" ? (at ? 3.35 : 2.66) : s === "2" && r === "1-3/8" && !at ? 5.38 : s === "2-1/2" && r === "1-5/8" ? 6.43 : 0;
        put(names.loop(s, r, c), exact || (s === "2" ? 5.38 : s === "1-5/8" ? 3.35 : 6.43), !exact || isOther);
        put(names.clamp(s, r, c), 4.48, !(s === "1-5/8" && r === "1-3/8" && c === "Black"));
      }
    }
    put(names.rail("1-3/8", c), at ? 59.32 : 42.98, isOther);
    put(names.rail("1-5/8", c), at ? 60.74 : 40.4, isOther);
    put(names.railEnd("1-3/8", c), 4.49);
    put(names.railEnd("1-5/8", c), 7.33);
    for (const h of [3, 3.5, 4, 5, 6, 7, 8, 10, 12]) {
      const exact = at ? (h === 4 && c === "Black" ? 8.65 : 0) : { 4: 9, 5: 11, 6: 14 }[h] ?? 0;
      put(names.bar(h, c), exact || (h < 5 ? 9 : h < 6 ? 11 : 14), !exact);
    }
    put(names.ties(c), at ? 17.56 : 13.45, isOther);
    // Fenceweb's.
    put(names.wire(c), 24.95, at === 1);

    // Square welded gates 4' high: RSF by the width, ShopChainLink for doubles, Lowe's for black. Each foot
    // wider or taller adds about $22 a side, which lands within $2 of the taller ones Fence Deck Supply lists.
    // Black goes up by how much more their black ones are.
    for (const h of HOME) {
      const color = at ? 1.35 : 1;
      for (const w of WALK_WIDTHS) {
        const known = (at ? (c === "Black" ? GATES.black : {}) : GATES.plain)[`${w}x${h}`];
        put(names.gate("walk", w, h, c, false), known || (151.67 + 22 * (w - 4) + 22.5 * (h - 4)) * color, !known);
      }
      for (const w of DOUBLE_WIDTHS) {
        const known = at ? (c === "Black" ? GATES.black : {})[`${w}x${h}`] : h === 4 ? { 8: 277.95, 10: 295.12, 12: 314.24, 14: 331.41 }[w] : 0;
        const four = { 8: 277.95, 10: 295.12, 12: 314.24, 14: 331.41, 16: 349 }[w]!;
        put(names.gate("double", w, h, c, false), known || (four + 45 * (h - 4)) * (at ? (h < 5 ? 1.27 : 1.58) : 1), !known);
      }
    }
  }
  put(names.bolt, 0.45);
  put(names.rings, 3.24);
  put(names.barbs, 151);
  put(names.frameHinge, 2.58);
  put(names.latch, 11.4);
  put(names.rod, 46);
  for (const part of Object.values(GATE_PARTS) as Array<{ name: string; price: number; isEstimate?: boolean }>) put(part.name, part.price, part.isEstimate);
  for (const h of [4, 5, 6, 8, 10, 12]) for (const c of SLAT_COLORS) put(names.slats(h, c), 11 * h, h !== 6 || c === "Brown");
  return out;
})();
export const chainPrice = (key: string): ChainPrice => PRICES.get(key) ?? { price: 0, isEstimate: false };

// For the Price Sheet. Ones nobody publishes a price for are there too, to type one in.
export function chainPriceList() {
  const blank = [names.stop, GATE_PARTS.hingeBig.name, ...CHAIN_POSTS.map(names.arm), ...[6, 8, 10, 12].map(names.screen)];
  return [...[...PRICES].map(([name, { price }]) => ({ name, price })), ...blank.map((name) => ({ name, price: 0 }))];
}

export type ChainLine = { name: string; priceKey?: string; qty: number; unit: "ea" | "bag" };
// length: the whole stretch, with its gate in it.
export type ChainSegment = { id: string; length: number; gate: "walk" | "double" | null };
export type ChainTakeoff = { lines: ChainLine[]; concrete80: number; posts: { line: number; terminal: number; gate: number }; fenceFt: number; rolls: number };

const up = (n: number) => Math.ceil(n - 1e-8);
// runs: stretches that connect end to end. Each bend, end and gate opening is a terminal post, and the
// line posts are spaced out between them. Rolls and bags are for the whole fence, not each stretch.
export function chainTakeoff(name: string, saved: Partial<ChainPick> | null | undefined, runs: ChainSegment[][], extraPosts = 0): ChainTakeoff {
  const s = chainStyle(name) ?? CHAIN_STYLES[0];
  const p = chainPick(name, saved);
  const isBig = s.group === "commercial";
  const holes = chainHoles(s);
  const rail = railSize(s);
  const rails = 1 + (p.hasMiddleRail ? 1 : 0) + (p.bottom === "rail" ? 1 : 0);

  const stretches: number[] = [];
  // Which kind of post is at each end of each stretch.
  const ends: Array<"terminal" | "gate" | "own"> = [];
  // Made to order: their own posts, and the mesh and hardware that go on them.
  const customs: Array<{ g: ChainGate; z: ReturnType<typeof chainGateSizes> }> = [];
  const ownEnds: GatePost[] = [];
  const gates: Array<{ kind: "walk" | "double"; width: number }> = [];
  let terminal = 0;
  let gate = 0;
  for (const run of runs) {
    const bends = Array.from({ length: run.length + 1 }, () => "terminal" as "terminal" | "gate" | "own");
    const made = run.map((g) => (g.gate && p.custom?.[g.id] ? { g: p.custom[g.id]!, z: chainGateSizes(p.custom[g.id]!, g.gate, p.height, g.length) } : null));
    const opening = run.map((g, i) => (made[i] ? (made[i]!.z.opening + POST_OUT[made[i]!.z.post] * 2) / 12 : g.gate ? gateFt(p, g.id, g.gate) : 0));
    // A gate that fills its whole stretch hangs on the posts at the ends of it.
    run.forEach((g, i) => g.gate && g.length <= opening[i] + 0.5 && (bends[i] = bends[i + 1] = made[i] ? "own" : "gate"));
    run.forEach((g, i) => {
      const own = made[i];
      if (own) {
        customs.push(own);
        const at = besideChainGate(own.g, own.z.opening, POST_OUT[own.z.post], g.length)!;
        // No fence on a side: the next run starts from this gate's post.
        for (const [side, far] of [[at.left, i], [at.right, i + 1]]) {
          if (side < 0.25) bends[far] = "own";
          else {
            stretches.push(side);
            ends.push(bends[far], "own");
            ownEnds.push(own.z.post);
          }
        }
        return;
      }
      if (g.gate) gates.push({ kind: g.gate, width: opening[i] });
      if (!g.gate) {
        stretches.push(g.length);
        ends.push(bends[i], bends[i + 1]);
      } else if (g.length > opening[i] + 0.5) {
        // Fence on both sides of it.
        gate += 2;
        const side = (g.length - opening[i]) / 2;
        stretches.push(side, side);
        ends.push(bends[i], "gate", "gate", bends[i + 1]);
      }
    });
    terminal += bends.filter((b) => b === "terminal").length;
    gate += bends.filter((b) => b === "gate").length;
  }
  // A pull post splits the longest stretch left.
  for (let i = 0; i < p.pullPosts && stretches.length; i++) {
    const at = stretches.indexOf(Math.max(...stretches));
    stretches[at] /= 2;
    stretches.push(stretches[at]);
    ends.push("terminal", "terminal");
    terminal++;
  }

  const sum = (f: (l: number) => number) => stretches.reduce((n, l) => n + f(l), 0);
  const fenceFt = sum((l) => l);
  const line = sum((l) => Math.max(0, up(l / SPACING_FT) - 1)) + Math.max(0, Math.floor(extraPosts));
  const nEnds = stretches.length * 2;
  const atGate = ends.filter((e) => e === "gate").length;
  // Counted again from the other run's side when a gate has none of its own there.
  const atOwn = ends.filter((e) => e === "own").length;
  for (let i = ownEnds.length; i < atOwn; i++) ownEnds.push(customs[0]?.z.post ?? "4");
  const atEnd = nEnds - atGate - atOwn;
  // Only when the fabricator is given ours to put on.
  const meshed = customs.filter((c) => c.g.isOurMesh);
  const meshFt = meshed.reduce((n, c) => n + (c.z.mesh * c.z.sides) / 12, 0);
  const bands = bandsPerEnd(p.height);
  const braces = rails + (p.bottom === "wire" ? 1 : 0);
  const rolls = up((fenceFt * WASTE + meshFt) / ROLL_FT);
  const wireFt = sum((l) => l + 4);
  const joined = (f: (size: ChainPost) => string, a: number, b: number): ChainLine[] => (p.terminalPost === p.gatePost ? [{ name: f(p.terminalPost), qty: a + b, unit: "ea" }] : [{ name: f(p.terminalPost), qty: a, unit: "ea" }, { name: f(p.gatePost), qty: b, unit: "ea" }]);
  const post = (what: string, which: ChainPost, hole: Hole, qty: number): ChainLine => ({ name: names.post(what, which, postFt(p.height, hole), p.color), priceKey: names.post("", which, postFt(p.height, hole), p.color), qty, unit: "ea" });
  const count = (k: string) => gates.filter((g) => g.kind === k).length;
  const [walks, doubles] = [count("walk"), count("double")];

  const lines: ChainLine[] = [
    { name: names.fabric(p.height, p.color, p.gauge, s.weave), qty: rolls, unit: "ea" },
    post("line", p.linePost, holes.line, line),
    post("terminal", p.terminalPost, holes.terminal, terminal),
    post("gate", p.gatePost, holes.gate, gate),
    { name: names.rail(rail, p.color), qty: sum((l) => up(l / 20.5)) * rails, unit: "ea" },
    { name: names.bar(p.height, p.color), qty: nEnds + meshed.reduce((n, c) => n + c.z.sides * 2, 0), unit: "ea" },
    ...joined((x) => names.band(x, p.color), atEnd * bands, atGate * bands),
    ...ownEnds.map((x): ChainLine => ({ name: names.band(x as ChainPost, p.color), qty: bands, unit: "ea" })),
    ...joined((x) => names.brace(x, p.color), atEnd * braces, atGate * braces),
    ...ownEnds.map((x): ChainLine => ({ name: names.brace(x as ChainPost, p.color), qty: braces, unit: "ea" })),
    { name: names.bolt, qty: nEnds * (bands + braces), unit: "ea" },
    { name: names.railEnd(rail, p.color), qty: nEnds * rails, unit: "ea" },
    ...(s.hasBarbs
      ? [{ name: names.arm(p.linePost), qty: line, unit: "ea" as const }, ...joined(names.arm, terminal, gate), { name: names.barbs, qty: up((wireFt * 3) / 1320), unit: "ea" as const }]
      : [{ name: names.loop(p.linePost, rail, p.color), qty: line, unit: "ea" as const }, ...joined((x) => names.dome(x, p.color), terminal, gate)]),
    { name: names.clamp(p.linePost, rail, p.color), qty: line * (rails - 1), unit: "ea" },
    { name: names.ties(p.color), qty: up((line * up(p.height) + sum((l) => up(l / 2)) * rails + up(meshFt * 2)) / 100), unit: "bag" },
    ...(p.bottom === "wire" ? [{ name: names.wire(p.color), qty: up(wireFt / WIRE_FT), unit: "ea" as const }, { name: names.rings, qty: up(sum((l) => up(l / 2)) / 75), unit: "bag" as const }] : []),
    ...(p.slats ? [{ name: names.slats(p.height, p.slats), qty: up(fenceFt / 10), unit: "ea" as const }] : []),
    ...(s.hasScreen ? [{ name: names.screen(p.height), qty: up(fenceFt), unit: "ea" as const }] : []),
    ...gates.map((g): ChainLine => ({ name: names.gate(g.kind, g.width, p.height, p.color, isBig), qty: 1, unit: "ea" })),
    { name: names.postHinge(p.gatePost), qty: isBig ? 0 : walks * 2 + doubles * 4, unit: "ea" },
    { name: names.frameHinge, qty: isBig ? 0 : walks * 2 + doubles * 4, unit: "ea" },
    { name: names.latch, qty: isBig ? 0 : walks + doubles, unit: "ea" },
    { name: names.rod, qty: isBig ? 0 : doubles, unit: "ea" },
    { name: names.stop, qty: isBig ? 0 : doubles, unit: "ea" }
  ];
  for (const { g, z } of customs) {
    for (const x of chainGatePosts(g, z)) {
      lines.push({ name: names.post("gate", x.post as ChainPost, Math.ceil(x.length / 12), p.color), priceKey: names.post("", x.post as ChainPost, Math.ceil(x.length / 12), p.color), qty: x.qty, unit: "ea" }, { name: names.dome(x.post as ChainPost, p.color), qty: x.qty, unit: "ea" });
    }
    lines.push(...chainHardware(g, z).map((h): ChainLine => ({ ...h, unit: "ea" })));
  }
  // The same thing twice is one line.
  const merged = new Map<string, ChainLine>();
  for (const l of lines) if (l.qty > 0) merged.set(l.name, { ...l, qty: (merged.get(l.name)?.qty ?? 0) + l.qty });
  const feet = ([across, deep]: Hole) => Math.PI * (across / 24) ** 2 * (deep / 12);
  const concrete = line * feet(holes.line) + terminal * feet(holes.terminal) + gate * feet(holes.gate) + customs.reduce((n, c) => n + chainGatePosts(c.g, c.z).reduce((m, x) => m + x.qty * feet(x.hole), 0), 0);
  // 10% extra, at 0.6 cubic feet a bag.
  return { lines: [...merged.values()], concrete80: up((concrete * 1.1) / 0.6), posts: { line, terminal, gate: gate + customs.reduce((n, c) => n + chainGatePosts(c.g, c.z).reduce((m, x) => m + x.qty, 0), 0) }, fenceFt, rolls };
}

// The fence's mesh, for the fabricator to match on a gate.
export function chainMesh(name: unknown, saved: Partial<ChainPick> | null | undefined) {
  const s = chainStyle(name) ?? CHAIN_STYLES[0];
  const p = chainPick(name, saved);
  return [`${p.gauge} gauge`, `${weaveText(s.weave)} weave`, low(p.color), p.slats ? `${low(p.slats)} slats` : "", s.hasScreen ? "windscreen" : ""].filter(Boolean).join(", ");
}

export { ft as chainFt, size as chainSize, weaveText };
