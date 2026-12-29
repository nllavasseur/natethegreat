import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, morningTokenHash, pushNote, waitsForMorning, type Phone } from "@/lib/sendPush";

export const maxDuration = 30;

const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// Everything is read as the person who posted, so the database still decides
// what they may see.
export async function POST(req: Request) {
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!token || !url || !anon) return fail("not_signed_in", 401);
    const db = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { noteId } = (await req.json()) as { noteId?: unknown };
    if (typeof noteId !== "string") return fail("bad_request", 400);
    // Empty unless this person wrote the note.
    const [note, phones] = await Promise.all([
      db.from("vf_crew_notes").select("id,day,body,posted_by_name,job_name,created_at,high,is_task").eq("id", noteId).maybeSingle(),
      db.rpc("vf_note_phones", { p_note: noteId })
    ]);
    if (note.error || phones.error) return fail("not_allowed", 403);
    if (!note.data) return fail("no_note", 404);
    if (!canSendPush()) return fail("not_configured", 503);
    // Goes out that morning instead, from /api/morning-notes.
    // By when it was written, the same way the database decides.
    if (note.data.day && waitsForMorning(note.data.day, note.data.created_at)) {
      const { error } = await db.rpc("vf_set_morning_sender", { p_hash: morningTokenHash() });
      return error ? fail("not_configured", 503) : NextResponse.json({ ok: true, phones: 0 });
    }
    const reached = await pushNote({ ...note.data, daily: Boolean(note.data.day), isTask: note.data.is_task }, (phones.data ?? []) as Phone[], (endpoint) =>
      db.rpc("vf_drop_phone", { p_note: noteId, p_endpoint: endpoint })
    );
    return NextResponse.json({ ok: true, phones: reached.size });
  } catch (e: any) {
    console.error("crew-notify", e?.message);
    return fail("error", 500);
  }
}
