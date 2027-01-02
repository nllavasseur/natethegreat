import type { Spec } from "@/lib/aluminumSpecs";
import { feetInches, inches } from "@/lib/tape";
import { styleDefaults, woodStyleKind, type MaterialsDetails } from "@/lib/materialsDetails";

// How each wood style is built, from the same rules the estimate uses for its materials
// (app/estimates/page.tsx). Change a rule there and it has to change here.
// Real sizes, in inches.
export const PICKET_IN = 5.5;
const FOUR_INCH = 3.5;
// Nate's numbers. Picture framed, with a top cap or flat top: pickets start 2" off the ground
// and end even with the post, so a 6' one is 74". The top cap goes above that.
const OFF_GROUND = 2;
const RAIL = 3.5;
const MIDDLE_IN = 22;
// A 2x4 laid flat.
const FLAT = 1.5;
// Nate's numbers for Niko. The gaps are inside to inside.
export const GRID = { tall: 12, gap: 3.75 };
// With post caps the post is this much taller: 1 1/2" for the 2x4 on top of the rail and trim, 2" for the cap to sit on.
const CAP_POST = 3.5;
// Standard: 68" of post for a 6' fence, with pickets 4" past it. Top rail 2" down the post,
// the top of the bottom one 11" off the ground, and the rest evenly between.
const PAST_POST = 4;
const TOP_RAIL = 2;
const BOTTOM_RAIL = 11;
// Shadowbox: how much picket is past the bottom rail, and so the top one.
const PICKET_ENDS = BOTTOM_RAIL - RAIL - OFF_GROUND;
// Rail styles with a roll of wire: it starts at the same 2", with a rail along the top and bottom of it.
const WIRE = 48;
const CATTLE_PANEL = 50;
// Nate: two 2x2s in place of a 2x4 in a cattle panel's frame, to save cutting. Rough sawn stays all 2x4s.
export const cattleFrame2x2s = (wood: unknown) => wood !== "Rough sawn cedar";
// Between horizontal boards.
const BOARD_GAP = 0.25;
const BOARD = 5.5;
// Basket weave: the last of its 14 boards lies flat on top, over the posts.
export const WEAVE_CAP = 0.75;
// Full boards that are woven, whichever comes out closest to the height with the 2" under it and the flat one on top.
export const weaveBoards = (feet: unknown) => Math.round((Math.max(4, Math.min(6, Math.floor(Number(feet) || 6))) * 12 - OFF_GROUND - WEAVE_CAP) / BOARD);
export const weavePost = (feet: number) => (feet >= 6 ? 10 : 8);
// Scalloped: how far it dips, then 1" to the top rail. Rails between the posts can sit lower
// than 16' ones, which go by BOTTOM_RAIL.
export const SCALLOP = 6;
const BELOW_SCALLOP = 1;
const BETWEEN_POSTS = 4;
const DEPTHS: Record<number, number> = { 8: 27, 10: 36 };

