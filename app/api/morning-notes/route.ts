import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canSendPush, MORNING_TTL_SECONDS, morningToken, pushNote, sendToPhones, todayInOhio, type Phone } from "@/lib/sendPush";
import { dueTasks, taskMessage, type AlertInputs } from "@/lib/taskAlerts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Due = Phone & { is_task?: boolean; high: boolean; note_id: string; body: string; posted_by_name: string; job_name: string | null };

async function sendTaskAlerts(db: SupabaseClient) {
  try {
    const { data, error } = await db.rpc("vf_take_task_alerts", { p_token: morningToken() });
    if (error) throw error;
    const today = todayInOhio();
    const sent = await Promise.all(
      ((data ?? []) as Array<AlertInputs & { phones: Phone[] }>).map(async (office) => {
        const due = dueTasks(office, today);
        return due.length ? (await sendToPhones(office.phones, () => taskMessage(due, today), undefined, MORNING_TTL_SECONDS)).size : 0;
      })
    );
    return sent.reduce((n, x) => n + x, 0);
  } catch (e: any) {
    // Never in the way of the notes.
    console.error("task-alerts", e?.code, e?.message);
    return null;
  }
}

// Finished a week ago: time to thank them and ask for a review.
async function sendReviewReminders(db: SupabaseClient) {
  try {
    const { data, error } = await db.rpc("vf_take_review_reminders", { p_token: morningToken() });
    if (error) throw error;
    const sent = await Promise.all(
      ((data ?? []) as Array<{ names: string[]; phones: Phone[] }>).map(async ({ names, phones }) =>
        (
          await sendToPhones(phones, () => ({
            id: `reviews-${todayInOhio()}`,
            title: names.length === 1 ? `Ask ${names[0]} for a review` : `${names.length} customers to ask for a review`,
            body: names.length === 1 ? "Their fence was finished a week ago. Tap to send a thank-you." : names.join(", ").slice(0, 600),
            url: "/quotes?followup=1"
          }), undefined, MORNING_TTL_SECONDS)
        ).size
      )
    );
    return sent.reduce((n, x) => n + x, 0);
  } catch (e: any) {
    console.error("review-reminders", e?.code, e?.message);
    return null;
  }
}

// Every 7 days, for customers whose quotes are all still pending.
async function sendPendingReminders(db: SupabaseClient) {
  try {
    const { data, error } = await db.rpc("vf_take_pending_reminders", { p_token: morningToken() });
    if (error) throw error;
    const sent = await Promise.all(
      ((data ?? []) as Array<{ names: string[]; phones: Phone[] }>).map(async ({ names, phones }) =>
        (
          await sendToPhones(phones, () => ({
            id: `pending-${todayInOhio()}`,
            title: names.length === 1 ? `Follow up with ${names[0]}` : `${names.length} customers to follow up with`,
            body: names.length === 1 ? "Their quote is still pending. Tap to call or text them." : `Still pending: ${names.join(", ")}`.slice(0, 600),
            url: "/quotes?followup=1"
          }), undefined, MORNING_TTL_SECONDS)
        ).size
      )
    );
    return sent.reduce((n, x) => n + x, 0);
  } catch (e: any) {
    console.error("pending-reminders", e?.code, e?.message);
    return null;
  }
}

// Run at 7 AM by scripts/supabase_morning_timer.sql, with vercel.json as a backup.
// Both try at 11:00 and 12:00 UTC, since 7 AM here moves with daylight saving. The
// database hands over each note once, and not before 7, so extra visits do nothing.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !canSendPush()) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  try {
    const db = createClient(url, anon, { auth: { persistSession: false } });
    const [{ data, error }, tasks, reviews, pending] = await Promise.all([db.rpc("vf_take_morning_notes", { p_token: morningToken() }), sendTaskAlerts(db), sendReviewReminders(db), sendPendingReminders(db)]);
    if (error) {
      console.error("morning-notes", error.code, error.message);
      return NextResponse.json({ ok: false, reason: "database" }, { status: 502 });
    }
    const byNote = new Map<string, Due[]>();
    for (const row of data as Due[]) byNote.set(row.note_id, [...(byNote.get(row.note_id) ?? []), row]);
    const sent = await Promise.all(
      [...byNote].map(([id, rows]) => pushNote({ id, daily: true, isTask: rows[0].is_task, high: rows[0].high, body: rows[0].body, posted_by_name: rows[0].posted_by_name, job_name: rows[0].job_name }, rows, undefined, MORNING_TTL_SECONDS))
    );
    return NextResponse.json({ ok: true, sent: sent.reduce((n, who) => n + who.size, 0), tasks, reviews, pending });
  } catch (e: any) {
    console.error("morning-notes", e?.message);
    return NextResponse.json({ ok: false, reason: "error" }, { status: 500 });
  }
}
