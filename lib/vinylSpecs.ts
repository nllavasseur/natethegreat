import type { Spec } from "@/lib/aluminumSpecs";
import { pickedCap } from "@/lib/vinylCaps";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { homesteadTall, isHomestead, isTallKnown } from "@/lib/homestead";
import { inches } from "@/lib/tape";
import { colorLabel, isMixed, mixParts, partColors } from "@/lib/vinylMix";
import { CROSS_BUCK, isRanchRail, vinylOptions, vinylPost, vinylStyleKey, type VinylParts, type VinylPostSize, type VinylTop } from "@/lib/weatherables";

// Sizes are from Weatherables' own "Master CAD" pages and install guide, read 2026-12-31. Anything they
// don't give is left out. Nothing here prices anything. In inches.
type Style = {
  kind: "privacy" | "semi" | "picket" | "pool" | "ranch";
  // Pickets in the order they repeat, and how many in a 6' and an 8' panel. Missing: they don't say.
  pickets: number[];
  counts?: [number, number];
  gap?: string;
  square?: boolean;
  bottom?: number;
  top?: "lattice" | "black spindles" | "spindles" | "grid" | "scalloped spindles" | "straight pickets";
  // A rail through the middle at every height.
  hasMiddle?: boolean;
  shape?: "scalloped" | "stepped";
  sideways?: boolean;
  rails?: number;
  slope?: string;
  // Homestead's. gapIn: between pickets. rows: rails running sideways, by height. how: for the spec sheet.
  gapIn?: number;
  rows?: Record<number, number>;
  isPlanks?: boolean;
  isOverlapped?: boolean;
  isCross?: boolean;
  noMiddle?: boolean;
  how?: { rails: string; pickets?: string; metal?: string };
};
const six: [number, number] = [11, 15];
const wide: [number, number] = [6, 8];
const STYLES: Record<string, Style> = {
  Savannah: { kind: "privacy", pickets: [6], counts: six, slope: `5" over 8'` },
  Pembroke: { kind: "privacy", pickets: [11.3], counts: wide },
  Augusta: { kind: "privacy", pickets: [6], counts: six, hasMiddle: true, slope: `4" over 8'` },
  Ashton: { kind: "privacy", pickets: [6], counts: six, top: "lattice", slope: `4" over 8'` },
  Glenshire: { kind: "privacy", pickets: [11.3], counts: wide, top: "lattice", slope: `2" over 8'` },
  Bradford: { kind: "privacy", pickets: [6], counts: six, top: "black spindles" },
  Tuscany: { kind: "privacy", pickets: [11.3], counts: wide, top: "black spindles" },
  Mason: { kind: "privacy", pickets: [6], counts: six, top: "spindles" },
  Calgary: { kind: "privacy", pickets: [11.3], counts: wide, top: "spindles" },
  Scottsdale: { kind: "privacy", pickets: [6], counts: six, top: "grid" },
  Gideon: { kind: "privacy", pickets: [11.3], counts: wide, top: "grid" },
  Halifax: { kind: "privacy", pickets: [6], counts: six, top: "scalloped spindles" },
  Dora: { kind: "privacy", pickets: [11.3], counts: wide, top: "scalloped spindles", slope: `2" over 8'` },
  Huntington: { kind: "semi", pickets: [3], counts: [17, 24], gap: `7/8"` },
  Davenport: { kind: "semi", pickets: [3, 1.5], counts: [21, 29], gap: `7/8"` },
  Glendale: { kind: "semi", pickets: [6], counts: [10, 13], gap: `7/8"` },
  Alden: { kind: "semi", pickets: [3, 6], counts: [13, 17], gap: `7/8"` },
  Meridian: { kind: "semi", pickets: [6], counts: [10, 13], gap: `7/8"`, top: "lattice" },
  Everglade: { kind: "semi", pickets: [3], counts: [15, 15], sideways: true },
  Plymouth: { kind: "picket", pickets: [3], counts: six, gap: `3"`, bottom: 5.5 },
  Hampshire: { kind: "picket", pickets: [3], counts: six, gap: `3"`, bottom: 5.5, shape: "scalloped" },
  Chelsea: { kind: "picket", pickets: [3], counts: six, gap: `3"` },
  Ellington: { kind: "picket", pickets: [3], counts: six, gap: `3"`, shape: "scalloped" },
  Provincetown: { kind: "picket", pickets: [3], counts: [14, 19], gap: `1.7"` },
  Richmond: { kind: "picket", pickets: [3], counts: [14, 19], gap: `1.7"`, shape: "scalloped" },
  Abbington: { kind: "picket", pickets: [1.5], counts: [13, 17], gap: `3.6"` },
  Stratford: { kind: "picket", pickets: [1.5], gap: `3.7"`, shape: "scalloped", slope: `10" over 8'` },
  Hartford: { kind: "picket", pickets: [1.5], counts: [21, 28], gap: `1.7"` },
  Barrington: { kind: "picket", pickets: [1.5], counts: [21, 28], gap: `1.7"`, shape: "scalloped" },
  Monterey: { kind: "picket", pickets: [1.5], counts: [19, 25], square: true, bottom: 6 },
  Classic: { kind: "picket", pickets: [1.5], counts: [19, 25], square: true, bottom: 6, shape: "stepped" },
  Neptune: { kind: "pool", pickets: [1.5], counts: [13, 17], gap: `3.7"` },
  Williamsport: { kind: "pool", pickets: [1.5], counts: [21, 28], gap: `1.7"` },
  Captiva: { kind: "pool", pickets: [3], counts: [10, 13], gap: `3.7"` },
  Crestview: { kind: "pool", pickets: [3], counts: [14, 19], gap: `1.7"` },
  Hanover: { kind: "pool", pickets: [3], counts: [18, 25], gap: `0.6"` },
  Atlantis: { kind: "pool", pickets: [1.5, 3], counts: [11, 15], gap: `3.7"` },
  Sarasota: { kind: "pool", pickets: [1.5, 3], counts: [17, 23], gap: `1.7"` },
  "2 Rail Horse": { kind: "ranch", pickets: [], rails: 2 },
  "3 Rail Horse": { kind: "ranch", pickets: [], rails: 3 },
  "4 Rail Horse": { kind: "ranch", pickets: [], rails: 4 },
  // They only sell it by custom quote, so there's no price. From their product page: 7' posts, 16' rails and 8.2' diagonals.
  [CROSS_BUCK]: { kind: "ranch", pickets: [], rails: 2, isCross: true },
  ...homestead()
};
// From the style pages on homesteadvinyl.com, read 2027-01-02.
function homestead(): Record<string, Style> {
  const pocket = `1 1/2" x 5 1/2" pocket rails`;
  const topped = `2" x 3 1/2" top, 1 1/2" x 5 1/2" for the rest`;
  const metal = "In the bottom rail";
  const picket = (size: number, gapIn: number, more: Partial<Style> = {}): Style => ({ kind: "picket", pickets: [size], gapIn, gap: `${gapIn}"`, noMiddle: true, how: { rails: `2" x 3 1/2" top and bottom`, metal: `${metal}, 4' and 5' tall`, pickets: `7/8" x ${inches(size)}` }, ...more });
  const closed = (size: number, gapIn: number) => picket(size, gapIn, { kind: "pool" });
  const rail = (rails: number, more: Partial<Style> = {}): Style => ({ kind: "ranch", pickets: [], rails, how: { rails: `1 1/2" x 5 1/2", ribbed` }, ...more });
  const board = `7/8" x 6", tongue and groove`;
  return {
    "Homestead Premium Privacy": { kind: "privacy", pickets: [6], counts: six, how: { rails: pocket, metal, pickets: board } },
    "Homestead Classic Privacy": { kind: "privacy", pickets: [11.3], counts: wide, how: { rails: pocket, metal, pickets: `7/8" x 11.3", tongue and groove` } },
    "Homestead Horizontal Privacy": { kind: "privacy", pickets: [6], isPlanks: true, how: { rails: pocket, metal, pickets: `${board}, running sideways` } },
    "Homestead Lattice Privacy": { kind: "privacy", pickets: [6], counts: six, top: "lattice", how: { rails: topped, metal, pickets: `7/8", tongue and groove` } },
    "Homestead Closed Picket Privacy": { kind: "privacy", pickets: [6], counts: six, top: "spindles", how: { rails: topped, metal, pickets: `7/8", tongue and groove` } },
    "Homestead Straight Picket Privacy": { kind: "privacy", pickets: [6], counts: six, top: "straight pickets", how: { rails: topped, metal, pickets: board } },
    "Homestead Scalloped Picket Privacy": { kind: "privacy", pickets: [6], counts: six, top: "scalloped spindles", how: { rails: topped, metal, pickets: board } },
    "Homestead Semi-Privacy": { kind: "semi", pickets: [6], gapIn: 0.5, noMiddle: true, how: { rails: `1 1/2" x 5 1/2" top and bottom`, metal, pickets: `7/8" x 6", 1/2" apart` } },
    "Homestead Shadowbox": { kind: "semi", pickets: [6], isOverlapped: true, how: { rails: `4" x 4" top and bottom, and a middle one at 6'`, pickets: `7/8" x 6", overlapped on both sides` } },
    "Homestead Horizontal Semi-Privacy": { kind: "semi", pickets: [], rows: { 4: 7, 5: 9, 6: 11 }, how: { rails: `1 1/2" x 5 1/2", 1" apart` } },
    "Homestead Pool Picket": picket(1.5, 2.875, { kind: "pool", how: { rails: `2" x 3 1/2" top and bottom`, metal: "In the bottom rail and every picket", pickets: `7/8" x 1 1/2"` } }),
    "Homestead 2 Rail": rail(2), "Homestead 3 Rail": rail(3), "Homestead 4 Rail": rail(4), "Homestead Crossbuck": rail(2, { isCross: true, how: { rails: `(4) 1 1/2" x 5 1/2", ribbed. Cut to fit at the job` } }),
    "Homestead Straight Picket 255": picket(1.5, 3.69), "Homestead Straight Picket 260": picket(1.5, 1.7), "Homestead Straight Picket 235": picket(3, 2.94), "Homestead Straight Picket 240": picket(3, 1.7),
    "Homestead Scalloped Picket 370": picket(1.5, 1.7, { shape: "scalloped" }), "Homestead Scalloped Picket 245": picket(3, 2.94, { shape: "scalloped" }), "Homestead Scalloped Picket 250": picket(3, 1.75, { shape: "scalloped" }),
    "Homestead Closed Picket 215": closed(1.5, 3.69), "Homestead Closed Picket 220": closed(1.5, 1.7), "Homestead Closed Picket 225": closed(3, 2.94), "Homestead Closed Picket 230": closed(3, 1.75)
  };
}
const known = (name: string) => STYLES[name === "Agusta" ? "Augusta" : name];
export const VINYL_STYLES = Object.keys(STYLES);
export const vinylTopKind = (name: string) => known(name)?.top;
export const hasVinylSpec = (name: string) => Boolean(known(name));

