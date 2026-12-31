// The two places aluminum comes from. A fence goes by the name of the style it's ordered as,
// and switching distributors changes it to the closest match.
export type AluminumDistributor = "weatherables" | "afd";
export const DISTRIBUTORS: Record<AluminumDistributor, string> = { weatherables: "Weatherables", afd: "Aluminum Fences Direct" };
export const SHIPPING = "Shipping";

// In inches.
type Height = 36 | 48 | 54 | 60 | 72;
type ByHeight = Partial<Record<Height, number>>;
export const GATE_WIDTHS = [36, 48, 60, 72] as const;
export type GateKind = "walk" | "double";
type Post = "line" | "corner" | "end" | "gate" | "blank" | "blankGate";
// For a double gate, how wide each side is.
export type AluminumKind = "panel" | Post | `walk${36 | 48 | 60 | 72}` | `double${48 | 60 | 72}`;
const POSTS: Post[] = ["line", "corner", "end", "gate", "blank", "blankGate"];
const GATES = ["walk36", "walk48", "walk60", "walk72", "double48", "double60", "double72"] as const;
// Curved double gates cost the same in any shape.
const ESTATES = ["estate48", "estate60", "estate72"] as const;
type Estate = (typeof ESTATES)[number];
type Shared = "post" | "gatePost" | (typeof GATES)[number] | Estate;
const sharedOf = (kind: Exclude<AluminumKind, "panel"> | Estate): Shared => (kind === "gate" || kind === "blankGate" ? "gatePost" : (POSTS as string[]).includes(kind) ? "post" : (kind as Shared));

const feet = (h: number) => (h === 54 ? "4.5'" : `${h / 12}'`);
const gateParts = (kind: string) => /^(walk|double)(\d+)$/.exec(kind);
function partName(style: string, h: number, kind: AluminumKind, panelFt = 6) {
  const gate = gateParts(kind);
  if (gate) return `${style} ${gate[1]} gate ${gate[2]}" x ${feet(h)}`;
  if (kind === "panel") return `${style} aluminum panel ${panelFt}ft (${feet(h)})`;
  return `${style} ${kind === "blankGate" ? "blank gate post add-on" : `${kind} post`} (${feet(h)})`;
}

// Black and bronze, from aluminumfencesdirect.net on 2026-12-30. What isn't here couldn't be
// found, and shows as needing a price. They don't list blank posts, so those go by the line
// and gate posts.
type Group = "residential" | "close" | "castle" | "commercial" | "privacy" | "semi" | "woodgrain" | "woodgrainSemi";
const at = (...prices: number[]): ByHeight => Object.fromEntries(([36, 48, 54, 60, 72] as const).map((h, i) => [h, prices[i]]));
const GROUPS: Record<Group, { name: string; postsFrom?: Group; prices: Partial<Record<Shared, ByHeight>> }> = {
  residential: {
    name: "Residential",
    prices: {
      post: at(27.5, 27.5, 32, 32, 38),
      gatePost: at(49, 49, 69, 69, 78),
      walk36: at(288, 288, 305, 314, 354),
      walk48: at(299, 299, 314, 319, 365),
      walk60: at(332, 332, 342, 349, 399),
      walk72: at(365, 365, 375, 389, 425),
      double48: { 48: 591, 54: 643, 60: 653, 72: 745 },
      double60: { 48: 679, 54: 699, 60: 713, 72: 813 },
      double72: { 48: 745, 54: 765, 60: 793, 72: 865 },
      estate48: { 48: 895, 54: 950, 60: 995, 72: 1075 },
      estate60: { 48: 995, 54: 1025, 60: 1125, 72: 1195 },
      estate72: { 48: 1025, 54: 1095, 60: 1295, 72: 1295 }
    }
  },
  close: {
    name: "Puppy and XP",
    postsFrom: "residential",
    prices: { walk36: at(399, 399, 405, 409, 415), walk48: at(419, 419, 425, 439, 459), walk60: at(429, 429, 459, 474, 489), walk72: at(465, 465, 499, 509, 524) }
  },
  castle: {
    name: "Castle",
    prices: { post: at(27.5, 27.5, 32, 38), gatePost: at(49, 49, 69, 69), walk36: at(358, 358, 369, 375), walk48: at(369, 369, 385, 389), walk60: at(399, 399, 418, 425), walk72: at(435, 435, 449, 459) }
  },
  commercial: {
    name: "Commercial",
    prices: {
      // Their 2" posts.
      post: { 48: 29, 54: 35, 60: 35, 72: 44 },
      gatePost: { 48: 52, 54: 69, 60: 69, 72: 78 },
      walk36: { 48: 395, 54: 410, 60: 425, 72: 445 },
      walk48: { 48: 425, 54: 435, 60: 445, 72: 455 },
      walk60: { 48: 435, 54: 445, 60: 455, 72: 485 },
      walk72: { 48: 440, 54: 455, 60: 485, 72: 515 },
      double48: { 48: 865, 54: 925, 60: 950, 72: 995 },
      double60: { 48: 885, 54: 995, 60: 1050, 72: 1295 },
      double72: { 48: 995, 54: 1295, 60: 1395, 72: 1495 }
    }
  },
  privacy: {
    name: "Solid privacy",
    prices: { post: { 48: 109, 72: 139 }, gatePost: { 48: 109, 72: 139 }, walk36: { 48: 588, 72: 695 }, walk48: { 48: 675, 72: 795 }, walk60: { 48: 794, 72: 895 }, walk72: { 48: 925, 72: 1025 } }
  },
  semi: {
    name: "Solid semi-privacy",
    prices: { post: { 48: 109, 72: 139 }, gatePost: { 48: 109, 72: 139 }, walk36: { 48: 455, 72: 575 }, walk48: { 48: 545, 72: 675 }, walk60: { 48: 645, 72: 825 }, walk72: { 48: 745, 72: 975 } }
  },
  // They don't list a gate post for these.
  woodgrain: {
    name: "Woodgrain",
    prices: { post: { 48: 95, 72: 129 }, walk36: { 48: 435, 72: 545 }, walk48: { 48: 485, 72: 655 }, walk60: { 48: 545, 72: 745 }, walk72: { 48: 635, 72: 795 } }
  },
  woodgrainSemi: {
    name: "Woodgrain semi-privacy",
    postsFrom: "woodgrain",
    prices: { walk36: { 48: 395, 72: 495 }, walk48: { 48: 455, 72: 595 }, walk60: { 48: 485, 72: 685 }, walk72: { 48: 595, 72: 745 } }
  }
};

