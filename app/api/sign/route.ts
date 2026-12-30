import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { money } from "@/lib/money";
import { canSendPush, morningToken, sendToPhones, type Phone } from "@/lib/sendPush";

export const maxDuration = 30;

const MAX_BODY = 1_000_000;
const fail = (reason: string, status: number) => NextResponse.json({ ok: false, reason }, { status });

// A customer signing from their link. The database checks the link and the signature;
// going through here lets the office know without showing anyone their phones.
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canSendPush()) return fail("not_configured", 503);
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail("too_big", 413);
    const { token, signatures } = JSON.parse(raw) as { token?: unknown; signatures?: unknown };
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/i.test(token) || !Array.isArray(signatures)) return fail("bad_request", 400);
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("vf_sign_contract", { p_proof: morningToken(), p_token: token, p_signatures: signatures });
    if (error) {
      console.error("sign", error.code, error.message);
      const reason = /contract_old|contract_gone|bad_signature/.exec(error.message)?.[0];
      return fail(reason ?? "database", reason ? 409 : 502);
    }
    if (data.news) {
      const isAddon = data.was != null;
      await sendToPhones(data.phones as Phone[], () => ({
        id: `signed-${token}`,
        title: `${data.name} signed the ${isAddon ? "added work" : "contract"}`,
        body: `${isAddon ? `${money(Number(data.was))} to ` : ""}${money(Number(data.total))}. Tap to send them a confirmation and invoice.`,
        url: `/jobs/${encodeURIComponent(data.job)}?show=contract`
      })).catch((e) => console.error("sign push", e?.message));
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("sign", e?.message);
    return fail("error", 400);
  }
}
