import { createClient } from "@supabase/supabase-js";
import { money } from "@/lib/money";
import { HOW } from "@/lib/stripe";
import { morningToken, sendToPhones, type Phone } from "@/lib/sendPush";

// Server only.
export type OnlineStatus = "pending" | "paid" | "failed" | "returned";

const WORDS: Record<OnlineStatus, (name: string, amount: string) => { title: string; body: string }> = {
  pending: (name, amount) => ({ title: `${name} sent ${amount}`, body: "It's on its way from their bank. Don't count on it until it clears, in about 4 business days." }),
  paid: (name, amount) => ({ title: `${name}'s ${amount} cleared`, body: "It's marked paid on the job." }),
  failed: (name, amount) => ({ title: `${name}'s ${amount} didn't go through`, body: "Their bank turned it down, so it's still owed." }),
  returned: (name, amount) => ({ title: `${name}'s ${amount} was taken back`, body: "Their bank or card company took it back, so it's owed again. Check Stripe, since you may have only a few days to answer." })
};

// Saves it and tells the office, once, however many times it's heard. Throws if it couldn't be saved.
export async function recordOnline(p: { invoice: string | null; session: string; intent: string; status: OnlineStatus; amount: number; isTest: boolean; how: string }): Promise<boolean> {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("vf_online_event", { p_token: morningToken(), p_invoice: p.invoice, p_session: p.session, p_intent: p.intent, p_status: p.status, p_amount: p.amount, p_test: p.isTest, p_how: HOW[p.how === "card" ? "card" : "bank"] });
  if (error) throw new Error(`${error.code} ${error.message}`);
  if (!data?.news) return false;
  const words = WORDS[p.status](data.name, money(Number(data.amount)));
  // Already saved, so a failed notification isn't a failed payment.
  await sendToPhones(data.phones as Phone[], () => ({ id: `pay-${p.session || p.intent}-${p.status}`, title: `${p.isTest ? "TEST: " : ""}${words.title}`, body: words.body, url: `/jobs/${encodeURIComponent(data.job)}?show=payments` })).catch((e) => console.error("online payment push", e?.message));
  return true;
}
