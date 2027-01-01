import { fetchDraft, upsertDraft } from "./draftsStore";
import { AFD_PRICES, SHIPPING } from "./aluminumDistributors";
import { OPENER_PRICES } from "./openers";
import { DRIVE_COAT, DRIVE_COAT_PRICE, DRIVE_COAT_SINGLE, DRIVE_STICK, DRIVE_STICK_PRICE } from "./driveGate";
import { DEFAULT_RATES } from "./rates";

export const PRICE_SHEET_DOC_ID = "vf_price_sheet_v1";
export const PRICE_SHEET_KIND = "price_sheet";
const PRICE_SHEET_LOCAL_KEY = "vf_price_sheet_v1";

export type PriceSheet = {
  prices: Record<string, number>;
  updatedAt: number;
};

/**
 * Default material unit prices. These are the baseline; the editable Price Sheet
 * stores overrides on top of these + the CSV catalogs.
 */
export const DEFAULT_MATERIAL_UNIT_PRICES: Record<string, number> = {
  ...DEFAULT_RATES,
  "4x4 x 8' Post": 11.28,
  "4x4 x 10' Post": 16.88,
  "4x4 x 12' Post": 20.48,
  "4x4 x 8' Cedar S4S Post": 45.99,
  "4x4 x 10' Cedar S4S Post": 57.59,
  "4x4 x 12' Cedar S4S Post": 70.99,
  "4x4 x 12' CedarTone Post": 23.49,
  "4x4 x 12' Rough Sawn Cedar Post": 68.99,
  "6x6 x 8' Cedar S4S Post": 145.99,
  "6x6 x 10' Cedar S4S Post": 166.79,
  "6' Pressure Treated Dog Ear Pickets": 2.38,
  "8' Pressure Treated Dog Ear Pickets": 4.98,
  "6' Rough Sawn Cedar Dog Ear Pickets 5/8": 4.78,
  "6' Rough Sawn Cedar Dog Ear Pickets 3/4": 5.95,
  "2x4 8' Cedar S4S Rails": 14.99,
  "2x4 8' Rough Sawn Cedar Rails": 14.99,
  "2x4 16' Cedar S4S Rails": 29.99,
  "2x4 16' Rough Sawn Cedar Rails": 29.99,
  "2x4 16' Pressure Treated Rails": 13.78,
  "5/4x6x12 Pressure Treated Boards": 10.59,
  "1x6x12 Pressure Treated Boards": 8.58,
  "5/4x6x12 Cedar S4S Rails": 29.79,
  "5/4x6x12 CedarTone Rails": 17.69,
  "Concrete 60lb Bag": 4.27,
  "Fast Set 50lb Bag": 7.17,
  "1x4 Cedar Boards": 9.98,
  "1x4 x 8' Trim": 0,
  "1x4 x 8' Cedar Trim": 0,
  "1x4 x 8' CedarTone Trim": 0,
  "1x4 x 8' Rough Sawn Cedar Trim": 9.98,
  '3" Deck Screws': 29.97,
  "Delivery": 150,
  "Disposal": 150,
  "Equipment Fees": 400,
  [SHIPPING]: 500,
  ...OPENER_PRICES,
  [DRIVE_STICK]: DRIVE_STICK_PRICE,
  [DRIVE_COAT]: DRIVE_COAT_PRICE,
  [DRIVE_COAT_SINGLE]: DRIVE_COAT_PRICE,
  ...AFD_PRICES,
  "Mansfield aluminum panel 6ft (4')": 104.99,
  "Mansfield line post (4')": 36.74,
  "Mansfield corner post (4')": 36.74,
  "Mansfield end post (4')": 36.74,
  "Mansfield gate post (4')": 69.29,
  "Mansfield blank post (4')": 36.74,
  "Mansfield blank gate post add-on (4')": 69.29,
  'Mansfield walk gate 48" x 4\'': 419.99,
  'Mansfield walk gate 60" x 4\'': 467.25,
  'Mansfield double gate 48" x 4\'': 834.75,
  'Mansfield double gate 60" x 4\'': 902.9,
  "Mansfield aluminum panel 6ft (5')": 125.99,
  "Mansfield line post (5')": 41.99,
  "Mansfield corner post (5')": 41.99,
  "Mansfield end post (5')": 41.99,
  "Mansfield gate post (5')": 78.75,
  "Mansfield blank post (5')": 41.99,
  "Mansfield blank gate post add-on (5')": 78.74,
  'Mansfield walk gate 48" x 5\'': 451.49,
  'Mansfield walk gate 60" x 5\'': 482.99,
  'Mansfield double gate 48" x 5\'': 902.99,
  'Mansfield double gate 60" x 5\'': 944.99,
  "Atlantic aluminum panel 6ft (4')": 131.24,
  "Atlantic line post (4')": 36.74,
  "Atlantic corner post (4')": 36.74,
  "Atlantic end post (4')": 36.74,
  "Atlantic gate post (4')": 69.29,
  "Atlantic blank post (4')": 36.74,
  "Atlantic blank gate post add-on (4')": 69.29,
  'Atlantic walk gate 48" x 4\'': 450.45,
  'Atlantic walk gate 60" x 4\'': 482.99,
  'Atlantic double gate 48" x 4\'': 902.99,
  'Atlantic double gate 60" x 4\'': 954.98,
  "Pacific aluminum panel 6ft (4.5')": 125.99,
  "Pacific line post (4.5')": 41.99,
  "Pacific corner post (4.5')": 41.99,
  "Pacific end post (4.5')": 41.99,
  "Pacific gate post (4.5')": 78.75,
  "Pacific blank post (4.5')": 41.99,
  "Pacific blank gate post add-on (4.5')": 78.74,
  'Pacific walk gate 48" x 4.5\'': 451.49,
  'Pacific walk gate 60" x 4.5\'': 482.99,
  'Pacific double gate 48" x 4.5\'': 902.99,
  'Pacific double gate 60" x 4.5\'': 944.99,
  "Toledo aluminum panel 6ft (4')": 111.29,
  "Toledo line post (4')": 36.74,
  "Toledo corner post (4')": 36.74,
  "Toledo end post (4')": 36.74,
  "Toledo gate post (4')": 69.29,
  "Toledo blank post (4')": 36.74,
  "Toledo blank gate post add-on (4')": 69.29,
  'Toledo walk gate 48" x 4\'': 419.99,
  'Toledo walk gate 60" x 4\'': 467.25,
  'Toledo double gate 48" x 4\'': 824.25,
  'Toledo double gate 60" x 4\'': 902.9,
  "Toledo aluminum panel 6ft (5')": 131.24,
  "Toledo line post (5')": 41.99,
  "Toledo corner post (5')": 41.99,
  "Toledo end post (5')": 41.99,
  "Toledo gate post (5')": 78.75,
  "Toledo blank post (5')": 41.99,
  "Toledo blank gate post add-on (5')": 78.74,
  'Toledo walk gate 48" x 5\'': 451.49,
  'Toledo walk gate 60" x 5\'': 482.99,
  'Toledo double gate 48" x 5\'': 902.99,
  'Toledo double gate 60" x 5\'': 944.99,
  "Terrier aluminum panel 6ft (4')": 178.49,
  "Terrier line post (4')": 36.74,
  "Terrier corner post (4')": 36.74,
  "Terrier end post (4')": 36.74,
  "Terrier gate post (4')": 69.29,
  "Terrier blank post (4')": 36.74,
  "Terrier blank gate post add-on (4')": 69.29,
  'Terrier walk gate 48" x 4\'': 451.49,
  'Terrier double gate 48" x 4\'': 944.99
};

