import { HOMESTEAD, homesteadCapLine, homesteadGateName, homesteadInsertLine, homesteadPanelName, homesteadPartList, homesteadPost, homesteadPostLine, isHomestead, isPriceOff } from "./homestead";
import data from "./weatherablesVinyl.json";

// Weatherables' retail vinyl prices. Rebuild the data with
// scripts/build-weatherables-catalog.mjs when there's a new price file.
type Prices = Record<string, number>;
// Homestead's panels and gates are in with them, under names of their own. Their posts and caps are in lib/homestead.ts.
const theirs = data as unknown as {
  date: string;
  fourByFour: string[];
  panels: Prices;
  gates: Prices;
  posts: Prices;
  caps: Prices;
  capStyles: Prices;
  inserts: Prices;
};
const catalog = { ...theirs, panels: { ...theirs.panels, ...HOMESTEAD.panels }, gates: { ...theirs.gates, ...HOMESTEAD.gates } };

export const VINYL_PRICES_DATE = new Date(catalog.date + "T12:00:00").toLocaleDateString("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric"
});

export type VinylTop = "Spade" | "Dogear";
export type VinylPostSize = 4 | 5;
export type VinylPart = "picket" | "rail" | "top" | "post" | "cap";
// Only the parts that were picked.
export type VinylParts = Partial<Record<VinylPart, string>>;
export type VinylPostKind = "line" | "corner" | "end" | "blank" | "3-way" | "gate";
export type VinylGateKind = "walk" | "double";

// The app's names for colors that Weatherables calls something else.
const CATALOG_COLORS: Record<string, string> = {
  "Coastal gray woodgrain": "Coastal Gray",
  "Cedar woodgrain": "Cedar",
  "Cedar with black": "Cedar w/ Black"
};
const APP_COLORS = Object.fromEntries(Object.entries(CATALOG_COLORS).map(([app, theirs]) => [theirs, app]));
const toCatalog = (color: string) => CATALOG_COLORS[color] ?? color;
// Fences sold in two colors: the boards, then the rails, posts and caps.
const TWO_TONE: Record<string, [string, string]> = { "Cedar with black": ["Cedar woodgrain", "Black"], "Gray wood with white": ["Gray wood", "White"], "Tan with white": ["Tan", "White"] };
export const mainColor = (color: string) => TWO_TONE[color]?.[0] ?? color;
export const trimColor = (color: string) => TWO_TONE[color]?.[1] ?? color;

// Older drafts have this one misspelled.
const fixStyle = (style: string) => (style === "Agusta" ? "Augusta" : style);

export function vinylHasTops(style: string) {
  const prefix = `${style} Dogear|`;
  return Object.keys(catalog.panels).some((k) => k.startsWith(prefix));
}

export function vinylStyleKey(style: string, top?: VinylTop) {
  const s = fixStyle(style);
  return top === "Dogear" && vinylHasTops(s) ? `${s} Dogear` : s;
}

// Sold by custom quote only, so its panels have no price.
export const CROSS_BUCK = "Cross Buck";
export const isRanchRail = (styleKey: string) => /^\d Rail Horse$/.test(styleKey);

const sorted = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);

type PanelSize = { color: string; height: number; width: number };
const sizesByStyle = new Map<string, PanelSize[]>();
for (const key of Object.keys(catalog.panels)) {
  const [style, color, height, width] = key.split("|");
  sizesByStyle.set(style, [
    ...(sizesByStyle.get(style) ?? []),
    { color: APP_COLORS[color] ?? color, height: Number(height), width: Number(width) }
  ]);
}

export function vinylOptions(styleKey: string, color: string, height: number) {
  const sizes = sizesByStyle.get(styleKey) ?? [];
  const inColor = sizes.filter((s) => s.color === color);
  return {
    colors: [...new Set(sizes.map((s) => s.color))],
    heights: sorted(inColor.map((s) => s.height)),
    widths: sorted(inColor.filter((s) => s.height === height).map((s) => s.width))
  };
}

const nearest = (list: number[], want: number) =>
  list.reduce<number | undefined>((best, n) => (best === undefined || Math.abs(n - want) < Math.abs(best - want) ? n : best), undefined);

// The closest size that's really sold, for after the style or color changes.
export function nearestVinylSize(styleKey: string, want: PanelSize): PanelSize {
  const { colors } = vinylOptions(styleKey, want.color, want.height);
  if (!colors.length) return want;
  const color = colors.includes(want.color) ? want.color : colors.includes("White") ? "White" : colors[0];
  const height = nearest(vinylOptions(styleKey, color, 0).heights, want.height)!;
  const width = nearest(vinylOptions(styleKey, color, height).widths, want.width)!;
  return { color, height, width };
}

