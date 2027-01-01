import { homesteadPostColors, isHomestead, isHomesteadRail, otherMakers, VINYL_DISTRIBUTORS, vinylMaker, type VinylDistributor } from "@/lib/homestead";
import { pickedCap, usualCap } from "@/lib/vinylCaps";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { VINYL_STYLES, vinylTopKind } from "@/lib/vinylSpecs";
import { CROSS_BUCK, isRanchRail, mainColor, nearestVinylSize, trimColor, vinylCapLine, vinylGateLine, vinylGateWidth, vinylGateWidths, vinylOptions, vinylPanelLine, vinylPostLine, vinylStyleKey, type VinylGateKind, type VinylLine, type VinylPart, type VinylParts } from "@/lib/weatherables";

// A vinyl fence with its parts in different colors. Posts and caps are sold by the piece in every color, so
// those are catalog prices. Weatherables makes mixed panels to order (weatherables.com/pages/customs) and
// doesn't publish what they cost.
export const MIX_COLORS = ["White", "Tan", "Khaki", "Gray", "Black", "Cedar woodgrain", "Coastal gray woodgrain"];
export const CUSTOM_PHONE = "614-771-4805";

// Homestead only sells panels in the colors they list. Their posts and caps are separate, at catalog prices.
export const mixColors = (name: string, height: number) => (isHomestead(name) ? homesteadPostColors(name, height) : MIX_COLORS);

export function mixParts(name: string): Array<[VinylPart, string]> {
  if (isHomestead(name)) return [["post", "Posts"], ["cap", "Post caps"]];
  const top = vinylTopKind(name);
  return [
    ["post", "Posts"],
    ["cap", "Post caps"],
    ["rail", "Rails"],
    ...(isRanchRail(name) ? [] : [["picket", "Pickets"] as [VinylPart, string]]),
    // Black spindles are metal, and only come black.
    ...(top && top !== "black spindles" ? [["top", top === "lattice" ? "Lattice" : "Spindles"] as [VinylPart, string]] : [])
  ];
}
// What a part is called on a spec sheet.
export const colorLabel = (label: string) => `${label === "Post caps" ? "Cap" : label.replace(/s$/, "")} color`;
// Styles sold only in white stay white.
export const canMix = (name: string) => vinylOptions(vinylStyleKey(name), "White", 0).colors.length > 1;

// What color each part is. Parts that weren't picked go with the fence, and caps go with the posts.
export function partColors(color: string, parts: VinylParts | undefined): Record<VinylPart, string> {
  const main = mainColor(color);
  const trim = trimColor(color);
  const post = parts?.post || trim;
  return { picket: parts?.picket || main, rail: parts?.rail || trim, top: parts?.top || parts?.picket || main, post, cap: parts?.cap || parts?.post || trim };
}

const PANEL_PARTS: VinylPart[] = ["picket", "rail", "top"];
const words = (name: string, colors: Record<VinylPart, string>, only: (p: VinylPart) => boolean) => mixParts(name).filter(([p]) => only(p)).map(([p, label]) => `${colors[p]} ${label.toLowerCase()}`).join(", ");

// Whether it's really a mix: every part picked the same color is just that color.
export function isMixed(name: string, color: string, parts: VinylParts | undefined) {
  if (!parts || !canMix(name)) return false;
  const [now, usual] = [partColors(color, parts), partColors(color, undefined)];
  return mixParts(name).some(([p]) => now[p] !== usual[p]);
}
export const mixText = (name: string, color: string, parts: VinylParts | undefined) => words(name, partColors(color, parts), () => true);

// How much more a color costs than white, from the one style that comes in all of them.
const savannah = (color: string) => vinylPanelLine("Savannah", color, 6, 8).price;
// Gates go up by less than panels do. The woodgrains and black come in their own widths, close to the 48" one.
const savannahGate = (color: string) => vinylGateLine("Savannah", color, 6, nearestGate("Savannah", color), "walk").price;
const nearestGate = (style: string, color: string) => vinylGateWidth(vinylGateWidths(style, color, 6, "walk"), 48);

