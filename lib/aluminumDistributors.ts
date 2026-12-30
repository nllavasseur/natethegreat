// The two places aluminum comes from. Where their style matches one of ours, the job keeps
// our name for it, so the customer sees the same fence either way.
export type AluminumDistributor = "weatherables" | "afd";
export const DISTRIBUTORS: Record<AluminumDistributor, string> = { weatherables: "Weatherables", afd: "Aluminum Fences Direct" };
export const SHIPPING = "Shipping";

// In inches.
type Height = 36 | 48 | 54 | 60 | 72;
type ByHeight = Partial<Record<Height, number>>;
export type AluminumKind = "panel" | "line" | "corner" | "end" | "gate" | "blank" | "blankGate" | "walk48" | "walk60" | "double48" | "double60";
// What they charge the same for across a whole group of styles.
type Shared = "post" | "gatePost" | "walk48" | "walk60" | "double48" | "double60";
const SHARED_OF: Record<Exclude<AluminumKind, "panel">, Shared> = {
  line: "post", corner: "post", end: "post", blank: "post", gate: "gatePost", blankGate: "gatePost",
  walk48: "walk48", walk60: "walk60", double48: "double48", double60: "double60"
};
const SHARED_NAMES: Record<Shared, (group: string, h: Height) => string> = {
  post: (g, h) => `${g} post (${feet(h)})`,
  gatePost: (g, h) => `${g} gate post (${feet(h)})`,
  walk48: (g, h) => `${g} walk gate 48" x ${feet(h)}`,
  walk60: (g, h) => `${g} walk gate 60" x ${feet(h)}`,
  double48: (g, h) => `${g} double gate 48" x ${feet(h)}`,
  double60: (g, h) => `${g} double gate 60" x ${feet(h)}`
};

// Black and bronze, from aluminumfencesdirect.net on 2026-12-30. White is 10% more. What
// isn't here couldn't be found, and shows as needing a price. They don't list blank posts,
// so those go by the line and gate posts.
type Group = "residential" | "close" | "castle" | "commercial" | "privacy" | "semi" | "woodgrain";
const POST: ByHeight = { 36: 27.5, 48: 27.5, 54: 32, 60: 32, 72: 38 };
const GATE_POST: ByHeight = { 36: 49, 48: 49, 54: 69, 60: 69, 72: 78 };
const GROUPS: Record<Group, { name: string; postsFrom?: Group; prices: Partial<Record<Shared, ByHeight>> }> = {
  residential: {
    name: "Residential",
    prices: {
      post: POST,
      gatePost: GATE_POST,
      walk48: { 36: 299, 48: 299, 54: 314, 60: 319, 72: 365 },
      walk60: { 36: 332, 48: 332, 54: 342, 60: 349, 72: 399 },
      double48: { 48: 591, 54: 643, 60: 653, 72: 745 },
      double60: { 48: 679, 54: 699, 60: 713, 72: 813 }
    }
  },
  close: {
    name: "Puppy and XP",
    postsFrom: "residential",
    prices: { walk48: { 36: 419, 48: 419, 54: 425, 60: 439, 72: 459 }, walk60: { 36: 429, 48: 429, 54: 459, 60: 474, 72: 489 } }
  },
  castle: { name: "Castle", prices: {} },
  commercial: { name: "Commercial", prices: {} },
  privacy: { name: "Solid privacy", prices: { post: { 48: 109, 72: 139 }, gatePost: { 48: 109, 72: 139 }, walk48: { 48: 675, 72: 795 }, walk60: { 48: 794, 72: 895 } } },
  semi: { name: "Solid semi-privacy", prices: {} },
  woodgrain: { name: "Woodgrain", prices: {} }
};

