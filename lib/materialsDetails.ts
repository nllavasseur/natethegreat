import type { AddOns, AluminumDistributor, Cap, Extra, GateShape } from "@/lib/aluminumDistributors";
import type { DriveGate } from "@/lib/driveGate";
import type { ChainPick } from "@/lib/chainLink";
import type { VinylDistributor } from "@/lib/homestead";
import type { VinylParts, VinylPostSize, VinylTop } from "@/lib/weatherables";

// How a fence is built, as picked on the estimate. No prices here: the crew app
// uses this file too.
export type MaterialsDetails = {
  woodType: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  railMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  topCapMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  picketMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar" | "Rough sawn cedar 5/8" | "Rough sawn cedar 3/4";
  picketSpacingIn: 5.5 | 7 | 8;
  trimMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  twoByTwoMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  horizontalCedarBoardProfile: "5/4" | "1x6";
  horizontalCedarBoardMaterial: "Pressure Treated" | "5/4 cedar" | "1x6 cedar" | "CedarTone";
  shadowboxBoardMaterial: "Pressure Treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  shadowboxUse16FtRails: boolean;
  fiveQuarterTwoRailMeshVerticals: boolean;
  fiveQuarterTwoRailMeshCorners: boolean;
  wireMeshCornerBoardsOverride: number;
  wireMeshVerticalBoardsOverride: number;
  postDim: "4x4" | "6x6";
  postSize: 8 | 10 | 12 | 14;
  postType: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  postCaps: boolean;
  topCaps: boolean;
  arbor: boolean;
  splitRailRails: 2 | 3;
  splitRailWireMesh: boolean;
  splitRailMaterial: "Pressure treated" | "Cedar tone";
  fourRailPoplarWireMesh: boolean;
  fourRailPoplarPostCaps: boolean;
  fourRailPoplarThreeRail: boolean;
  // Missing on quotes from when this style was ordered as 2x4 rails and pickets by mistake. Those keep their price.
  fourRailPoplarBoards: boolean;
  // Missing on quotes from before this style ordered nails. Those keep their price.
  fourRailPoplarNails: boolean;
  fourRailWireMeshWireMesh: boolean;
  fourRailWireMeshPostCaps: boolean;
  fourRailWireMeshThreeRail: boolean;
  splitRailCornerPosts: number;
  splitRailEndPosts: number;
  pictureFrameTrimPieces: 2 | 3 | 5;
  // Where picture framing's middle rail and trim go. Missing: 22" down. On 4' picture framed, missing is none.
  pictureFrameMiddle?: "22" | "center";
  pictureFrameTrimMaterial: "Pressure treated" | "Cedar" | "Cedar tone" | "Rough sawn cedar";
  takeoffPreset: "standard" | "horizontal_cedar";
  horizontalCedarVerticals: boolean;
  horizontalCedarCornerAdjust: number;
  horizontalCedarExtraBoards: number;
  aluminumDistributor: AluminumDistributor;
  aluminumPanelHeight: number;
  // By segment: which latch, when it isn't the one the gate comes with.
  aluminumLatches: Record<string, string>;
  // Weatherables only.
  aluminumArchedGates: Record<string, boolean>;
  // The rest are only for Aluminum Fences Direct. By segment: how wide each gate is, or each
  // side of a double one, in inches.
  aluminumGateWidths: Record<string, number>;
  aluminumGateExtras: Record<string, Extra[]>;
  aluminumGateShapes: Record<string, GateShape>;
  aluminumAddOns: AddOns;
  aluminumCap: Cap;
  aluminumPanelWidth: number;
  aluminumColor: string;
  aluminumGateAuto: boolean;
  aluminumCornerPosts: number;
  aluminumGatePosts: number;
  aluminumEndPosts: number;
  aluminumBlankPosts: number;
  mansfieldWalkGateOptions: string[];
  mansfieldDoubleGateOptions: string[];
  mansfieldBlankGatePost: boolean;
  atlanticWalkGateOptions: string[];
  atlanticDoubleGateOptions: string[];
  pacificWalkGateOptions: string[];
  pacificDoubleGateOptions: string[];
  toledoWalkGateOptions: string[];
  toledoDoubleGateOptions: string[];
  vinylColor: string;
  // Parts in a color of their own. See lib/vinylMix.ts.
  vinylParts: VinylParts;
  vinylPanelWidthFt: number;
  vinylPanelHeightFt: number;
  vinylCornerPosts: number;
  vinylEndPosts: number;
  vinylBlankPosts: number;
  vinylThreeWayPosts: number;
  vinylPostStiffeners: number;
  // Missing on quotes from when that number included the ones for gates. See lib/vinylStiffeners.ts.
  vinylStiffenersAreExtra: boolean;
  vinylPostSize: VinylPostSize;
  vinylTop: VinylTop;
  // Who the style list is from. A fence's own name says whose it is.
  vinylDistributor: VinylDistributor;
  // Homestead's: which cap, and whether they put the gates together.
  vinylCap: string;
  vinylGatesAssembled: boolean;
  // Chosen gate widths in inches, by segment id.
  vinylGateWidths: Record<string, number>;
  // A gate in a different style than its fence, by segment id.
  vinylGateStyles: Record<string, string>;
  // Everything about a chain link fence.
  chainLink: ChainPick | null;
  // Custom driveway gates, by segment id. Null: it was one, and is a regular gate again.
  driveGates: Record<string, DriveGate | null>;
  // What the fabricator charges for each. Apart from the gate itself, which the crew sees.
  driveGatePrices: Record<string, number>;
  railEndBracketPacks: number;
  scallopedUse16FtRails: boolean;
  heavyDutyDoubleGateFlipLatchQty: number;
  heavyDutySlideBoltQty: number;
  concretePostMount4x4Qty: number;
  concreteMix: "standard" | "fast_set";
};

