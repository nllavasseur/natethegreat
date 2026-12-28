import { fetchJobNumbers } from "@/lib/jobFiles";
import type { JobNumbers } from "@/lib/jobReport";
import { fetchBills, fetchMonthWages, type Bill, type MonthWages } from "@/lib/monthly";
import { fetchPay } from "@/lib/officeTime";
import { fetchBalances, type Balances } from "@/lib/payments";
import { fetchStaff, readSavedMe } from "@/lib/staff";

export type TotalsData = { jobs: JobNumbers[]; salaries: Array<{ name: string; weekly: number }> };
export type MonthlyData = { bills: Bill[] | "off"; wages: MonthWages | null; balances: Balances | "off" };

// Kept until the app is closed, so the page opens already filled in. Not saved on the
// phone: every job's materials would crowd out the quotes kept there.
let totals: { userId: string; value: TotalsData } | null = null;
let monthly: { userId: string; value: MonthlyData } | null = null;
const mine = <T,>(kept: { userId: string; value: T } | null) => (kept && kept.userId === readSavedMe()?.id ? kept.value : undefined);
export const lastTotals = () => mine(totals);
export const lastMonthly = () => mine(monthly);

let loading: Promise<TotalsData> | null = null;
export function loadTotals(): Promise<TotalsData> {
  const userId = readSavedMe()?.id ?? "";
  loading ??= Promise.all([fetchJobNumbers(), fetchPay(), fetchStaff()])
    .then(([jobs, pay, staff]) => {
      const value = { jobs, salaries: pay.flatMap((p) => (p.weekly_salary ? [{ name: staff.find((s) => s.user_id === p.user_id)?.name ?? "", weekly: p.weekly_salary }] : [])) };
      totals = { userId, value };
      return value;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

// Anything that couldn't be read is null.
export async function loadMonthly() {
  const userId = readSavedMe()?.id ?? "";
  const [bills, wages, balances] = await Promise.all([fetchBills(), fetchMonthWages().catch(() => null), fetchBalances()]);
  if (bills && balances && (wages || bills === "off")) monthly = { userId, value: { bills, wages, balances } };
  return { bills, wages, balances };
}
