import type { Spec } from "@/lib/aluminumSpecs";
import { styleDefaults, woodStyleKind, type MaterialsDetails } from "@/lib/materialsDetails";

// How each wood style is built, from the same rules the estimate uses for its materials
// (app/estimates/page.tsx). Change a rule there and it has to change here.
// Real sizes, in inches.
export const PICKET_IN = 5.5;
const FOUR_INCH = 3.5;
// Nate's rule for picture framed with 3 pieces of trim, at any height. The top cap goes above it.
const MIDDLE_IN = 22;

export type WoodBuild = {
  kind: string;
  centersFt: number;
  heightIn: number;
  // Whether the estimate has a height for it, or it's just drawn that tall.
  hasHeight: boolean;
  postIn: number;
  rails: number;
  // On center. shadow: they're on both sides, or lapped, so the ones behind show between.
  pickets: { spacing: number; width: number; layout: "side" | "shadow" | "lapped" } | null;
  boards: number;
  isFramed: boolean;
  // Top of the post down to the top of the middle trim. 0: not one of the sizes Nate gave.
  middleIn: number;
  hasMiddle: boolean;
  // With 2 pieces of trim: a 2x4 behind the pickets, halfway between the top and bottom rails.
  isMiddleBehind: boolean;
  hasCap: boolean;
  hasPostCaps: boolean;
  top: "" | "grid" | "spindles" | "lattice";
  mesh: "" | "roll" | "cattle";
  isScalloped: boolean;
  wood: string;
};
type Part = { qty: number; item: string; each: "panel" | "post" };