// ours: the style of ours it matches. isSimilar: the picture is of one
// like it. hasSign: it has their sign in it. Neither of those goes on a customer's job.
export type AfdStyle = { id: string; name: string; section: string; group: Group; panels: ByHeight; ours?: string; image?: string; isSimilar?: boolean; hasSign?: boolean };
const STANDARD: ByHeight = { 36: 89, 48: 89, 54: 99, 60: 105, 72: 119 };
const CLOSE: ByHeight = { 36: 135, 48: 135, 54: 149, 60: 168, 72: 189 };
const SHORT_CLOSE: ByHeight = { 36: 135, 48: 135, 54: 149 };
const CLOSE_CAROLINA: ByHeight = { 36: 141.75, 48: 141.75, 54: 156.45, 60: 176.4, 72: 198.45 };
const COMMERCIAL: ByHeight = { 48: 129, 54: 138, 60: 155, 72: 169 };
export const AFD_STYLES: AfdStyle[] = [
  { id: "sierra", name: "Sierra", section: "Matches ours", group: "residential", ours: "Mansfield", panels: { 48: 79, 60: 99 } },
  { id: "commercial_floridian", name: "Commercial Floridian", section: "Matches ours", group: "commercial", ours: "Atlantic", panels: { 48: 119 } },
  { id: "sierra_pc", name: "Sierra Pool Code", section: "Matches ours", group: "residential", ours: "Pacific", panels: { 54: 89 } },
  { id: "outback", name: "Outback", section: "Matches ours", group: "residential", ours: "Toledo", panels: { 48: 89, 60: 105 } },
  { id: "sierra_puppy", name: "Sierra Puppy", section: "Matches ours", group: "close", ours: "Terrier", panels: { 48: 135 } },
  { id: "floridian", name: "Floridian", section: "More styles", group: "residential", panels: { 36: 69, 48: 74 } },
  { id: "carolina", name: "Carolina", section: "More styles", group: "residential", panels: { 36: 95, 48: 95, 54: 105, 60: 109, 72: 124 } },
  { id: "appalachian", name: "Appalachian", section: "More styles", group: "residential", panels: STANDARD },
  { id: "manhattan", name: "Manhattan", section: "More styles", group: "residential", panels: STANDARD },
  { id: "castle", name: "Castle", section: "More styles", group: "castle", panels: { 36: 140, 48: 140, 54: 158, 60: 175 } },
  { id: "floridian_puppy", name: "Floridian Puppy", section: "Puppy", group: "close", panels: SHORT_CLOSE },
  { id: "outback_puppy", name: "Outback Puppy", section: "Puppy", group: "close", panels: CLOSE },
  { id: "carolina_puppy", name: "Carolina Puppy", section: "Puppy", group: "close", panels: CLOSE_CAROLINA },
  { id: "appalachian_puppy", name: "Appalachian Puppy", section: "Puppy", group: "close", panels: CLOSE, hasSign: true },
  { id: "manhattan_puppy", name: "Manhattan Puppy", section: "Puppy", group: "close", panels: CLOSE },
  { id: "floridian_xp", name: "Floridian XP", section: "XP, close pickets", group: "close", panels: SHORT_CLOSE },
  { id: "sierra_xp", name: "Sierra XP", section: "XP, close pickets", group: "close", panels: CLOSE },
  { id: "outback_xp", name: "Outback XP", section: "XP, close pickets", group: "close", panels: CLOSE, image: "outback", isSimilar: true },
  { id: "carolina_xp", name: "Carolina XP", section: "XP, close pickets", group: "close", panels: CLOSE_CAROLINA },
  { id: "appalachian_xp", name: "Appalachian XP", section: "XP, close pickets", group: "close", panels: CLOSE },
  { id: "manhattan_xp", name: "Manhattan XP", section: "XP, close pickets", group: "close", panels: CLOSE, image: "manhattan", isSimilar: true },
  { id: "commercial_sierra", name: "Commercial Sierra", section: "Commercial", group: "commercial", panels: COMMERCIAL, hasSign: true },
  { id: "commercial_outback", name: "Commercial Outback", section: "Commercial", group: "commercial", panels: COMMERCIAL, image: "outback", isSimilar: true },
  { id: "commercial_carolina", name: "Commercial Carolina", section: "Commercial", group: "commercial", panels: { 48: 135.45, 54: 144.9, 60: 162.75, 72: 177.45 }, image: "carolina", isSimilar: true },
  { id: "commercial_appalachian", name: "Commercial Appalachian", section: "Commercial", group: "commercial", panels: COMMERCIAL, image: "appalachian", isSimilar: true },
  { id: "commercial_manhattan", name: "Commercial Manhattan", section: "Commercial", group: "commercial", panels: COMMERCIAL, image: "manhattan", isSimilar: true },
  { id: "solid_privacy", name: "Solid Privacy", section: "Privacy", group: "privacy", panels: { 48: 372, 72: 565 } },
  { id: "solid_semi_privacy", name: "Solid Semi-Privacy", section: "Privacy", group: "semi", panels: { 48: 309, 72: 435 } },
  { id: "woodgrain_privacy", name: "Woodgrain Privacy", section: "Privacy", group: "woodgrain", panels: { 48: 287, 72: 397 } },
  { id: "woodgrain_semi_privacy", name: "Woodgrain Semi-Privacy", section: "Privacy", group: "woodgrain", panels: { 48: 247, 72: 357 } }
];
export const afdImage = (s: AfdStyle) => `/style-thumbs/aluminum/afd/${s.image ?? s.id}.jpg`;
// By the name a job has it under.
export const afdStyle = (name: string) => AFD_STYLES.find((s) => (s.ours ?? s.name) === name);
export const isAfdOnly = (name: string) => Boolean(afdStyle(name)) && !afdStyle(name)!.ours;
// The heights a style comes in. Ours are offered in the same ones wherever they're from.
export const aluminumHeights = (name: string) => (afdStyle(name) ? Object.keys(afdStyle(name)!.panels).map(Number) : [48]);