const PHOTOS = ["savannah", "pembroke", "glenshire", "halifax", "tuscany", "dora", "calgary", "gideon", "ashton", "augusta", "bradford", "mason", "scottsdale"];
// Only the ones that are really here. The rest are drawn.
export function vinylPhoto(name: string) {
  const key = name === "Agusta" ? "augusta" : name.toLowerCase().replace(/\s+/g, "-");
  if (PHOTOS.includes(key)) return `/${key}.jpg`;
  return key === "glendale" || key === "3-rail-horse" ? `/style-thumbs/vinyl/brochure/styles/${key}.jpg` : "";
}

export type VinylPick = { color: string; height: number; width: number; postSize: VinylPostSize; top: VinylTop; parts?: VinylParts; cap?: string };
export const vinylPick = (d: Partial<MaterialsDetails>): VinylPick => ({ color: String(d.vinylColor || "White"), height: Number(d.vinylPanelHeightFt) || 6, width: Number(d.vinylPanelWidthFt) || 6, postSize: d.vinylPostSize === 4 ? 4 : 5, top: d.vinylTop === "Dogear" ? "Dogear" : "Spade", ...(d.vinylParts && Object.keys(d.vinylParts).length ? { parts: d.vinylParts } : {}), ...(d.vinylCap && d.vinylCap !== "Pyramid" ? { cap: d.vinylCap } : {}) });
export function usualPick(name: string, height?: number): VinylPick {
  const { heights } = vinylOptions(vinylStyleKey(name), "White", 0);
  const h = height ?? (heights.includes(6) ? 6 : heights.includes(4) ? 4 : heights[0]);
  const { widths } = vinylOptions(vinylStyleKey(name), "White", h);
  return { color: "White", height: h, width: widths.at(-1) ?? 8, postSize: 5, top: "Spade" };
}
export const vinylHeights = (name: string) => (isRanchRail(name) ? [] : vinylOptions(vinylStyleKey(name), "White", 0).heights);

