import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { recordOnline } from "@/lib/onlinePayments";
import { canSendPush } from "@/lib/sendPush";
import { canPayOnline, finishedLately } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Catches up on anything Stripe's messages missed. Office only.
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canPayOnline() || !canSendPush()) return NextResponse.json({ ok: false }, { status: 503 });
  try {
    const me = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get("authorization") || "" } } });
    const { data } = await me.rpc("vf_is_office");
    if (data !== true) return NextResponse.json({ ok: false }, { status: 403 });
    let news = 0;
    // Oldest first, and one that can't be saved doesn't hold up the rest.
    for (const s of (await finishedLately()).reverse())
      if (await recordOnline({ invoice: s.invoice, session: s.id, intent: s.intent, status: s.status, amount: s.amount, isTest: s.isTest, how: s.how }).catch((e) => (console.error("pay check", e?.message), false))) news++;
    return NextResponse.json({ ok: true, news });
  } catch (e: any) {
    console.error("pay check", e?.message);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
