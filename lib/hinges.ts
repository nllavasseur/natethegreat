import { sixteenths } from "@/lib/tape";

// Hinges for a galvanized driveway gate: 4x4 post, 2x2 frame. Sizes are the sellers', read 2026-12-31. gap: between
// the post and the gate. Null when nobody lists one, so it has to be measured.
export type HingeKey = "strap" | "plate" | "wrap" | "barrel" | "jweld" | "tight" | "heavy";
export type Hinge = {
  key: HingeKey;
  name: string;
  how: string;
  isWelded: boolean;
  // The fabricator has something to weld at each one, so he needs to know where.
  needsSpot: boolean;
  gap: number | null;
  // exact: set by the hinge. least: the least it works with. about: a seller's for one a lot like it.
  gapIs?: "exact" | "least" | "about";
  holds: string;
  fab: string;
  // From one of Nate's own gates.
  photo?: string;
  parts: Array<{ name: string; url: string }>;
};
export const HINGES: Hinge[] = [
  {
    key: "strap", name: "Strap and pin", how: "A strap bolts around the post with a 5/8\" pin. Another bolts around the gate and drops over it. The gate lifts off.",
    isWelded: false, needsSpot: false, gap: 1.875, gapIs: "about", holds: "Not listed", fab: "Nothing to weld", photo: "/hinges/strap.jpg",
    parts: [{ name: '4" square post hinge, 5/8" pin (SQPH-458)', url: "https://squarefittings.com/store/4-x-5-8-square-post-hinge-chain-link-galvanized-steel.html" }, { name: '2" square gate hinge (SQGH-258)', url: "https://squarefittings.com/store/2-x-5-8-square-female-gate-hinge.html" }]
  },
  {
    key: "plate", name: "J-bolt on a plate", how: "A plate bolts to the face of the post. The J-bolt turns in it and goes through a sleeve on the face of the gate. Nuts move the gate in or out.",
    isWelded: false, needsSpot: true, gap: null, holds: "600 lb a pair (5\" plate)", fab: "Weld a sleeve for the 5/8\" J-bolt across the face of the upright at each hinge", photo: "/hinges/plate.jpg",
    parts: [{ name: '5" bolt-on J-bolt hinges, 5/8", pair', url: "https://wmebee.com/product/heavy-duty-adjustable-j-bolt-gate-hinges-ball-bearing-greaseable-bolt-on-black-e-coated/" }]
  },
  {
    key: "wrap", name: "180° wrap-around", how: "Straps around the post and the gate, with a double-jointed link between them, so the gate folds all the way back.",
    isWelded: false, needsSpot: false, gap: 1.75, gapIs: "least", holds: "Not listed", fab: "Nothing to weld",
    parts: [{ name: '4" x 2" square 180° hinge', url: "https://shopchainlink.com/products/degree-hinge-square-post-4-x-2-180" }]
  },
  {
    key: "barrel", name: "Weld-on barrel", how: "Half welds to the post and half to the gate, with a pin between them. The gate lifts off. Nothing adjusts after it's welded.",
    isWelded: true, needsSpot: true, gap: 1.75, gapIs: "exact", holds: "600 lb a pair (5\" size)", fab: "Weld a half to the gate and a half to the post at each hinge",
    parts: [{ name: '5" weld-on barrel hinges, pair', url: "https://www.hardwaresource.com/products/weld-on-barrel-hinge" }]
  },
  {
    key: "jweld", name: "Weld-on J-bolt", how: "The barrel welds to the side of the post. Its J-bolt goes through the gate's upright, and nuts move the gate in or out.",
    isWelded: true, needsSpot: true, gap: 1.625, gapIs: "least", holds: "300 lb a pair (5/8\" size)", fab: "Weld the barrel to the post, and drill the upright for the 5/8\" J-bolt at each hinge",
    parts: [{ name: '5/8" weld-on J-bolt hinges, pair', url: "https://www.hingeoutlet.com/products/weld-on-adjustable-j-bolt-ball-bearing-barrel-hinges-multiple-sizes-available-sold-in-pairs" }]
  }
];
HINGES.push(
  {
    key: "tight", name: "Weld-on barrel, no plates", how: "The same kind, but the barrels weld right to the post and the gate, so the gap is smaller. Nothing adjusts after it's welded.",
    isWelded: true, needsSpot: true, gap: 1, gapIs: "exact", holds: "600 lb a pair", fab: "Weld one barrel to the gate and one to the post at each hinge",
    parts: [{ name: '5" barrel hinges with no plates, pair (BHRD5NP)', url: "https://gatehousesupplies.com/jansen-bhrd5np-round-ball-bearing-barrel-hinge-no-plate-600-pair/" }]
  },
  {
    key: "heavy", name: "Weld-on barrel, 7\"", how: "The bigger one, for heavier gates. Half welds to the post and half to the gate. Nothing adjusts after it's welded.",
    isWelded: true, needsSpot: true, gap: 2.125, gapIs: "exact", holds: "900 lb a pair", fab: "Weld a half to the gate and a half to the post at each hinge",
    parts: [{ name: '7" barrel hinges with plates, pair (BHRD7)', url: "https://gatehousesupplies.com/jansen-bhrd7-round-ball-bearing-barrel-hinge-weld-plates-900-pair/" }]
  }
);
export const gapText = (h: Hinge) => (h.gap ? `${h.gapIs === "exact" ? "" : h.gapIs === "about" ? "about " : "at least "}${sixteenths(h.gap)}` : "");

// Latches, with the gap between the gate and what it latches to. On a double that's the other side.
export type LatchKey = "lokk" | "gravity" | "strong";
export type Latch = { key: LatchKey; name: string; about: string; gap: number; gapText: string; isDoubleOnly?: boolean; url: string };
export const LATCHES: Latch[] = [
  { key: "lokk", name: "LokkLatch Deluxe", about: "Key lock, works from both sides. Screws on.", gap: 1, gapText: '1" is ideal, 3/8" to 1 1/2" works', url: "https://www.hooverfence.com/dd-technologies-hardware-metal" },
  { key: "gravity", name: "Gravity latch for a 2x2 frame", about: "Clamps on. Takes a padlock.", gap: 2.25, gapText: '2 1/4"', url: "https://www.omegatwo.com/download/Omega-II-Fence_Gate_Hardware_Guide.pdf" },
  { key: "strong", name: "Strong arm latch for doubles", about: "A bar across both sides, so it doesn't need a drop rod.", gap: 1, gapText: 'at least 1"', isDoubleOnly: true, url: "https://www.amazon.com/dp/B0108IF90E" }
];
export const hingeOf = (key: unknown) => HINGES.find((h) => h.key === key);
