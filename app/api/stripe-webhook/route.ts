import { NextResponse } from "next/server";
import { recordOnline, type OnlineStatus } from "@/lib/onlinePayments";
import { canSendPush } from "@/lib/sendPush";
import { isFromStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const idOf = (v: unknown) => (typeof v === "string" ? v : String((v as { id?: unknown } | null)?.id ?? ""));

// A bank payment is only started when they finish on Stripe's page. It clears, or
// doesn't, days later.
function statusOf(type: string, object: any): OnlineStatus | null {
  if (type === "checkout.session.completed") return object.payment_status === "paid" ? "paid" : "pending";
  if (type === "checkout.session.async_payment_succeeded") return "paid";
  if (type === "checkout.session.async_payment_failed") return "failed";
  return type === "charge.dispute.created" ? "returned" : null;
}

export async function POST(req: Request) {
  const body = await req.text();
  if (!isFromStripe(body, req.headers.get("stripe-signature") || "")) return NextResponse.json({ ok: false }, { status: 400 });
  // An error makes Stripe send it again later.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || !canSendPush()) return NextResponse.json({ ok: false }, { status: 503 });
  try {
    const event = JSON.parse(body);
    const object = event.data?.object ?? {};
    const status = statusOf(event.type, object);
    const invoice = String(object.metadata?.invoice ?? "");
    const isReturn = status === "returned";
    // Something else from the same Stripe account.
    if (!status || (!isReturn && !invoice)) return NextResponse.json({ ok: true });
    await recordOnline({
      invoice: isReturn ? null : invoice,
      session: isReturn ? "" : String(object.id),
      intent: idOf(object.payment_intent),
      status,
      amount: Number(object.amount_total ?? object.amount ?? 0) / 100,
      isTest: !event.livemode,
      how: String(object.metadata?.how ?? "")
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("stripe-webhook", e?.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
