import { createHmac, createHash } from "crypto";
import { sendNotification } from "web-push";
import { PUSH_PUBLIC_KEY } from "@/lib/crewNotes";
import { dayOf, timeOf } from "@/lib/timeMath";

// Server only: uses the private notification key.
export type Phone = { endpoint: string; user_id: string; role: string; p256dh: string; auth: string };
type PushMessage = { id: string; title: string; body: string; url: string };
type Note = { id: string; daily: boolean; isTask?: boolean; high?: boolean; body: string; posted_by_name: string; job_name: string | null };

// Only the phone companies' own services, so a made-up address can't be used to
// make this server call somewhere else.
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const privateKey = () => (process.env.VAPID_PRIVATE_KEY || "").trim();
export const canSendPush = () => Boolean(privateKey());

// How the morning job proves itself to the database, which only keeps the hash.
export const morningToken = () => createHmac("sha256", privateKey()).update("vf-morning-notes").digest("hex");
export const morningTokenHash = () => createHash("sha256").update(morningToken()).digest("hex");

export const todayInOhio = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

// A daily note written before 7 that morning goes out at 7, not in the middle of the night.
export function waitsForMorning(day: string, createdAt: string) {
  const at = new Date(createdAt);
  const written = `${dayOf(createdAt)} ${timeOf(createdAt)}`;
  return Number.isFinite(at.getTime()) && written < `${day} 07:00`;
}
// A phone that was off gets it until evening, not that night.
export const MORNING_TTL_SECONDS = 12 * 3600;

// Returns who was reached. onGone: the app was deleted from that phone, or
// notifications were turned off.
export async function sendToPhones(phones: Phone[], messageFor: (role: string) => PushMessage, onGone?: (endpoint: string) => PromiseLike<unknown>, ttlSeconds = 24 * 3600) {
  const vapidDetails = { subject: "mailto:nathan@vasseurfencing.com", publicKey: PUSH_PUBLIC_KEY, privateKey: privateKey() };
  const reached = new Set<string>();
  await Promise.all(
    phones
      .filter((p) => p.endpoint.startsWith("https://") && PUSH_HOSTS.test(new URL(p.endpoint).hostname))
      .map(async (p) => {
        try {
          await sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify(messageFor(p.role)), { vapidDetails, TTL: ttlSeconds, urgency: "high", timeout: 10_000 });
          reached.add(p.user_id);
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) await onGone?.(p.endpoint);
          else console.error("push", e?.statusCode ?? e?.message);
        }
      })
  );
  return reached;
}

export const pushNote = (note: Note, phones: Phone[], onGone?: (endpoint: string) => PromiseLike<unknown>, ttlSeconds?: number) =>
  sendToPhones(
    phones,
    (role) => ({
      id: note.id,
      // Not "from": iPhones put "from" and the app's name right after this.
      title: `${note.high ? "High priority: " : ""}${note.posted_by_name}${note.isTask ? (note.daily ? "'s tasks for today" : " sent you tasks") : note.daily ? "'s note for today" : " sent a note"}`,
      body: `${note.job_name ? `${note.job_name}: ` : ""}${note.body || "Sent a picture"}`.slice(0, 300),
      url: `${role === "crew" ? "/crew" : "/notes"}?note=${encodeURIComponent(note.id)}`
    }),
    onGone,
    ttlSeconds
  );