export const DEFAULT_MATERIALS_DETAILS: MaterialsDetails = {
  woodType: "Pressure treated",
  railMaterial: "Pressure treated",
  topCapMaterial: "Pressure treated",
  picketMaterial: "Pressure treated",
  picketSpacingIn: 5.5,
  trimMaterial: "Pressure treated",
  twoByTwoMaterial: "Pressure treated",
  horizontalCedarBoardProfile: "5/4",
  horizontalCedarBoardMaterial: "Pressure Treated",
  shadowboxBoardMaterial: "Pressure Treated",
  shadowboxUse16FtRails: false,
  fiveQuarterTwoRailMeshVerticals: true,
  fiveQuarterTwoRailMeshCorners: true,
  wireMeshCornerBoardsOverride: -1,
  wireMeshVerticalBoardsOverride: -1,
  postDim: "4x4",
  postSize: 8,
  postType: "Pressure treated",
  postCaps: false,
  topCaps: false,
  arbor: false,
  splitRailRails: 3,
  splitRailWireMesh: false,
  splitRailMaterial: "Pressure treated",
  fourRailPoplarWireMesh: false,
  fourRailPoplarPostCaps: false,
  fourRailPoplarThreeRail: false,
  fourRailPoplarBoards: false,
  fourRailPoplarNails: false,
  fourRailWireMeshWireMesh: false,
  fourRailWireMeshPostCaps: false,
  fourRailWireMeshThreeRail: false,
  splitRailCornerPosts: 0,
  splitRailEndPosts: 0,
  pictureFrameTrimPieces: 3,
  pictureFrameTrimMaterial: "Pressure treated",
  takeoffPreset: "standard",
  horizontalCedarVerticals: false,
  horizontalCedarCornerAdjust: 0,
  horizontalCedarExtraBoards: 0,
  aluminumDistributor: "weatherables",
  aluminumPanelHeight: 48,
  aluminumGateWidths: {},
  aluminumGateExtras: {},
  aluminumGateShapes: {},
  aluminumAddOns: {},
  aluminumCap: "flat",
  aluminumLatches: {},
  aluminumArchedGates: {},
  aluminumPanelWidth: 6,
  aluminumColor: "Black",
  aluminumGateAuto: true,
  aluminumCornerPosts: 0,
  aluminumGatePosts: 0,
  aluminumEndPosts: 0,
  aluminumBlankPosts: 0,
  mansfieldWalkGateOptions: [] as string[],
  mansfieldDoubleGateOptions: [] as string[],
  mansfieldBlankGatePost: false,
  atlanticWalkGateOptions: [] as string[],
  atlanticDoubleGateOptions: [] as string[],
  pacificWalkGateOptions: [] as string[],
  pacificDoubleGateOptions: [] as string[],
  toledoWalkGateOptions: [] as string[],
  toledoDoubleGateOptions: [] as string[],
  vinylColor: "White",
  vinylParts: {},
  vinylPanelWidthFt: 6,
  vinylPanelHeightFt: 6,
  vinylCornerPosts: 0,
  vinylEndPosts: 0,
  vinylBlankPosts: 0,
  vinylThreeWayPosts: 0,
  vinylPostStiffeners: 0,
  vinylStiffenersAreExtra: true,
  vinylPostSize: 5,
  vinylTop: "Spade",
  vinylDistributor: "weatherables",
  vinylCap: "Pyramid",
  vinylGatesAssembled: false,
  vinylGateWidths: {},
  vinylGateStyles: {},
  chainLink: null,
  driveGates: {},
  driveGatePrices: {},
  railEndBracketPacks: 0,
  scallopedUse16FtRails: false,
  heavyDutyDoubleGateFlipLatchQty: 0,
  heavyDutySlideBoltQty: 0,
  concretePostMount4x4Qty: 0,
  concreteMix: "standard"
};