export type WoodBuild = {
  kind: string;
  // What the materials are figured at. spacing: how far apart posts can really go.
  centersFt: number;
  spacing: string;
  heightIn: number;
  // Whether the estimate has a height for it, or it's just drawn that tall.
  hasHeight: boolean;
  postIn: number;
  rails: number;
  // On center. shadow: they're on both sides, or lapped, so the ones behind show between.
  pickets: { spacing: number; width: number; layout: "side" | "shadow" | "lapped" } | null;
  boards: number;
  isFramed: boolean;
  // Not framed, but the fence still ends even with the post.
  isFlush: boolean;
  // Ground to the top of the post. 0: Nate hasn't said for this one.
  postTopIn: number;
  // How deep the post goes. 0: same.
  depthIn: number;
  // With a tape hooked on top of the post, where the top edge of each rail goes.
  marks: Array<{ at: number; what: string }>;
  // Measured from the top of the top rail instead of the post.
  isFromRail: boolean;
  hasMiddle: boolean;
  // With 2 pieces of trim: a 2x4 behind the pickets, halfway between the top and bottom rails.
  isMiddleBehind: boolean;
  hasCap: boolean;
  hasPostCaps: boolean;
  // A shadowbox with post caps and a 2x4 laid flat between the posts, over the top rail and pickets.
  isFlatCapped?: boolean;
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

const HEIGHTS: Record<string, number[]> = { wood_standard: [4, 5, 6, 8], wood_picture_framed_4ft: [] };
const OPEN = ["wood_4_rail_wire_mesh", "wood_four_rail_poplar", "wood_hog_wire", "wood_split_rail", "wood_wire_mesh"];
export const woodHeights = (name: string) => {
  const kind = woodStyleKind(name);
  return !hasWoodSpec(name) || OPEN.includes(kind) ? [] : HEIGHTS[kind] ?? [4, 5, 6];
};
// Styles where the height changes nothing the estimate orders or charges.
const LOOK_ONLY = [...FRAMED.filter((k) => k !== "wood_picture_framed_4ft"), "wood_board_on_board"];
// 2x4x8s in each panel of a shadowbox. Nate: no middle rail at 4', but three 2x4s when it has post caps.
export const shadowboxRails = (feet: unknown, hasPostCaps: unknown) => (Math.floor(Number(feet) || 6) <= 4 && !hasPostCaps ? 2 : 3);
// At 4' with post caps, one of those three lies flat between the posts, so there's no 2x4x16 on top.
export const isFlatCapped = (feet: unknown, hasPostCaps: unknown) => Boolean(hasPostCaps) && Math.floor(Number(feet) || 6) <= 4;
export const isHeightLookOnly = (name: string) => hasWoodSpec(name) && LOOK_ONLY.includes(woodStyleKind(name));

// How the style usually comes at another height, with the posts the estimate would pick.
export function atHeight(name: string, height: number): MaterialsDetails {
  const d = styleDefaults(name);
  if (!height) return d;
  const kind = woodStyleKind(name);
  const postSize = kind === "wood_standard" && height >= 8 ? 12 : kind === "wood_horizontal" ? (height >= 6 ? 10 : 8) : kind === "wood_basket_weave" ? weavePost(height) : d.postSize;
  return { ...d, vinylPanelHeightFt: height, postSize };
}

export type WoodJob = { name: string; details: MaterialsDetails };
// Each wood fence on a job, once. Two sections built the same way share a drawing.
export function woodJobs(builds: Array<{ fenceType?: unknown; style?: unknown; details?: unknown }>): WoodJob[] {
  const seen = new Set<string>();
  return builds.flatMap(({ fenceType, style, details }) => {
    const name = String(style || "");
    if ((fenceType && fenceType !== "wood") || !hasWoodSpec(name)) return [];
    const job: WoodJob = { name, details: { ...styleDefaults(name), scallopedUse16FtRails: undefined, shadowboxUse16FtRails: undefined, ...(details as object) } as unknown as MaterialsDetails };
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
    spacing: "",
    heightIn: (isOpen || isShort ? 4 : tall) * 12,
    hasHeight: !isOpen,
    postIn: d.postDim === "6x6" ? 5.5 : 3.5,
    rails: 3, pickets: null, boards: 0, isFramed, isFlush: false, postTopIn: 0, depthIn: kind === "wood_split_rail" ? 0 : DEPTHS[d.postSize] ?? 0, marks: [], isFromRail: false, hasMiddle: false, isMiddleBehind: false, hasCap: cap, hasPostCaps: caps, top: "", mesh: "", isScalloped: false,
    wood: isHorizontal ? d.woodType : kind === "wood_four_rail_poplar" ? "Poplar" : kind === "wood_split_rail" ? d.splitRailMaterial : isOpen || kind === "wood_basket_weave" ? rail : kind === "wood_shadowbox" ? d.shadowboxBoardMaterial : d.picketMaterial
  };
  build.spacing = `${feetInches(build.centersFt * 12)} at most`;
  const side = { spacing, width: PICKET_IN, layout: "side" as const };
  const perPanel = (build.centersFt * 12) / spacing;

  const markRails = () => {
    build.postTopIn = build.heightIn - PAST_POST;
    const bottom = build.postTopIn - BOTTOM_RAIL;
    const step = (bottom - TOP_RAIL) / (build.rails - 1);
    build.marks = Array.from({ length: build.rails }, (_, i) => ({ at: TOP_RAIL + i * step, what: i === 0 ? "top of the top rail" : i === build.rails - 1 ? "top of the bottom rail" : build.rails === 3 ? "top of the middle rail, centered" : `top of rail ${i + 1}` }));
  };

  // Every shadowbox: 6' pickets starting 2" up, with the posts to the top of them. The bottom rail is
  // where standard has it, and the top one is as far from that end of the picket as it is from this one.
  // With a top cap the top rail goes right under it instead, even with the post.
  const shadowRails = (first = PICKET_ENDS) => {
    build.isFlush = true;
    build.postTopIn = build.heightIn + OFF_GROUND + (build.isFlatCapped ? CAP_POST : 0);
    const bottom = build.postTopIn - BOTTOM_RAIL;
    const step = (bottom - first) / (build.rails - 1);
    build.marks = Array.from({ length: build.rails }, (_, i) => ({ at: first + i * step, what: i === 0 ? "top of the top rail" : i === build.rails - 1 ? "top of the bottom rail" : "top of the middle rail, centered" }));
  };

  if (isHorizontal) {
    const profile = d.horizontalCedarBoardProfile === "1x6" ? "1x6" : "5/4x6";
    build.boards = tall >= 6 ? 13 : tall === 5 ? 11 : 9;
    build.isFlush = true;
    build.postTopIn = OFF_GROUND + build.boards * BOARD + (build.boards - 1) * BOARD_GAP;
    panel(build.boards / 2, `${profile}x12 boards, ${lower(d.woodType)}`);
    panel(0.25, `${profile}x12 up the middle, on the back`);
    if (d.horizontalCedarVerticals) post(0.5, `${profile}x12 up the face`);
    if (cap) panel(0.5, `${profile}x12 on top`);
  } else if (isFramed) {
    const isAdded = isShort && hasShortMiddle(d);
    build.rails = isShort ? 2 + extra + (isAdded ? 1 : 0) : kind === "wood_niko" || kind === "wood_picture_framed_lattice" ? 4 + extra : 3 + extra;
    build.pickets = kind === "wood_board_on_board_fence" ? { spacing: 8, width: PICKET_IN, layout: "lapped" } : side;
    build.top = kind === "wood_niko" ? "grid" : kind === "wood_casto" || key === "mary-jane" ? "spindles" : kind === "wood_am" || kind === "wood_picture_framed_lattice" ? "lattice" : "";
    // Nate's photos of these two have trim at the top and bottom only.
    build.hasMiddle = isAdded || (!isShort && key !== "2 trim picture framed" && (kind === "wood_am" || d.pictureFrameTrimPieces !== 2));
    build.isMiddleBehind = !build.hasMiddle && !build.top && !isShort && build.rails > 2;
    // Post caps change how far the post sticks up, not where the rails are.
    const above = caps ? CAP_POST : 0;
    build.postTopIn = build.heightIn + OFF_GROUND + above;
    const bottom = build.postTopIn - OFF_GROUND - RAIL;
    if (caps) build.marks.push({ at: above, what: "top of the rail and trim, with a 2x4 flat on top of it" });
    // Niko: the grid, a flat 2x4, the upper rail on its edge, then the middle one centered between that and the bottom.
    if (build.top === "grid" && !caps) {
      const upper = GRID.tall + FLAT;
      build.marks.push({ at: upper, what: "top of the upper rail, under the flat 2x4" }, { at: (upper + bottom) / 2, what: "top of the middle rail, centered in the pickets" });
    }
    // Nate hasn't given the middle for the others with a design at the top.
    if (build.hasMiddle && !build.top) build.marks.push(d.pictureFrameMiddle === "center" ? { at: (above + bottom) / 2, what: "top of the middle trim, centered" } : { at: above + MIDDLE_IN, what: "top of the middle trim" });
    if (build.isMiddleBehind) build.marks.push({ at: (above + bottom) / 2, what: "top of the middle 2x4, centered" });
    build.marks.push({ at: bottom, what: "top of the bottom rail" });
    panel(build.rails, `2x4x8 rails, ${lower(rail)}`);
    if (cap) panel(0.5, `2x4x16 top cap, ${lower(d.topCapMaterial || rail)}`);
    panel(kind === "wood_board_on_board_fence" ? 22.5 : perPanel, `6' pickets, ${picket}`);
    if (kind === "wood_niko" || kind === "wood_casto") panel(kind === "wood_niko" ? 8 : 7, `2x2x8, ${lower(d.twoByTwoMaterial)}`);
    panel(kind === "wood_am" ? 5 : d.pictureFrameTrimPieces === 2 ? 2 : 3, `1x4x8 trim, ${lower(d.pictureFrameTrimMaterial || d.trimMaterial)}`);
  } else if (kind === "wood_standard" || kind === "wood_board_on_board") {
    build.rails = kind === "wood_standard" ? (tall >= 8 ? 4 : tall <= 4 ? 2 : 3) : 3;
    build.pickets = kind === "wood_standard" ? side : { spacing: 8, width: PICKET_IN, layout: "lapped" };
    markRails();
    panel(build.rails / 2, `2x4x16 rails, staggered, ${lower(rail)}`);
    panel(kind === "wood_standard" ? perPanel : 22.5, `${kind === "wood_standard" && tall >= 8 ? 8 : 6}' pickets, ${picket}`);
  } else if (kind === "wood_scalloped") {
    const long = d.scallopedUse16FtRails;
    build.rails = tall >= 6 ? 3 : 2;
    build.pickets = side;
    build.isScalloped = true;
    {
      const first = SCALLOP + BELOW_SCALLOP;
      const last = build.heightIn - (long ? BOTTOM_RAIL : BETWEEN_POSTS + RAIL);
      build.marks.push({ at: first, what: `top of the top rail, ${inches(BELOW_SCALLOP)} below the scallop` });
      // Which rails it is decides the rest.
      if (long !== undefined) {
        if (build.rails > 2) build.marks.push({ at: (first + last) / 2, what: "top of the middle rail, centered" });
        build.marks.push({ at: last, what: "top of the bottom rail" });
      }
    }
    panel(long ? build.rails / 2 : build.rails, `${railSize(long)} rails, ${lower(rail)}`);
    panel(perPanel, `6' pickets, ${picket}`);
  } else if (kind === "wood_shadowbox") {
    build.pickets = { spacing: 7, width: FOUR_INCH, layout: "shadow" };
    build.isFlatCapped = isFlatCapped(tall, caps);
    build.hasCap = !build.isFlatCapped;
    build.rails = tall <= 4 ? 2 : 3;
    shadowRails(build.isFlatCapped ? CAP_POST : 0);
    panel(shadowboxRails(tall, caps), `2x4x8 rails, ${lower(rail)}`);
    if (build.hasCap) panel(0.5, `2x4x16 on top, ${lower(rail)}`);
    panel(180 / 7, `1x4 boards, ${lower(d.shadowboxBoardMaterial)}`);
  } else if (kind === "wood_shadowbox_pickets" || kind === "wood_shadowbox_top_cap") {
    const isCapped = kind === "wood_shadowbox_top_cap";
    const long = isCapped ? false : d.shadowboxUse16FtRails;
    build.rails = tall <= 4 ? 2 : 3;
    build.pickets = { spacing: 8, width: PICKET_IN, layout: "shadow" };
    build.hasCap = isCapped;
    build.isFlatCapped = !isCapped && isFlatCapped(tall, caps);
    shadowRails(isCapped ? 0 : build.isFlatCapped ? CAP_POST : PICKET_ENDS);
    const count = isCapped ? build.rails : shadowboxRails(tall, caps);
    panel(long ? count / 2 : count, `${railSize(long)} rails, ${lower(rail)}`);
    if (isCapped) panel(0.5, `2x4x16 top cap, ${lower(d.topCapMaterial || rail)}`);
    panel(22.5, `6' pickets, ${picket}`);
  } else if (kind === "wood_basket_weave") {
    build.boards = weaveBoards(tall);
    build.isFlush = true;
    build.hasCap = true;
    build.postTopIn = OFF_GROUND + build.boards * BOARD;
    build.heightIn = build.postTopIn + WEAVE_CAP;
    panel(build.boards + 1, `1x6x8 boards, ${lower(rail)}`);
    panel(3, `2x2x8, one at each post and one in the middle, ${lower(d.twoByTwoMaterial)}`);
  } else if (kind === "wood_hog_wire") {
    build.rails = 2;
    build.mesh = "cattle";
    // It's in Nate's photo, and it goes on unless the posts are capped instead.
    build.hasCap = !caps;
    build.heightIn = OFF_GROUND + CATTLE_PANEL;
    build.hasHeight = true;
    if (!caps) {
      build.isFlush = true;
      build.postTopIn = build.heightIn;
      build.marks = [{ at: CATTLE_PANEL - RAIL, what: "top of the bottom rail" }];
    }
    const has2x2s = cattleFrame2x2s(d.railMaterial);
    panel(5 + extra - (has2x2s ? 1 : 0), `2x4x8 for the frame, ${lower(rail)}`);
    if (has2x2s) panel(2, `2x2x8 spindles for the frame, ${lower(rail)}`);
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
  // Not a depth that post can reach.
  if (build.postTopIn + build.depthIn > d.postSize * 12) build.depthIn = 0;
  // The rails go in the same places with or without the wire.
  if (kind === "wood_four_rail_poplar" || kind === "wood_4_rail_wire_mesh" || (build.mesh === "roll" && kind !== "wood_split_rail")) {
    build.heightIn = OFF_GROUND + WIRE;
    build.hasHeight = true;
    build.isFromRail = true;
    const step = (WIRE - BOARD) / (build.rails - 1);
    build.marks = Array.from({ length: build.rails - 1 }, (_, i) => ({ at: step * (i + 1), what: i === build.rails - 2 ? "top of the bottom rail" : build.rails === 3 ? "top of the middle rail, centered" : `top of rail ${i + 2}` }));
  }
  // Nate: anything under 8', so 8' and 16' boards reach.
  if (build.centersFt === 7.5) build.spacing = "Under 8'";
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

// Picture framed with three pieces of trim, and nothing at the top to work around.
// 4' picture framed comes without a middle rail. This is one with it added, and its third piece of trim.
export const hasShortMiddle = (d: Pick<MaterialsDetails, "pictureFrameMiddle" | "pictureFrameTrimPieces">) => d.pictureFrameMiddle === "center" && d.pictureFrameTrimPieces === 3;
export const canPickMiddle = (name: string, d: MaterialsDetails) => {
  const { build } = woodBuild(name, d);
  return build.isFramed && build.kind !== "wood_picture_framed_4ft" && build.hasMiddle && !build.top;
};
// The open space between each rail and the next, down from the same place as the marks. Empty when Nate hasn't said where one goes.
const NO_SPACING = ["wood_horizontal", "wood_basket_weave", "wood_split_rail"];
export function railGaps(b: WoodBuild): Array<{ from: number; to: number; names: [string, string]; step: number }> {
  if (NO_SPACING.includes(b.kind) || (b.top && (b.top !== "grid" || b.hasPostCaps))) return [];
  const spots = b.marks.map((m) => ({ at: m.at, name: m.what.match(/upper|middle|bottom|rail \d/)?.[0] ?? "top" }));
  // Even with the top of the post, or what it's measured from.
  if (!spots.some((s) => s.name === "top" || s.name === "upper")) spots.unshift({ at: 0, name: "top" });
  if (spots.at(-1)?.name !== "bottom") return [];
  const tall = b.isFromRail ? BOARD : RAIL;
  return spots.slice(1).map((s, i) => ({ from: spots[i].at + tall, to: s.at, names: [spots[i].name, s.name], step: s.at - spots[i].at }));
}
const TOPS = { grid: "2x2 grid", spindles: "2x2 spindles", lattice: "lattice" };
export function woodSpec(name: string, details?: MaterialsDetails): Spec {
  const { build: b, parts, d } = woodBuild(name, details);
  const rows: Spec["rows"] = [];
  const add = (label: string, value: string | false | undefined) => value && rows.push([label, value]);
  if (b.isFromRail) add("Top rail", `${inches(b.heightIn)} from the ground to the top of it`);
  else add("Height", b.hasHeight ? (b.kind === "wood_basket_weave" ? `${inches(b.heightIn)} finished, from the ground to the top of the flat board` : feet(b.heightIn)) : "");
  add(b.kind === "wood_horizontal" ? "Top of the top board" : "Top of post", b.postTopIn > 0 && `${inches(b.postTopIn)} off the ground${(b.isFramed || b.isFlush) && b.hasCap ? (b.kind === "wood_basket_weave" ? ", even with the top of the stack. The flat board goes over it" : ", with the top cap above that") : ""}${b.kind.startsWith("wood_shadowbox") && !b.isFlatCapped ? `. Even with the top of the ${b.kind === "wood_shadowbox" ? "boards" : "pickets"}` : ""}`);
  add("Post depth", b.depthIn > 0 && `${inches(b.depthIn)} in the ground`);
  const wanted = DEPTHS[d.postSize] ?? 0;
  add("Check the posts", b.postTopIn > 0 && wanted > 0 && !b.depthIn && `An ${d.postSize}' post is too short for ${inches(b.postTopIn)} up and ${inches(wanted)} down. It would only be ${inches(d.postSize * 12 - b.postTopIn)} in the ground. Ask Nate or Cam.`);
  if (b.marks[0]?.at === 0) add("Top rail", `Right under the top cap, even with the top of the post and ${b.kind === "wood_shadowbox" ? "boards" : "pickets"}`);
  b.marks.filter((m) => m.at > 0).forEach((m, i) => add(i ? "" : b.isFromRail ? "Down from the top of the top rail" : b.isScalloped ? "Down from the top of the tallest picket" : "Down from the top of the post", `${inches(m.at)} to the ${m.what}`));
  if (b.isScalloped) {
    const between = `${inches(BETWEEN_POSTS)} from the ground to the bottom of it`;
    const long = `${inches(BOTTOM_RAIL)} from the ground to the top of it`;
    add("Scallop", `${inches(SCALLOP)} deep`);
    add("Bottom rail", d.scallopedUse16FtRails === undefined ? `Rails between the posts: ${between}. 16' rails: ${long}` : d.scallopedUse16FtRails ? long : between);
  }
  add("Wire", b.mesh === "roll" && (b.kind === "wood_split_rail" ? `Starts ${inches(OFF_GROUND)} off the ground` : `${inches(WIRE)} tall, starting ${inches(OFF_GROUND)} off the ground`));
  add("Bottom rail", (b.isFramed || ["wood_hog_wire", "wood_wire_mesh", "wood_four_rail_poplar", "wood_4_rail_wire_mesh"].includes(b.kind)) && `${inches(OFF_GROUND)} off the ground`);
  if (b.kind === "wood_horizontal") {
    add("Boards", `${b.boards} high, ${inches(BOARD)} wide, ${inches(BOARD_GAP)} apart`);
    add("Bottom board", `${inches(OFF_GROUND)} off the ground`);
  }
  if (b.kind.startsWith("wood_shadowbox")) {
    const one = b.kind === "wood_shadowbox" ? "board" : "picket";
    add(`Bottom of the ${one}s`, `${inches(OFF_GROUND)} off the ground`);
    add("Third 2x4", b.rails === 2 && b.hasPostCaps && b.kind !== "wood_shadowbox_top_cap" && `Laid flat to cap the top 2x4 and the ${one}s`);
    add("Past the rails", b.marks[0]?.at === 0 || b.isFlatCapped ? `${inches(PICKET_ENDS)} of ${one} below the bottom rail` : `${inches(PICKET_ENDS)} of ${one} above the top rail, and the same below the bottom one`);
  }
  if (b.kind === "wood_basket_weave") {
    add("Rails", "None");
    add("2x2s", "Standing up, centered on each post, with one more woven into the middle");
    add("Boards", `${b.boards + 1} in each panel. ${b.boards} woven, ${inches(BOARD)} wide and stacked tight: ${inches(b.boards * BOARD)}. Nothing gets cut down`);
    add("Bottom board", `${inches(OFF_GROUND)} off the ground`);
    add("Top board", `The last one, laid flat to cap it. It adds ${inches(WEAVE_CAP)}`);
  }
  if (b.kind === "wood_hog_wire") {
    add("Cattle panel", `${inches(CATTLE_PANEL)} tall, starting ${inches(OFF_GROUND)} off the ground`);
    add("Top rail", "Even with the top of the post");
    add("Top cap", b.hasCap && "A 2x4 laid flat across the posts and the top rail");
  }
  if (b.kind === "wood_split_rail") add("Rail heights", "Set by the holes in the posts");
  const gaps = railGaps(b);
  const isEven = gaps.length > 1 && gaps.every((g) => Math.abs(g.step - gaps[0].step) < 0.01);
  (isEven ? gaps.slice(0, 1) : gaps).forEach((g, i) => add(i ? "" : "Between the rails", `${inches(g.to - g.from)} ${isEven ? "between each one" : `between the ${g.names[0]} and ${g.names[1]} rails`}, ${inches(g.step)} from top to top`));
  add("Between the rails", !gaps.length && Boolean(b.top) && `Not set yet. It depends on how tall the ${b.top === "grid" ? "top section is" : b.top === "lattice" ? "lattice is" : "spindles are"}, so ask Nate or Cam`);
  if (b.top === "grid") {
    add("Rails", `${b.rails} 2x4s in each panel`);
    ["Bottom rail", "Middle rail, centered in the pickets", "Upper rail, at the top of the cut pickets", `One laid flat on the upper rail. The 2x2 grid sits on it${b.hasCap ? ", and the top cap goes over the grid" : ""}`, ...(b.hasPostCaps ? ["One laid flat on top"] : [])].forEach((v, i) => add("", `${i + 1}. ${v}`));
  }
  if (b.top === "spindles") add("Rails", "One at the bottom and one at the top of the cut pickets, with a 2x4 flat on top of that. The spindles sit on the flat 2x4. No middle rail, the board across the middle is only trim");
  add("Post spacing", `${b.spacing}, center to center`);
  add("Posts", b.kind === "wood_split_rail" ? `Split rail posts, ${b.rails} hole, ${d.splitRailMaterial.toLowerCase()}` : `${d.postDim} x ${d.postSize}', ${d.postType.toLowerCase()}`);
  if (b.pickets) {
    const { spacing, width, layout } = b.pickets;
    const gap = spacing - width;
    const lap = (width - gap) / 2;
    add(b.kind === "wood_shadowbox" ? "Boards" : "Pickets", layout === "side" ? `${width}" wide${gap ? `, ${gap}" apart` : ", touching"}` : layout === "shadow" ? `${width}" wide on both sides, ${gap}" apart${lap > 0 ? `, overlapping ${lap}" at each edge` : ", so each one covers the gap behind it"}` : `Two layers, ${width}" wide. The front ones cover a ${gap}" gap and lap ${lap}" on each side`);
  }
  if (b.top) add("Top section", TOPS[b.top][0].toUpperCase() + TOPS[b.top].slice(1) + (b.top === "grid" ? `, ${inches(GRID.tall)} tall: three 2x2s across, 1 1/2" each, with two rows of ${inches(GRID.gap)} openings. Spindles about ${inches(GRID.gap)} apart, inside to inside` : ""));
  add("Post caps", b.hasPostCaps && "Yes");
  parts.forEach((p, i) => add(i ? "" : p.each === "panel" ? `In each ${b.centersFt}' panel` : "On each post", amount(p)));
  add("Concrete", "160 lb a post, two 80 lb bags");
  if (b.pickets) add("Nails", `6 a ${b.kind === "wood_shadowbox" ? "board" : "picket"}, ${/cedar$|cedar [35]/i.test(b.wood) ? "stainless" : "galvanized"} ring shank`);
  if (b.kind === "wood_four_rail_poplar") add("Nails", `3" galvanized ring shank`);
  add("Gates", b.kind === "wood_split_rail" ? "5 pieces of framing and 10 cedar pickets for a walk gate, double that for a double" : "5 pieces of framing for a walk gate, 10 for a double");
  return { title: woodTitle(name), rows, note: b.hasHeight ? undefined : "Your materials don't set a height for this one, so it's drawn at 4'." };
}
