import type { JobHours } from "@/lib/jobCost";
import { ratesOf } from "@/lib/rates";

const TAX = 1.08;
export const COSTS = { materials: "Materials", delivery: "Delivery", disposal: "Disposal", equipment: "Equipment", other: "Other" } as const;
export type CostKind = keyof typeof COSTS;
const FEE_KIND: Record<string, CostKind> = { delivery: "delivery", shipping: "delivery", disposal: "disposal", "equipment fees": "equipment", "equipment fee": "equipment" };
const round2 = (n: number) => Math.round(n * 100) / 100;
const list = (v: any): any[] => (Array.isArray(v) ? v.filter(Boolean) : []);

export function jobStyle(job: any) {
  const names = list(job?.comboCards).map((c) => String(c.selectedStyle?.name || "").trim()).filter(Boolean);
  const all = [...new Set(names.length ? names : [String(job?.selectedStyle?.name || "").trim()].filter(Boolean))].sort();
  return all.map((n) => n[0].toUpperCase() + n.slice(1)).join(" + ") || "No style";
}

export type JobSize = { feet: number; removal: number; posts: number; gates: number };
export function jobSize(job: any): JobSize {
  const segments = list(job?.segments);
  const built = segments.filter((s) => !s.removed);
  const feet = (l: any[]) => round2(l.reduce((n, s) => n + (Number(s.length) || 0), 0));
  const isPost = (name: string) => /\bposts?\b/i.test(name) && !/cap|mount|stiffener|sleeve|skirt|insert|base/i.test(name);
  return {
    feet: feet(built),
    removal: feet(segments.filter((s) => s.removal || s.removed)),
    posts: list(job?.takeoffMaterials).filter((m) => isPost(String(m.name || ""))).reduce((n, m) => n + (Number(m.qty) || 0), 0),
    gates: built.filter((s) => s.gateType === "walk" || s.gateType === "double" || (s.gateType == null && s.gate)).length
  };
}

// What a part of the job goes by, so a big job and a small one can be compared.
const isTearOut = (task: string) => /tear|remov|demo/i.test(task);
export type Per = { size: (s: JobSize) => number; label: string };
export function perFor(task: string): Per | null {
  const t = task.toLowerCase();
  if (!t || /clean|layout|lay out|load|set ?up/.test(t)) return null;
  if (/hole|dig|auger/.test(t)) return { size: (s) => s.posts, label: "a hole" };
  if (/post|concrete|cement|footer/.test(t)) return { size: (s) => s.posts, label: "a post" };
  if (/gate/.test(t)) return { size: (s) => s.gates, label: "a gate" };
  if (isTearOut(t)) return { size: (s) => s.removal, label: "a foot torn out" };
  return { size: (s) => s.feet, label: "a foot" };
}

type Amounts = Partial<Record<CostKind, number>>;
// charged: what the customer paid for, with the markup on its own line. costs: only
// real ones. Materials stand at store price until what was paid is typed in; anything
// else is nothing until there's an amount or a receipt. since: expenses added after an
// amount was typed, which go on top of it.
export function jobMoney({ draft, paid, receipts, since = {}, gas = 0, wages, hours, noWage }: { draft: any; paid: Amounts; receipts: Amounts; since?: Amounts; gas?: number; wages: number; hours: number; noWage: boolean }) {
  const t = draft?.totals ?? {};
  const isMaterial = (i: any) => i.section === "materials";
  const takeoff = list(draft?.takeoffMaterials).filter(isMaterial);
  let store = 0;
  const fees: Record<string, number> = { delivery: 0, disposal: 0, equipment: 0 };
  for (const i of [...(takeoff.length ? takeoff : list(draft?.items).filter(isMaterial)), ...list(draft?.takeoffManualItems).filter(isMaterial)]) {
    const fee = FEE_KIND[String(i.name || "").trim().toLowerCase()];
    if (fee) fees[fee] += Number(i.lineTotal) || 0;
    else store += Number(i.lineTotal) || 0;
  }
  const storeTaxed = round2(store * TAX);
  const materialsSold = Number(t.materialsSubtotal) || 0;
  // The rest of what was charged, so the lines always add up to the price.
  const discount = Number(t.discount) || (draft?.tenPercentDiscountEnabled ? round2(materialsSold / 9) : 0);
  const markup = round2(materialsSold + discount - storeTaxed - fees.delivery - fees.disposal - fees.equipment);
  const charged = [
    ["Materials at store price, with tax", storeTaxed],
    ["Delivery", round2(fees.delivery)],
    ["Disposal", round2(fees.disposal)],
    ["Equipment", round2(fees.equipment)],
    [`Your markup (${ratesOf(draft).markup}%)`, markup],
    ["10% discount", -discount],
    ["Labor", Number(t.laborSubtotal) || 0],
    ["Additional fees", Number(t.additionalSubtotal) || 0],
    ["Fence removal", Number(t.removalTotal) || 0]
  ] as Array<[string, number]>;
  const price = Number(t.total) || round2(charged.reduce((n, [, v]) => n + v, 0));
  const costs = (Object.keys(COSTS) as CostKind[]).map((kind) => {
    const added = paid[kind] == null ? 0 : round2(Number(since[kind]) || 0);
    const typed = paid[kind] == null ? null : Number(paid[kind]) + added;
    const receipt = round2(Number(receipts[kind]) || 0);
    // One materials receipt is rarely all of them, so those wait to be used on purpose.
    const cost = typed ?? (kind === "materials" ? storeTaxed : receipt);
    return { kind, label: COSTS[kind], cost: round2(Number(cost)), receipt, added, from: typed != null ? ("typed" as const) : kind === "materials" ? ("store" as const) : receipt ? ("receipts" as const) : ("none" as const) };
  });
  const spent = round2(costs.reduce((n, c) => n + c.cost, 0) + gas + wages);
  const profit = round2(price - spent);
  return { charged, price, markup, store: storeTaxed, saved: paid.materials == null ? null : round2(storeTaxed - costs[0].cost), costs, gas: round2(gas), wages: round2(wages), hours, spent, profit, margin: price > 0 ? (profit / price) * 100 : 0, isReal: paid.materials != null && hours > 0 && !noWage };
}

