import { afdStyle, aluminumHeights, isAfdStyle, isWoodgrain, type AddOn, type AfdStyle, type Cap, type Extra, type GateKind, type GateShape } from "@/lib/aluminumDistributors";

// What each company publishes, read on 2026-12-30. Anything they don't say is left out.
export type Spec = { title: string; rows: Array<[string, string]>; note?: string; link?: { href: string; label: string } };
// What a schematic needs.
export type PanelSizes = { picket: string; space: string; rail: string; post: string };

const feet = (h: number) => (h === 54 ? "4.5'" : `${h / 12}'`);
const AFD = "https://aluminumfencesdirect.net/options/";
const page = (path: string) => ({ href: AFD + path, label: "See it on their site" });
const SLOPES: Record<string, string> = {
  Pacific: `7" to 10" over a 6' panel`,
  Toledo: `Their pages disagree: 6" or 16" over a 6' panel. Ask them first`,
  Terrier: "They don't say. Ask them first"
};

export function panelSizes(style: string): PanelSizes | null {
  if (!isAfdStyle(style)) return style === "Atlantic" ? { picket: '3/4"', space: '3.95"', rail: '1" x 1.5"', post: '2"' } : { picket: '5/8"', space: style === "Pacific" ? '3.83"' : '3.8"', rail: '1"', post: '2"' };
  const s = afdStyle(style)!;
  if (s.section === "Privacy") return null;
  if (s.group === "commercial") return { picket: '3/4"', space: '3 11/16"', rail: "", post: "" };
  // They don't say how close the extra pickets are.
  return { picket: '5/8"', space: s.group === "close" ? "" : '3 13/16"', rail: '1"', post: '2"' };
}

const LOOKS: Array<[RegExp, string]> = [
  [/Semi-Privacy/, "Horizontal slats with gaps between them"],
  [/Privacy/, "Solid horizontal slats, no gaps"],
  [/Floridian|Atlantic/, "Flat top, two rails"],
  [/Outback|Toledo/, "Flat top, three rails, every other picket ends in a spear under the top rail"],
  [/Carolina/, "Flat top, three rails, every other picket stops at the second rail"],
  [/Appalachian/, "Spear points above the top rail, all one height"],
  [/Manhattan/, "Spear points above the top rail, tall and short"],
  [/Castle/, "Spear points in a rising curve"],
  [/./, "Flat top, three rails"]
];
function bottomOf(style: string) {
  if (/^(Atlantic|Pacific|Floridian|Commercial Floridian)$/.test(style) || style === "Sierra Pool Code") return "Flush, pickets stop at the rail";
  if (/^(Mansfield|Toledo|Terrier)$/.test(style)) return "Pickets go below the rail";
  if (/Puppy/.test(style)) return "Flush, unless you ask for pickets below the rail";
  return "Pickets below the rail, or flush if you ask";
}