// ours: the style of ours it matches. isSimilar: the picture is of one like it, so it doesn't
// go on a job. panels8: 8 feet wide.
export type AfdStyle = { id: string; name: string; section: string; group: Group; panels: ByHeight; panels8?: ByHeight; ours?: string; image?: string; isSimilar?: boolean };
const STANDARD = at(89, 89, 99, 105, 119);
const CLOSE = at(135, 135, 149, 168, 189);
const SHORT_CLOSE: ByHeight = { 36: 135, 48: 135, 54: 149 };
const CLOSE_CAROLINA = at(141.75, 141.75, 156.45, 176.4, 198.45);
const COMMERCIAL: ByHeight = { 48: 129, 54: 138, 60: 155, 72: 169 };
const COMMERCIAL_8: ByHeight = { 48: 165, 54: 195, 60: 205, 72: 215 };
export const AFD_STYLES: AfdStyle[] = [
  { id: "sierra", name: "Sierra", section: "Matches ours", group: "residential", ours: "Mansfield", panels: { 36: 79, 48: 79, 60: 99, 72: 109 } },
  { id: "commercial_floridian", name: "Commercial Floridian", section: "Matches ours", group: "commercial", ours: "Atlantic", panels: { 48: 119 }, panels8: { 48: 142 } },
  { id: "sierra_pc", name: "Sierra Pool Code", section: "Matches ours", group: "residential", ours: "Pacific", panels: { 54: 89 } },
  { id: "outback", name: "Outback", section: "Matches ours", group: "residential", ours: "Toledo", panels: STANDARD },
  { id: "sierra_puppy", name: "Sierra Puppy", section: "Matches ours", group: "close", ours: "Terrier", panels: CLOSE },
  { id: "floridian", name: "Floridian", section: "More styles", group: "residential", panels: { 36: 69, 48: 74 } },
  { id: "carolina", name: "Carolina", section: "More styles", group: "residential", panels: at(95, 95, 105, 109, 124) },
  { id: "appalachian", name: "Appalachian", section: "More styles", group: "residential", panels: STANDARD },
  { id: "manhattan", name: "Manhattan", section: "More styles", group: "residential", panels: STANDARD },
  { id: "castle", name: "Castle", section: "More styles", group: "castle", panels: { 36: 140, 48: 140, 54: 158, 60: 175 } },
  { id: "floridian_puppy", name: "Floridian Puppy", section: "Puppy", group: "close", panels: SHORT_CLOSE },
  { id: "outback_puppy", name: "Outback Puppy", section: "Puppy", group: "close", panels: CLOSE },
  { id: "carolina_puppy", name: "Carolina Puppy", section: "Puppy", group: "close", panels: CLOSE_CAROLINA },
  { id: "appalachian_puppy", name: "Appalachian Puppy", section: "Puppy", group: "close", panels: CLOSE },
  { id: "manhattan_puppy", name: "Manhattan Puppy", section: "Puppy", group: "close", panels: CLOSE },
  { id: "floridian_xp", name: "Floridian XP", section: "XP, close pickets", group: "close", panels: SHORT_CLOSE },
  { id: "sierra_xp", name: "Sierra XP", section: "XP, close pickets", group: "close", panels: CLOSE },
  { id: "outback_xp", name: "Outback XP", section: "XP, close pickets", group: "close", panels: CLOSE, image: "outback", isSimilar: true },
  { id: "carolina_xp", name: "Carolina XP", section: "XP, close pickets", group: "close", panels: CLOSE_CAROLINA },
  { id: "appalachian_xp", name: "Appalachian XP", section: "XP, close pickets", group: "close", panels: CLOSE },
  { id: "manhattan_xp", name: "Manhattan XP", section: "XP, close pickets", group: "close", panels: CLOSE, image: "manhattan", isSimilar: true },
  { id: "commercial_sierra", name: "Commercial Sierra", section: "Commercial", group: "commercial", panels: COMMERCIAL, panels8: COMMERCIAL_8 },
  { id: "commercial_outback", name: "Commercial Outback", section: "Commercial", group: "commercial", panels: COMMERCIAL, panels8: COMMERCIAL_8, image: "outback", isSimilar: true },
  { id: "commercial_carolina", name: "Commercial Carolina", section: "Commercial", group: "commercial", panels: { 48: 135.45, 54: 144.9, 60: 162.75, 72: 177.45 }, panels8: { 48: 173.25, 54: 204.75, 60: 215.25, 72: 225.75 }, image: "carolina", isSimilar: true },
  { id: "commercial_appalachian", name: "Commercial Appalachian", section: "Commercial", group: "commercial", panels: COMMERCIAL, panels8: COMMERCIAL_8, image: "appalachian", isSimilar: true },
  { id: "commercial_manhattan", name: "Commercial Manhattan", section: "Commercial", group: "commercial", panels: COMMERCIAL, panels8: COMMERCIAL_8, image: "manhattan", isSimilar: true },
  { id: "solid_privacy", name: "Solid Privacy", section: "Privacy", group: "privacy", panels: { 48: 372, 72: 565 }, panels8: { 48: 468, 72: 697 } },
  { id: "solid_semi_privacy", name: "Solid Semi-Privacy", section: "Privacy", group: "semi", panels: { 48: 309, 72: 435 }, panels8: { 48: 435, 72: 597 } },
  { id: "woodgrain_privacy", name: "Woodgrain Privacy", section: "Privacy", group: "woodgrain", panels: { 48: 287, 72: 397 } },
  { id: "woodgrain_semi_privacy", name: "Woodgrain Semi-Privacy", section: "Privacy", group: "woodgrainSemi", panels: { 48: 247, 72: 357 } }
];
export const afdImage = (s: AfdStyle) => `/style-thumbs/aluminum/afd/${s.image ?? s.id}.jpg`;
// By its own name, or by the one of ours it matches.
export const afdStyle = (name: string) => AFD_STYLES.find((s) => s.name === name || s.ours === name);
export const isAfdStyle = (name: string) => AFD_STYLES.some((s) => s.name === name);

