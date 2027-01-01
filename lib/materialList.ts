// What to order for a job: the contract's materials without prices or fees. Same rule
// as the contract for which list counts. A wood fence's gate hardware is left out;
// vinyl and aluminum order theirs, but not concrete, which their supplier doesn't sell. A
// driveway gate is the fabricator's.
import { isDriveLine } from "@/lib/driveGate";

export type MaterialLine = { name: string; qty: number; unit: string };

const FEES = new Set(["disposal", "delivery", "equipment fees", "equipment fee", "shipping", "homestead shipping"]);
// The gates themselves are still ordered. "Hinged" is a vinyl screw cap.
const isGateHardware = (name: string) => /\b(hinges?|latch(es)?|drop ?rods?|cane bolts?|slide bolts?|gate hardware|gate handles?|gate kits?)\b/i.test(name);

// The takeoff only adds these for wood gates.
const isWoodKit = (name: string) => /^(gate hinge kit|double gate kit)$/i.test(name.trim());

// The bags. A concrete mount is a post part, and still ordered.
const isConcrete = (name: string) => /^(concrete \d+ ?lb|fast ?set \d+ ?lb)/i.test(name.trim());

function fenceTypes(draft: any) {
  const cards = (Array.isArray(draft?.comboCards) ? draft.comboCards : []).filter((c: any) => c?.selectedStyle?.name);
  return new Set((cards.length ? cards.map((c: any) => c.fenceType) : [draft?.selectedFenceType]).map((t: any) => String(t || "wood").toLowerCase()));
}

export function materialList(draft: any): { lines: MaterialLine[]; leftOut: MaterialLine[] } {
  const list = (v: any): any[] => (Array.isArray(v) ? v.filter((i) => i?.section === "materials" && Number(i.qty) > 0) : []);
  const takeoff = list(draft?.takeoffMaterials);
  const merged = new Map<string, MaterialLine>();
  for (const i of [...(takeoff.length ? takeoff : list(draft?.items)), ...list(draft?.takeoffManualItems)]) {
    const name = String(i.name || "").trim();
    if (!name || FEES.has(name.toLowerCase())) continue;
    const unit = String(i.unit || "").trim();
    const key = `${name.toLowerCase()}|${unit.toLowerCase()}`;
    const line = merged.get(key) ?? { name, qty: 0, unit };
    merged.set(key, { ...line, qty: Math.round((line.qty + Number(i.qty)) * 100) / 100 });
  }
  const all = [...merged.values()];
  const types = fenceTypes(draft);
  // With wood on the job too, there's no telling whose concrete it is, so it stays.
  const isLeftOut = (l: MaterialLine) => isDriveLine(l.name) || (!types.has("wood") ? isConcrete(l.name) : types.size === 1 ? isGateHardware(l.name) : isWoodKit(l.name));
  return { lines: all.filter((l) => !isLeftOut(l)), leftOut: all.filter(isLeftOut) };
}

// The supplier's own number, so they pull the right one.
const isStainlessNail2 = (name: string) => /^2\s*("|''|”|in\b)/i.test(name) && /\bnails?\b/i.test(name) && /\bstainless\b|\bs\.?s\b/i.test(name);
export const skuFor = (name: string) => (isStainlessNail2(name.trim()) ? "S12A200T31" : "");

export const amount = (l: MaterialLine) => (/^(ea|each)?\.?$/i.test(l.unit) ? String(l.qty) : `${l.qty} ${l.unit}`);

// isQuote: asking what it would cost, before the job is sold.
export function materialMessage({ name, address, lines, isQuote = false }: { name: string; address: string; lines: MaterialLine[]; isQuote?: boolean }) {
  const top = [isQuote ? "Vasseur Fencing price request\nPlease send a price for each item below, and for delivery. This isn't an order yet." : "Vasseur Fencing material list", `${isQuote ? "Job" : "Customer"}: ${name}`, address && `Address: ${address}`].filter(Boolean).join("\n");
  // A blank line between each, so they're easy to tell apart on a phone.
  return [top, ...lines.map((l) => `${l.name}${skuFor(l.name) ? ` (SKU ${skuFor(l.name)})` : ""}: ${amount(l)}`)].join("\n\n");
}