const gateWidthIndex = new Map<string, number[]>();
for (const key of Object.keys(catalog.gates)) {
  const [style, color, height, width, kind] = key.split("|");
  const id = [style, color, height, kind].join("|");
  gateWidthIndex.set(id, sorted([...(gateWidthIndex.get(id) ?? []), Number(width)]));
}

export function vinylGateWidths(styleKey: string, color: string, height: number, kind: VinylGateKind) {
  return gateWidthIndex.get([styleKey, toCatalog(color), height, kind === "double" ? "D" : "S"].join("|")) ?? [];
}

// Double gates are sized by the width of each side.
export function vinylGateWidth(widths: number[], chosen: number | undefined) {
  return nearest(widths, chosen || 48);
}

// Shortest post with at least 30" in the ground.
const POST_LENGTHS: Record<VinylPostSize, Record<number, number>> = {
  5: { 3: 84, 4: 84, 5: 96, 6: 105, 7: 120, 8: 140 },
  4: { 3: 72, 4: 84 }
};

export function vinylCanUse4x4(styleKey: string, color: string, height: number) {
  return catalog.fourByFour.includes(styleKey.split(" ")[0]) && Boolean(catalog.posts[`4|${toCatalog(color)}|${POST_LENGTHS[4][height]}`]);
}

export function vinylPost(styleKey: string, color: string, height: number, wanted: VinylPostSize): { size: VinylPostSize; length: number | undefined } {
  if (isHomestead(styleKey)) return homesteadPost(styleKey, height, color);
  const size: VinylPostSize = wanted === 4 && vinylCanUse4x4(styleKey, color, height) ? 4 : 5;
  return { size, length: isRanchRail(styleKey) || styleKey === CROSS_BUCK ? 84 : POST_LENGTHS[size][height] };
}

// Names have no parentheses: the takeoff ignores what's inside them when it
// decides which lines are the same item.
const label = (color: string) => APP_COLORS[color] ?? color;
const postKey = (size: string | number, length: string | number, color: string) => `Vinyl ${size}x${size} post ${length}" ${color}`;

// isEstimate: their own price for it looks wrong.
export type VinylLine = { name: string; priceKey?: string; price: number; isEstimate?: boolean };

export function vinylPanelLine(styleKey: string, color: string, height: number, width: number): VinylLine {
  if (isHomestead(styleKey)) {
    const key = [styleKey, color, height, width].join("|");
    return { name: homesteadPanelName(styleKey, color, height, width), price: catalog.panels[key] ?? 0, ...(isPriceOff(key) ? { isEstimate: true } : {}) };
  }
  return {
    name: isRanchRail(styleKey) ? `Vinyl ${styleKey} panel ${width}' ${color}, post and cap included` : `Vinyl ${styleKey} panel ${height}' x ${width}' ${color}`,
    price: catalog.panels[[styleKey, toCatalog(color), height, width].join("|")] ?? 0
  };
}

export function vinylPostLine(kind: VinylPostKind, size: VinylPostSize, length: number | undefined, color: string, styleKey = ""): VinylLine {
  const c = trimColor(color);
  if (isHomestead(styleKey)) return homesteadPostLine(styleKey, kind, size, length, c);
  if (!length) return { name: `Vinyl ${size}x${size} ${kind} post ${c}`, price: 0 };
  return {
    name: `Vinyl ${size}x${size} ${kind} post ${length}" ${c}`,
    // Every kind costs the same, so they share one Price Sheet item.
    priceKey: postKey(size, length, c),
    price: catalog.posts[[size, toCatalog(c), length].join("|")] ?? 0
  };
}

// Their other caps in a size and color, after the standard one.
const CAP_ORDER = ["Internal", "New England", "Gothic", "Ball", "Cape May", "Neptune", "Haven", "Federation", "Coachman", "Horsehead"];
export function capStylesFor(size: VinylPostSize, color: string): string[] {
  const start = `${size}|${toCatalog(color)}|`;
  const rank = (t: string) => (CAP_ORDER.indexOf(t) + 1 || 99);
  return ["External", ...Object.keys(catalog.capStyles).filter((k) => k.startsWith(start)).map((k) => k.slice(start.length)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))];
}

export function vinylCapLine(size: VinylPostSize, color: string, styleKey = "", type?: unknown): VinylLine {
  const c = trimColor(color);
  if (isHomestead(styleKey)) return homesteadCapLine(size, c, type);
  const other = catalog.capStyles[`${size}|${toCatalog(c)}|${type}`];
  if (other) return { name: `Vinyl ${size}x${size} ${type} post cap ${c}`, price: other };
  return { name: `Vinyl ${size}x${size} post cap ${c}`, price: catalog.caps[`${size}|${toCatalog(c)}`] ?? 0 };
}