export function woodStyleKind(styleName: string | null | undefined) {
  const nRaw = String(styleName || "");
  const n = nRaw
    .trim()
    .toLowerCase()
    .replaceAll("/", ":")
    .replaceAll("-", " ")
    .replace(/\s+/g, " ");

  if (n === "standard privacy" || n === "standard") return "wood_standard";
  if (n === "horizontal cedar" || n === "horizontal") return "wood_horizontal";
  if (n === "niko" || n === "all cedar niko") return "wood_niko";
  if (n === "casto") return "wood_casto";
  if (n === "a & m") return "wood_am";
  if (n === "4' picture framed") return "wood_picture_framed_4ft";
  if (n === "picture framed lattice panel") return "wood_picture_framed_lattice";
  if (n === "picture framed" || n.startsWith("picture framed") || n.includes("picture framed")) return "wood_picture_framed";
  if (n === "mary jane") return "wood_picture_framed";
  if (n === "picture framed caps") return "wood_picture_framed";
  if (n === "hog wire" || n === "hog-wire" || n.includes("hog wire") || n.includes("hog-wire")) return "wood_hog_wire";
  if ((n.includes("4 rail") || n.includes("four rail")) && n.includes("wire") && n.includes("mesh")) return "wood_4_rail_wire_mesh";
  if (n === "4 rail wire mesh" || n.includes("4 rail wire mesh")) return "wood_4_rail_wire_mesh";
  if (n === "3 rail w/ wire mesh" || n.includes("wire mesh") || n.includes("hog-wire") || n.includes("hog wire") || n.includes("mesh")) return "wood_wire_mesh";
  if (n === "split rail" || n.includes("split rail")) return "wood_split_rail";
  if (n === "shadowbox top cap" || n.includes("shadowbox top cap")) return "wood_shadowbox_top_cap";
  if (n === "1x4 shadowbox" || n.includes("1x4 shadowbox")) return "wood_shadowbox";
  if (n === "shadowbox") return "wood_shadowbox_pickets";
  if (n.includes("shadowbox")) return "wood_shadowbox_pickets";
  if (n === "basket weve" || n === "basket weave" || n.includes("basket weve") || n.includes("basket weave")) return "wood_basket_weave";
  if (n === "board on board fence" || n.includes("board on board fence") || n.includes("board-on-board-fence")) return "wood_board_on_board_fence";
  if (n === "board on board" || n.includes("board on board") || n.includes("board-on-board")) return "wood_board_on_board";
  if (n === "four rail poplar" || n.includes("four rail poplar")) return "wood_four_rail_poplar";
  if (n === "scalloped" || n.includes("scalloped")) return "wood_scalloped";
  return n;
}