const FRAMED = ["wood_picture_framed", "wood_niko", "wood_casto", "wood_am", "wood_picture_framed_4ft", "wood_picture_framed_lattice", "wood_board_on_board_fence"];
const NAMES: Record<string, string> = {
  standard: "Standard privacy", horizontal: "Horizontal", "board on board fence": "Board on board, framed", "picture framed flat top": "Picture framed flat top", "4 rail wire mesh": "4 rail wire mesh", "split rail": "Split rail",
  "1x4 shadowbox": "1x4 shadowbox", "2 trim picture framed": "2 trim picture framed", "4' picture framed": "4' picture framed", "5:4 2 rail mesh": "5/4 2 rail mesh", "a & m": "A & M", "all cedar niko": "All cedar Niko",
  "all cedar picture framed": "All cedar picture framed", "basket-weve": "Basket weave", "board on board": "Board on board", casto: "Casto", "four rail poplar 6x6": "Four rail poplar 6x6", "hog-wire": "Hog wire", "mary-jane": "Mary Jane",
  niko: "Niko", "picture framed lattice panel": "Picture framed lattice panel", "picture framed caps": "Picture framed caps", scalloped: "Scalloped", "shadowbox top cap": "Shadowbox top cap", shadowbox: "Shadowbox"
};
const keyOf = (name: string) => name.trim().toLowerCase();
export const hasWoodSpec = (name: string) => keyOf(name) in NAMES;
export const woodTitle = (name: string) => NAMES[keyOf(name)] ?? name;
export const woodPhoto = (name: string) => `/style-thumbs/wood/${woodTitle(name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;

// The crew aren't sent which length was picked, so theirs doesn't say.
const railSize = (isLong: boolean | undefined) => (isLong === undefined ? "2x4" : isLong ? "2x4x16" : "2x4x8");

const HEIGHTS: Record<string, number[]> = { wood_standard: [4, 5, 6, 8], wood_picture_framed_4ft: [], wood_basket_weave: [] };
const OPEN = ["wood_4_rail_wire_mesh", "wood_four_rail_poplar", "wood_hog_wire", "wood_split_rail", "wood_wire_mesh"];
export const woodHeights = (name: string) => {
  const kind = woodStyleKind(name);
  return !hasWoodSpec(name) || OPEN.includes(kind) ? [] : HEIGHTS[kind] ?? [4, 5, 6];
};
// Styles where the height changes nothing the estimate orders or charges.
const LOOK_ONLY = [...FRAMED.filter((k) => k !== "wood_picture_framed_4ft"), "wood_board_on_board", "wood_shadowbox", "wood_shadowbox_pickets"];
export const isHeightLookOnly = (name: string) => hasWoodSpec(name) && LOOK_ONLY.includes(woodStyleKind(name));

// How the style usually comes at another height, with the posts the estimate would pick.
export function atHeight(name: string, height: number): MaterialsDetails {
  const d = styleDefaults(name);
  if (!height) return d;
  const kind = woodStyleKind(name);
  const postSize = kind === "wood_standard" && height >= 8 ? 12 : kind === "wood_horizontal" ? (height >= 6 ? 10 : 8) : d.postSize;
  return { ...d, vinylPanelHeightFt: height, postSize };
}

export type WoodJob = { name: string; details: MaterialsDetails };
// Each wood fence on a job, once. Two sections built the same way share a drawing.
export function woodJobs(builds: Array<{ fenceType?: unknown; style?: unknown; details?: unknown }>): WoodJob[] {
  const seen = new Set<string>();
  return builds.flatMap(({ fenceType, style, details }) => {
    const name = String(style || "");
    if ((fenceType && fenceType !== "wood") || !hasWoodSpec(name)) return [];
    const job = { name, details: { ...styleDefaults(name), scallopedUse16FtRails: undefined, shadowboxUse16FtRails: undefined, ...(details as object) } as unknown as MaterialsDetails };
    const key = JSON.stringify(woodSpec(name, job.details));
    return seen.has(key) ? [] : (seen.add(key), [job]);
  });
}

export function woodBuild(name: string, details?: MaterialsDetails): { build: WoodBuild; parts: Part[]; d: MaterialsDetails } {
  const d = details ?? styleDefaults(name);
  const kind = woodStyleKind(name);
  const key = keyOf(name);
  const isFramed = FRAMED.includes(kind);
  const isHorizontal = kind === "wood_horizontal" || (kind === "wood_standard" && d.takeoffPreset === "horizontal_cedar");
  const isTwoRail = key === "5:4 2 rail mesh";
  const isShort = kind === "wood_picture_framed_4ft";
  const most = kind === "wood_standard" && !isHorizontal ? 8 : 6;
  const tall = Math.max(4, Math.min(most, Math.floor(Number(d.vinylPanelHeightFt) || (kind === "wood_scalloped" ? 5 : 6))));
  const isOpen = OPEN.includes(kind);
  const spacing = d.picketSpacingIn === 8 ? 8 : d.picketSpacingIn === 7 ? 7 : 5.5;
  const cap = Boolean(d.topCaps);
  const caps = Boolean(d.postCaps || (kind === "wood_four_rail_poplar" && d.fourRailPoplarPostCaps) || (kind === "wood_4_rail_wire_mesh" && d.fourRailWireMeshPostCaps));
  const rail = d.railMaterial;
  const lower = (s: string) => s.toLowerCase();
  const picket = lower(d.picketMaterial);
  const extra = caps ? 1 : 0;
  const parts: Part[] = [];
  const panel = (qty: number, item: string) => qty > 0 && parts.push({ qty, item, each: "panel" });
  const post = (qty: number, item: string) => qty > 0 && parts.push({ qty, item, each: "post" });

  const build: WoodBuild = {
    kind: isHorizontal ? "wood_horizontal" : kind,
    centersFt: kind === "wood_split_rail" ? 10 : isHorizontal || kind === "wood_4_rail_wire_mesh" ? 5.5 : 7.5,
    heightIn: (isOpen || isShort ? 4 : tall) * 12,
    hasHeight: !isOpen,
    postIn: d.postDim === "6x6" ? 5.5 : 3.5,
    rails: 3, pickets: null, boards: 0, isFramed, middleIn: 0, hasMiddle: false, isMiddleBehind: false, hasCap: cap, hasPostCaps: caps, top: "", mesh: "", isScalloped: false,
    wood: isHorizontal ? d.woodType : kind === "wood_four_rail_poplar" ? "Poplar" : kind === "wood_split_rail" ? d.splitRailMaterial : isOpen || kind === "wood_basket_weave" ? rail : kind === "wood_shadowbox" ? d.shadowboxBoardMaterial : d.picketMaterial
  };
  const side = { spacing, width: PICKET_IN, layout: "side" as const };
  const perPanel = (build.centersFt * 12) / spacing;

  if (isHorizontal) {
    const profile = d.horizontalCedarBoardProfile === "1x6" ? "1x6" : "5/4x6";
    build.boards = tall >= 6 ? 13 : tall === 5 ? 11 : 9;
    panel(build.boards / 2, `${profile}x12 boards, ${lower(d.woodType)}`);
    panel(0.25, `${profile}x12 up the middle, on the back`);
    if (d.horizontalCedarVerticals) post(0.5, `${profile}x12 up the face`);
    if (cap) panel(0.5, `${profile}x12 on top`);
  } else if (isFramed) {
    build.rails = isShort ? 2 + extra : kind === "wood_niko" || kind === "wood_picture_framed_lattice" ? 4 + extra : 3 + extra;
    build.pickets = kind === "wood_board_on_board_fence" ? { spacing: 8, width: PICKET_IN, layout: "lapped" } : side;
    build.top = kind === "wood_niko" ? "grid" : kind === "wood_casto" || key === "mary-jane" ? "spindles" : kind === "wood_am" || kind === "wood_picture_framed_lattice" ? "lattice" : "";
    // Nate's photos of these two have trim at the top and bottom only.
    build.hasMiddle = !isShort && key !== "2 trim picture framed" && (kind === "wood_am" || d.pictureFrameTrimPieces !== 2);
    build.isMiddleBehind = !build.hasMiddle && !build.top && build.rails > 2;
    build.middleIn = build.hasMiddle && !build.top ? MIDDLE_IN : 0;
    panel(build.rails, `2x4x8 rails, ${lower(rail)}`);
    if (cap) panel(0.5, `2x4x16 top cap, ${lower(d.topCapMaterial || rail)}`);
    panel(kind === "wood_board_on_board_fence" ? 22.5 : perPanel, `6' pickets, ${picket}`);
    if (kind === "wood_niko" || kind === "wood_casto") panel(kind === "wood_niko" ? 8 : 7, `2x2x8, ${lower(d.twoByTwoMaterial)}`);
    panel(kind === "wood_am" ? 5 : d.pictureFrameTrimPieces === 2 ? 2 : 3, `1x4x8 trim, ${lower(d.pictureFrameTrimMaterial || d.trimMaterial)}`);
  } else if (kind === "wood_standard" || kind === "wood_board_on_board") {
    build.rails = kind === "wood_standard" ? (tall >= 8 ? 4 : tall <= 4 ? 2 : 3) : 3;
    build.pickets = kind === "wood_standard" ? side : { spacing: 8, width: PICKET_IN, layout: "lapped" };
    panel(build.rails / 2, `2x4x16 rails, ${lower(rail)}`);
    panel(kind === "wood_standard" ? perPanel : 22.5, `${kind === "wood_standard" && tall >= 8 ? 8 : 6}' pickets, ${picket}`);
  } else if (kind === "wood_scalloped") {
    const long = d.scallopedUse16FtRails;
    build.rails = tall >= 6 ? 3 : 2;
    build.pickets = side;
    build.isScalloped = true;
    panel(long ? build.rails / 2 : build.rails, `${railSize(long)} rails, ${lower(rail)}`);
    panel(perPanel, `6' pickets, ${picket}`);
  } else if (kind === "wood_shadowbox") {
    build.pickets = { spacing: 7, width: FOUR_INCH, layout: "shadow" };
    build.hasCap = true;
    panel(3, `2x4x8 rails, ${lower(rail)}`);
    panel(0.5, `2x4x16 on top, ${lower(rail)}`);
    panel(180 / 7, `1x4 boards, ${lower(d.shadowboxBoardMaterial)}`);
  } else if (kind === "wood_shadowbox_pickets" || kind === "wood_shadowbox_top_cap") {
    const isCapped = kind === "wood_shadowbox_top_cap";
    const long = isCapped ? false : d.shadowboxUse16FtRails;
    build.rails = isCapped && tall <= 4 ? 2 : 3;
    build.pickets = { spacing: 8, width: PICKET_IN, layout: "shadow" };
    build.hasCap = isCapped;
    panel(long ? 1.5 : build.rails, `${railSize(long)} rails, ${lower(rail)}`);
    if (isCapped) panel(0.5, `2x4x16 top cap, ${lower(d.topCapMaterial || rail)}`);
    panel(22.5, `6' pickets, ${picket}`);
  } else if (kind === "wood_basket_weave") {
    build.boards = 14;
    build.heightIn = 14 * PICKET_IN;
    panel(14, `1x6x8 boards, ${lower(rail)}`);
    panel(3, `2x2x8 the boards weave around, ${lower(d.twoByTwoMaterial)}`);
  } else if (kind === "wood_hog_wire") {
    build.rails = 2;
    build.mesh = "cattle";
    panel(5 + extra, `2x4x8 for the frame, ${lower(rail)}`);
    if (cap) panel(0.5, `2x4x16 top cap, ${lower(d.topCapMaterial || rail)}`);
    panel(0.5, "16' cattle panel");
  } else if (kind === "wood_four_rail_poplar" || kind === "wood_4_rail_wire_mesh") {
    const isPoplar = kind === "wood_four_rail_poplar";
    const hasMesh = isPoplar ? d.fourRailPoplarWireMesh : d.fourRailWireMeshWireMesh;
    build.rails = (isPoplar ? d.fourRailPoplarThreeRail : d.fourRailWireMeshThreeRail) ? 3 : 4;
    build.mesh = hasMesh ? "roll" : "";
    panel(build.rails / 2, isPoplar ? "1x6x16 poplar rails" : `1x6x12 rails, ${lower(rail)}`);
    post(isPoplar ? 0.25 : 1 / 3, isPoplar ? "1x6x16 poplar up the face" : "1x6x12 up the face");
    if (hasMesh) panel(build.centersFt / 50, "50' roll of wire mesh");
  } else if (kind === "wood_split_rail") {
    build.rails = d.splitRailRails === 2 ? 2 : 3;
    build.mesh = d.splitRailWireMesh ? "roll" : "";
    panel(build.rails, `split rails, ${lower(d.splitRailMaterial)}`);
    if (d.splitRailWireMesh) panel(0.2, "50' roll of wire mesh");
  } else if (isTwoRail) {
    build.rails = 2;
    build.hasCap = true;
    build.mesh = "roll";
    panel(1.5, `5/4x6x12 boards, ${lower(rail)}`);
    panel(2, `2x4x8 rails, ${lower(rail)}`);
    if (d.fiveQuarterTwoRailMeshVerticals) post(1 / 3, "5/4x6x12 up the face");
    panel(0.15, "50' roll of wire mesh");
  }
  return { build, parts, d };
}

