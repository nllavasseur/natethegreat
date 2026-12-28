// What goes on top of materials. Kept on the Price Sheet next to the material
// prices, and saved with each estimate the same way, so changing one doesn't
// change a quote that was already given.
export const MARKUP = "Materials & expenses markup %";
export const DAY_RATE = "Day rate";
export const REMOVAL = "Fence removal per LF";

export const DEFAULT_RATES: Record<string, number> = { [MARKUP]: 25, [DAY_RATE]: 1800, [REMOVAL]: 5 };
// Before rates were saved with an estimate, these were built in.
const ORIGINAL_RATES: Record<string, number> = { [MARKUP]: 20, [DAY_RATE]: 1300, [REMOVAL]: 5 };
export const isRate = (key: string) => key in DEFAULT_RATES;

export type Rates = { markup: number; dayRate: number; removal: number };
export function ratesFrom(prices: Record<string, any> | null | undefined, missing: Record<string, number> = DEFAULT_RATES): Rates {
  const at = (key: string) => {
    const v = prices?.[key];
    return v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : missing[key];
  };
  return { markup: at(MARKUP), dayRate: at(DAY_RATE), removal: at(REMOVAL) };
}
export const ratesOf = (draft: any) => ratesFrom(draft?.materialUnitPrices, ORIGINAL_RATES);

// One with nothing measured or priced yet, like a new lead, gets today's prices.
export function isPriced(draft: any) {
  const some = (list: any, field: string) => Array.isArray(list) && list.some((i) => Number(i?.[field]) > 0);
  return Number(draft?.totals?.total) > 0 || some(draft?.segments, "length") || some(draft?.items, "lineTotal") || some(draft?.takeoffManualItems, "lineTotal");
}

// The prices an estimate was saved with, including its rates.
export function savedPrices(draft: any): Record<string, number> {
  if (!isPriced(draft)) return {};
  const prices = draft?.materialUnitPrices && typeof draft.materialUnitPrices === "object" ? draft.materialUnitPrices : {};
  const { markup, dayRate, removal } = ratesOf(draft);
  return { ...prices, [MARKUP]: markup, [DAY_RATE]: dayRate, [REMOVAL]: removal };
}
