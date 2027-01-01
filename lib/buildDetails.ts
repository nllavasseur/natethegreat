import { has8ftPanels } from "@/lib/aluminumDistributors";
import { chainStyle } from "@/lib/chainLink";
import { chainSpec } from "@/lib/chainSpecs";
import { colorLabel, isMixed, mixParts, partColors } from "@/lib/vinylMix";
import { styleDefaults, woodStyleKind, type MaterialsDetails } from "@/lib/materialsDetails";

export type CrewBuild = {
  id: string | null;
  fenceType: string | null;
  style: string;
  extraPosts: number | null;
  extraPostSize: number | null;
  details: Partial<MaterialsDetails>;
};

export type CrewDesign = {
  name: string | null;
  postCentersFt: number | null;
  pickets: string | null;
  picketSpacingIn: number | null;
  wireMesh: boolean;
  perPanel: Array<{ name: string; qty: number }>;
  perPost: Array<{ name: string; qty: number }>;
};

// changed: not how this style usually comes.
export type BuildRow = { label: string; value: string; changed?: boolean };

const TRIMMED = ["wood_picture_framed", "wood_niko", "wood_casto", "wood_am", "wood_picture_framed_4ft", "wood_picture_framed_lattice", "wood_board_on_board_fence"];
// Always topped with 2x4s, one way or the other.
const CAPPED = [...TRIMMED, "wood_hog_wire", "wood_shadowbox_top_cap"];
const PICKETED = [...TRIMMED, "wood_standard", "wood_board_on_board", "wood_scalloped", "wood_shadowbox_pickets", "wood_shadowbox_top_cap"];
const WITH_HEIGHT = ["wood_standard", "wood_scalloped", "wood_horizontal", ...TRIMMED.filter((k) => k !== "wood_picture_framed_4ft"), "wood_board_on_board", "wood_shadowbox", "wood_shadowbox_pickets", "wood_shadowbox_top_cap", "wood_basket_weave"];

const yesNo = (v: unknown) => (v ? "Yes" : "No");
const wood = (v: string) => (v === "Pressure Treated" ? "Pressure treated" : v === "CedarTone" ? "Cedar tone" : v);

// "walk_48_5_arched": 48" wide, 5' high. 45 means 4.5'.
function aluminumGate(option: string) {
  const [, width, height, arched] = option.split("_");
  if (!width || !height) return "";
  return `${width}" wide x ${height === "45" ? "4.5" : height}' high${arched ? ", arched" : ""}`;
}

