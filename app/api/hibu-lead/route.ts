import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { parseHibuLead } from "@/lib/hibuLead";
import { canSendPush, sendToPhones, type Phone } from "@/lib/sendPush";

export const maxDuration = 30;

const MAX_BODY = 600_000;
// An older email being caught up on isn't news.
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
    const sentAt = new Date(text(mail.date)).getTime();
    const received = Number.isFinite(sentAt) ? Math.min(sentAt, Date.now()) : Date.now();
    // No id: the script is only saying that it's still running.
    const lead = id ? { ...parseHibuLead({ html: text(mail.html), plain: text(mail.plain) }), received_at: new Date(received).toISOString() } : null;
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_add_lead", { p_key: text(mail.key), p_message_id: id, p_lead: lead ?? {} });
    if (error) {
      console.error("hibu-lead", error.code, error.message);
      return error.code === "42501" ? fail("bad_key", 403) : fail("database", 502);
    }
    const res = data as { added: boolean; id?: string; repeat_of?: string | null; phones?: Phone[] };
    if (res.added && lead && canSendPush() && Date.now() - received < NOTIFY_WITHIN_MS) {
      const about = [res.repeat_of ? "Repeat customer" : "", lead.services, lead.contact_by && `Prefers ${lead.contact_by.toLowerCase()}`].filter(Boolean).join(" · ");
      // The lead is already saved, so a failed notification mustn't look like a failed lead.
      await sendToPhones(res.phones ?? [], () => ({ id: `lead-${res.id}`, title: `New lead: ${lead.name || lead.phone || "website form"}`, body: [about, lead.message].filter(Boolean).join("\n").slice(0, 300), url: `/quotes?lead=${res.id}` })).catch((e) =>
        console.error("hibu-lead push", e?.message)
      );
    }
    return NextResponse.json({ ok: true, added: res.added });
  } catch (e: any) {
    console.error("hibu-lead", e?.message);
    return fail("error", 400);
  }
}
