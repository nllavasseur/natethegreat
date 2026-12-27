import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, morningToken, sendToPhones, type Phone } from "@/lib/sendPush";
import { clockTime } from "@/lib/timeMath";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Due = Phone & { entry_id: string; job_name: string; in_at: string };

// Run at 6 PM by scripts/supabase_clock_timer.sql. The database hands over each open
// shift once, and not before 6, so an extra visit does nothing.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canSendPush()) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  try {
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_take_clock_reminders", { p_token: morningToken() });
    if (error) {
      console.error("clock-reminders", error.code, error.message);
      return NextResponse.json({ ok: false, reason: "database" }, { status: 502 });
    }
    const sent = await Promise.all(
      (data as Due[]).map((d) => sendToPhones([d], (role) => ({ id: `clock-${d.entry_id}`, title: "Still on the clock?", body: `${d.job_name}, since ${clockTime(d.in_at)}. Clock out if you're done.`, url: role === "crew" ? "/crew" : "/team" })))
    );
    return NextResponse.json({ ok: true, sent: sent.reduce((n, who) => n + who.size, 0) });
  } catch (e: any) {
    console.error("clock-reminders", e?.message);
    return NextResponse.json({ ok: false, reason: "error" }, { status: 500 });
  }
}
