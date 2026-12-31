import type { JobPhoto } from "@/lib/jobPhotos";
import { pdfPages } from "@/lib/pdfPages";
import { digAnswers, digDates, digMembers, isInfoOnly, needsLook, notOnList, senderName } from "@/lib/digMail";
import { isNotSetUp } from "@/lib/staff";
import { momentOf } from "@/lib/timeMath";
import { supabase } from "@/lib/supabaseClient";

export type DigReply = { id: string; ticket: string; utility: string; subject: string; body: string; high: boolean; pdf_names: string[]; received_at: string };
export type DigTicket = { ticket: string; address: string; place: string; quote_id: string | null; matched_by: string | null; dismissed: boolean; note: string; created_at: string; replies: DigReply[] };

// What Ohio 811 has said about a ticket. It sends its list again when more answers come
// in, so the newest one counts.
export function readDig(dig: DigTicket) {
  const from811 = dig.replies.filter((r) => senderName(r.utility) === "Ohio 811");
  const summary = from811.map((r) => ({ r, ...digAnswers(r.body) })).filter((x) => x.list.length).at(-1);
  const told = from811.map((r) => digMembers(r.body)).filter((l) => l.length).at(-1) ?? [];
  const missing = notOnList(told, summary?.list ?? []);
  const look = summary?.list.filter((a) => needsLook(a) && !isInfoOnly(a)) ?? [];
  const dates = from811.map((r) => digDates(r.body)).filter((d) => d.from || d.by).at(-1);
  return { summary, missing, look, dates, isClear: Boolean(summary?.isAll) && !missing.length && !look.length };
}

export type DigState = "clear" | "look" | "waiting" | "expired";
export function digState(dig: DigTicket): DigState {
  const { summary, look, dates, isClear } = readDig(dig);
  // Past the day digging had to start by.
  if (dates?.by && new Date(momentOf(dates.by.day, dates.by.time)).getTime() < Date.now()) return "expired";
  return isClear ? "clear" : summary && (look.length || !summary.isAll) ? "look" : "waiting";
}
// The newest one that's cleared goes first, so a ticket called in again takes over once its
// answers are in, not before. Older: expired, with a newer ticket on the same job that isn't.
export function splitDigs(digs: DigTicket[]): { now: DigTicket[]; older: DigTicket[] } {
  const states = new Map(digs.map((d) => [d.ticket, digState(d)]));
  // Their numbers start with the day they were called in.
  const sorted = [...digs].sort((a, b) => b.ticket.localeCompare(a.ticket));
  const newest = sorted.find((d) => states.get(d.ticket) !== "expired")?.ticket ?? "";
  const older = sorted.filter((d) => states.get(d.ticket) === "expired" && d.ticket < newest);
  const now = sorted.filter((d) => !older.includes(d));
  const top = now.find((d) => states.get(d.ticket) === "clear");
  return { now: top ? [top, ...now.filter((d) => d !== top)] : now, older };
}

export const DIG_CHANGED = "vf-dig-changed";
export const DIGS_SEEN = "vf-digs-seen";
const changed = () => window.dispatchEvent(new Event(DIG_CHANGED));

async function withReplies(tickets: any[]): Promise<DigTicket[] | null> {
  if (!tickets.length) return [];
  const { data, error } = await supabase.from("vf_dig_mails").select("id,ticket,utility,subject,body,high,pdf_names,received_at").in("ticket", tickets.map((t) => t.ticket)).order("received_at");
  if (error) return null;
  return tickets.map((t) => ({ ...t, replies: (data as DigReply[]).filter((m) => m.ticket === t.ticket) }));
}

const COLUMNS = "ticket,address,place,quote_id,matched_by,dismissed,note,created_at";
// Null when it couldn't be read. "off" before scripts/supabase_dig.sql.
export async function fetchDigs(jobId: string): Promise<DigTicket[] | "off" | null> {
  const { data, error } = await supabase.from("vf_dig_tickets").select(COLUMNS).eq("quote_id", jobId).order("created_at");
  if (error) return isNotSetUp(error) ? "off" : null;
  return withReplies(data);
}

// The job a ticket is on. job: null while it needs one picked. Null when it couldn't be read.
export async function fetchDigJob(ticket: string): Promise<{ job: { id: string; name: string } | null } | null> {
  const { data, error } = await supabase.from("vf_dig_tickets").select("quote_id").eq("ticket", ticket).maybeSingle();
  if (error) return null;
  const id = data?.quote_id as string | null | undefined;
  if (!id) return { job: null };
  const quote = await supabase.from("vf_quotes").select("customer_name,title").eq("id", id).maybeSingle();
  return { job: { id, name: String(quote.data?.customer_name || quote.data?.title || "").trim() } };
}