export function styleSpec(style: string): Spec {
  const heights = aluminumHeights(style).map(feet).join(", ");
  const look = LOOKS.find(([is]) => is.test(style))![1];
  if (!isAfdStyle(style)) {
    const isHeavy = style === "Atlantic";
    const isPool = isHeavy || style === "Pacific";
    return {
      title: style,
      rows: [
        ["Made by", "Weatherables"],
        ["Look", look + (style === "Terrier" ? ", with extra pickets down low" : "")],
        ["Grade", isHeavy ? "Commercial" : "Residential"],
        ["Heights", heights],
        ["Panel", "6' wide"],
        ["Pickets", `${isHeavy ? '3/4"' : '5/8"'} square, .050" wall`],
        ["Space between", style === "Terrier" ? '3.8" up top, 1.6" in the lower third' : panelSizes(style)!.space],
        ["Rails", `${isHeavy ? '1" x 1.5"' : '1" x 1"'}, .082" sides, .055" top`],
        ["Bottom", bottomOf(style)],
        ["Posts", '2" square, .060" wall, cap included'],
        ["Gate posts", '2" square, .125" wall'],
        ["Slope", SLOPES[style] ?? `Up to 16" over a 6' panel`],
        ["Pool code", isPool ? "Built to the national code. Check the local one" : "Not sold as a pool fence"],
        ["Fasteners", "Hidden, stainless steel"],
        ["Finish", "AAMA 2604 powder coat, 10 year warranty"]
      ],
      link: { href: `https://weatherables.com/products/${style.toLowerCase()}-aluminum-fence`, label: "See it on their site" }
    };
  }
  const s = afdStyle(style)!;
  const made: [string, string] = ["Made by", "Aluminum Fences Direct"];
  const path = isWoodgrain(s) ? "aluminum-privacy-fence-woodgrain-primealux-fencing/" : s.section === "Privacy" ? "aluminum-privacy-fence/" : s.group === "commercial" ? "commercial/" : /Puppy/.test(style) ? "puppy/" : /XP/.test(style) ? "xp/" : `${style.split(" ")[0].toLowerCase()}/`;
  if (isWoodgrain(s))
    return { title: style, rows: [made, ["Look", look], ["Heights", heights], ["Panel", "6' wide"], ["Slats", '4", aluminum with a foam core'], ["Posts", 'About 3" square, cap included'], ["Post and rail color", "Grey Brown, whichever wood color you pick"], ["Upkeep", "No painting or sealing"]], link: page(path) };
  if (s.section === "Privacy")
    return {
      title: style,
      rows: [made, ["Look", look], ["Heights", heights], ["Panel", "6' or 8' wide"], ["Slats", s.group === "semi" ? '2.56" or 5.91", or a mix' : '5.91", tongue and groove'], ...(s.group === "semi" ? ([["Gaps", '3/8", 1/2" or 1"']] as Array<[string, string]>) : []), ["Posts", '2.56" square, cap included'], ["Metal", "6005-T5 aluminum"], ["Finish", "AAMA 2604 powder coat, 25 year warranty"], ["Comes", "In pieces. You put the panels and gates together"]],
      link: page(path)
    };
  const isHeavy = s.group === "commercial";
  return {
    title: style,
    rows: [
      made,
      ["Look", look + (/Puppy/.test(style) ? ", with extra pickets down low" : /XP/.test(style) ? ", with extra pickets all the way up" : "")],
      ["Grade", isHeavy ? "Commercial" : "Residential"],
      ["Heights", heights],
      ["Panel", s.panels8 ? "6' or 8' wide" : "6' wide"],
      ["Pickets", isHeavy ? '3/4" square' : '5/8" square, .050" wall'],
      ...(s.group === "close" ? [] : ([["Space between", panelSizes(style)!.space]] as Array<[string, string]>)),
      ...(isHeavy ? [] : ([["Rails", '1" square, .055" wall']] as Array<[string, string]>)),
      ["Bottom", bottomOf(style)],
      ["Posts", isHeavy ? '2" or 2.5" square' : '2" square'],
      ["Post spacing", `${isHeavy ? '72 1/2" on center for 2" posts, 73" for 2.5"' : '72 1/2" on center'}, for 6' panels`],
      ["Slope", `Up to 19" over a 6' panel, or 36" if you order it that way`],
      ["Metal", "6063-T5 aluminum"],
      ["Finish", "Powder coat, limited lifetime warranty for the first owner"]
    ],
    note: style === "Sierra Pool Code" ? "They sell this as pool code in most of the US. Check the local code." : undefined,
    link: page(path)
  };
}

const WAYS: Record<GateShape, string> = { flat: "Straight across the top", arch: "Rises in the middle", rainbow: "One big curve across both sides", convex: "Curves up toward the middle", concave: "Dips toward the middle" };
export function gateSpec(style: string, kind: GateKind, shape: GateShape, width: number, height: number): Spec {
  const isTheirs = isAfdStyle(style);
  const isDouble = kind === "double";
  const opening = isDouble ? width * 2 : width;
  return {
    title: `${style} ${isDouble ? "double" : "walk"} gate, ${{ flat: "flat", arch: "arched", rainbow: "rainbow", convex: "convex", concave: "concave" }[shape]}`,
    rows: [
      ["Shape", WAYS[shape]],
      ["Opening", isTheirs && !isDouble ? `${width}" between posts. They suggest ${width} 1/4"` : `${opening}" between posts`],
      ...(isDouble ? ([["Sides", `Two, ${width}" each`]] as Array<[string, string]>) : []),
      ["Height", feet(height)],
      ["Gate posts", '2" square, .125" wall, one on each side'],
      ["Hinges", "Self-closing, included"],
      ...(isDouble ? ([["Drop rod", isTheirs ? "Included" : "Included, locks with a key"]] as Array<[string, string]>) : []),
      ["Comes", isTheirs && afdStyle(style)!.section === "Privacy" && !isWoodgrain(afdStyle(style)!) ? "In pieces" : "Put together"],
      ...(isTheirs && afdStyle(style)!.section !== "Privacy" ? ([["On a slope", "It's welded, so it can't be angled on site. Order it that way"]] as Array<[string, string]>) : [])
    ],
    link: isTheirs ? page("gates/") : styleSpec(style).link
  };
}

