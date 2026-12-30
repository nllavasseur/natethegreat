import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, sendToPhones, type Phone } from "@/lib/sendPush";
import { dayName } from "@/lib/timeMath";

export const maxDuration = 30;

const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });
type Row = Phone & { name: string; start_date: string; end_date: string; reason: string };

// Asked as the person who made the request, so the database decides if it's theirs.
export async function POST(req: Request) {
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!token || !url || !anon) return fail("not_signed_in", 401);
    if (!canSendPush()) return fail("not_configured", 503);
    const { id } = (await req.json()) as { id?: unknown };
    if (typeof id !== "string") return fail("bad_request", 400);
    const db = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await db.rpc("vf_take_time_off_notice", { p_id: id });
    if (error) return fail("not_allowed", 403);
    const rows = (data ?? []) as Row[];
    if (!rows.length) return NextResponse.json({ ok: true, phones: 0 });
    const { name, start_date: from, end_date: to, reason } = rows[0];
    const reached = await sendToPhones(rows, () => ({
      id: `off-${id}`,
      title: `${name} asked for time off`,
      body: `${from === to ? dayName(from) : `${dayName(from)} – ${dayName(to)}`}${reason ? `: ${reason}` : ""}`.slice(0, 300),
      url: "/team?show=off"
    }));
    return NextResponse.json({ ok: true, phones: reached.size });
  } catch (e: any) {
    console.error("time-off-notify", e?.message);
    return fail("error", 500);
  }
}
