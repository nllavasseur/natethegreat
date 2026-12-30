import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { clockMessage, type ClockNotice } from "@/lib/clockAlerts";
import { canSendPush, sendToPhones, type Phone } from "@/lib/sendPush";

export const maxDuration = 30;

const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// Asked as the person who tapped, so the database only hands over their own.
export async function POST(req: Request) {
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!token || !url || !anon) return fail("not_signed_in", 401);
    if (!canSendPush()) return fail("not_configured", 503);
    const db = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await db.rpc("vf_take_clock_notices");
    if (error) return fail("not_allowed", 403);
    const byPunch = new Map<string, Array<ClockNotice & Phone>>();
    for (const row of data as Array<ClockNotice & Phone>) byPunch.set(row.punch_id, [...(byPunch.get(row.punch_id) ?? []), row]);
    const sent = await Promise.all([...byPunch.values()].map((rows) => sendToPhones(rows, () => clockMessage(rows[0]))));
    return NextResponse.json({ ok: true, notices: byPunch.size, phones: sent.reduce((n, who) => n + who.size, 0) });
  } catch (e: any) {
    console.error("clock-notify", e?.message);
    return fail("error", 500);
  }
}