const feet = (inches: number) => {
  const whole = Math.floor(inches / 12);
  return inches % 12 ? `${whole}' ${Math.round(inches % 12)}"` : `${whole}'`;
};

// The way a materials list says it: (3) 2x4x8 rails.
function amount({ qty, item, each }: Part) {
  if (qty >= 1 && Math.abs(qty - Math.round(qty)) < 0.01) return `(${Math.round(qty)}) ${item}`;
  if (qty > 5) return `About (${Math.round(qty)}) ${item}`;
  if (qty > 1) return `(${Math.round(qty * 2)}) ${item}, for 2 ${each}s`;
  return `(1) ${item}, for every ${Math.round((1 / qty) * 10) / 10} ${each}s`;
}

const TOPS = { grid: "2x2 grid", spindles: "2x2 spindles", lattice: "lattice" };
export function woodSpec(name: string, details?: MaterialsDetails): Spec {
  const { build: b, parts, d } = woodBuild(name, details);
  const rows: Spec["rows"] = [];
  const add = (label: string, value: string | false | undefined) => value && rows.push([label, value]);
  add("Height", b.hasHeight ? feet(b.heightIn) + (b.kind === "wood_basket_weave" ? ", 14 boards stacked" : "") : "");
  add("Post spacing", `${b.centersFt}' on center`);
  add("Posts", b.kind === "wood_split_rail" ? `Split rail posts, ${b.rails} hole, ${d.splitRailMaterial.toLowerCase()}` : `${d.postDim} x ${d.postSize}', ${d.postType.toLowerCase()}`);
  if (b.pickets) {
    const { spacing, width, layout } = b.pickets;
    const gap = spacing - width;
    const lap = (width - gap) / 2;
    add(b.kind === "wood_shadowbox" ? "Boards" : "Pickets", layout === "side" ? `${width}" wide${gap ? `, ${gap}" apart` : ", touching"}` : layout === "shadow" ? `${width}" wide on both sides, ${gap}" apart${lap > 0 ? `, overlapping ${lap}" at each edge` : ", so each one covers the gap behind it"}` : `Two layers, ${width}" wide. The front ones cover a ${gap}" gap and lap ${lap}" on each side`);
  }
  if (b.middleIn) add("Middle trim", `Top edge ${b.middleIn}" down from the top of the post${b.hasCap ? ", with the top cap on top of that" : ""}`);
  if (b.isMiddleBehind) add("Middle 2x4", "Centered between the top and bottom rails, behind the pickets");
  if (b.top) add("Top section", TOPS[b.top][0].toUpperCase() + TOPS[b.top].slice(1));
  add("Post caps", b.hasPostCaps && "Yes");
  parts.forEach((p, i) => add(i ? "" : p.each === "panel" ? `In each ${b.centersFt}' panel` : "On each post", amount(p)));
  add("Concrete", "160 lb a post, two 80 lb bags");
  if (b.pickets) add("Nails", `6 a ${b.kind === "wood_shadowbox" ? "board" : "picket"}, ${/cedar$|cedar [35]/i.test(b.wood) ? "stainless" : "galvanized"} ring shank`);
  add("Gates", b.kind === "wood_split_rail" ? "5 pieces of framing and 10 cedar pickets for a walk gate, double that for a double" : "5 pieces of framing for a walk gate, 10 for a double");
  return { title: woodTitle(name), rows, note: b.hasHeight ? undefined : "Your materials don't set a height for this one, so it's drawn at 4'." };
}
