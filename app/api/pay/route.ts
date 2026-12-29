import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { dueNow } from "@/lib/payments";
import { canPayOnline, isPayOpen, isStripeTest, keyCheck, payPage } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// Whether to show the button: to everyone, only to the office, or not at all.
export async function GET() {
  // While it's being set up. Once it's open, the page only needs to know that.
  const check = canPayOnline() && !isPayOpen() ? await keyCheck() : undefined;
  return NextResponse.json({ on: canPayOnline(), open: isPayOpen(), test: isStripeTest(), check }, { headers: { "cache-control": "no-store" } });
}

// The amount comes from the job, never from the page that asked.
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canPayOnline()) return fail("not_configured", 503);
  try {
    const { token, how } = (await req.json()) as { token?: unknown; how?: unknown };
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/i.test(token)) return fail("bad_request", 400);
    if (!isPayOpen()) {
      const auth = req.headers.get("authorization") || "";
      const me = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
      const { data } = auth ? await me.rpc("vf_is_office") : { data: false };
      if (data !== true) return fail("not_open", 403);
    }
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data: bill, error } = await db.rpc("vf_open_invoice", { p_token: token });
    if (error) return fail("database", 502);
    // Missing before scripts/supabase_online_payments.sql, when nothing could be recorded.
    if (!bill || bill.tries === undefined) return fail("no_invoice", 404);
    if (Number(bill.coming) > 0) return fail("on_its_way", 409);
    const paid = (bill.payments as Array<{ amount: number }>).reduce((n, p) => n + Number(p.amount), 0);
    const due = dueNow({ ...bill, price: Number(bill.price), deposit: Number(bill.deposit), paid });
    if (due < 0.5) return fail("nothing_due", 409);
    const page = await payPage({
      token,
      number: bill.number,
      cents: Math.round(due * 100),
      label: `Vasseur Fencing invoice ${bill.number}: ${bill.status === "complete" ? "balance" : "deposit"}`,
      origin: new URL(req.url).origin,
      tries: Number(bill.tries),
      how: how === "card" ? "card" : "bank"
    });
    return page ? NextResponse.json({ ok: true, url: page }) : fail("on_its_way", 409);
  } catch (e: any) {
    console.error("pay", e?.message);
    // Customers can't get this far until it's open.
    return NextResponse.json({ ok: false, reason: "error", ...(isPayOpen() ? {} : { why: String(e?.message ?? "").slice(0, 400) }) }, { status: 502 });
  }
}
