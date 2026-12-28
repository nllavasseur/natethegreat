import { moneyOf, type JobNumbers } from "@/lib/jobReport";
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

export type MoneyRow = { month: string; in: number; materials: number; crew: number; owners: number; bills: number; out: number; left: number; jobs: number; hours: number };
// What came in and went out in each month. A job counts in the month it was finished,
// and wages in the month they were earned.
export function monthlyMoney({ months, jobs, wages, bills, weekly, since, today }: { months: string[]; jobs: JobNumbers[]; wages: MonthWages; bills: Bill[]; weekly: number; since: string; today: string }): MoneyRow[] {
  return months.map((month) => {
    const mine = jobs.filter((j) => j.day.startsWith(month)).map(moneyOf);
    const first = `${month}-01`;
    const last = new Date(Date.parse(`${monthAfter(month, 1)}-01T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const from = since > first ? since : first;
    const to = today < last ? today : last;
    const days = Math.max(0, (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000 + 1);
    const row = {
      month,
      in: mine.reduce((n, m) => n + m.price, 0),
      materials: mine.reduce((n, m) => n + m.costs.reduce((q, c) => q + c.cost, 0), 0),
      crew: Number(wages[month]?.wages) || 0,
      owners: (days / 7) * weekly,
      bills: bills.filter((b) => isDue(b, month)).reduce((n, b) => n + b.amount, 0),
      jobs: mine.length,
      hours: Number(wages[month]?.hours) || 0
    };
    const out = row.materials + row.crew + row.owners + row.bills;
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