const OUR_HEIGHTS: Record<string, Height[]> = { Mansfield: [48, 60], Atlantic: [48], Pacific: [54], Toledo: [48, 60], Terrier: [48] };
export function aluminumHeights(name: string): number[] {
  const style = isAfdStyle(name) ? afdStyle(name)! : null;
  return style ? Object.keys(style.panels).map(Number) : OUR_HEIGHTS[name] ?? [48];
}
export const has8ftPanels = (name: string) => isAfdStyle(name) && Boolean(afdStyle(name)!.panels8);
export const panelFeet = (name: string, details: { aluminumPanelWidth?: number } | null | undefined) => (has8ftPanels(name) && details?.aluminumPanelWidth === 8 ? 8 : 6);

const PICKET_COLORS = ["Black", "Bronze", "White"];
const SOLID_COLORS = ["Textured Black", "Monument Gray", "Woodland Gray", "White"];
const WOOD_COLORS = ["Dark Walnut", "Walnut", "Grey Walnut", "Grey Brown"];
export const isWoodgrain = (s: AfdStyle) => s.group === "woodgrain" || s.group === "woodgrainSemi";
export const afdColors = (s: AfdStyle) => (isWoodgrain(s) ? WOOD_COLORS : s.group === "privacy" || s.group === "semi" ? SOLID_COLORS : PICKET_COLORS);
export const afdColor = (s: AfdStyle, color: string | undefined) => (afdColors(s).includes(color ?? "") ? color! : afdColors(s)[0]);
// There are only photos of the privacy ones.
export const colorPhoto = (s: AfdStyle, color: string) => (s.section === "Privacy" ? `/style-thumbs/aluminum/afd/colors/${color.toLowerCase().replaceAll(" ", "_")}.jpg` : null);
// White pickets cost 10% more than what's listed.
const WHITE = "_WHITE";
const WHITE_UP = 1.1;
export const isWhiteKey = (key: unknown) => typeof key === "string" && key.endsWith(WHITE);
const listed = (key: string) => (isWhiteKey(key) ? key.slice(0, -WHITE.length) : key);
export function afdPriceIn(prices: Record<string, number>, key: string) {
  const price = Number(prices[listed(key)]) || 0;
  return isWhiteKey(key) ? Math.round(price * WHITE_UP * 100) / 100 : price;
}

// Arched is a flat one with an arch added. The rest are for double gates.
export const SHAPES = { flat: "Flat", arch: "Arched", rainbow: "Rainbow", convex: "Convex", concave: "Concave" } as const;
export type GateShape = keyof typeof SHAPES;
export const shapesFor = (s: AfdStyle, kind: GateKind): GateShape[] => (kind === "walk" ? (s.group === "residential" || s.group === "close" || s.group === "commercial" ? ["flat", "arch"] : ["flat"]) : s.group === "residential" ? ["flat", "rainbow", "convex", "concave"] : ["flat"]);

// What can be added to a gate.
export const EXTRAS = { heavy: "Heavy frame", rings: "Rings", finials: "Finials" } as const;
export type Extra = keyof typeof EXTRAS;
const EXTRA_PRICES: Record<GateKind, Partial<Record<Extra, number[]>>> = {
  // By width: 36, 48, 60 and 72.
  walk: { heavy: [48, 48, 48, 48], rings: [75, 75, 85, 95], finials: [65, 65, 75, 85] },
  double: { heavy: [0, 75, 75, 75], rings: [0, 225, 250, 275], finials: [0, 210, 240, 265] }
};
const CLOSE_FINIALS = [130, 130, 150, 170];
const COMMERCIAL_EXTRAS: Record<GateKind, Record<Extra, number[]>> = {
  walk: { heavy: [58, 58, 58, 58], rings: [95, 95, 105, 110], finials: [75, 85, 95, 105] },
  double: { heavy: [0, 95, 95, 95], rings: [0, 240, 275, 300], finials: [0, 225, 260, 285] }
};
export function extrasFor(s: AfdStyle, kind: GateKind): Extra[] {
  // They only list what they do for each kind.
  if (s.group !== "residential" && s.group !== "commercial" && !((s.group === "close" || s.group === "castle") && kind === "walk")) return [];
  return (Object.keys(EXTRA_PRICES[kind]) as Extra[]).filter((e) => (e === "rings" ? !/Floridian/.test(s.name) : e === "finials" ? /^(Commercial )?(Outback|Appalachian|Manhattan|Castle)/.test(s.name) : true));
}

