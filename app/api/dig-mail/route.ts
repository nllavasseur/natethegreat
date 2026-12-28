import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { readDigMail } from "@/lib/digMail";
import { pdfText } from "@/lib/pdfText";
import { canSendPush, sendToPhones, type Phone } from "@/lib/sendPush";

export const maxDuration = 30;

const MAX_BODY = 4_300_000;
const NOTIFY_WITHIN_MS = 24 * 3600_000;
const text = (v: unknown) => (typeof v === "string" ? v : "");
const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// Called by the script in the office's Gmail. The database checks its key.
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return fail("not_configured", 503);
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail("too_big", 413);
    const mail = JSON.parse(raw) as Record<string, unknown>;
    const id = text(mail.id);
    const at = Date.parse(text(mail.date));
    const sentAt = Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now();
    const pdfs = (Array.isArray(mail.pdfs) ? mail.pdfs : [])
      .map((p: any) => ({ name: text(p?.name).slice(0, 200) || "ticket.pdf", data: text(p?.data) }))
      .filter((p) => p.data.startsWith("JVBER"))
      .slice(0, 5);
    const db = createClient(url, anon, { auth: { persistSession: false } });
    // Before anything is read, so only the script can make this do any work.
    const first = await db.rpc("vf_add_dig_mail", { p_key: text(mail.key), p_message_id: "", p_mail: {} });
    if (first.error) return first.error.code === "42501" ? fail("bad_key", 403) : fail("database", 502);
    if (!id) return NextResponse.json({ ok: true, added: 0 });

    // The PDF is saved whether or not it could be read.
    const words = await Promise.all(pdfs.map((p) => pdfText(new Uint8Array(Buffer.from(p.data, "base64"))).catch((e) => (console.error("dig-mail pdf", e?.message), ""))));
    const read = readDigMail({ subject: text(mail.subject), plain: text(mail.plain), from: text(mail.from), sentAt, pdfText: words.join("\n") });
    if (!read.tickets.length) return NextResponse.json({ ok: true, added: 0 });
    const { data, error } = await db.rpc("vf_add_dig_mail", {
      p_key: text(mail.key),
      p_message_id: id,
      p_mail: { ...read, subject: text(mail.subject), pdfs, received_at: new Date(sentAt).toISOString() }
    });
    if (error) {
      console.error("dig-mail", error.code, error.message);
      return fail("database", 502);
    }
    const res = data as { added: number; job: string | null; phones: Phone[] };
    if (res.added && read.high && canSendPush() && Date.now() - sentAt < NOTIFY_WITHIN_MS) {
      await sendToPhones(res.phones, () => ({
        id: `dig-${id}`,
        title: `High priority line: ${res.job || read.address || `ticket ${read.tickets[0]}`}`,
        body: `${read.utility} sent a warning about this dig ticket. Read it before anyone digs.`,
        url: "/calendar"
      })).catch((e) => console.error("dig-mail push", e?.message));
    }
    return NextResponse.json({ ok: true, added: res.added });
  } catch (e: any) {
    console.error("dig-mail", e?.message);
    return fail("error", 400);
  }
}