// How a style comes before anything is changed.
export function styleDefaults(name: string): MaterialsDetails {
  const styleName = String(name || "").trim().toLowerCase();

  const normalized = styleName
    .replaceAll("/", ":")
    .replaceAll("-", " ")
    .replace(/\s+/g, " ");

  let overrides: Partial<MaterialsDetails> = {};

  if (styleName === "horizontal" || styleName === "horizontal cedar") {
    overrides = {
      woodType: "Cedar",
      railMaterial: "Cedar",
      picketMaterial: "Cedar",
      trimMaterial: "Cedar",
      twoByTwoMaterial: "Cedar",
      horizontalCedarBoardMaterial: "5/4 cedar",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "horizontal_cedar",
      horizontalCedarVerticals: true,
      horizontalCedarCornerAdjust: 0,
      topCaps: false
    };
  } else if (styleName === "board on board fence" || normalized === "board on board fence") {
    overrides = {
      woodType: "Pressure treated",
      picketMaterial: "Pressure treated",
      railMaterial: "Pressure treated",
      trimMaterial: "Pressure treated",
      twoByTwoMaterial: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      topCaps: true
    };
  } else if (styleName === "picture framed flat top") {
    overrides = {
      woodType: "Pressure treated",
      picketMaterial: "Pressure treated",
      railMaterial: "Pressure treated",
      trimMaterial: "Pressure treated",
      twoByTwoMaterial: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      topCaps: true
    };
  } else if (styleName === "2 trim picutre framed") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "basket-weve") {
    overrides = { postSize: 10 };
  } else if (styleName === "2 trim picture framed") {
    overrides = { postSize: 10, pictureFrameTrimPieces: 2 };
  } else if (styleName === "4' picture framed") {
    overrides = {
      pictureFrameTrimPieces: 2,
      woodType: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (normalized === "5:4 2 rail mesh") {
    overrides = {
      woodType: "Cedar",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: false
    };
  } else if (styleName === "a & m") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: true,
      topCaps: false,
      pictureFrameTrimPieces: 5
    };
  } else if (styleName === "all cedar niko") {
    overrides = {
      topCapMaterial: "Cedar",
      woodType: "Cedar",
      railMaterial: "Cedar",
      picketMaterial: "Cedar",
      trimMaterial: "Cedar",
      twoByTwoMaterial: "Cedar",
      postSize: 10,
      postType: "Cedar",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "niko") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "all cedar picture framed") {
    overrides = {
      woodType: "Cedar",
      railMaterial: "Cedar",
      picketMaterial: "Cedar",
      trimMaterial: "Cedar",
      twoByTwoMaterial: "Cedar",
      postSize: 10,
      postType: "Cedar",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: false
    };
  } else if (styleName === "casto") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: true,
      topCaps: false
    };
  } else if (normalized === "mary jane") {
    overrides = {
      woodType: "Cedar",
      railMaterial: "Cedar",
      picketMaterial: "Cedar",
      trimMaterial: "Cedar",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: true,
      topCaps: false
    };
  } else if (styleName === "picture framed caps") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: true,
      topCaps: false
    };
  } else if (styleName === "picture framed lattice panel") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      pictureFrameTrimPieces: 3,
      pictureFrameTrimMaterial: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "scalloped") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      vinylPanelHeightFt: 5,
      topCaps: false,
      scallopedUse16FtRails: false
    };
  } else if (styleName === "shadowbox top cap") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      vinylPanelHeightFt: 6,
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "board on board") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      topCaps: false
    };
  } else if (styleName === "four rail poplar" || styleName === "four rail poplar 6x6") {
    overrides = {
      woodType: "Pressure treated",
      postDim: "6x6",
      railMaterial: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      fourRailPoplarWireMesh: false,
      fourRailPoplarPostCaps: false,
      fourRailPoplarThreeRail: false,
      fourRailPoplarBoards: true,
      fourRailPoplarNails: true,
      topCaps: false
    };
  } else if (styleName === "hog-wire" || styleName === "hog wire") {
    // A 2x4x16 laid flat on top, besides the five 2x4x8s a panel.
    overrides = { topCaps: true };
  } else if (styleName === "4 rail wire mesh") {
    overrides = {
      woodType: "Pressure treated",
      railMaterial: "Pressure treated",
      postDim: "4x4",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      fourRailWireMeshWireMesh: false,
      fourRailWireMeshPostCaps: false,
      fourRailWireMeshThreeRail: false,
      topCaps: false
    };
  } else if (styleName === "hog wire") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: true
    };
  } else if (styleName === "shadowbox") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: false
    };
  } else if (styleName === "1x4 shadowbox") {
    overrides = {
      woodType: "Pressure treated",
      shadowboxBoardMaterial: "Pressure Treated",
      postSize: 10,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      postCaps: false,
      topCaps: false
    };
  } else if (styleName === "4 foot wire mesh") {
    overrides = {
      woodType: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      topCaps: false
    };
  } else if (styleName.includes("split rail")) {
    overrides = {
      woodType: "Pressure treated",
      postSize: 8,
      postType: "Pressure treated",
      takeoffPreset: "standard",
      splitRailRails: 3,
      splitRailWireMesh: false,
      topCaps: false
    };
  }

  const base = { ...DEFAULT_MATERIALS_DETAILS, ...overrides };

  // If a style only specifies a woodType (material set), keep trim aligned by default.
  if (overrides.trimMaterial === undefined) base.trimMaterial = base.woodType;
  if (overrides.pictureFrameTrimMaterial === undefined) base.pictureFrameTrimMaterial = base.woodType;
  return base;
}