// Nate's rule, and what they recommend too.
export const OFF_GROUND = 2;
const RAIL = 5.5;
const SMALL_RAIL = 3.5;

// From the top of the panel down. exact: they give enough to know where it goes.
export type VinylBuild = { style: Style; tall: number; across: number; post: number; postLength: number; depth: [number, number]; rails: Array<{ at: number; high: number; exact: boolean; what: string }>; opening: number };
export function vinylBuild(name: string, p: VinylPick): VinylBuild {
  const style = known(name);
  const isTheirs = isHomestead(name);
  const tall = isTheirs ? homesteadTall(name, p.height) : p.height * 12;
  const post = vinylPost(vinylStyleKey(name, p.top), p.parts?.post || p.color, p.height, p.postSize);
  const length = post.length ?? 0;
  const rails: VinylBuild["rails"] = [];
  let opening = 0;
  if (style.rows) {
    for (let i = 0; i < style.rows[p.height]; i++) rails.push({ at: i * (RAIL + 1), high: RAIL, exact: false, what: "" });
  } else if (style.isOverlapped) {
    for (const at of [0, ...(p.height >= 6 ? [(tall - SMALL_RAIL) / 2] : []), tall - SMALL_RAIL]) rails.push({ at, high: SMALL_RAIL, exact: false, what: "" });
  } else if (style.isCross) {
    for (const at of [0, 34]) rails.push({ at, high: RAIL, exact: false, what: "" });
  } else if (style.kind === "ranch") {
    for (let i = 0; i < style.rails!; i++) rails.push({ at: i * (style.rails === 4 ? 14 : 16.5), high: RAIL, exact: false, what: "" });
  } else if (style.top) {
    opening = style.top === "grid" ? 13.25 : 9;
    const field = style.top === "scalloped spindles" || style.top === "straight pickets" ? tall - (p.height === 7 ? 31 : p.height === 5 ? 31.5 : 32.5) : style.top === "grid" ? tall - 27.75 : tall - 23.5;
    const middle = tall - RAIL - field - RAIL;
    rails.push({ at: middle - opening - SMALL_RAIL, high: SMALL_RAIL, exact: false, what: "top of the top rail" });
    rails.push({ at: middle, high: RAIL, exact: true, what: "top of the rail under the open part" });
    if (p.height >= 8) rails.push({ at: middle + RAIL + (field - RAIL) / 2, high: RAIL, exact: true, what: "top of the middle rail" });
    rails.push({ at: tall - RAIL, high: RAIL, exact: true, what: "top of the bottom rail" });
  } else if (style.kind === "privacy" || style.kind === "semi") {
    rails.push({ at: 0, high: RAIL, exact: true, what: "top of the top rail" });
    if (style.kind === "semi" && !style.sideways && !style.noMiddle) rails.push({ at: tall * 0.27, high: SMALL_RAIL, exact: false, what: "" });
    if (style.hasMiddle || ((name === "Pembroke" || name === "Homestead Premium Privacy") && p.height >= 7)) rails.push({ at: (tall - RAIL) / 2, high: RAIL, exact: true, what: "top of the middle rail" });
    rails.push({ at: tall - RAIL, high: RAIL, exact: true, what: "top of the bottom rail" });
  } else {
    const bottom = style.bottom ?? SMALL_RAIL;
    rails.push({ at: style.kind === "pool" ? 0 : style.shape ? 11 : 7, high: SMALL_RAIL, exact: false, what: "" });
    if (style.kind === "pool" && p.height >= 5 && !style.noMiddle) rails.push({ at: tall * 0.45, high: SMALL_RAIL, exact: false, what: "" });
    rails.push({ at: tall - bottom - (bottom === SMALL_RAIL ? 2 : 0), high: bottom, exact: false, what: "" });
  }
  if (isTheirs) {
    // Only the bottom rail of a plain panel is sure, where the height is.
    const isSure = isTallKnown(name, p.height) && style.kind === "privacy" && p.height <= 6;
    rails.forEach((r, i) => (r.exact = isSure && i > 0 && i === rails.length - 1));
    // Their sheet has 2" of post above the top rail.
    const down = style.kind === "ranch" ? (length <= 60 ? 24 : 30) : Math.max(0, length - tall - OFF_GROUND - 2);
    return { style, tall, across: p.width * 12, post: post.size, postLength: length, depth: [down, down], rails, opening };
  }
  // At least 30" down; no more than the post has once the panel's 2" up.
  const least = p.height >= 8 ? 40 : 30;
  const most = Math.max(least, Math.min(p.height >= 8 ? 42 : 36, length - tall - OFF_GROUND));
  return { style, tall, across: name === CROSS_BUCK ? 96 : p.width * 12, post: post.size, postLength: length, depth: style.kind === "ranch" ? [30, 36] : [least, most], rails, opening };
}

