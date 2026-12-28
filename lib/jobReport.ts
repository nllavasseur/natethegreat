import type { JobHours } from "@/lib/jobCost";

const TAX = 1.08;
export const COSTS = { materials: "Materials", delivery: "Delivery", disposal: "Disposal", equipment: "Equipment", other: "Other" } as const;
export type CostKind = keyof typeof COSTS;
const FEE_KIND: Record<string, CostKind> = { delivery: "delivery", disposal: "disposal", "equipment fees": "equipment", "equipment fee": "equipment" };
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
export type Per = { size: (s: JobSize) => number; label: string };
export function perFor(task: string): Per | null {
  const t = task.toLowerCase();
  if (!t || /clean|layout|lay out|load|set ?up/.test(t)) return null;
  if (/hole|post/.test(t)) return { size: (s) => s.posts, label: "a post" };
  if (/gate/.test(t)) return { size: (s) => s.gates, label: "a gate" };
  if (/tear|remov|demo/.test(t)) return { size: (s) => s.removal / 100, label: "per 100 ft torn out" };
  return { size: (s) => s.feet / 100, label: "per 100 ft" };
}

export function jobMoney({ draft, paid, rows }: { draft: any; paid: Partial<Record<CostKind, number>>; rows: JobHours[] }) {
  const t = draft?.totals ?? {};
  const charged = [
    ["Materials & expenses", Number(t.materialsSubtotal) || 0],
    ["Labor", Number(t.laborSubtotal) || 0],
    ["Additional fees", Number(t.additionalSubtotal) || 0],
    ["Fence removal", Number(t.removalTotal) || 0]
  ] as Array<[string, number]>;
  const price = Number(t.total) || round2(charged.reduce((n, [, v]) => n + v, 0));
  const quoted: Record<CostKind, number> = { materials: 0, delivery: 0, disposal: 0, equipment: 0, other: 0 };
  const isMaterial = (i: any) => i.section === "materials";
  const takeoff = list(draft?.takeoffMaterials).filter(isMaterial);
  for (const i of [...(takeoff.length ? takeoff : list(draft?.items).filter(isMaterial)), ...list(draft?.takeoffManualItems).filter(isMaterial)]) {
    const fee = FEE_KIND[String(i.name || "").trim().toLowerCase()];
    quoted[fee ?? "materials"] += (Number(i.lineTotal) || 0) * (fee ? 1 : TAX);
  }
  const costs = (Object.keys(COSTS) as CostKind[]).map((kind) => ({ kind, label: COSTS[kind], quoted: round2(quoted[kind]), cost: round2(paid[kind] ?? quoted[kind]), isPaid: paid[kind] != null }));
  const wages = round2(rows.reduce((n, r) => n + (r.cost ?? 0), 0));
  const hours = rows.reduce((n, r) => n + r.hours, 0);
  const spent = round2(costs.reduce((n, c) => n + c.cost, 0) + wages);
  const profit = round2(price - spent);
  return { charged, price, costs, wages, hours, spent, profit, margin: price > 0 ? (profit / price) * 100 : 0, noWage: rows.filter((r) => r.cost == null).map((r) => r.name) };
}

export function partHours(rows: JobHours[]) {
  const parts = new Map<string, number>();
  for (const r of rows) for (const [task, n] of Object.entries(r.tasks)) parts.set(task, (parts.get(task) ?? 0) + n);
  // Longest first, with time no one put a part to at the end.
  return [...parts].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y - x);
}

export type JobTimes = { id: string; name: string; last_day: string; left_out: boolean; people: number; parts: Record<string, number>; job: any };
export type PartAverage = { task: string; jobs: number; perJob: number; rate: number | null; rateLabel: string; rateJobs: number };
export function averages(jobs: JobTimes[]): PartAverage[] {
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
  const min = Math.round(hours * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}

// A name or note that starts like a formula would run when the sheet is opened.
const cell = (v: string | number) => {
  const s = typeof v === "number" ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (rows: Array<Array<string | number>>) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
