import { newestQuotes, toQuote, type Quote } from "@/components/QuotePicker";
import { DEFAULT_WORKSPACE_ID, LEGACY_WORKSPACE_ID, resolveWorkspaceId } from "@/lib/draftsStore";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { unsentEstimates } from "@/lib/unsentEstimates";

export type Customer = { name: string; phone: string; address: string };

// Just the letters and numbers, so O'Neil and oneil are the same.
export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
// Without a leading 1. Too short to be a number doesn't count.
const phoneOf = (s: string) => {
  const digits = s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 7 ? digits : "";
};

// The same phone, or the same name unless the phone and address both say it's someone else.
export function isSameCustomer(a: Customer, b: Customer) {
  const [phoneA, phoneB] = [phoneOf(a.phone), phoneOf(b.phone)];
  if (phoneA && phoneA === phoneB) return true;
  if (!plain(a.name) || plain(a.name) !== plain(b.name)) return false;
  const [placeA, placeB] = [plain(a.address), plain(b.address)];
  return !(phoneA && phoneB && placeA && placeB && placeA !== placeB);
}

const TABLES = [
  { name: "vf_quotes", id: "id", cols: "id,status,updated_at,customer_name,title,phone_number,project_address,selected_style,totals" },
  { name: "quotes_entries", id: "draft_id", cols: "draft_id,status,updated_at,updated_at_ms,customer_name,title,phone_number,project_address,selected_style_name,totals" }
];

// Their quotes, newest first, leaving out the trash. Null when it couldn't look.
export async function fetchCustomerQuotes(who: Customer): Promise<Quote[] | null> {
  const name = who.name.trim();
  const phone = phoneOf(who.phone);
  const looks: Array<[string, string]> = [
    // The same letters in order, whatever's between them.
    ...(plain(name) ? [["customer_name", `%${[...plain(name)].join("%")}%`] as [string, string]] : []),
    ...(phone ? [["phone_number", `%${[...phone].join("%")}%`] as [string, string]] : [])
  ];
  if (!looks.length) return [];
  const mine: any[] = (() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem("vf_estimate_drafts_v1") || "{}");
      return unsentEstimates().flatMap((id) => (saved[id] ? [{ ...saved[id], id }] : []));
    } catch {
      return [];
    }
  })();
  const workspaces = [...new Set([resolveWorkspaceId(), DEFAULT_WORKSPACE_ID, LEGACY_WORKSPACE_ID].map((w) => String(w || "").trim()).filter(Boolean))];
  const found = supabaseConfigured
    ? await Promise.all(
        TABLES.flatMap((t) =>
          looks.map(async ([column, like]) => {
            try {
              const { data, error } = await supabase.from(t.name).select(t.cols).in("workspace_id", workspaces).ilike(column, like).order("updated_at", { ascending: false }).limit(100);
              if (error) return null;
              return ((data ?? []) as any[]).map((r) => ({
                id: String(r[t.id] || ""),
                status: r.status,
                updatedAt: Number(r.updated_at_ms) || Date.parse(r.updated_at) || 0,
                customerName: r.customer_name,
                title: r.title,
                phoneNumber: r.phone_number,
                projectAddress: r.project_address,
                selectedStyle: r.selected_style ?? (r.selected_style_name ? { name: r.selected_style_name } : null),
                totals: r.totals
              }));
            } catch {
              return null;
            }
          })
        )
      )
    : [null];
  if (found.every((f) => !f) && !mine.length) return null;
  return newestQuotes([...found.map((f) => f ?? []), mine])
    .map(toQuote)
    .filter((q) => q.status !== "void" && isSameCustomer(who, { name: q.customerName, phone: q.phoneNumber, address: q.projectAddress }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