function woodRows(b: CrewBuild, design: CrewDesign | null): BuildRow[] {
  const d = b.details;
  const isBuilder = b.style.trim().toLowerCase() === "fence builder";
  const kind = woodStyleKind(b.style);
  const usual = isBuilder ? null : styleDefaults(b.style);
  const changed = (...keys: Array<keyof MaterialsDetails>) => Boolean(usual) && keys.some((k) => d[k] !== undefined && d[k] !== usual![k]);
  const rows: BuildRow[] = [];
  const add = (label: string, value: string | null | undefined, isChanged = false) => value && rows.push({ label, value, changed: isChanged });

  if (kind === "wood_split_rail") {
    add("Rails", d.splitRailRails && `${d.splitRailRails} rail`, changed("splitRailRails"));
    add("Wood", d.splitRailMaterial, changed("splitRailMaterial"));
    if (d.splitRailWireMesh !== undefined) add("Wire mesh", yesNo(d.splitRailWireMesh), changed("splitRailWireMesh"));
    return rows;
  }

  const fourRail = kind === "wood_four_rail_poplar" ? "fourRailPoplar" : kind === "wood_4_rail_wire_mesh" ? "fourRailWireMesh" : null;
  if (fourRail) {
    const [three, mesh, caps] = [`${fourRail}ThreeRail`, `${fourRail}WireMesh`, `${fourRail}PostCaps`] as Array<keyof MaterialsDetails>;
    if (d[three] !== undefined) add("Rails", d[three] ? "3 rail" : "4 rail", changed(three));
    if (d[mesh] !== undefined) add("Wire mesh", yesNo(d[mesh]), changed(mesh));
    if (d[caps] !== undefined || d.postCaps) add("Post caps", yesNo(d[caps] || d.postCaps), changed(caps, "postCaps"));
    if (d.topCaps) add("Top caps", "Yes", changed("topCaps"));
  } else if (CAPPED.includes(kind) && (d.topCaps !== undefined || d.postCaps !== undefined)) {
    // Without post caps, 2x4x16s run over the posts and cover two panels each.
    // With them, a 2x4x8 goes between the posts instead.
    const material = d.postCaps ? d.railMaterial : d.topCaps ? d.topCapMaterial || d.railMaterial : "";
    add(
      "Top caps",
      (d.postCaps ? "2x4x8s" : "2x4x16s") + (material ? `, ${material.toLowerCase()}` : ""),
      changed("postCaps") || Boolean(d.topCaps && changed("topCapMaterial"))
    );
    add("Post caps", yesNo(d.postCaps), changed("postCaps"));
  } else if (kind !== "wood_wire_mesh") {
    if (d.topCaps) add("Top caps", kind === "wood_horizontal" || isBuilder ? "Yes" : `2x4x16s${d.topCapMaterial ? `, ${d.topCapMaterial.toLowerCase()}` : ""}`, changed("topCaps"));
    if (d.postCaps !== undefined) add("Post caps", yesNo(d.postCaps), changed("postCaps"));
  }

  if (TRIMMED.includes(kind) && d.pictureFrameTrimPieces) {
    const material = d.pictureFrameTrimMaterial || d.trimMaterial;
    add("Trim", `${d.pictureFrameTrimPieces} pieces per panel${material ? `, ${material.toLowerCase()}` : ""}`, changed("pictureFrameTrimPieces", "pictureFrameTrimMaterial"));
    if (d.pictureFrameMiddle === "center" && d.pictureFrameTrimPieces === 3) add("Middle rail", "Centered", true);
  }
  const isHorizontal = kind === "wood_horizontal" || (kind === "wood_standard" && d.takeoffPreset === "horizontal_cedar");
  if (WITH_HEIGHT.includes(kind) && d.vinylPanelHeightFt) {
    const most = kind === "wood_standard" && !isHorizontal ? 8 : 6;
    add("Height", `${Math.max(4, Math.min(most, Math.floor(d.vinylPanelHeightFt)))}'`, changed("vinylPanelHeightFt"));
  }
  if (isHorizontal) {
    const board = d.horizontalCedarBoardMaterial && wood(d.horizontalCedarBoardMaterial);
    add("Boards", [d.horizontalCedarBoardProfile, board?.replace(/^(5\/4|1x6) c/, "c")].filter(Boolean).join(" "), changed("horizontalCedarBoardProfile", "woodType"));
    if (d.horizontalCedarVerticals !== undefined) add("Vertical boards", yesNo(d.horizontalCedarVerticals), changed("horizontalCedarVerticals"));
  }
  if (kind === "wood_shadowbox" && d.shadowboxBoardMaterial) add("1x4 boards", wood(d.shadowboxBoardMaterial), changed("shadowboxBoardMaterial"));

  if (design && isBuilder) {
    add("Design", design.name);
    add("Post spacing", design.postCentersFt ? `${design.postCentersFt}' centers` : "");
    add("Pickets", [design.pickets, design.picketSpacingIn ? `${design.picketSpacingIn}" on center` : ""].filter(Boolean).join(", "));
    add("Each panel", design.perPanel.map((r) => `${r.qty} × ${r.name}`).join(", "));
    add("Each post", design.perPost.map((r) => `${r.qty} × ${r.name}`).join(", "));
    if (design.wireMesh) add("Wire mesh", "Yes");
  }

  if (!isHorizontal && PICKETED.includes(kind) && d.picketMaterial) {
    const gap = d.picketSpacingIn === 7 ? ', 1.5" gap' : d.picketSpacingIn === 8 ? ', 2.5" gap' : "";
    add("Pickets", d.picketMaterial + gap, changed("picketMaterial", "picketSpacingIn"));
  }
  if (kind === "wood_niko" || kind === "wood_casto") add("2x2s", d.twoByTwoMaterial, changed("twoByTwoMaterial"));
  if (!isBuilder) {
    add("Rails wood", d.railMaterial, changed("railMaterial"));
    if (d.postDim) add("Posts", [d.postDim, d.postSize ? `x ${d.postSize}'` : "", d.postType ? `${d.postType.toLowerCase()}` : ""].filter(Boolean).join(" "), changed("postDim", "postType"));
  }
  if (d.arbor) add("Arbor", "Yes", true);
  return rows;
}

export function buildRows(b: CrewBuild, design: CrewDesign | null): BuildRow[] {
  const d = b.details;
  const rows: BuildRow[] = [];
  const add = (label: string, value: string | null | undefined) => value && rows.push({ label, value });
  if (b.fenceType === "vinyl") {
    if (isMixed(b.style, String(d.vinylColor || "White"), d.vinylParts)) {
      const colors = partColors(String(d.vinylColor || "White"), d.vinylParts);
      for (const [part, label] of mixParts(b.style)) add(colorLabel(label), colors[part]);
    } else add("Color", d.vinylColor);
    if (d.vinylPanelHeightFt) add("Panels", [`${d.vinylPanelHeightFt}' high`, d.vinylPanelWidthFt && `${d.vinylPanelWidthFt}' wide`].filter(Boolean).join(" x "));
    if (d.vinylTop === "Dogear") add("Picket top", "Dogear");
    if (d.vinylPostSize) add("Posts", `${d.vinylPostSize}x${d.vinylPostSize}`);
  } else if (b.fenceType === "aluminum") {
    // One that comes in two widths has it on the materials list.
    if (d.aluminumPanelHeight) add("Panels", `${d.aluminumPanelHeight / 12}' high${has8ftPanels(b.style.trim()) ? "" : " x 6' wide"}`);
    const style = b.style.trim().toLowerCase();
    for (const [kind, name] of [["Walk", "Walk gate"], ["Double", "Double gate"]]) {
      const options = (d as Record<string, unknown>)[`${style}${kind}GateOptions`];
      if (Array.isArray(options)) options.forEach((o, i) => add(options.length > 1 ? `${name} ${i + 1}` : name, aluminumGate(String(o || ""))));
    }
  } else if (b.fenceType === "chainlink") {
    // Before scripts/supabase_crew_chain_link.sql, the crew isn't sent what was picked.
    if (d.chainLink && chainStyle(b.style)) for (const [label, value] of chainSpec(b.style, d.chainLink).rows) add(label, value);
  } else {
    rows.push(...woodRows(b, design));
  }
  if (b.extraPosts) add("Extra posts", `${b.extraPosts}${b.extraPostSize && b.fenceType === "wood" ? ` at ${b.extraPostSize}'` : ""}`);
  return rows;
}