const TOPS: Record<NonNullable<Style["top"]>, string> = { "straight pickets": `7/8" x 1 1/2" pickets, open`, lattice: `Lattice, 9" opening`, "black spindles": `Black spindles, 9" opening`, spindles: `7/8" x 1 1/2" spindles, 9" opening`, grid: `1 1/4" spindles with two rails across, 13 1/4" opening`, "scalloped spindles": `7/8" x 1 1/2" spindles, scalloped, through the top rail` };

export function vinylSpec(name: string, p: VinylPick): Spec {
  if (isHomestead(name)) return homesteadSpec(name, p);
  const b = vinylBuild(name, p);
  const { style: s } = b;
  const isRanch = s.kind === "ranch";
  const mixed = isMixed(name, p.color, p.parts);
  const rows: Spec["rows"] = [];
  const add = (label: string, value: string | false | undefined) => value && rows.push([label, value]);
  const count = s.counts?.[p.width === 8 ? 1 : 0];
  add("Panel", s.isCross ? `Crossbuck, ${p.color.toLowerCase()}` : isRanch ? `${p.width}' wide, ${s.rails} rails` : `${p.height}' high x ${p.width}' wide${mixed ? "" : `, ${p.color.toLowerCase()}`}`);
  if (mixed) mixParts(name).forEach(([part, label]) => add(colorLabel(label), partColors(p.color, p.parts)[part]));
  if (!isRanch) {
    add("Bottom rail", `${inches(OFF_GROUND)} off the ground`);
    add("Top of panel", `${inches(b.tall + OFF_GROUND)} off the ground`);
    b.rails.filter((r) => r.exact && r.at > 0).forEach((r, i) => add(i ? "" : "Down from the top of the panel", `${inches(r.at)} to the ${r.what}`));
  }
  add("Posts", b.postLength > 0 && `${b.post}x${b.post} x ${b.postLength}"`);
  add("Post depth", b.depth[0] === b.depth[1] ? `${inches(b.depth[0])} in the ground` : `${inches(b.depth[0])} to ${inches(b.depth[1])} in the ground`);
  add("Hole", `${b.post === 5 ? 12 : 10}" across. Concrete to 3" below the grass`);
  add("Post spacing", `${b.across / 12}', center to center`);
  if (isRanch) {
    add("Rails", s.isCross ? `1 1/2" x 5 1/2": 16' ones along the top and bottom, and two 8.2' ones crossing in each section` : `1 1/2" x 5 1/2"${s.rails === 3 ? `, 11" apart` : ""}`);
  } else {
    const main = s.sideways ? `2" x 6" top and bottom, 1 3/4" x 3 1/2" upright in the middle` : s.kind === "pool" ? `2" x 3 1/2"` : s.kind === "picket" ? `2" x 3 1/2" top, ${s.bottom === 6 ? `2" x 6"` : s.bottom ? `1 1/2" x 5 1/2"` : `2" x 3 1/2"`} bottom` : s.top ? `2" x 3 1/2" top, 1 1/2" x 5 1/2" for the rest` : `1 1/2" x 5 1/2"${s.kind === "semi" ? `, 2" x 3 1/2" middle` : ""}`;
    add("Rails", main);
    add("Metal", s.hasMiddle || (name === "Pembroke" && p.height >= 7) ? "In all three rails" : name === "Plymouth" || name === "Hampshire" ? "In the bottom rail of 8' panels" : "In the bottom rail");
    const width = s.pickets.map(inches).join(" and ");
    const size = s.square ? `1 1/2" square` : `7/8" x ${width}`;
    add("Pickets", `${count ? `(${count}) ` : ""}${size}${s.kind === "privacy" ? ", tongue and groove" : s.sideways ? ", running sideways" : ""}${s.gap ? `, ${s.gap} apart` : ""}`);
    if (s.kind === "picket") add("Picket top", s.square ? "" : p.top === "Dogear" ? "Dogear" : "Spade");
    add("Shape", s.shape === "scalloped" ? "Scalloped, lower in the middle" : s.shape === "stepped" ? "Steps down from the posts" : "");
    add("Top section", s.top && TOPS[s.top]);
  }
  add("Slope", s.slope && `Follows up to ${s.slope}`);
  add("Post caps", !isRanch && Boolean(p.cap) && capName(name, p));
  add("Over 6' tall", p.height > 6 && `Fill or stiffen each post to at least 22" above the ground`);
  return { title: name, rows, note: s.isCross ? "Weatherables prices crossbuck by custom quote, so get theirs and type it in. They don't list how high the rails sit." : isRanch ? "How high the bottom rail sits isn't on their sheet, so check that one." : undefined };
}

// The one that was picked, or the standard one when it doesn't come that way.
export const vinylCap = (name: string, p: VinylPick) => pickedCap(name, vinylBuild(name, p).post === 4 ? 4 : 5, partColors(p.color, p.parts).cap, p.cap);
const capName = (name: string, p: VinylPick) => { const c = vinylCap(name, p); return c ? `${c.group === "solar" ? "Solar " : c.group === "wired" ? "Low voltage " : ""}${c.name}` : ""; };

// Only what they publish. What they leave out is said, not filled in.
function homesteadSpec(name: string, p: VinylPick): Spec {
  const b = vinylBuild(name, p);
  const { style: s } = b;
  const isRanch = s.kind === "ranch";
  const isKnown = isTallKnown(name, p.height);
  const colors = partColors(p.color, p.parts);
  const isShort = !isRanch && b.depth[0] < 30;
  const rows: Spec["rows"] = [
    ["Panel", isRanch ? `${s.isCross ? "Crossbuck" : `${s.rails} rails`}, ${p.color.toLowerCase()}` : `${p.height}' high x ${p.width}' wide, ${p.color.toLowerCase()}`],
    ...(isMixed(name, p.color, p.parts) ? ([["Posts and caps", `${colors.post}, ${colors.cap} caps`]] as Spec["rows"]) : []),
    ...(p.cap ? ([["Post caps", capName(name, p)]] as Spec["rows"]) : []),
    ...(isKnown ? ([["Real height", `${inches(b.tall)}, so the top is ${inches(b.tall + OFF_GROUND)} off the ground`]] as Spec["rows"]) : []),
    ...b.rails.filter((r) => r.exact).map((r): Spec["rows"][number] => ["Down from the top of the panel", `${inches(r.at)} to the ${r.what}`]),
    ["Posts", `${b.post}x${b.post} x ${b.postLength}"`],
    ...(isRanch ? [] : ([["Post depth", `About ${inches(b.depth[0])} in the ground${isShort ? `. That's the longest they list for this one, so ask for longer if you want 30" or more` : ""}`]] as Spec["rows"])),
    ["Hole", `${b.post === 5 ? 10 : 8}" across`],
    ["Post spacing", s.isCross ? `93", center to center` : `About ${p.width}', center to center`],
    ["Rails", s.how!.rails],
    ...(s.how!.metal ? ([["Metal", s.how!.metal]] as Spec["rows"]) : []),
    ...(s.how!.pickets ? ([["Pickets", `${s.how!.pickets}${s.gap ? `, ${s.gap} apart` : ""}`]] as Spec["rows"]) : []),
    ...(s.kind === "picket" && s.pickets[0] === 3 ? ([["Picket top", p.top === "Dogear" ? "Dogear" : "Spade"]] as Spec["rows"]) : []),
    ...(s.top ? ([["Top section", s.top === "lattice" ? "Lattice" : s.top === "scalloped spindles" ? `1 1/2" pickets, scalloped` : s.top === "spindles" ? `1 1/2" pickets under a rail` : `1 1/2" pickets, open`]] as Spec["rows"]) : [])
  ];
  return { title: name, rows, note: isRanch ? "They don't list how high the rails sit, so check that." : isKnown ? undefined : "They don't list the exact panel height, so measure one before you set posts." };
}

export type VinylJob = { name: string; pick: VinylPick };
export function vinylJobs(builds: Array<{ fenceType?: unknown; style?: unknown; details?: unknown }>): VinylJob[] {
  const jobs = new Map<string, VinylJob>();
  for (const { fenceType, style, details } of builds) {
    const name = String(style || "");
    if (fenceType !== "vinyl" || !hasVinylSpec(name)) continue;
    const pick = vinylPick((details ?? {}) as Partial<MaterialsDetails>);
    const key = JSON.stringify([name, pick]);
    jobs.set(key, { name, pick });
  }
  return [...jobs.values()];
}
