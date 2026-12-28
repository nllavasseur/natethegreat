import { ratesOf } from "@/lib/rates";

// Two different numbers: the days a customer is charged for, and the days a job takes on
// the calendar. They start out the same, but moving a job around the calendar can't
// change what someone was quoted.

// Charged. Older estimates only saved the calendar's, so theirs comes from the labor line.
export function pricedDays(d: any): number {
  const onCalendar = Number(d?.laborDays) || 0;
  if (d?.laborPriceDays != null && Number.isFinite(Number(d.laborPriceDays))) return Number(d.laborPriceDays);
  // A typed-in cost doesn't go by days.
  if (String(d?.laborManualCost ?? "").trim() !== "") return onCalendar;
  const line = (Array.isArray(d?.items) ? d.items : []).find((i: any) => i?.section === "labor" && i.name === "Days labor");
  const days = Number(line?.lineTotal) / ratesOf(d).dayRate;
  if (!line || !Number.isFinite(days)) return onCalendar;
  const quarter = Math.round(days * 4) / 4;
  return Math.abs(days - quarter) < 0.01 ? quarter : Number(line.qty) || onCalendar;
}

// To save with an estimate. saved: the job as it was. Once the days were changed on the
// calendar, the calendar keeps its own.
export function daysToSave(charged: number, saved: any) {
  const isMoved = Number(saved?.originalLaborDays) > 0 && Number(saved?.laborDays) > 0;
  return { laborPriceDays: charged, laborDays: isMoved ? Number(saved.laborDays) : charged };
}