// What can go on the fence itself, by the panel. In a group, only one fits.
// each: how many a panel takes. They don't say for scrolls: a small one on each picket, and
// one large one, is a guess.
export const ADD_ONS = {
  rings: { label: "Rings", group: "between the top rails", each: 1, price: 75 },
  smallScrolls: { label: "Small scrolls", group: "between the top rails", each: 15, price: 6.45 },
  largeScrolls: { label: "Large scrolls", group: "middle", each: 1, price: 45 },
  monarch: { label: "Monarch finials", group: "tips", each: 15, price: 3.75 },
  imperial: { label: "Imperial finials", group: "tips", each: 15, price: 3.75 },
  fleur: { label: "Fleur-de-lis finials", group: "tips", each: 15, price: 3.75 }
} as const;
export type AddOn = keyof typeof ADD_ONS;
export type AddOns = Partial<Record<AddOn, number | "all">>;
export function addOnsFor(s: AfdStyle): AddOn[] {
  if (s.group !== "residential" && s.group !== "castle") return [];
  return (Object.keys(ADD_ONS) as AddOn[]).filter((a) => (a === "rings" ? /^(Sierra|Appalachian|Manhattan|Castle)/ : ADD_ONS[a].group === "tips" ? /^(Appalachian|Manhattan|Castle)/ : /^Sierra/).test(s.name));
}
export const addOnPart = (a: AddOn): AfdPart => ({ key: `AFD_ADD_${a.toUpperCase()}`, name: ADD_ONS[a].each > 1 ? ADD_ONS[a].label.replace(/s$/, "") : `${ADD_ONS[a].label}, per panel`, price: ADD_ONS[a].price });
export const addOnPanels = (v: number | "all" | undefined, panels: number) => (v === "all" ? panels : Math.min(panels, Math.max(0, Math.floor(Number(v) || 0))));

// Flat ones come on the posts. Privacy posts only come with theirs.
export const CAPS = { flat: "Flat", ball: "Ball", solar: "Solar light" } as const;
export type Cap = keyof typeof CAPS;
export const capsFor = (s: AfdStyle): Cap[] => (s.section === "Privacy" ? [] : ["flat", "ball", "solar"]);
export const capPart = (s: AfdStyle, cap: Exclude<Cap, "flat">): AfdPart => ({ key: `AFD_CAP_${cap.toUpperCase()}${s.group === "commercial" ? "_COMMERCIAL" : ""}`, name: `${s.group === "commercial" ? "Commercial " : ""}${cap} post cap`.replace(/^./, (c) => c.toUpperCase()), price: cap === "ball" ? 9.45 : 39.95 });

// Sold on their own, whatever color the gate is.
export type LatchPart = AfdPart & { id: string; note: string };
const AFD_LATCHES: LatchPart[] = [
  { id: "magna", key: "AFD_LATCH_MAGNA", name: "Magna Latch", price: 79, note: "Magnetic, for pools" },
  { id: "lokk1", key: "AFD_LATCH_LOKK_1", name: "LokkLatch, one side", price: 65, note: "Locks from one side" },
  { id: "lokk2", key: "AFD_LATCH_LOKK_2", name: "LokkLatch, both sides", price: 88, note: "Locks from both sides" },
  { id: "ornamag", key: "AFD_LATCH_ORNAMAG", name: "Ornamag latch, both sides", price: 88, note: "Locks, with handles" },
  { id: "lokkmag", key: "AFD_LATCH_LOKK_MAGNETIC", name: "Magnetic LokkLatch", price: 118, note: "Magnetic, and locks" }
];
const WX_LATCHES: LatchPart[] = [
  { id: "trident20", key: "WX_LATCH_TRIDENT_20", name: 'Trident pool latch 20"', price: 78.74, note: "Magnetic, for pools" },
  { id: "advantage", key: "WX_LATCH_ADVANTAGE_METAL", name: "Keystone Advantage metal latch", price: 62.99, note: "Locks from one side" },
  { id: "signal", key: "WX_LATCH_SAFE_SIGNAL", name: "Trident Safe Signal latch", price: 209.99, note: "Alarm if it's left open" }
];
// included: what the gate comes with.
export function latchesFor(style: string): { included: string; list: LatchPart[] } {
  if (!isAfdStyle(style)) return /^(Atlantic|Pacific)$/.test(style) ? { included: "Trident pool latch", list: WX_LATCHES.filter((l) => l.id === "signal") } : { included: style === "Terrier" ? "Standard latch" : "Keystone one-sided latch", list: WX_LATCHES };
  const s = afdStyle(style)!;
  if (s.section === "Privacy") return { included: "None", list: AFD_LATCHES.filter((l) => l.id === "lokk2") };
  return { included: isPoolCode(style) ? "None picked" : "Gravity latch", list: AFD_LATCHES };
}
// Their pool code gates don't come with the latch they need.
export const isPoolCode = (style: string) => style === "Sierra Pool Code";
export const gateLatch = (style: string, details: Partial<Details>, g: Gate) => latchesFor(style).list.find((l) => l.id === details.aluminumLatches?.[g.id]) ?? null;
export function latchLines(style: string, details: Partial<Details>, gates: Gate[]): AfdLine[] {
  const lines = new Map<string, AfdLine>();
  for (const g of gates) {
    const latch = gateLatch(style, details, g);
    if (!latch) continue;
    const was = lines.get(latch.key);
    if (was) was.qty++;
    else lines.set(latch.key, { name: latch.name, qty: 1, unit: "ea", priceKey: latch.key });
  }
  return [...lines.values()];
}
// isEstimate: worked out from their other prices, not one they list.
export type AfdPart = { key: string; name: string; price: number | null; isEstimate?: boolean };
export function extraPart(s: AfdStyle, kind: GateKind, width: number, extra: Extra): AfdPart {
  const isClose = extra === "finials" && s.group === "close";
  const isCommercial = s.group === "commercial";
  const list = isCommercial ? COMMERCIAL_EXTRAS[kind][extra] : isClose ? CLOSE_FINIALS : EXTRA_PRICES[kind][extra]!;
  const isFlat = extra === "heavy";
  const name = `${isCommercial ? "Commercial " : isClose ? "Puppy and XP " : ""}${kind} gate ${EXTRAS[extra].toLowerCase()}${isFlat ? "" : ` ${width}"`}`;
  return { key: `AFD_${isCommercial ? "COMMERCIAL_" : isClose ? "CLOSE_" : ""}${kind.toUpperCase()}_${extra.toUpperCase()}${isFlat ? "" : `_${width}`}`, name: name[0].toUpperCase() + name.slice(1), price: list[GATE_WIDTHS.indexOf(width as 48)] };
}

