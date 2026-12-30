import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, sendToPhones, type Phone } from "@/lib/sendPush";
import { newWords } from "@/lib/warranty";

export const maxDuration = 30;

const MAX_BODY = 4_300_000;
const NOTIFY_WITHIN_MS = 24 * 3600_000;
const text = (v: unknown) => (typeof v === "string" ? v : "");
const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// Called by the script in the office's Gmail: first the email, then its photos in pieces.
// The database checks its key.
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return fail("not_configured", 503);
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail("too_big", 413);
    const mail = JSON.parse(raw) as Record<string, unknown>;
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const run = async (name: string, args: Record<string, unknown>) => {
      const { data, error } = await db.rpc(name, { p_key: text(mail.key), ...args });
      if (error) console.error("warranty-mail", name, error.code, error.message);
      return { data, refused: error ? (error.code === "42501" ? fail("bad_key", 403) : fail("database", 502)) : null };
    };
    const id = text(mail.id);
    if (Number.isInteger(mail.part)) {
      const { refused } = await run("vf_add_warranty_part", { p_message_id: id, p_n: mail.file, p_part: mail.part, p_data: text(mail.data) });
      return refused ?? NextResponse.json({ ok: true });
    }
    const [, quoted, email] = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(text(mail.from)) ?? ["", "", text(mail.from).trim()];
    const subject = text(mail.subject);
    // Only a person outside the company, about a warranty. Anything else just says it's running.
    const isRequest = Boolean(id) && /warranty/i.test(subject) && !/@vasseurfencing\.com$/i.test(email);
    const at = Date.parse(text(mail.date));
    const sentAt = Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now();
    const name = quoted.replace(/^"|"$/g, "").trim();
    const body = text(mail.plain).replace(/\r\n/g, "\n").trim();
    const files = (Array.isArray(mail.files) ? mail.files : [])
      .map((f: any) => ({ n: Number(f?.n), name: text(f?.name), type: text(f?.type), parts: Number(f?.parts) }))
      .filter((f) => Number.isInteger(f.n) && Number.isInteger(f.parts) && f.parts >= 1 && f.parts <= 8)
      .slice(0, 10);
    const { data, refused } = await run("vf_add_warranty_mail", {
      p_mail: isRequest ? { message_id: id, thread: text(mail.thread), from_name: name, from_email: email, subject, body, files, left_out: Number(mail.leftOut) || 0, received_at: new Date(sentAt).toISOString() } : {}
    });
    if (refused) return refused;
    const res = data as { added: boolean; request?: string; job?: string | null; name?: string; is_first?: boolean; is_hidden?: boolean; phones?: Phone[] };
    if (res.added && !res.is_hidden && canSendPush() && Date.now() - sentAt < NOTIFY_WITHIN_MS) {
      await sendToPhones(res.phones ?? [], () => ({
        id: `warranty-${id}`.slice(0, 200),
        title: `${res.is_first ? "Warranty request" : "Warranty reply"}: ${res.name}`,
        body: `${res.job ? "" : "It needs a job picked. "}${newWords(body).replace(/\s+/g, " ").slice(0, 160) || "Tap to read it."}`,
        url: res.job ? `/jobs/${encodeURIComponent(res.job)}?show=warranty` : "/calendar?warranty=1"
      })).catch((e) => console.error("warranty-mail push", e?.message));
    }
    return NextResponse.json({ ok: true, added: res.added });
  } catch (e: any) {
    console.error("warranty-mail", e?.message);
    return fail("error", 400);
  }
}