export type MixLine = VinylLine & { isEstimate?: boolean };
export function mixLines(name: string, d: Pick<MaterialsDetails, "vinylColor" | "vinylPanelHeightFt" | "vinylPanelWidthFt" | "vinylTop"> & { vinylParts?: VinylParts }) {
  const color = String(d.vinylColor || "White");
  const key = vinylStyleKey(name, d.vinylTop);
  const [height, width] = [Number(d.vinylPanelHeightFt) || 6, Number(d.vinylPanelWidthFt) || 6];
  const colors = partColors(color, canMix(name) ? d.vinylParts : undefined);
  const isRanch = isRanchRail(name);
  // Ranch rail panels come with their posts.
  const inPanel = mixParts(name).map(([p]) => p).filter((p) => isRanch || PANEL_PARTS.includes(p));
  const inGate = inPanel.filter((p) => PANEL_PARTS.includes(p));
  // A mix they sell as one color, like cedar with black rails, is that one.
  const stock = (used: VinylPart[]) => [color, ...vinylOptions(key, color, height).colors].find((c) => used.every((p) => partColors(c, undefined)[p] === colors[p]));
  const line = (used: VinylPart[], at: (c: string) => VinylLine, usual: (c: string) => number, custom: string): MixLine => {
    const sold = stock(used);
    if (sold && (sold === color || at(sold).price)) return at(sold);
    // The dearest color in it. Where the style doesn't come in that color, by how much more that color usually is.
    const base = at(color).price;
    // A post and cap that come with the panel only change it by what they cost.
    const loose = (c: string, capColor: string) => vinylPostLine("line", 5, 84, c).price + vinylCapLine(5, capColor).price;
    const extra = used.includes("post") ? Math.max(0, loose(colors.post, colors.cap) - loose(colors.rail, colors.rail)) : 0;
    const price = base ? extra + Math.max(...used.filter((p) => PANEL_PARTS.includes(p)).map((p) => at(colors[p]).price || (base * usual(colors[p])) / usual(color))) : 0;
    return { name: custom, price: Math.round(price * 100) / 100, isEstimate: price > 0 };
  };
  const isCustom = (used: VinylPart[]) => !stock(used);
  return {
    colors,
    isCustomPanel: isCustom(inPanel),
    panel: line(inPanel, (c) => vinylPanelLine(key, c, height, width), savannah, `Vinyl ${key} custom panel ${isRanch ? "" : `${height}' x `}${width}' ${words(name, colors, (p) => inPanel.includes(p))}${isRanch ? ", post and cap included" : ""}`),
    gate: (wide: number | undefined, kind: VinylGateKind) => line(inGate, (c) => vinylGateLine(key, c, height, wide, kind), savannahGate, `Vinyl ${key} ${kind} gate ${wide ? `${wide}" x ` : ""}${height}' custom ${words(name, colors, (p) => inGate.includes(p))}`)
  };
}

type FenceDetails = Parameters<typeof mixLines>[1] & { vinylGateWidths?: Record<string, number>; vinylGateStyles?: Record<string, string> };
export type FenceGate = { id: string; kind: VinylGateKind };
const isSameStyle = (a: string, b: string) => vinylStyleKey(a) === vinylStyleKey(b);

// A gate in any style, in the fence's colors. Null when that style has no gate this tall, or only comes in white.
function gateIn(style: string, fence: string, d: FenceDetails, kind: VinylGateKind) {
  const height = Number(d.vinylPanelHeightFt) || 6;
  const color = String(d.vinylColor || "White");
  const key = vinylStyleKey(style, d.vinylTop);
  const own = mixLines(fence, d);
  if (isSameStyle(style, fence)) return { widths: vinylGateWidths(key, color, height, kind), line: own.gate };
  const { picket, rail, top } = own.colors;
  // Theirs comes in the fence's color or not at all.
  if (isHomestead(style)) {
    const widths = vinylGateWidths(key, color, height, kind);
    return widths.length ? { widths, line: mixLines(style, d).gate } : null;
  }
  if (!canMix(style) && [picket, rail, top].some((c) => c !== "White")) return null;
  const base = vinylGateWidths(key, color, height, kind).length ? color : "White";
  const widths = vinylGateWidths(key, base, height, kind);
  return widths.length ? { widths, line: mixLines(style, { ...d, vinylColor: base, vinylParts: { picket, rail, top } }).gate } : null;
}

// The gate on one stretch. missing: the style that was picked, when it doesn't come the way the fence is now.
export function fenceGate(fence: string, d: FenceDetails, { id, kind }: FenceGate) {
  const wanted = d.vinylGateStyles?.[id];
  const other = wanted && !isSameStyle(wanted, fence) ? gateIn(wanted, fence, d, kind) : null;
  const { widths, line } = other ?? gateIn(fence, fence, d, kind)!;
  const width = vinylGateWidth(widths, d.vinylGateWidths?.[id]);
  return { style: other ? wanted! : fence, isOther: Boolean(other), missing: wanted && !other && !isSameStyle(wanted, fence) ? wanted : "", widths, width, line: line(width, kind), lineAt: (w: number) => line(w, kind) };
}

// Every style this gate could be, the fence's own first.
export function gateChoices(fence: string, d: FenceDetails, gate: FenceGate) {
  return [fence, ...VINYL_STYLES.filter((s) => !isSameStyle(s, fence) && !isRanchRail(s) && s !== CROSS_BUCK && isHomestead(s) === isHomestead(fence) && !isHomesteadRail(s))].flatMap((style) => {
    const g = gateIn(style, fence, d, gate.kind);
    const width = g && vinylGateWidth(g.widths, d.vinylGateWidths?.[gate.id]);
    return g && width ? [{ style, width, line: g.line(width, gate.kind) }] : [];
  });
}

// The same fence from the other distributor, or the closest they make. lost: what had to change. Null when they have nothing like it.
export function switchVinyl<D extends Partial<MaterialsDetails>>(name: string, d: D, to: VinylDistributor): { name: string; details: D; lost: string[] } | null {
  if (VINYL_DISTRIBUTORS[to] === vinylMaker(name)) return { name, details: { ...d, vinylDistributor: to }, lost: [] };
  const next = otherMakers(name);
  if (!next) return null;
  const want = { color: String(d.vinylColor || "White"), height: Number(d.vinylPanelHeightFt) || 6, width: Number(d.vinylPanelWidthFt) || 6 };
  const size = nearestVinylSize(vinylStyleKey(next, d.vinylTop), want);
  const lost = [...(size.color !== want.color ? [want.color.toLowerCase()] : []), ...(size.height !== want.height ? [`${want.height}' tall`] : []), ...(size.width !== want.width ? [`${want.width}' panels`] : [])];
  const has = mixColors(next, size.height);
  // Posts and caps come loose from both. Mixed panels only come from Weatherables.
  const parts = Object.fromEntries(Object.entries(d.vinylParts ?? {}).filter(([p, c]) => (p === "post" || p === "cap") && has.includes(c!))) as VinylParts;
  if (Object.keys(d.vinylParts ?? {}).length > Object.keys(parts).length) lost.push("those mixed colors");
  const capAt = (maker: string, c: string) => pickedCap(maker, d.vinylPostSize === 4 ? 4 : 5, parts.cap || parts.post || c, d.vinylCap)?.type;
  if (d.vinylCap && capAt(name, want.color) === d.vinylCap && d.vinylCap !== usualCap(name) && capAt(next, size.color) !== d.vinylCap) lost.push("those post caps");
  // Each gate in the closest style to what it was, at the usual width: they don't measure gates the same way.
  const gates = Object.fromEntries(Object.entries(d.vinylGateStyles ?? {}).flatMap(([id, s]) => (otherMakers(s) ? [[id, otherMakers(s)!]] : [])));
  return { name: next, lost, details: { ...d, vinylDistributor: to, vinylColor: size.color, vinylPanelHeightFt: size.height, vinylPanelWidthFt: size.width, vinylParts: parts, vinylGateStyles: gates, vinylGateWidths: {} } };
}
