import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, morningToken, sendToPhones, type Phone } from "@/lib/sendPush";
import { clockTime, dayOf } from "@/lib/timeMath";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Due = Phone & { ref: string; kind: "estimate" | "visit"; at: string; name: string | null; address: string | null; phone: string | null; who: string };

// Run every 5 minutes by scripts/supabase_visit_timer.sql. The database hands over
// each appointment once, in the 90 minutes before it, so an extra visit does nothing.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canSendPush()) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  try {
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_take_visit_reminders", { p_token: morningToken() });
    if (error) {
      console.error("visit-reminders", error.code, error.message);
      return NextResponse.json({ ok: false, reason: "database" }, { status: 502 });
    }
    const sent = await Promise.all(
      (data as Due[]).map((d) =>
        sendToPhones(
          [d],
          () => ({
            id: `${d.ref}-${d.at}`,
            title: `${d.kind === "visit" ? "Site revisit" : "Estimate"} at ${clockTime(d.at)}: ${d.name || "Customer"}`,
            body: [d.address, d.phone, d.who === "nate" || d.who === "cam" ? "" : "No one is assigned yet."].filter(Boolean).join("\n") || "Open the calendar for details.",
            // ref is "estimate:" or "visit:", then its id.
            url: `/calendar?day=${dayOf(d.at)}&job=${encodeURIComponent(d.ref.slice(d.ref.indexOf(":") + 1))}`
          }),
          undefined,
          // No use to a phone that was off until after the appointment.
          90 * 60
        )
      )
    );
    return NextResponse.json({ ok: true, sent: sent.reduce((n, who) => n + who.size, 0) });
  } catch (e: any) {
    console.error("visit-reminders", e?.message);
    return NextResponse.json({ ok: false, reason: "error" }, { status: 500 });
  }
}
