import data from "./homesteadVinyl.json";

// Homestead Fence's vinyl, at the retail prices on their site for standard orders. Rebuild the data with
// scripts/build-homestead-catalog.mjs. Every name here starts with "Homestead", so a line, a quote and the crew's
// copy all say whose it is without anything else being saved.
type Prices = Record<string, number>;
export const HOMESTEAD = data as unknown as { date: string; panels: Prices; gates: Prices; posts: Prices; caps: Prices; inserts: Prices; assembled: string[]; check: string[] };
export const isHomestead = (name: unknown) => String(name ?? "").startsWith("Homestead ");
export const HOMESTEAD_DATE = new Date(HOMESTEAD.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const HOMESTEAD_PHONE = "480-813-5655";
export const HOMESTEAD_SHIPPING = "Homestead shipping";
// What a price on their site that looks wrong gets.
export const isPriceOff = (key: string) => HOMESTEAD.check.includes(key);

export type VinylDistributor = "weatherables" | "homestead";
export const VINYL_DISTRIBUTORS: Record<VinylDistributor, string> = { weatherables: "Weatherables", homestead: "Homestead" };
export const vinylMaker = (name: unknown) => VINYL_DISTRIBUTORS[isHomestead(name) ? "homestead" : "weatherables"];

export type VinylGroup = "privacy" | "semi-privacy" | "pool" | "picket" | "horse";
// about: what sets it apart. ours: the Weatherables style built the closest to it.
export const HOMESTEAD_STYLES: Array<{ name: string; group: VinylGroup; about: string; ours?: string }> = [
  { name: "Homestead Premium Privacy", group: "privacy", about: '6" boards. Style 265', ours: "Savannah" },
  { name: "Homestead Classic Privacy", group: "privacy", about: '11.3" boards, and the woodgrains. Style 290', ours: "Pembroke" },
  { name: "Homestead Horizontal Privacy", group: "privacy", about: "Boards run sideways. Style 390" },
  { name: "Homestead Lattice Privacy", group: "privacy", about: "Lattice top. Style 270", ours: "Ashton" },
  { name: "Homestead Closed Picket Privacy", group: "privacy", about: "Picket top under a rail. Style 275", ours: "Mason" },
  { name: "Homestead Straight Picket Privacy", group: "privacy", about: "Open picket top. Style 280" },
  { name: "Homestead Scalloped Picket Privacy", group: "privacy", about: "Scalloped picket top. Style 285", ours: "Halifax" },
  { name: "Homestead Semi-Privacy", group: "semi-privacy", about: '6" boards, 1/2" apart. Style 305', ours: "Glendale" },
  { name: "Homestead Shadowbox", group: "semi-privacy", about: "Overlapped both sides. Style 300" },
  { name: "Homestead Horizontal Semi-Privacy", group: "semi-privacy", about: 'Rails run sideways, 1" apart. Style 380', ours: "Everglade" },
  { name: "Homestead Pool Picket", group: "pool", about: 'Metal in every 1 1/2" picket. Style 210', ours: "Neptune" },
  { name: "Homestead 2 Rail", group: "horse", about: "Rails and posts sold apart", ours: "2 Rail Horse" },
  { name: "Homestead 3 Rail", group: "horse", about: "Rails and posts sold apart", ours: "3 Rail Horse" },
  { name: "Homestead 4 Rail", group: "horse", about: "Rails and posts sold apart", ours: "4 Rail Horse" },
  { name: "Homestead Crossbuck", group: "horse", about: 'Posts go 93" on center' },
  { name: "Homestead Straight Picket 255", group: "picket", about: '1 1/2" pickets, 3.7" apart', ours: "Abbington" },
  { name: "Homestead Straight Picket 260", group: "picket", about: '1 1/2" pickets, 1.7" apart', ours: "Hartford" },
  { name: "Homestead Straight Picket 235", group: "picket", about: '3" pickets, 2.9" apart', ours: "Chelsea" },
  { name: "Homestead Straight Picket 240", group: "picket", about: '3" pickets, 1.7" apart', ours: "Provincetown" },
  { name: "Homestead Scalloped Picket 370", group: "picket", about: '1 1/2" pickets, 1.7" apart', ours: "Barrington" },
  { name: "Homestead Scalloped Picket 245", group: "picket", about: '3" pickets, 2.9" apart', ours: "Ellington" },
  { name: "Homestead Scalloped Picket 250", group: "picket", about: '3" pickets, 1.75" apart', ours: "Richmond" },
  { name: "Homestead Closed Picket 215", group: "picket", about: 'Rail on top. 1 1/2" pickets, 3.7" apart' },
  { name: "Homestead Closed Picket 220", group: "picket", about: 'Rail on top. 1 1/2" pickets, 1.7" apart', ours: "Williamsport" },
  { name: "Homestead Closed Picket 225", group: "picket", about: 'Rail on top. 3" pickets, 2.9" apart', ours: "Captiva" },
  { name: "Homestead Closed Picket 230", group: "picket", about: 'Rail on top. 3" pickets, 1.75" apart', ours: "Crestview" }
];
export const homesteadStyle = (name: string) => HOMESTEAD_STYLES.find((s) => s.name === name);
export const otherMakers = (name: string) => (isHomestead(name) ? homesteadStyle(name)?.ours : HOMESTEAD_STYLES.find((s) => s.ours === name)?.name);

// How tall a panel really is, where their parts add up to it: a 6' one is 70". The rest go by what they call them.
const TALL: Record<string, Record<number, number>> = {
  "Homestead Premium Privacy": { 4: 46, 5: 56, 6: 70, 7: 82 },
  "Homestead Classic Privacy": { 5: 56, 6: 70 },
  "Homestead Horizontal Privacy": { 4: 46, 5: 58, 6: 70 },
  "Homestead Shadowbox": { 5: 62, 6: 67 },
  "Homestead Horizontal Semi-Privacy": { 4: 44.5, 5: 57.5, 6: 70.5 }
};
export const homesteadTall = (name: string, height: number) => TALL[name]?.[height] ?? height * 12;
export const isTallKnown = (name: string, height: number) => Boolean(TALL[name]?.[height]);

const bare = (styleKey: string) => styleKey.replace(/ Dogear$/, "");
type Post = { height: number; size: 4 | 5; length: number; color: string; kind: string; price: number; isOff: boolean };
const posts = new Map<string, Post[]>();
for (const [key, price] of Object.entries(HOMESTEAD.posts)) {
  const [style, height, size, length, color, kind] = key.split("|");
  posts.set(style, [...(posts.get(style) ?? []), { height: Number(height), size: size === "4" ? 4 : 5, length: Number(length), color, kind, price, isOff: isPriceOff(key) }]);
}
// The shortest that leaves 30" in the ground with the panel 2" up and 2" of post above it, or the longest they have.
export function homesteadPost(styleKey: string, height: number, color = "White"): { size: 4 | 5; length: number | undefined } {
  const all = (posts.get(bare(styleKey)) ?? []).filter((p) => p.height === height && p.kind === "line");
  const inColor = all.filter((p) => p.color === color);
  const lengths = [...new Set((inColor.length ? inColor : all).map((p) => p.length))].sort((a, b) => a - b);
  return { size: all[0]?.size ?? 5, length: lengths.find((l) => l >= homesteadTall(bare(styleKey), height) + 34) ?? lengths.at(-1) };
}
// Colors its posts come in at a height.
export const homesteadPostColors = (styleKey: string, height: number) => [...new Set((posts.get(bare(styleKey)) ?? []).filter((p) => p.height === height && p.kind === "line").map((p) => p.color))];

export function homesteadPostLine(styleKey: string, kind: string, size: number, length: number | undefined, color: string) {
  const style = bare(styleKey);
  // A gate hangs on an end post.
  const sold = kind === "gate" ? "end" : kind;
  const at = (k: string) => (posts.get(style) ?? []).find((p) => p.kind === k && p.size === size && p.length === length && p.color === color && homesteadPost(style, p.height, color).length === length);
  // A blank isn't cut for any one style, so it's the same post from any of them.
  const mine = at(sold) ?? (sold === "blank" ? [...posts.values()].flat().find((p) => p.kind === "blank" && p.size === size && p.length === length && p.color === color) : undefined);
  const group = `Vinyl ${style} ${size}x${size} post ${length}" ${color}`;
  return {
    name: `Vinyl ${style} ${size}x${size} ${kind} post ${length ? `${length}" ` : ""}${color}${kind === "gate" ? ", order as end" : ""}`,
    // The ones that cost the same share a Price Sheet item.
    ...(mine && mine.price === at("line")?.price ? { priceKey: group } : {}),
    price: mine?.price ?? 0,
    ...(mine?.isOff ? { isEstimate: true } : {})
  };
}

export const HOMESTEAD_CAPS = ["Pyramid", "Classic", "Gothic", "Ball", "New England", "Cape May", "Haven", "Neptune", "Horsehead", "Solar Cape May", "Solar Neptune", "Solar Galaxy"] as const;
// Their solar ones only come by the box, and that's what the price is for.
const PACKS: Record<string, number> = { "Solar Cape May": 6, "Solar Neptune": 6, "Solar Galaxy": 24 };
export const capPack = (type: string) => PACKS[type] ?? 1;
export type HomesteadCap = (typeof HOMESTEAD_CAPS)[number];
export const capTypes = (size: number, color: string) => HOMESTEAD_CAPS.filter((t) => HOMESTEAD.caps[`${size}|${color}|${t}`]);
// Woodgrain ones only come as a pyramid.
export const capType = (size: number, color: string, want: unknown): HomesteadCap => capTypes(size, color).find((t) => t === want) ?? "Pyramid";
export function homesteadCapLine(size: number, color: string, want: unknown) {
  const type = capType(size, color, want);
  return { name: `Vinyl Homestead ${size}x${size} ${type.toLowerCase()} post cap ${color}${capPack(type) > 1 ? `, box of ${capPack(type)}` : ""}`, price: HOMESTEAD.caps[`${size}|${color}|${type}`] ?? 0 };
}
// Aluminum, inside a gate's posts. The longest that fits.
export function homesteadInsertLine(size: number, postLength: number | undefined) {
  const fits = Object.keys(HOMESTEAD.inserts).map((k) => k.split("|").map(Number)).filter(([s, l]) => s === size && l <= (postLength ?? 0)).map(([, l]) => l);
  const length = Math.max(0, ...fits);
  return { name: `Vinyl Homestead gate post insert ${size}x${size}${length ? ` x ${length}"` : ""}`, price: HOMESTEAD.inserts[`${size}|${length}`] ?? 0 };
}
// Some gates come in pieces unless they're paid to put them together.
export const ASSEMBLY = { name: "Vinyl Homestead gate assembly", price: 75 };
export const canAssemble = (styleKey: string, height: number) => HOMESTEAD.assembled.includes(`${styleKey}|${height}`);

const RAILS: Record<string, number> = { "Homestead 2 Rail": 2, "Homestead 3 Rail": 3, "Homestead 4 Rail": 4, "Homestead Crossbuck": 4 };
export const isHomesteadRail = (styleKey: string) => styleKey in RAILS;
export const homesteadPanelName = (styleKey: string, color: string, height: number, width: number) => (isHomesteadRail(styleKey) ? `Vinyl ${styleKey}, set of ${RAILS[styleKey]} rails 8' ${color}` : `Vinyl ${styleKey} panel ${height}' x ${width}' ${color}`);
// By the whole opening, for a double too.
export const homesteadGateName = (styleKey: string, color: string, height: number, width: number, kind: "walk" | "double") => `Vinyl ${styleKey} ${kind} gate for ${width}" opening x ${height}' ${color}`;

// Everything but the panels and gates, for the Price Sheet.
export function homesteadPartList() {
  const out = new Map<string, number>([[ASSEMBLY.name, ASSEMBLY.price]]);
  for (const [style, list] of posts) for (const p of list) {
    if (homesteadPost(style, p.height, p.color).length !== p.length || p.kind === "4-way") continue;
    const line = homesteadPostLine(style, p.kind, p.size, p.length, p.color);
    out.set(line.priceKey ?? line.name, line.price);
  }
  for (const key of Object.keys(HOMESTEAD.caps)) { const [s, c, t] = key.split("|"); const l = homesteadCapLine(Number(s), c, t); out.set(l.name, l.price); }
  for (const [key, price] of Object.entries(HOMESTEAD.inserts)) { const [s, l] = key.split("|"); out.set(`Vinyl Homestead gate post insert ${s}x${s} x ${l}"`, price); }
  return [...out].map(([name, price]) => ({ name, price }));
}
