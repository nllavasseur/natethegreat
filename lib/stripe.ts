import { createHmac, timingSafeEqual } from "crypto";

// So a change on Stripe's side can't change what this gets back.
const API_VERSION = "2026-12-16.endive";

// Server only. Stripe's own page takes the bank details, so none ever come here.
const key = () => (process.env.STRIPE_SECRET_KEY || "").trim();
export const canPayOnline = () => Boolean(key());
export const isStripeTest = () => /^(sk|rk)_test_/.test(key());
// Customers don't see the button until this is set, or ever with a test key.
export const isPayOpen = () => canPayOnline() && !isStripeTest() && (process.env.STRIPE_PAY_ON || "").trim().toLowerCase() === "yes";

const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "charge.dispute.created"];

// Asks Stripe, since a key can look right and not work. Never says what the key is.
export async function keyCheck() {
  const kind = /^(sk|rk)_live_/.test(key()) ? "live" : isStripeTest() ? "test" : key().startsWith("pk_") ? "publishable, not secret" : key().startsWith("whsec_") ? "webhook code, not a key" : "not a Stripe key";
  const webhook = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  const res = await fetch(`${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/checkout/sessions?limit=1`, { headers: { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  // Whether Stripe has somewhere to send the news, on the same side as the key.
  const hooks = await fetch(`${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/webhook_endpoints?limit=20`, { headers: { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION }, signal: AbortSignal.timeout(10_000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const mine = ((hooks?.data ?? []) as Array<{ url: string; status: string; enabled_events: string[] }>).filter((h) => h.url.endsWith("/api/stripe-webhook"));
  const missing = EVENTS.filter((e) => !mine.some((h) => h.status === "enabled" && (h.enabled_events.includes("*") || h.enabled_events.includes(e))));
  return { hooks: hooks ? mine.length : "unknown", missing, kind, works: Boolean(res?.ok), isCut: /[*…]|\.\.\./.test(key()) || /\s/.test(key()), webhook: webhook.startsWith("whsec_") };
}

// Stripe's own reason, with anything like a key taken out.
export class StripeError extends Error {
  constructor(status: number, reason: string) {
    super(`Stripe ${status}: ${reason.replace(/\b(sk|rk|pk|whsec)_\S+/g, "[key]").slice(0, 300)}`);
  }
}

type Session = { id: string; url: string | null; status: "open" | "complete" | "expired"; metadata?: { invoice?: string } };
export type PayHow = "bank" | "card";
export const HOW: Record<PayHow, string> = { bank: "Bank, online", card: "Card, online" };
const TYPES: Record<PayHow, string> = { bank: "us_bank_account", card: "card" };

async function startSession(params: Record<string, string>, idempotencyKey: string): Promise<Session> {
  const res = await fetch(`${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/checkout/sessions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION, "content-type": "application/x-www-form-urlencoded", "idempotency-key": idempotencyKey },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20_000)
  });
  const data = await res.json();
  if (!res.ok) throw new StripeError(res.status, String(data?.error?.message ?? data?.error?.code ?? data?.error?.type ?? ""));
  return data as Session;
}
async function readSession(id: string): Promise<Session> {
  const res = await fetch(`${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/checkout/sessions/${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION }, signal: AbortSignal.timeout(20_000) });
  const data = await res.json();
  if (!res.ok) throw new StripeError(res.status, String(data?.error?.message ?? ""));
  return data as Session;
}

// The other way to pay the same invoice, left open on someone's screen, could be paid as
// well. Closes any of those. False if one was just finished.
async function closeOthers(token: string, keep: string) {
  const base = `${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/checkout/sessions`;
  const headers = { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION };
  const query = new URLSearchParams({ limit: "100", status: "open", "created[gte]": String(Math.floor(Date.now() / 1000) - 2 * 86_400) });
  const res = await fetch(`${base}?${query}`, { headers, signal: AbortSignal.timeout(20_000) });
  const page = await res.json();
  if (!res.ok) throw new StripeError(res.status, String(page?.error?.message ?? ""));
  for (const s of (page.data as Session[]).filter((x) => x.metadata?.invoice === token && x.id !== keep)) {
    const closed = await fetch(`${base}/${encodeURIComponent(s.id)}/expire`, { method: "POST", headers, signal: AbortSignal.timeout(20_000) });
    if (!closed.ok && (await readSession(s.id)).status === "complete") return false;
  }
  return true;
}

// Where to send the customer, or null when they've already paid from an earlier tap.
// Asking again for the same amount gives back the same page, so two taps, or two people
// with the link, can't pay twice.
export async function payPage(p: { token: string; number: number; cents: number; label: string; origin: string; tries: number; how: PayHow }): Promise<string | null> {
  const back = `${p.origin}/invoice/${p.token}`;
  const params = {
    mode: "payment",
    "allowed_payment_method_types[0]": TYPES[p.how],
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(p.cents),
    "line_items[0][price_data][product_data][name]": p.label,
    client_reference_id: p.token,
    "metadata[invoice]": p.token,
    "metadata[how]": p.how,
    "payment_intent_data[metadata][invoice]": p.token,
    "payment_intent_data[description]": `Invoice ${p.number}`,
    success_url: `${back}?paid=${p.how}`,
    cancel_url: back
  };
  for (let n = 0; n < 12; n++) {
    const made = await startSession(params, `vf3-${p.how}-${p.token}-${p.cents}-${p.tries}-${n}`);
    // What comes back for a repeat is how it was when it was made.
    const now = await readSession(made.id);
    if (now.status === "open" && now.url) return (await closeOthers(p.token, now.id)) ? now.url : null;
    if (now.status === "complete") return null;
  }
  throw new Error("stripe expired");
}

type Finished = { how: PayHow; id: string; invoice: string; intent: string; amount: number; isTest: boolean; status: "pending" | "paid" | "failed" };
// Every invoice someone finished paying on Stripe's page lately, and how it stands now.
export async function finishedLately(days = 21): Promise<Finished[]> {
  const out: Finished[] = [];
  let after = "";
  do {
    const query = new URLSearchParams({ limit: "100", status: "complete", "created[gte]": String(Math.floor(Date.now() / 1000) - days * 86_400), "expand[]": "data.payment_intent", ...(after ? { starting_after: after } : {}) });
    const res = await fetch(`${process.env.STRIPE_API_BASE || "https://api.stripe.com"}/v1/checkout/sessions?${query}`, { headers: { authorization: `Bearer ${key()}`, "stripe-version": API_VERSION }, signal: AbortSignal.timeout(20_000) });
    const page = await res.json();
    if (!res.ok) throw new StripeError(res.status, String(page?.error?.message ?? ""));
    for (const s of page.data as any[]) {
      if (!s.metadata?.invoice) continue;
      const how = String(s.payment_intent?.status ?? "");
      out.push({ how: s.metadata.how === "card" ? "card" : "bank", id: s.id, invoice: s.metadata.invoice, intent: String(s.payment_intent?.id ?? ""), amount: Number(s.amount_total) / 100, isTest: !s.livemode, status: s.payment_status === "paid" ? "paid" : how === "requires_payment_method" || how === "canceled" ? "failed" : "pending" });
    }
    after = page.has_more ? String(page.data.at(-1)?.id ?? "") : "";
  } while (after && out.length < 1000);
  return out;
}

const FRESH_SECONDS = 300;
// Whether Stripe really sent this. body has to be exactly what came in.
export function isFromStripe(body: string, header: string, now = Date.now()) {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  const parts = header.split(",").map((x) => x.trim().split("="));
  const at = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!secret || !/^\d+$/.test(at) || Math.abs(now / 1000 - Number(at)) > FRESH_SECONDS) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${at}.${body}`).digest("hex"));
  return parts.some(([k, v]) => k === "v1" && v?.length === want.length && timingSafeEqual(Buffer.from(v), want));
}