export function readLocalPriceSheet(): PriceSheet | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PRICE_SHEET_LOCAL_KEY);
    const parsed = raw ? (JSON.parse(raw) as any) : null;
    const prices = parsed?.prices;
    if (!prices || typeof prices !== "object") return null;
    return { prices: prices as Record<string, number>, updatedAt: Number(parsed?.updatedAt) || 0 };
  } catch {
    return null;
  }
}

export function writeLocalPriceSheet(sheet: PriceSheet) {
  try {
    window.localStorage.setItem(PRICE_SHEET_LOCAL_KEY, JSON.stringify(sheet));
  } catch {
    // ignore
  }
}

export async function fetchRemotePriceSheet(): Promise<PriceSheet | null> {
  try {
    const res = await fetchDraft({ id: PRICE_SHEET_DOC_ID });
    const prices = (res as any)?.draft?.prices;
    if (!res?.ok || !prices || typeof prices !== "object") return null;
    return {
      prices: prices as Record<string, number>,
      updatedAt: Number((res as any)?.draft?.updatedAt) || 0
    };
  } catch {
    return null;
  }
}

// What went wrong, in a few words, so a screenshot is enough to track it down.
function saveProblem(res: { reason?: string; error?: unknown }) {
  const e = res.error as { code?: string; message?: string } | undefined;
  return [e?.code, e?.message || res.reason].filter(Boolean).join(": ").slice(0, 160);
}

export async function savePriceSheet(prices: Record<string, number>): Promise<number> {
  const now = Date.now();
  // Online first: a price that's only on this phone is replaced by the saved one next time.
  const send = () => upsertDraft({
    id: PRICE_SHEET_DOC_ID,
    data: {
      id: PRICE_SHEET_DOC_ID,
      kind: PRICE_SHEET_KIND,
      prices,
      updatedAt: now
    }
  });
  let res = await send();
  // One dropped connection shouldn't lose it.
  if (!res.ok) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    res = await send();
  }
  if (!res.ok) throw new Error(saveProblem(res));
  writeLocalPriceSheet({ prices, updatedAt: now });
  try {
    window.dispatchEvent(new Event("vf-drafts-changed"));
  } catch {
    // ignore
  }
  return now;
}