export function partHours(rows: JobHours[]) {
  const parts = new Map<string, number>();
  for (const r of rows) for (const [task, n] of Object.entries(r.tasks)) parts.set(task, (parts.get(task) ?? 0) + n);
  // Longest first, with time no one put a part to at the end.
  return [...parts].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y - x);
}

// A job, as the database adds it up. day is blank when there isn't a date yet.
export type JobNumbers = { id: string; status: "complete" | "sold" | "pending"; name: string; address: string; day: string; left_out: boolean; hours: number; wages: number; salary?: number; part_costs?: Record<string, number>; people: number; no_wage: number; parts: Record<string, number>; paid: Amounts; receipts: Amounts; since?: Amounts; gas?: number; job: any };
export const moneyOf = (j: JobNumbers) => jobMoney({ draft: j.job, paid: j.paid, receipts: j.receipts, since: j.since, gas: j.gas, wages: Number(j.wages), hours: Number(j.hours), noWage: j.no_wage > 0 });

export function addUp(jobs: JobNumbers[]) {
  const sum = { jobs: jobs.length, feet: 0, price: 0, materials: 0, other: 0, gas: 0, wages: 0, hours: 0, profit: 0, salary: 0, beforeLabor: 0, laborCharged: 0, markup: 0, saved: 0, noHours: 0, storePrice: 0 };
  for (const j of jobs) {
    const m = moneyOf(j);
    sum.feet += jobSize(j.job).feet;
    sum.price += m.price;
    sum.materials += m.costs[0].cost;
    sum.other += m.costs.slice(1).reduce((n, c) => n + c.cost, 0);
    sum.gas += m.gas;
    sum.wages += m.wages;
    sum.salary += Number(j.salary) || 0;
    sum.hours += m.hours;
    sum.profit += m.profit;
    sum.beforeLabor += m.profit + m.wages;
    sum.laborCharged += Number(j.job?.totals?.laborSubtotal) || 0;
    sum.markup += m.markup;
    sum.saved += m.saved ?? 0;
    if (!m.hours || j.no_wage) sum.noHours++;
    if (m.costs[0].from === "store") sum.storePrice++;
  }
  return { ...sum, margin: sum.price > 0 ? (sum.profit / sum.price) * 100 : 0 };
}

// What putting the fence up took. Tearing out the old one is left out, since it
// doesn't go by the feet of new fence.
export function installOf(jobs: JobNumbers[]) {
  const sum = { jobs: jobs.length, feet: 0, hours: 0, labor: 0, noWage: 0 };
  for (const j of jobs) {
    const install = (by: Record<string, number> = {}) => Object.entries(by).reduce((n, [task, v]) => n + (isTearOut(task) ? 0 : Number(v)), 0);
    sum.feet += jobSize(j.job).feet;
    sum.hours += install(j.parts);
    sum.labor += install(j.part_costs);
    if (j.no_wage) sum.noWage++;
  }
  return { ...sum, hoursPerFoot: sum.feet ? sum.hours / sum.feet : 0, laborPerFoot: sum.feet ? sum.labor / sum.feet : 0 };
}

export type PartAverage = { task: string; jobs: number; perJob: number; rate: number | null; rateLabel: string; rateJobs: number };
export function averages(jobs: JobNumbers[]): PartAverage[] {
  const tasks = [...new Set(jobs.flatMap((j) => Object.keys(j.parts)))].filter(Boolean);
  return tasks
    .map((task) => {
      const with_ = jobs.filter((j) => j.parts[task] > 0);
      const per = perFor(task);
      // Total time over total size, so one tiny job doesn't swing it.
      const sized = per ? with_.map((j) => [Number(j.parts[task]), per.size(jobSize(j.job))]).filter(([, size]) => size > 0) : [];
      const size = sized.reduce((n, [, s]) => n + s, 0);
      const hours = with_.reduce((n, j) => n + Number(j.parts[task]), 0);
      return { task, jobs: with_.length, perJob: hours / with_.length, rate: size ? sized.reduce((n, [h]) => n + h, 0) / size : null, rateLabel: per?.label ?? "", rateJobs: sized.length };
    })
    .sort((a, b) => b.perJob - a.perJob);
}

// "1h 20m", or minutes when it's short.
export function howLong(hours: number) {
  // A foot of pickets can be a minute or two, so small ones keep a decimal.
  if (hours > 0 && hours * 60 < 9.95) return `${(hours * 60).toFixed(1)} min`;
  const min = Math.round(hours * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}

// A name or note that starts like a formula would run when the sheet is opened.
const cell = (v: string | number) => {
  const s = typeof v === "number" ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (rows: Array<Array<string | number>>) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