const FINIAL: Array<[string, string]> = [["Goes on", "The top of each picket, in place of the spear point"], ["How many", "15 for a 6' panel"]];
export function extraSpec(s: AfdStyle, kind: GateKind, extra: Extra): Spec {
  if (extra === "heavy") return { title: "Heavy frame", rows: [["What it is", "A thicker gate frame, so a wide or busy gate sags less"], ...(kind === "double" ? ([["Bottom rail", s.group === "commercial" ? '2" square instead of 1.25"' : '1.5" square instead of 1"']] as Array<[string, string]>) : []), ["Bottom", "Flush, pickets stop at the rail"]], note: kind === "walk" ? "They only give the size for double gates. Ask if a walk gate is the same." : "It may not line up with a fence whose pickets go below the rail.", link: page("gates/") };
  if (extra === "rings") return { title: "Gate rings", rows: [["What it is", "Circles between the top two rails"], ["Strength", "Just for looks"], ["Priced", "By how wide the gate is"]], link: page("gates/") };
  return { title: "Gate finials", rows: [["Goes on", "The tops of the pickets"], ["Priced", "By how wide the gate is"], ["Kinds", "Monarch, Imperial or Fleur-de-lis. Tell them which"]], link: page("gates/") };
}

export function addOnSpec(s: AfdStyle, a: AddOn): Spec {
  const link = page(`${s.name.split(" ")[0].toLowerCase()}/`);
  if (a === "rings") return { title: "Panel rings", rows: [["What it is", "Circles filling the spaces between the pickets and the top two rails"], ["Sold", "By the panel, not the space"], ["Strength", "Just for looks"]], link };
  if (a === "smallScrolls") return { title: "Small scrolls", rows: [["What it is", "A pair of curls on every picket, between the top two rails"]], note: "They sell these one at a time. The app counts 15 for a panel, one on each picket. Ask how many you need.", link };
  if (a === "largeScrolls") return { title: "Large scrolls", rows: [["What it is", "Big curls in the middle of the fence or gate"]], note: "They sell these one at a time. The app counts one for a panel. Ask how many you need.", link };
  return { title: { monarch: "Monarch finials", imperial: "Imperial finials", fleur: "Fleur-de-lis finials" }[a], rows: FINIAL, link };
}

export const capSpec = (c: Cap): Spec => ({
  title: { flat: "Flat cap", ball: "Ball cap", solar: "Solar light cap" }[c],
  rows: c === "flat" ? [["What it is", "Plain, low cap"], ["Comes with", "Every post"]] : c === "ball" ? [["What it is", "A round ball on top of the post"], ["Goes on", "Every post, gate posts too"]] : [["What it is", "A light that charges by day and comes on at dusk"], ["Wiring", "None"], ["Goes on", "Every post, gate posts too"]]
});

const LATCHES: Record<string, Spec["rows"]> = {
  gravity: [["How it works", "Drops shut on its own"], ["Locks", "No"], ["Pools", "Not for a pool. Use a Magna Latch"]],
  keystone: [["How it works", "Latches when the gate closes"], ["Locks", "With a key, from one side"]],
  standard: [["How it works", "Latches when the gate closes"]],
  trident20: [["How it works", "Magnet pulls it shut"], ["Height", '20" tall'], ["Locks", "With a key"], ["Pools", 'Made for pools. The release has to be 54" off the ground'], ["Gap", '3/8" to 1 1/2" between gate and post']],
  advantage: [["Made of", "Metal, stronger than the nylon one"], ["Locks", "With a key, from one side. 4 keys"], ["Gap", '0.46" to 1.83". 1" is best']],
  signal: [["How it works", "Magnet pulls it shut"], ["Alarm", "Lights and sound if the gate is open over 15 seconds"], ["Height", '20" tall'], ["Pools", "Made for pools"]],
  magna: [["How it works", "Magnet pulls it shut"], ["Pools", 'What pool code needs. Set it 54" off the ground']],
  lokk1: [["Locks", "Yes"], ["Opens from", "One side only"]],
  lokk2: [["Locks", "Yes"], ["Opens from", "Both sides"]],
  ornamag: [["Locks", "Yes"], ["Opens from", "Both sides, with handles"]],
  lokkmag: [["How it works", "Magnet pulls it shut"], ["Locks", "Yes"]]
};
export const latchSpec = (id: string, title: string): Spec => ({ title, rows: LATCHES[id] ?? [] });

export function colorSpec(s: AfdStyle, color: string): Spec {
  const isWood = isWoodgrain(s);
  return {
    title: color,
    rows: [
      ["Price", color === "White" && s.section !== "Privacy" ? "10% more than black or bronze" : "No extra cost"],
      ["Finish", s.section === "Privacy" && !isWood ? "AAMA 2604 powder coat, 25 year warranty" : isWood ? "Woodgrain on aluminum" : "Semi-gloss powder coat"],
      ...(isWood ? ([["Posts and rails", "Always Grey Brown"]] as Array<[string, string]>) : [])
    ],
    note: "Ask for a sample before a customer decides. Colors look different on a screen."
  };
}