const ARCH: AfdPart = { key: "AFD_WALK_ARCH", name: "Walk gate arch", price: 55 };
const COMMERCIAL_ARCHES = GATE_WIDTHS.map((w, i): AfdPart => ({ key: `AFD_COMMERCIAL_WALK_ARCH_${w}`, name: `Commercial walk gate arch ${w}"`, price: [75, 75, 85, 95][i] }));
export const archPart = (s: AfdStyle, width: number) => (s.group === "commercial" ? COMMERCIAL_ARCHES[GATE_WIDTHS.indexOf(width as 48)] : ARCH);
// What a gate that shape and size goes by. An arch is on top of that.
export const gatePart = (s: AfdStyle, height: number, kind: GateKind, width: number, shape: GateShape) => afdPart(s, height as Height, (kind === "double" && shape !== "flat" ? `estate${width}` : `${kind}${width}`) as AluminumKind | Estate);
// They say a double gate is two single ones and a $15 drop rod, and nearly all the residential
// ones they list are exactly that. The commercial ones aren't, so privacy gates are left blank.
function estimatedDouble(from: Group, part: Shared, h: Height) {
  const width = /^double(\d+)$/.exec(part)?.[1];
  const single = width && (from === "residential" || from === "close" || from === "castle") ? GROUPS[from].prices[`walk${width}` as Shared]?.[h] : undefined;
  return single ? single * 2 + 15 : null;
}
export function afdPart(s: AfdStyle, h: Height, kind: AluminumKind | Estate, ft = 6): AfdPart {
  if (kind === "panel") return { key: `AFD_PANEL${ft === 8 ? "8" : ""}_${s.id.toUpperCase()}_${h}`, name: partName(s.name, h, kind, ft), price: (ft === 8 ? s.panels8 : s.panels)?.[h] ?? null };
  const shared = sharedOf(kind);
  const from = ((shared === "post" || shared === "gatePost") && GROUPS[s.group].postsFrom) || s.group;
  const gate = gateParts(shared);
  const curved = /^estate(\d+)$/.exec(shared);
  const name = curved ? `${GROUPS[from].name} curved double gate ${curved[1]}" x ${feet(h)}` : gate ? partName(GROUPS[from].name, h, shared as AluminumKind) : `${GROUPS[from].name} ${shared === "gatePost" ? "gate post" : "post"} (${feet(h)})`;
  const price = GROUPS[from].prices[shared]?.[h] ?? null;
  const estimate = price === null ? estimatedDouble(from, shared, h) : null;
  return { key: `AFD_${from.toUpperCase()}_${shared.toUpperCase()}_${h}`, name, price: price ?? estimate, ...(estimate === null ? {} : { isEstimate: true }) };
}
const heightsOf = (s: AfdStyle) => Object.keys(s.panels).map(Number) as Height[];
// Everything of theirs on the Price Sheet.
export const AFD_PARTS: AfdPart[] = [
  ...new Map(
    AFD_STYLES.flatMap((s) => [
      ...heightsOf(s).flatMap((h) => [...(["panel", ...POSTS, ...GATES] as AluminumKind[]).map((kind) => afdPart(s, h, kind)), ...(s.group === "residential" ? ESTATES.map((kind) => afdPart(s, h, kind)) : []), ...(s.panels8 ? [afdPart(s, h, "panel", 8)] : [])]),
      ...(["walk", "double"] as const).flatMap((kind) => extrasFor(s, kind).flatMap((e) => GATE_WIDTHS.filter((w) => kind === "walk" || w > 36).map((w) => extraPart(s, kind, w, e))))
    ]).concat(
      ARCH,
      COMMERCIAL_ARCHES,
      (Object.keys(ADD_ONS) as AddOn[]).map(addOnPart),
      ["Sierra", "Commercial Sierra"].flatMap((name) => (["ball", "solar"] as const).map((cap) => capPart(afdStyle(name)!, cap))),
      AFD_LATCHES.map(({ key, name, price }) => ({ key, name, price }))
    ).map((p) => [p.key, p])
  ).values()
];

