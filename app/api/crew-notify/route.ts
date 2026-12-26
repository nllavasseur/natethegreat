import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sendNotification } from "web-push";
import { PUSH_PUBLIC_KEY } from "@/lib/crewNotes";

export const maxDuration = 30;

type Phone = { endpoint: string; user_id: string; role: string; p256dh: string; auth: string };

// Only the phone companies' own services, so a made-up address can't be used to
// make this server call somewhere else.
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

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
      db.from("vf_crew_notes").select("id,audience,day,body,posted_by_name,job_name").eq("id", noteId).maybeSingle(),
      db.rpc("vf_note_phones", { p_note: noteId })
    ]);
    if (note.error || phones.error) return fail("not_allowed", 403);
    if (!note.data) return fail("no_note", 404);
    const { id, day, body, posted_by_name, job_name } = note.data;

    const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
    if (!privateKey) return fail("not_configured", 503);
    const vapidDetails = { subject: "mailto:nathan@vasseurfencing.com", publicKey: PUSH_PUBLIC_KEY, privateKey };
    const message = (role: string) => JSON.stringify({
      id,
      title: `${day ? "Today's note" : "New note"} from ${posted_by_name}`,
      body: `${job_name ? `${job_name}: ` : ""}${body}`.slice(0, 300),
      url: role === "crew" ? "/crew" : "/calendar"
    });

    const reached = new Set<string>();
    await Promise.all(
      ((phones.data ?? []) as Phone[])
        .filter((s) => s.endpoint.startsWith("https://") && PUSH_HOSTS.test(new URL(s.endpoint).hostname))
        .map(async (s) => {
          try {
            await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, message(s.role), { vapidDetails, TTL: 24 * 3600, urgency: "high", timeout: 10_000 });
            reached.add(s.user_id);
          } catch (e: any) {
            // The app was deleted from that phone, or notifications were turned off.
            if (e?.statusCode === 404 || e?.statusCode === 410) await db.rpc("vf_drop_phone", { p_note: noteId, p_endpoint: s.endpoint });
            else console.error("crew-notify", e?.statusCode ?? e?.message);
          }
        })
    );
    return NextResponse.json({ ok: true, phones: reached.size });
  } catch (e: any) {
    console.error("crew-notify", e?.message);
    return fail("error", 500);
  }
}