// The longest steel insert that fits inside the post.
export function vinylStiffenerLine(size: VinylPostSize, postLength: number | undefined, styleKey = ""): VinylLine {
  if (isHomestead(styleKey)) return homesteadInsertLine(size, postLength);
  const lengths = Object.keys(catalog.inserts)
    .map((k) => k.split("|").map(Number))
    .filter(([s, l]) => s === size && l <= (postLength ?? 0) && !(s === 5 && l === 78))
    .map(([, l]) => l);
  if (!lengths.length) return { name: `Vinyl post stiffener ${size}x${size}`, price: 0 };
  const length = Math.max(...lengths);
  return { name: `Vinyl post stiffener ${size}x${size} x ${length}"`, price: catalog.inserts[`${size}|${length}`] };
}

export function vinylGateLine(styleKey: string, color: string, height: number, width: number | undefined, kind: VinylGateKind): VinylLine {
  if (!width) return { name: `Vinyl ${styleKey} ${kind} gate ${height}' high ${color}`, price: 0 };
  return {
    name: isHomestead(styleKey) ? homesteadGateName(styleKey, color, height, width, kind) : `Vinyl ${styleKey} ${kind} gate ${width}" x ${height}' ${color}`,
    price: catalog.gates[[styleKey, toCatalog(color), height, width, kind === "double" ? "D" : "S"].join("|")] ?? 0
  };
}

const COLOR_ORDER = ["White", "Tan", "Khaki", "Gray", "Black", "Cedar woodgrain", "Cedar with black", "Coastal gray woodgrain", "Gray wood", "Driftwood", "Dark walnut", "Gray wood with white", "Tan with white"];
export type PriceOf = (line: VinylLine) => number;
export type VinylColorPrice = PanelSize & { panel: number; post: number; isOtherSize: boolean; isEstimate: boolean };
// Every color a style comes in, with what a panel and a post cost in it. Some only come in one
// size, so that's the one shown for them. Ranch rail panels come with their posts.
export function vinylColorPrices(styleKey: string, want: { height: number; width: number; postSize: VinylPostSize }, priceOf: PriceOf = (line) => line.price): VinylColorPrice[] {
  const colors = [...new Set((sizesByStyle.get(styleKey) ?? []).map((s) => s.color))].sort((a, b) => COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b));
  return colors.map((color) => {
    const size = nearestVinylSize(styleKey, { color, height: want.height, width: want.width });
    const post = vinylPost(styleKey, trimColor(color), size.height, want.postSize);
    return {
      ...size,
      panel: priceOf(vinylPanelLine(styleKey, color, size.height, size.width)),
      post: isRanchRail(styleKey) ? 0 : priceOf(vinylPostLine("line", post.size, post.length, color, styleKey)),
      isEstimate: Boolean(vinylPanelLine(styleKey, color, size.height, size.width).isEstimate),
      isOtherSize: size.height !== want.height || size.width !== want.width
    };
  });
}

// Everything above under the names the takeoff uses, for the Price Sheet.
export function vinylPriceList(maker: "weatherables" | "homestead" = "weatherables"): Array<{ name: string; price: number }> {
  const isMine = (style: string) => isHomestead(style) === (maker === "homestead");
  const out: Array<{ name: string; price: number }> = [];
  for (const [style, sizes] of sizesByStyle)
    if (isMine(style)) for (const s of sizes) out.push(vinylPanelLine(style, s.color, s.height, s.width));
  for (const key of Object.keys(catalog.gates)) {
    const [style, color, height, width, kind] = key.split("|");
    if (isMine(style)) out.push(vinylGateLine(style, label(color), Number(height), Number(width), kind === "D" ? "double" : "walk"));
  }
  if (maker === "homestead") return [...out.map(({ name, price }) => ({ name, price })), ...homesteadPartList()];
  for (const [key, price] of Object.entries(catalog.posts)) {
    const [size, color, length] = key.split("|");
    out.push({ name: postKey(size, length, label(color)), price });
  }
  for (const [key, price] of Object.entries(catalog.caps)) {
    const [size, color] = key.split("|");
    out.push({ name: `Vinyl ${size}x${size} post cap ${label(color)}`, price });
  }
  for (const [key, price] of Object.entries(catalog.capStyles)) {
    const [size, color, type] = key.split("|");
    if (color) out.push({ name: `Vinyl ${size}x${size} ${type} post cap ${label(color)}`, price });
  }
  for (const [key, price] of Object.entries(catalog.inserts)) {
    const [size, length] = key.split("|");
    out.push({ name: `Vinyl post stiffener ${size}x${size} x ${length}"`, price });
  }
  return out.map(({ name, price }) => ({ name, price }));
}
