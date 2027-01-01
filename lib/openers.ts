import { sixteenths } from "@/lib/tape";

// Gate openers, matched to a gate by its weight and length. Limits are from LiftMaster's own charts and the prices
// are what stores publish, read 2027-01-01. Nate mounts them and an electrician wires them. No job's prices are in
// here: the crew's app gets the opener a gate was given.
export type Move = "swing" | "slide";
export type Opener = {
  key: string;
  name: string;
  move: Move;
  // arm: an actuator on the post and the gate. pad: a box on a concrete pad.
  mount: "arm" | "pad";
  power: "plug" | "solar" | "either";
  // Feet, then pounds: the most it moves at up to that length.
  limits: Array<[number, number]>;
  // For one leaf, and for a pair.
  one: number;
  pair: number;
  comes: string;
  url: string;
};
const arm: Array<[number, number]> = [[10, 850], [12, 750], [14, 650], [16, 550]];
const big: Array<[number, number]> = [[8, 1600], [12, 1200], [16, 800], [18, 600]];
export const OPENERS: Opener[] = [
  { key: "LA400", name: "LiftMaster LA400PKGUL", move: "swing", mount: "arm", power: "plug", limits: arm, one: 1540.05, pair: 2167.09, comes: "Control box with battery backup, one photo eye, remote", url: "https://gatehousesupplies.com/blog/how-much-does-a-gate-operator-cost/" },
  { key: "LA412", name: "LiftMaster LA412PKGUL solar", move: "swing", mount: "arm", power: "solar", limits: arm, one: 1459.54, pair: 2071.28, comes: "Solar panel, control box with batteries, one photo eye, 2 remotes", url: "https://www.accesspros.com/liftmaster-la412pkgul-12vdc-single-solar-swing-operator.html" },
  { key: "LA500", name: "LiftMaster LA500PKGUL", move: "swing", mount: "arm", power: "plug", limits: big, one: 2053.56, pair: 3291.98, comes: "Control box with battery backup and a photo eye", url: "https://gatehousesupplies.com/blog/how-much-does-a-gate-operator-cost/" },
  { key: "CSW24", name: "LiftMaster CSW24UL", move: "swing", mount: "pad", power: "plug", limits: big, one: 3105.39, pair: 6210.78, comes: "Battery backup and a photo eye. A pair is two of them", url: "https://www.liftmaster.com/csw24ul-24vdc-swing-gate-operator/p/CSW24UL" },
  { key: "RSL12", name: "LiftMaster RSL12UL", move: "slide", mount: "pad", power: "either", limits: [[25, 800]], one: 2098.59, pair: 4197.18, comes: "Battery backup, photo eye, 5' safety edge and 20' of chain", url: "https://gatehousesupplies.com/rsl12ul-residential-slide-gate-operator-with-battery-backup/" },
  { key: "CSL24", name: "LiftMaster CSL24UL", move: "slide", mount: "pad", power: "either", limits: [[50, 1500]], one: 2848.43, pair: 5696.86, comes: "Battery backup and 30' of chain. Ask for the package with the photo eye and edge", url: "https://www.liftmaster.com/24vdc-high-traffic-commercial-slide-gate-operator/p/CSL24UL" }
];
export const openerOf = (key: unknown) => OPENERS.find((o) => o.key === key);

// What's picked for a gate. key: one picked by hand. Without it, the match.
export type OpenerPick = { key?: string; power: "plug" | "solar"; keypads: number; remotes: number; eyes: number; hasLoop: boolean };
export const newOpener = (): OpenerPick => ({ power: "plug", keypads: 1, remotes: 0, eyes: 1, hasLoop: false });

