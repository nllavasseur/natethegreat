import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, morningToken, pushNote, type Phone } from "@/lib/sendPush";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Due = Phone & { note_id: string; body: string; posted_by_name: string; job_name: string | null };

// Run at 7 AM by scripts/supabase_morning_timer.sql, with vercel.json as a backup.
// Both try at 11:00 and 12:00 UTC, since 7 AM here moves with daylight saving. The
// database hands over each note once, and not before 7, so extra visits do nothing.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canSendPush()) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  try {
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_take_morning_notes", { p_token: morningToken() });
    if (error) {
      console.error("morning-notes", error.code, error.message);
      return NextResponse.json({ ok: false, reason: "database" }, { status: 502 });
    }
    const byNote = new Map<string, Due[]>();
    for (const row of data as Due[]) byNote.set(row.note_id, [...(byNote.get(row.note_id) ?? []), row]);
    const sent = await Promise.all(
      [...byNote].map(([id, rows]) => pushNote({ id, daily: true, body: rows[0].body, posted_by_name: rows[0].posted_by_name, job_name: rows[0].job_name }, rows))
    );
    return NextResponse.json({ ok: true, sent: sent.reduce((n, who) => n + who.size, 0) });
  } catch (e: any) {
    console.error("morning-notes", e?.message);
    return NextResponse.json({ ok: false, reason: "error" }, { status: 500 });
  }
}