// For the calendar: tickets that need a job, and the jobs with a warning.
export async function fetchDigAlerts(): Promise<{ waiting: DigTicket[]; warned: Set<string> } | null> {
  const [open, high] = await Promise.all([
    supabase.from("vf_dig_tickets").select(COLUMNS).is("quote_id", null).eq("dismissed", false).order("created_at"),
    supabase.from("vf_dig_mails").select("ticket").eq("high", true)
  ]);
  if (open.error || high.error) return null;
  const waiting = await withReplies(open.data);
  const names = [...new Set((high.data as Array<{ ticket: string }>).map((m) => m.ticket))];
  const jobs = names.length ? await supabase.from("vf_dig_tickets").select("quote_id").in("ticket", names) : { data: [], error: null };
  if (!waiting || jobs.error) return null;
  return { waiting, warned: new Set((jobs.data as Array<{ quote_id: string | null }>).map((t) => t.quote_id ?? "").filter(Boolean)) };
}

// Which emails this phone has opened. The other phones keep their own.
const SEEN = "vf_digs_seen_v1";
const RECENT = 500;
function readSeen(): Set<string> | null {
  try {
    const list = JSON.parse(window.localStorage.getItem(SEEN) || "null");
    return Array.isArray(list) ? new Set(list) : null;
  } catch {
    return null;
  }
}
function saveSeen(ids: string[]) {
  try {
    window.localStorage.setItem(SEEN, JSON.stringify(ids));
  } catch {
    // storage is full or off
  }
}
// Jobs with a ticket email this phone hasn't opened. Null when it couldn't be read.
export async function fetchNewDigJobs(): Promise<Set<string> | null> {
  const { data, error } = await supabase.from("vf_dig_mails").select("id,ticket").order("received_at", { ascending: false }).limit(RECENT);
  if (error) return null;
  const mails = data as Array<{ id: string; ticket: string }>;
  const seen = readSeen();
  // The first time, only what comes after this is new.
  if (!seen) {
    saveSeen(mails.map((m) => m.id));
    return new Set();
  }
  const tickets = [...new Set(mails.filter((m) => !seen.has(m.id)).map((m) => m.ticket))];
  if (!tickets.length) return new Set();
  const jobs = await supabase.from("vf_dig_tickets").select("quote_id").in("ticket", tickets);
  if (jobs.error) return null;
  return new Set((jobs.data as Array<{ quote_id: string | null }>).map((t) => t.quote_id ?? "").filter(Boolean));
}
export function markDigsSeen(digs: DigTicket[]) {
  const seen = readSeen();
  if (!seen) return;
  const fresh = digs.flatMap((d) => d.replies.map((r) => r.id)).filter((id) => !seen.has(id));
  if (!fresh.length) return;
  // Newest last. More than are ever looked at, so none come back as new.
  saveSeen([...seen, ...fresh].slice(-RECENT * 4));
  window.dispatchEvent(new Event(DIGS_SEEN));
}

async function call(name: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(name, args);
  if (error) throw error;
  changed();
}
export const setDigJob = (ticket: string, jobId: string | null) => call("vf_set_dig_job", { p_ticket: ticket, p_job: jobId });
export const setDigNote = (ticket: string, note: string) => call("vf_set_dig_note", { p_ticket: ticket, p_note: note });

const made = new Map<string, Promise<string[]>>();
async function readPages(id: string) {
  const { data, error } = await supabase.from("vf_dig_mails").select("pdfs").eq("id", id).limit(1);
  if (error) throw error;
  const pages: string[] = [];
  for (const p of (data[0]?.pdfs ?? []) as Array<{ data: string }>) pages.push(...(await pdfPages(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)))));
  return pages;
}
// One that failed is tried again.
export function digPages(replyId: string) {
  const pages = made.get(replyId) ?? readPages(replyId);
  made.set(replyId, pages);
  pages.catch(() => made.delete(replyId));
  return pages;
}

// To swipe through after the contract: each ticket, then its PDFs.
export async function digSlides(jobId: string): Promise<JobPhoto[]> {
  const digs = await fetchDigs(jobId).catch(() => null);
  if (!Array.isArray(digs)) return [];
  const all = await Promise.all(
    splitDigs(digs).now.map(async (dig): Promise<JobPhoto[]> => {
      const pages = await Promise.all(
        dig.replies.filter((r) => r.pdf_names.length).map(async (r) => {
          const list = await Promise.race([digPages(r.id), new Promise<string[]>((resolve) => window.setTimeout(() => resolve([]), 15_000))]).catch(() => []);
          return list.map((src) => ({ src, note: `Dig ticket ${dig.ticket}: ${r.utility}`, isFront: true, part: "oups" as const }));
        })
      );
      return [{ src: `dig:${dig.ticket}`, note: "", isFront: true, part: "oups" as const, dig }, ...pages.flat()];
    })
  );
  return all.flat();
}