const feet = (h: number) => (h === 54 ? "4.5'" : `${h / 12}'`);
const NAMES: Record<AluminumKind, (style: string, h: number) => string> = {
  panel: (s, h) => `${s} aluminum panel 6ft (${feet(h)})`,
  line: (s, h) => `${s} line post (${feet(h)})`,
  corner: (s, h) => `${s} corner post (${feet(h)})`,
  end: (s, h) => `${s} end post (${feet(h)})`,
  gate: (s, h) => `${s} gate post (${feet(h)})`,
  blank: (s, h) => `${s} blank post (${feet(h)})`,
  blankGate: (s, h) => `${s} blank gate post add-on (${feet(h)})`,
  walk48: (s, h) => `${s} walk gate 48" x ${feet(h)}`,
  walk60: (s, h) => `${s} walk gate 60" x ${feet(h)}`,
  double48: (s, h) => `${s} double gate 48" x ${feet(h)}`,
  double60: (s, h) => `${s} double gate 60" x ${feet(h)}`
};
export const aluminumName = (style: string, h: number, kind: AluminumKind) => NAMES[kind](style, h);
// Weatherables', as in public/aluminum_pricing_form.csv.
function catalogKey(style: string, h: number, kind: AluminumKind) {
  const s = style.toUpperCase();
  const gate = /^(walk|double)(\d+)$/.exec(kind);
  if (gate) return `${s}_GATE_${gate[1].toUpperCase()}_${gate[2]}_${h === 54 ? "45" : h / 12}`;
  if (kind === "panel") return `ALU_PANEL_${s}_${h}`;
  return kind === "blankGate" ? `${s}_BLANK_GATE_POST_${h}` : `ALU_POST_${kind.toUpperCase()}_${s}_${h}`;
}

// Theirs, as listed on the Price Sheet. price: null when it couldn't be found.
export type AfdPart = { key: string; name: string; price: number | null };
export function afdPart(style: string, height: number, kind: AluminumKind): (AfdPart & { order: string }) | null {
  const s = afdStyle(style);
  const h = height as Height;
  if (!s || s.panels[h] === undefined) return null;
  const order = NAMES[kind](s.name, h);
  if (kind === "panel") return { key: `AFD_PANEL_${s.id.toUpperCase()}_${h}`, name: order, price: s.panels[h]!, order };
  const shared = SHARED_OF[kind];
  const isPost = shared === "post" || shared === "gatePost";
  const from = (isPost && GROUPS[s.group].postsFrom) || s.group;
  return { key: `AFD_${from.toUpperCase()}_${shared.toUpperCase()}_${h}`, name: SHARED_NAMES[shared](GROUPS[from].name, h), price: GROUPS[from].prices[shared]?.[h] ?? null, order };
}
const KINDS = Object.keys(NAMES) as AluminumKind[];
export const AFD_PARTS: AfdPart[] = [
  ...new Map(AFD_STYLES.flatMap((s) => aluminumHeights(s.ours ?? s.name).flatMap((h) => KINDS.map((kind) => afdPart(s.ours ?? s.name, h, kind)!))).map(({ key, name, price }) => [key, { key, name, price }])).values()
];
const partByKey = new Map(AFD_PARTS.flatMap((p) => [p.key, p.name].map((k) => [k, p] as const)));
export const afdPartOf = (keyOrName: string) => partByKey.get(keyOrName);
export const isAfdKey = (key: unknown): key is string => typeof key === "string" && key.startsWith("AFD_");

// The same part at each. Weatherables has no Terrier gates over 48".
export type AluminumMatch = { ours: { key: string; name: string; style: string }; theirs: AfdPart; theirStyle: string };
export const ALUMINUM_MATCHES: AluminumMatch[] = AFD_STYLES.filter((s) => s.ours).flatMap((s) =>
  aluminumHeights(s.ours!).flatMap((h) =>
    KINDS.filter((kind) => s.ours !== "Terrier" || !kind.endsWith("60")).map((kind) => ({ ours: { key: catalogKey(s.ours!, h, kind), name: NAMES[kind](s.ours!, h), style: s.ours! }, theirs: afdPart(s.ours!, h, kind)!, theirStyle: s.name }))
  )
);
const matchByName = new Map(ALUMINUM_MATCHES.map((m) => [m.ours.name, m]));
export const matchOf = (ourName: string) => matchByName.get(ourName);

// By key and by name, so either finds it. One with no price is left out.
export const AFD_PRICES: Record<string, number> = Object.fromEntries(AFD_PARTS.flatMap((p) => (p.price === null ? [] : [[p.key, p.price], [p.name, p.price]])));

// Everything a price is saved under on the Price Sheet.
export function sheetKeysOf(key: string) {
  const p = afdPartOf(key);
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

// From a line on an estimate, like "Toledo line post (4')".
export function afdPartNamed(style: string, height: number, name: string) {
  const kind = KINDS.find((k) => NAMES[k](style, height) === name);
  return kind ? afdPart(style, height, kind) : null;
}
