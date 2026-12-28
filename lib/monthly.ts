import { gasTotal, type Gas } from "@/lib/gas";
import { moneyOf, type JobNumbers } from "@/lib/jobReport";
import type { Balances } from "@/lib/payments";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export type Bill = { id: string; name: string; amount: number; every_months: number; first_month: string; last_month: string | null; updated_by_name: string };
export type MonthWages = Record<string, { wages: number; hours: number; no_wage: number }>;
export const EVERY: Record<number, string> = { 1: "Every month", 3: "Every 3 months", 6: "Every 6 months", 12: "Every year", 0: "One time" };

const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
export function monthAfter(month: string, by: number) {
  const n = monthNumber(month) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}
// month: like "2027-01".
export function isDue(b: Bill, month: string) {
  const since = monthNumber(month) - monthNumber(b.first_month);
  if (since < 0 || (b.last_month && monthNumber(month) > monthNumber(b.last_month))) return false;
  return b.every_months ? since % b.every_months === 0 : since === 0;
}

export type MoneyRow = { month: string; in: number; materials: number; gas: number; crew: number; owners: number; bills: number; out: number; left: number; jobs: number; hours: number };
// What came in and went out in each month. Payments count the day they came in; a job
// from before those were tracked counts its price in the month it was finished.
export function monthlyMoney({ months, jobs, wages, bills, balances, gas, weekly, since, today }: { gas: Gas[]; balances: Balances | null; months: string[]; jobs: JobNumbers[]; wages: MonthWages; bills: Bill[]; weekly: number; since: string; today: string }): MoneyRow[] {
  const tracked = new Set((balances?.jobs ?? []).filter((b) => !b.settled).map((b) => b.id));
  return months.map((month) => {
    const finished = jobs.filter((j) => j.day.startsWith(month));
    const mine = finished.map(moneyOf);
    const first = `${month}-01`;
    const last = new Date(Date.parse(`${monthAfter(month, 1)}-01T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const from = since > first ? since : first;
    const to = today < last ? today : last;
    const days = Math.max(0, (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000 + 1);
    const row = {
      month,
      in: finished.reduce((n, j, i) => n + (tracked.has(j.id) ? 0 : mine[i].price), 0) + (balances?.payments ?? []).filter((p) => p.paid_on.startsWith(month)).reduce((n, p) => n + Number(p.amount), 0),
      materials: mine.reduce((n, m) => n + m.costs.reduce((q, c) => q + c.cost, 0), 0),
      // In the month it was bought, for a job or not.
      gas: gasTotal(gas.filter((g) => g.bought_on.startsWith(month))),
      crew: Number(wages[month]?.wages) || 0,
      owners: (days / 7) * weekly,
      bills: bills.filter((b) => isDue(b, month)).reduce((n, b) => n + b.amount, 0),
      jobs: mine.length,
      hours: Number(wages[month]?.hours) || 0
    };
    const out = row.materials + row.gas + row.crew + row.owners + row.bills;
    return { ...row, out, left: row.in - out };
  });
}

export async function fetchBills(): Promise<Bill[] | "off" | null> {
  const { data, error } = await supabase.from("vf_bills").select("id,name,amount,every_months,first_month,last_month,updated_by_name").order("name");
  if (error) return isNotSetUp(error) ? "off" : null;
  return data.map((b: any) => ({ ...b, amount: Number(b.amount) }));
}
async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export const fetchMonthWages = async () => (await call("vf_month_wages", {})) as MonthWages;
// from: the month a new amount starts. Null fixes every month.
export const saveBill = (b: { id: string | null; name: string; amount: number; every: number; first: string; from: string | null }) =>
  call("vf_save_bill", { p_id: b.id, p_name: b.name, p_amount: b.amount, p_every: b.every, p_first: `${b.first}-01`, p_from: b.from ? `${b.from}-01` : null });
export const endBill = (id: string, last: string | null) => call("vf_end_bill", { p_id: id, p_last: last ? `${last}-01` : null });
