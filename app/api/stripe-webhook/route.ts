import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { money } from "@/lib/money";
import { canSendPush, morningToken, sendToPhones, type Phone } from "@/lib/sendPush";
import { isFromStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Status = "pending" | "paid" | "failed" | "returned";
const idOf = (v: unknown) => (typeof v === "string" ? v : String((v as { id?: unknown } | null)?.id ?? ""));

// A bank payment is only started when they finish on Stripe's page. It clears, or
// doesn't, days later.
function statusOf(type: string, object: any): Status | null {
  if (type === "checkout.session.completed") return object.payment_status === "paid" ? "paid" : "pending";
  if (type === "checkout.session.async_payment_succeeded") return "paid";
  if (type === "checkout.session.async_payment_failed") return "failed";
  return type === "charge.dispute.created" ? "returned" : null;
}

const WORDS: Record<Status, (name: string, amount: string) => { title: string; body: string }> = {
  pending: (name, amount) => ({ title: `${name} sent ${amount}`, body: "It's on its way from their bank. Don't count on it until it clears, in about 4 business days." }),
  paid: (name, amount) => ({ title: `${name}'s ${amount} cleared`, body: "It's marked paid on the job." }),
  failed: (name, amount) => ({ title: `${name}'s ${amount} didn't go through`, body: "Their bank turned it down, so it's still owed." }),
  returned: (name, amount) => ({ title: `${name}'s ${amount} was taken back`, body: "Their bank reversed it after it cleared, so it's owed again. Check Stripe." })
};

export async function POST(req: Request) {
  const body = await req.text();
  if (!isFromStripe(body, req.headers.get("stripe-signature") || "")) return NextResponse.json({ ok: false }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // An error makes Stripe send it again later.
  if (!url || !anon || !canSendPush()) return NextResponse.json({ ok: false }, { status: 503 });
  try {
    const event = JSON.parse(body);
    const object = event.data?.object ?? {};
    const status = statusOf(event.type, object);
    const invoice = String(object.metadata?.invoice ?? "");
    // Something else from the same Stripe account.
    if (!status || (status !== "returned" && !invoice)) return NextResponse.json({ ok: true });
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_online_event", {
      p_token: morningToken(),
      p_invoice: status === "returned" ? null : invoice,
      p_session: status === "returned" ? "" : String(object.id),
      p_intent: idOf(object.payment_intent),
      p_status: status,
      p_amount: Number(object.amount_total ?? object.amount ?? 0) / 100,
      p_test: !event.livemode
    });
    if (error) {
      console.error("stripe-webhook", error.code, error.message);
      return NextResponse.json({ ok: false }, { status: 502 });
    }
    if (data?.news) {
      const words = WORDS[status](data.name, money(Number(data.amount)));
      // Already saved, so a failed notification mustn't make Stripe send it again.
      await sendToPhones(data.phones as Phone[], () => ({ id: `pay-${event.id}`, title: `${event.livemode ? "" : "TEST: "}${words.title}`, body: words.body, url: `/jobs/${encodeURIComponent(data.job)}` })).catch((e) => console.error("stripe-webhook push", e?.message));
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("stripe-webhook", e?.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