// Weatherables only has arched gates in Toledo, on clearance, with no price to be found.
export const isArchedStyle = (style: string) => style === "Toledo";
export const archedPart = (kind: GateKind, width: number, h: number): AfdPart => ({ key: `WX_TOLEDO_ARCHED_${kind.toUpperCase()}_${width}_${h}`, name: `Toledo arched ${kind} gate ${width}" x ${feet(h)}`, price: null });
// Weatherables' that aren't in public/aluminum_pricing_form.csv.
export const WX_PARTS: AfdPart[] = [
  ...[48, 60].flatMap((h) => (["walk", "double"] as const).flatMap((kind) => [48, 60].map((w) => archedPart(kind, w, h)))),
  ...WX_LATCHES.map(({ key, name, price }) => ({ key, name, price }))
];
const partByKey = new Map([...AFD_PARTS, ...WX_PARTS].flatMap((p) => [p.key, p.name].map((k) => [k, p] as const)));
export const isAfdKey = (key: unknown): key is string => typeof key === "string" && key.startsWith("AFD_");
// Goes by its key, and never by another line's price.
export const isListedKey = (key: unknown): key is string => isAfdKey(key) || (typeof key === "string" && key.startsWith("WX_"));

// How a fence is set up, as far as its aluminum goes. A gate's width is by its segment.
type Details = { aluminumDistributor: AluminumDistributor; aluminumPanelHeight: number; aluminumPanelWidth: number; aluminumColor: string; aluminumGateWidths: Record<string, number>; aluminumGateExtras: Record<string, Extra[]>; aluminumGateShapes: Record<string, GateShape>; aluminumArchedGates: Record<string, boolean>; aluminumLatches: Record<string, string>; aluminumAddOns: AddOns; aluminumCap: Cap; mansfieldBlankGatePost: boolean };
export type Gate = { id: string; kind: GateKind };
export const gateWidth = (details: Partial<Details>, g: Gate) => {
  const width = details.aluminumGateWidths?.[g.id] ?? 48;
  return (GATE_WIDTHS as readonly number[]).includes(width) && !(g.kind === "double" && width === 36) ? width : 48;
};
export function gateShape(s: AfdStyle, details: Partial<Details>, g: Gate): GateShape {
  const shape = details.aluminumGateShapes?.[g.id];
  return shape && shapesFor(s, g.kind).includes(shape) ? shape : "flat";
}
// They list these for flat double gates, not curved ones.
export const gateExtras = (s: AfdStyle, details: Partial<Details>, g: Gate) => (g.kind === "double" && gateShape(s, details, g) !== "flat" ? [] : extrasFor(s, g.kind)).filter((e) => details.aluminumGateExtras?.[g.id]?.includes(e));

// match: the line of ours it stands in for, if there is one.
export type AfdLine = { name: string; qty: number; unit: "ea"; priceKey: string; __match?: string };
// posts: how many of each. panels: how many, at the width picked.
export function afdLines(s: AfdStyle, details: Details, height: number, count: { panels: number; posts: Record<"line" | "corner" | "end" | "blank" | "gate", number> }, gates: Gate[]): AfdLine[] {
  const h = height as Height;
  const color = afdColor(s, details.aluminumColor);
  const isPicket = afdColors(s) === PICKET_COLORS;
  // Black goes without saying.
  const label = color === "Black" ? s.name : `${s.name} ${color}`;
  const keyed = (key: string) => (isPicket && color === "White" ? key + WHITE : key);
  const ft = panelFeet(s.name, details);
  const line = (kind: AluminumKind, qty: number): AfdLine => ({ name: partName(label, h, kind, ft), qty, unit: "ea", priceKey: keyed(afdPart(s, h, kind, ft).key), ...(s.ours && ft === 6 && color === "Black" ? { __match: partName(s.ours, h, kind) } : {}) });
  const tally = new Map<string, AfdLine>();
  const add = (l: AfdLine) => {
    const was = tally.get(l.name);
    if (was) was.qty += l.qty;
    else tally.set(l.name, l);
  };
  for (const g of [...gates].sort((a, b) => Number(a.kind === "double") - Number(b.kind === "double") || gateWidth(details, a) - gateWidth(details, b))) {
    const width = gateWidth(details, g);
    const shape = gateShape(s, details, g);
    if (g.kind === "double" && shape !== "flat") add({ name: `${label} ${shape} double gate ${width}" x ${feet(h)}`, qty: 1, unit: "ea", priceKey: keyed(gatePart(s, h, g.kind, width, shape).key) });
    else add(line(`${g.kind}${width}` as AluminumKind, 1));
    if (shape === "arch") add({ name: `${label} walk gate ${width}" arch`, qty: 1, unit: "ea", priceKey: keyed(archPart(s, width).key) });
    for (const e of gateExtras(s, details, g)) add({ name: `${label} ${g.kind} gate ${width}" ${EXTRAS[e].toLowerCase()}`, qty: 1, unit: "ea", priceKey: keyed(extraPart(s, g.kind, width, e).key) });
  }
  return [
    line("panel", count.panels),
    ...(["line", "corner", "end", "blank", "gate"] as const).map((kind) => line(kind, count.posts[kind])),
    line("blankGate", s.ours === "Mansfield" && details.mansfieldBlankGatePost ? 1 : 0),
    ...tally.values(),
    ...latchLines(s.name, details, gates)
  ].filter((l) => l.qty > 0);
}
// What goes on the whole fence, once all of it is counted.
export function afdAddOnLines(s: AfdStyle, details: Partial<Details>, panels: number, posts: number): AfdLine[] {
  const color = afdColor(s, details.aluminumColor);
  const label = color === "Black" ? s.name : `${s.name} ${color}`;
  const cap = details.aluminumCap;
  return [
    ...addOnsFor(s).map((a): AfdLine => {
      const { key } = addOnPart(a);
      const words = ADD_ONS[a].label;
      return { name: a === "rings" ? `${label} panel rings` : ADD_ONS[a].group === "tips" ? `${label} ${words}` : `${label} panel ${words.toLowerCase()}`, qty: addOnPanels(details.aluminumAddOns?.[a], panels) * ADD_ONS[a].each, unit: "ea", priceKey: color === "White" ? key + WHITE : key };
    }),
    ...(cap && cap !== "flat" && capsFor(s).includes(cap) ? [{ name: `${label} ${cap} post caps`, qty: posts, unit: "ea" as const, priceKey: capPart(s, cap).key }] : [])
  ].filter((l) => l.qty > 0);
}

