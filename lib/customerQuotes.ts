import React from "react";
import { newestQuotes, toQuote, type Quote } from "@/components/QuotePicker";
import { DEFAULT_WORKSPACE_ID, LEGACY_WORKSPACE_ID, resolveWorkspaceId } from "@/lib/draftsStore";
import { isSameCustomer, looksFor, type Customer } from "@/lib/sameCustomer";
import { getQuotesDraftsSession } from "@/lib/sessionDraftsCache";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { unsentEstimates } from "@/lib/unsentEstimates";

// What this phone already knows, to show right away while the latest is looked up.
let last: Quote[] = [];
export const lastCustomerQuotes = () => last;
export function knownQuotes(): Quote[] {
  try {
    return newestQuotes([(getQuotesDraftsSession() ?? []).map((d: any) => ({ ...d, title: d.title ?? d.estimateName })), last.map((q) => ({ ...q, title: q.estimateTitle, selectedStyle: { name: q.style }, totals: { total: q.total } }))]).map(toQuote);
  } catch {
    return last;
  }
}
export const customerOf = (q: Quote): Customer => ({ name: q.customerName, phone: q.phoneNumber, address: q.projectAddress });
const theirs = (list: Quote[], who: Customer) => list.filter((q) => q.status !== "void" && isSameCustomer(who, customerOf(q))).sort((a, b) => b.updatedAt - a.updatedAt);
export const knownQuotesFor = (who: Customer) => theirs(knownQuotes(), who);
// Who a quote is for, before it's finished opening.
export function useCustomer(id: string | null, typed: Customer): Customer {
  const isBlank = !typed.name && !typed.phone && !typed.address;
  return React.useMemo(() => {
    const known = isBlank && id ? knownQuotes().find((q) => q.id === id) : null;
    return known ? customerOf(known) : { name: typed.name, phone: typed.phone, address: typed.address };
  }, [id, isBlank, typed.name, typed.phone, typed.address]);
}

const TABLES = [
  { name: "vf_quotes", id: "id", cols: "id,status,updated_at,customer_name,title,phone_number,project_address,selected_style,totals" },
  { name: "quotes_entries", id: "draft_id", cols: "draft_id,status,updated_at,updated_at_ms,customer_name,title,phone_number,project_address,selected_style_name,totals" }
];

// Their quotes, newest first, leaving out the trash. Null when it couldn't look.
export async function fetchCustomerQuotes(who: Customer): Promise<Quote[] | null> {
  const like = looksFor(who);
  const looks = ([["customer_name", like.name], ["phone_number", like.phone]] as const).filter(([, l]) => l);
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
          looks.map(async ([column, pattern]) => {
            try {
              const { data, error } = await supabase.from(t.name).select(t.cols).in("workspace_id", workspaces).ilike(column, pattern).order("updated_at", { ascending: false }).limit(100);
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
  last = theirs(newestQuotes([...found.map((f) => f ?? []), mine]).map(toQuote), who);
  return last;
}
