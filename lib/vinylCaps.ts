import { capTypes, capPack, homesteadCapLine, isHomestead } from "@/lib/homestead";
import { capStylesFor, trimColor, vinylCapLine, type VinylLine, type VinylPostSize } from "@/lib/weatherables";

// Every post cap each maker sells for a 4x4 or 5x5 post, and the one a fence has.
export type CapGroup = "plain" | "solar" | "wired";
export type CapChoice = { type: string; name: string; group: CapGroup; line: VinylLine; pack: number };
export const usualCap = (style: string) => (isHomestead(style) ? "Pyramid" : "External");
const nameOf = (type: string) => (type === "External" ? "External (standard)" : type === "Pyramid" ? "Pyramid (standard)" : type.replace(/^(Solar|Low Voltage) /, "").replace(/ (halo|downward)$/, (_, way) => (way === "halo" ? ", light all around" : ", light shines down")));
export function capChoices(style: string, size: VinylPostSize, color: string): CapChoice[] {
  const c = trimColor(color);
  const types: readonly string[] = isHomestead(style) ? capTypes(size, c) : capStylesFor(size, c);
  return types.map((type) => ({ type, name: nameOf(type), group: /^Solar/.test(type) ? "solar" : /^Low/.test(type) ? "wired" : "plain", line: isHomestead(style) ? homesteadCapLine(size, c, type) : vinylCapLine(size, color, style, type), pack: isHomestead(style) ? capPack(type) : 1 }));
}
// What was picked, or the standard one when that doesn't come in this size and color.
export const pickedCap = (style: string, size: VinylPostSize, color: string, want: unknown) => {
  const list = capChoices(style, size, color);
  return list.find((x) => x.type === want) ?? list.find((x) => x.type === usualCap(style)) ?? list[0];
};
// Some only come by the box.
export const capsToBuy = (pack: number | undefined, posts: number) => (pack && pack > 1 ? Math.ceil(posts / pack) : posts);
export const capSite = (style: string, type: string) => (isHomestead(style) ? "https://homesteadvinyl.com/vinyl-caps" : `https://weatherables.com/products/${type.replace(/ (halo|downward)$/, "").toLowerCase().replace(/ /g, "-")}-cap`);