export const isArched = (style: string, details: Partial<Details>, g: Gate) => isArchedStyle(style) && Boolean(details.aluminumArchedGates?.[g.id]);

const nearest = (list: number[], to: number) => [...list].sort((a, b) => Math.abs(a - to) - Math.abs(b - to) || a - b)[0];
const WALK_ONLY_48 = "Terrier";
export const optionsKey = (ours: string, kind: GateKind) => `${ours.toLowerCase()}${kind === "walk" ? "Walk" : "Double"}GateOptions`;
// The same fence from the other distributor: its name there, and its sizes carried over.
// lost: what the other one doesn't have. Null when it has nothing like it.
export function switchAluminum<D extends Details>(name: string, details: D, gates: Gate[], to: AluminumDistributor): { name: string; details: D; lost: string[] } | null {
  const s = afdStyle(name);
  if (!s) return null;
  const isTheirs = isAfdStyle(name);
  if ((to === "afd") === isTheirs) return { name, details: { ...details, aluminumDistributor: to }, lost: [] };
  if (!s.ours) return null;
  const height = Number(details.aluminumPanelHeight) || 48;
  const plain = { aluminumArchedGates: {}, aluminumLatches: {}, aluminumAddOns: {}, aluminumCap: "flat" as Cap };
  const hasLatch = gates.some((g) => gateLatch(name, details, g));
  if (to === "afd") {
    const seen = { walk: 0, double: 0 };
    const widths = Object.fromEntries(
      gates.map((g) => {
        const options = (details as Record<string, unknown>)[optionsKey(s.ours!, g.kind)];
        const picked = Array.isArray(options) ? String(options[seen[g.kind]] ?? "") : "";
        seen[g.kind]++;
        // Atlantic's double gates start at 60.
        return [g.id, picked ? (/_60_/.test(picked) ? 60 : 48) : s.ours === "Atlantic" && g.kind === "double" ? 60 : 48];
      })
    );
    return {
      name: s.name,
      details: { ...details, aluminumDistributor: to, aluminumPanelHeight: nearest(aluminumHeights(s.name), nearest(aluminumHeights(s.ours), height)), aluminumPanelWidth: 6, aluminumColor: "Black", aluminumGateWidths: widths, aluminumGateExtras: {}, ...plain, aluminumGateShapes: Object.fromEntries(gates.filter((g) => isArched(name, details, g) && g.kind === "walk").map((g) => [g.id, "arch" as const])) },
      lost: [...(gates.some((g) => isArched(name, details, g) && g.kind === "double") ? ["that arched double gate"] : []), ...(hasLatch ? ["that latch"] : [])]
    };
  }
  const h = nearest(aluminumHeights(s.ours), height);
  const end = h === 54 ? "45" : String(h / 12);
  const lost: string[] = [];
  if (h !== height) lost.push(`${feet(height)} tall`);
  if (panelFeet(name, details) === 8) lost.push("8' panels");
  if (afdColor(s, details.aluminumColor) !== "Black") lost.push(afdColor(s, details.aluminumColor).toLowerCase());
  const widthOf = (g: Gate) => {
    const fits = s.ours === WALK_ONLY_48 ? [48] : [48, 60];
    const width = gateWidth(details, g);
    if (!fits.includes(width)) lost.push(`${width}" ${g.kind === "double" ? "double gate sides" : "walk gates"}`);
    return nearest(fits, width);
  };
  const options = (kind: GateKind) => gates.filter((g) => g.kind === kind).map((g) => `${kind}_${widthOf(g)}_${end}`);
  const [walk, double] = [options("walk"), options("double")];
  if (gates.some((g) => gateShape(s, details, g) !== "flat")) lost.push("arched or curved gates");
  if (gates.some((g) => gateExtras(s, details, g).length)) lost.push("those gate extras");
  if (hasLatch) lost.push("that latch");
  if (addOnsFor(s).some((a) => details.aluminumAddOns?.[a])) lost.push("those panel extras");
  if (details.aluminumCap && details.aluminumCap !== "flat" && capsFor(s).length) lost.push("those post caps");
  return {
    name: s.ours,
    details: { ...details, aluminumDistributor: to, aluminumPanelHeight: h, ...plain, ...(s.ours === WALK_ONLY_48 ? {} : { [optionsKey(s.ours, "walk")]: walk, [optionsKey(s.ours, "double")]: double }) },
    lost: [...new Set(lost)]
  };
}