// long: inches, one leaf. pounds: one leaf, before what's added for hardware and wet wood.
export type Load = { move: Move; long: number; pounds: number; sides: 1 | 2; isSolid: boolean; isOut?: boolean };
export const withExtra = (pounds: number) => Math.ceil((pounds * 1.15) / 5) * 5;
// The most it moves at that length, or 0 when it's too long.
export const capacity = (o: Opener, long: number) => o.limits.find(([feet]) => long <= feet * 12 + 0.01)?.[1] ?? 0;
export const fits = (o: Opener, l: Load) => capacity(o, l.long) >= withExtra(l.pounds);
const runsOn = (o: Opener, power: OpenerPick["power"]) => o.power === "either" || o.power === power;
const cost = (o: Opener, sides: number) => (sides === 2 ? o.pair : o.one);
export function openerChoices(l: Load, power: OpenerPick["power"]) {
  return OPENERS.filter((o) => o.move === l.move && runsOn(o, power)).sort((a, b) => cost(a, l.sides) - cost(b, l.sides));
}
export type Matched = { opener: Opener | null; isAuto: boolean; warnings: string[] };
// The least expensive one that moves it, or the one picked by hand with a warning when it's too small.
export function matchOpener(pick: OpenerPick, l: Load): Matched {
  const choices = openerChoices(l, pick.power);
  const own = choices.find((o) => o.key === pick.key);
  const best = choices.find((o) => fits(o, l)) ?? null;
  const opener = own ?? best;
  const each = l.sides === 2 ? "Each side" : "The gate";
  const size = `${each} is ${sixteenths(l.long)} long and about ${withExtra(l.pounds)} lb`;
  const warnings: string[] = [];
  if (!opener) warnings.push(`${size}. None of these ${pick.power === "solar" ? "solar " : ""}openers move that. Call the supplier for a bigger one.`);
  else if (!fits(opener, l)) warnings.push(capacity(opener, l.long) ? `${size}. ${opener.name} moves ${capacity(opener, l.long)} lb at that length, so it's too small.` : `${size}. That's longer than ${opener.name} handles.`);
  if (l.isSolid && opener?.mount === "arm") warnings.push("This gate is solid, so it catches wind, and the maker's limits don't count wind. In an open spot, pick the one on a pad.");
  return { opener, isAuto: !own, warnings };
}

export const PARTS = {
  keypad: { name: "Gate opener wireless keypad, LiftMaster KPW5", price: 134 },
  remote: { name: "Gate opener extra remote, LiftMaster 893MAX", price: 34.5 },
  eye: { name: "Gate opener extra photo eye, LiftMaster LMRRUL", price: 209 },
  loop: { name: "Gate opener exit loop detector, LiftMaster LOOPDETLM", price: 139 },
  out: { name: "Gate opener push to open bracket, LiftMaster 50-19503", price: 77.13 },
  panel: { name: "Gate opener solar panel kit for a rolling gate", price: 0 }
};
export const openerLine = (o: Opener, sides: 1 | 2) => `Gate opener, ${o.name}${sides === 2 ? " for a pair" : ""}`;
// On the quote, until the electrician's on it too. The Price Sheet has it under its plain name.
export const withWiring = <T extends { name: string }>(lines: T[], wiring: number | undefined): Array<T & { priceName?: string }> => lines.map((l) => (!wiring && /^Gate opener, /.test(l.name) ? { ...l, name: `${l.name}, wiring not included`, priceName: l.name } : l));
export function openerLines(pick: OpenerPick, l: Load): Array<{ name: string; qty: number }> {
  const { opener } = matchOpener(pick, l);
  if (!opener) return [];
  return [
    { name: openerLine(opener, l.sides), qty: 1 },
    { name: PARTS.out.name, qty: l.isOut && /^LA4/.test(opener.key) ? l.sides : 0 },
    { name: PARTS.keypad.name, qty: pick.keypads }, { name: PARTS.remote.name, qty: pick.remotes }, { name: PARTS.eye.name, qty: pick.eyes }, { name: PARTS.loop.name, qty: pick.hasLoop ? 1 : 0 },
    { name: PARTS.panel.name, qty: pick.power === "solar" && opener.move === "slide" ? l.sides : 0 }
  ].filter((x) => x.qty > 0);
}
// For the Price Sheet.
export const OPENER_PRICES: Record<string, number> = Object.fromEntries([...OPENERS.flatMap((o) => [[openerLine(o, 1), o.one], [openerLine(o, 2), o.pair]]), ...Object.values(PARTS).map((p) => [p.name, p.price])]);
export const isOpenerLine = (name: unknown) => /^gate opener\b/i.test(String(name || ""));
// What he charges for the electrician, when that goes through him.
export const wiringPriceId = (id: string) => `${id}:wiring`;
