// What to order for a job: the contract's materials without prices, fees or gate
// hardware. Same rule as the contract for which list counts.
export type MaterialLine = { name: string; qty: number; unit: string };

const FEES = new Set(["disposal", "delivery", "equipment fees", "equipment fee"]);
// The gates themselves are still ordered. "Hinged" is a vinyl screw cap.
const isGateHardware = (name: string) => /\b(hinges?|latch(es)?|drop ?rods?|cane bolts?|slide bolts?|gate hardware|gate handles?|gate kits?)\b/i.test(name);

export function materialList(draft: any): { lines: MaterialLine[]; hardware: MaterialLine[] } {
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
  return { lines: all.filter((l) => !isGateHardware(l.name)), hardware: all.filter((l) => isGateHardware(l.name)) };
}

export const amount = (l: MaterialLine) => (/^(ea|each)?\.?$/i.test(l.unit) ? String(l.qty) : `${l.qty} ${l.unit}`);

export function materialMessage({ name, address, lines }: { name: string; address: string; lines: MaterialLine[] }) {
  return ["Vasseur Fencing material list", `Customer: ${name}`, address ? `Address: ${address}` : "", "", ...lines.map((l) => `${l.name}: ${amount(l)}`)].filter((l, i) => l || i === 3).join("\n");
}