// Weatherables', as in public/aluminum_pricing_form.csv.
function catalogKey(style: string, h: number, kind: AluminumKind) {
  const s = style.toUpperCase();
  const gate = gateParts(kind);
  if (gate) return `${s}_GATE_${gate[1].toUpperCase()}_${gate[2]}_${h === 54 ? "45" : h / 12}`;
  if (kind === "panel") return `ALU_PANEL_${s}_${h}`;
  return kind === "blankGate" ? `${s}_BLANK_GATE_POST_${h}` : `ALU_POST_${kind.toUpperCase()}_${s}_${h}`;
}
// The same part at each. Weatherables has no Terrier gates over 48".
export type AluminumMatch = { ours: { key: string; name: string; style: string }; theirs: AfdPart; theirStyle: string };
const MATCHED: AluminumKind[] = ["panel", ...POSTS, "walk48", "walk60", "double48", "double60"];
export const ALUMINUM_MATCHES: AluminumMatch[] = AFD_STYLES.filter((s) => s.ours).flatMap((s) =>
  OUR_HEIGHTS[s.ours!].flatMap((h) =>
    MATCHED.filter((kind) => s.ours !== WALK_ONLY_48 || !kind.endsWith("60")).map((kind) => ({ ours: { key: catalogKey(s.ours!, h, kind), name: partName(s.ours!, h, kind), style: s.ours! }, theirs: afdPart(s, h, kind), theirStyle: s.name }))
  )
);
// A gate of theirs, as an estimate looks it up.
export const wxGateKey = (style: string, h: number, kind: GateKind, width: number) => catalogKey(style, h, `${kind}${width}` as AluminumKind);
export const wxBlankPostKey = (style: string, h: number) => catalogKey(style, h, "blankGate");
export const wxPhoto = (style: string, which: "panel" | "installed") => `/style-thumbs/aluminum/wx/${style.toLowerCase()}_${which}.jpg`;
const matchByName = new Map(ALUMINUM_MATCHES.map((m) => [m.ours.name, m]));
// By the name of one of ours.
export const matchOf = (ourName: string) => matchByName.get(ourName);
export const panelName = (style: string, h: number) => partName(style, h, "panel");

// By key and by name, so either finds it. One with no price is left out.
export const AFD_PRICES: Record<string, number> = Object.fromEntries([...AFD_PARTS, ...WX_PARTS].flatMap((p) => (p.price === null ? [] : [[p.key, p.price], [p.name, p.price]])));

// Until a real price is typed over it.
export const ESTIMATED = "Estimated, confirm with them";
export function isEstimated(key: unknown, price: unknown) {
  const p = typeof key === "string" ? partByKey.get(listed(key)) : undefined;
  return Boolean(p?.isEstimate) && Math.abs(Number(price) - afdPriceIn(AFD_PRICES, key as string)) < 0.005;
}

// Everything a price is saved under on the Price Sheet.
export function sheetKeysOf(key: string) {
  const p = partByKey.get(listed(key));
  return p ? [p.key, p.name] : [key];
}
// And in an estimate, which looks Weatherables' up by catalog key.
export const estimateKeysOf = (key: string) => (matchOf(key) ? [key, matchOf(key)!.ours.key] : sheetKeysOf(key));
// The Price Sheet saves Weatherables' by name, but an estimate goes by catalog key.
export function withCatalogKeys(sheet: Record<string, number>): Record<string, number> {
  const out = { ...sheet };
  for (const { ours } of ALUMINUM_MATCHES) if (Number.isFinite(Number(sheet[ours.name] ?? NaN))) out[ours.key] = sheet[ours.name];
  return out;
}

export const afdJobPicture = (s: AfdStyle) => (s.isSimilar ? "" : afdImage(s));

// A fence saved from theirs while it still went by our name. The prices don't change.
export function withTheirNames(draft: any): any {
  const cards = Array.isArray(draft?.comboCards) ? draft.comboCards : [];
  const isOld = (c: any) => c?.fenceType === "aluminum" && c.materialsDetails?.aluminumDistributor === "afd" && c.selectedStyle?.name && !isAfdStyle(c.selectedStyle.name) && afdStyle(c.selectedStyle.name);
  const old = cards.filter(isOld);
  if (!old.length) return draft;
  const gatesOf = (c: any): Gate[] =>
    (Array.isArray(draft.segments) ? draft.segments : [])
      .filter((s: any) => s && !s.removed && (s.cardId ?? cards[0].id) === c.id && (s.gateType === "double" || s.gateType === "walk" || (s.gateType == null && s.gate)))
      .map((s: any) => ({ id: String(s.id), kind: s.gateType === "double" ? "double" : "walk" }));
  // What was typed on a line is saved under its key and name.
  const rename = (typed: any) =>
    typed && typeof typed === "object"
      ? Object.fromEntries(Object.entries(typed).map(([k, v]) => [isAfdKey(k) ? old.reduce((key: string, c: any) => key.replace(`__${c.selectedStyle.name.toLowerCase()} `, `__${afdStyle(c.selectedStyle.name)!.name.toLowerCase()} `), k) : k, v]))
      : typed;
  return {
    ...draft,
    takeoffUnitPriceOverrides: rename(draft.takeoffUnitPriceOverrides),
    takeoffQtyOverrides: rename(draft.takeoffQtyOverrides),
    comboCards: cards.map((c: any) => {
      if (!isOld(c)) return c;
      const s = afdStyle(c.selectedStyle.name)!;
      return { ...c, selectedStyle: { name: s.name, thumb: afdJobPicture(s) }, materialsDetails: switchAluminum(c.selectedStyle.name, c.materialsDetails, gatesOf(c), "afd")!.details };
    })
  };
}
