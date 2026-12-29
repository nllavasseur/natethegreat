import { supabase, supabaseConfigured } from "@/lib/supabaseClient";
import { removeNotePhotos } from "@/lib/notePhotos";
import { fetchStaff } from "@/lib/staff";

// Safe to share: phones use it to check that a notification came from us. The
// matching private key is only in Vercel, as VAPID_PRIVATE_KEY.
export const PUSH_PUBLIC_KEY = "BImSpO416ND6rnst5C8oFKOfpN9wljbxWWPbRgrAAaLHT1osfpAlZEAAVsj9mw1RgR680JY6IAAb8rpSrxlu6LI";

export type Role = "crew" | "office";
// A role, everyone, or the one person in to_user.
export type Audience = Role | "all" | "one";
export type CrewNote = {
  id: string;
  audience: Audience;
  to_user: string | null;
  to_name: string | null;
  // Null for a general note.
  day: string | null;
  body: string;
  // Missing until the database has a place for them.
  photos?: string[];
  high?: boolean;
  edited_at?: string | null;
  edited_by_name?: string | null;
  // Every line is something to check off.
  is_task?: boolean;
  checks?: Record<string, { by: string; at: string }>;
  posted_by: string;
  posted_by_name: string;
  job_id: string | null;
  job_name: string | null;
  // Only notes to the office get finished.
  done_by_name: string | null;
  done_at: string | null;
  created_at: string;
};
export type NoteRead = { note_id: string; user_id: string; name: string; read_at: string };

export const NOTE_MAX = 1000;

// The database returns an employee only what they may see, and only their own
// reads. Null when it couldn't be read.
const NOTE_COLUMNS_BEFORE_PHOTOS = "id,audience,to_user,to_name,day,body,posted_by,posted_by_name,job_id,job_name,done_by_name,done_at,created_at";
const NOTE_COLUMNS = `${NOTE_COLUMNS_BEFORE_PHOTOS},photos,high`;
// Newest first. One the database doesn't have yet falls back to the next.
const COLUMN_SETS = [`${NOTE_COLUMNS},edited_at,edited_by_name,is_task,checks`, `${NOTE_COLUMNS},edited_at,edited_by_name`, NOTE_COLUMNS, NOTE_COLUMNS_BEFORE_PHOTOS];
let columnsAt = 0;

// Notes keep working before the updates in scripts/supabase_crew_notes.sql.
async function selectNotes<T extends { error: { code?: string } | null }>(run: (columns: string) => PromiseLike<T>): Promise<T> {
  const at = columnsAt;
  const res = await run(COLUMN_SETS[at]);
  if (res.error?.code !== "42703" || at === COLUMN_SETS.length - 1) return res;
  columnsAt = Math.max(columnsAt, at + 1);
  return selectNotes(run);
}

export async function fetchCrewNotes(): Promise<{ notes: CrewNote[]; reads: NoteRead[] } | null> {
  if (!supabaseConfigured) return null;
  await sendChecks();
  try {
    const [notes, reads] = await Promise.all([
      selectNotes((columns) => supabase.from("vf_crew_notes").select(columns).order("created_at", { ascending: false }).limit(300)),
      supabase.from("vf_crew_note_reads").select("note_id,user_id,name,read_at").order("read_at", { ascending: false }).limit(1000)
    ]);
    if (notes.error || reads.error) return null;
    return { notes: notes.data as unknown as CrewNote[], reads: reads.data as NoteRead[] };
  } catch {
    return null;
  }
}

// Every note there is, a page at a time: the database hands over 1,000 at most.
const PAGE = 1000;
export async function fetchAllNotes(): Promise<{ notes: CrewNote[]; reads: NoteRead[] } | null> {
  if (!supabaseConfigured) return null;
  const all = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) => {
    const rows: T[] = [];
    for (;;) {
      const { data, error } = await page(rows.length, rows.length + PAGE - 1);
      if (error) throw error;
      rows.push(...(data as T[]));
      if ((data as T[]).length < PAGE) return rows;
    }
  };
  try {
    const [notes, reads] = await Promise.all([
      all<CrewNote>((from, to) => selectNotes((columns) => supabase.from("vf_crew_notes").select(columns).order("created_at", { ascending: false }).order("id").range(from, to))),
      all<NoteRead>((from, to) => supabase.from("vf_crew_note_reads").select("note_id,user_id,name,read_at").order("read_at", { ascending: false }).order("note_id").order("user_id").range(from, to))
    ]);
    return { notes, reads };
  } catch {
    return null;
  }
}

export type Person = { id: string; name: string; role: Role };

export const isFor = (n: CrewNote, p: { id: string; role: Role }) => n.audience === "all" || n.audience === p.role || (n.audience === "one" && n.to_user === p.id);
export const noteTo = (n: CrewNote) => ({ crew: "Crew", office: "Office", all: "Everyone", one: n.to_name || "" })[n.audience];

export async function fetchPeople(): Promise<Person[] | null> {
  try {
    return (await fetchStaff()).filter((s) => s.active).map((s) => ({ id: s.user_id, name: s.name, role: s.role }));
  } catch {
    return null;
  }
}

export type NewNote = { audience: Audience; toUser?: string | null; body: string; day?: string | null; jobId?: string | null; photos?: string[]; high?: boolean; isTask?: boolean };

export async function postCrewNote({ audience, toUser = null, body, day = null, jobId = null, photos = [], high = false, isTask = false }: NewNote) {
  const { data, error } = await supabase.from("vf_crew_notes").insert({ audience, to_user: toUser, body: body.trim(), day, job_id: jobId, ...(photos.length ? { photos } : {}), ...(high ? { high } : {}), ...(isTask ? { is_task: true } : {}) }).select("id").single();
  if (error) throw error;
  return String(data.id);
}

export async function finishNote(id: string, done: boolean) {
  const { error } = await supabase.rpc("vf_finish_note", { p_note: id, p_done: done });
  if (error) throw error;
}

export async function setNoteHigh(id: string, high: boolean) {
  const { error } = await supabase.rpc("vf_set_note_high", { p_note: id, p_high: high });
  if (error) throw error;
}

export async function editNote(id: string, body: string) {
  const { error } = await supabase.rpc("vf_edit_note", { p_note: id, p_body: body });
  if (error) throw error;
}

// Lets the calendar and the pop-up keep each other current.
export const NOTES_CHANGED = "vf-notes-changed";
export const notesChanged = () => window.dispatchEvent(new Event(NOTES_CHANGED));

export async function deleteCrewNote(note: CrewNote) {
  const { error } = await supabase.from("vf_crew_notes").delete().eq("id", note.id);
  if (error) throw error;
  await removeNotePhotos(note.photos ?? []);
}

export type SendResult = { ok: boolean; reason?: string; phones?: number };

// Sends a note to the phones of everyone it's for. The note is already saved either way.
export async function notifyCrew(noteId: string): Promise<SendResult> {
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/crew-notify", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ noteId })
    });
    return (await res.json()) as SendResult;
  } catch {
    return { ok: false, reason: "offline" };
  }
}

// Notes read with no signal wait here, with the time they were read.
const PENDING_KEY = "vf_note_reads_pending_v1";
type Pending = Record<string, string>;

export function pendingReads(): Pending {
  try {
    return JSON.parse(window.localStorage.getItem(PENDING_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function savePending(p: Pending) {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export function markRead(id: string) {
  savePending({ ...pendingReads(), [id]: new Date().toISOString() });
}

export async function sendReads() {
  for (const [id, at] of Object.entries(pendingReads())) {
    try {
      const { error } = await supabase.rpc("vf_read_crew_note", { p_note: id, p_at: at });
      if (error) return;
    } catch {
      return;
    }
    const { [id]: _sent, ...rest } = pendingReads();
    savePending(rest);
  }
}

export const taskLines = (n: CrewNote) => [...new Set(n.body.split("\n").map((l) => l.trim()).filter(Boolean))];

// Tasks checked off with no signal wait here, with the time they were tapped.
const CHECKS_KEY = "vf_task_checks_pending_v1";
type Check = { note: string; line: string; done: boolean; at: string };
function pendingChecks(): Check[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(CHECKS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function saveChecks(list: Check[]) {
  try {
    window.localStorage.setItem(CHECKS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}
export const checkTask = (note: string, line: string, done: boolean) =>
  saveChecks([...pendingChecks().filter((c) => c.note !== note || c.line !== line), { note, line, done, at: new Date().toISOString() }]);
// One at a time, so two taps on the same box can't land out of order. False if any are
// still waiting, or one was refused.
let sending: Promise<boolean> = Promise.resolve(true);
export function sendChecks(): Promise<boolean> {
  sending = sending.then(async () => {
    let isOk = true;
    for (const c of pendingChecks()) {
      try {
        const { error } = await supabase.rpc("vf_check_task", { p_note: c.note, p_line: c.line, p_done: c.done, p_at: c.at });
        // With a code, the database said no, like when it's been deleted. Without one, there's no signal.
        if (error && !error.code) return false;
        if (error) isOk = false;
      } catch {
        return false;
      }
      saveChecks(pendingChecks().filter((x) => x.note !== c.note || x.line !== c.line || x.at !== c.at));
    }
    return isOk;
  });
  return sending;
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// A day's note comes up that morning at 7, with its notification, not at midnight.
const DAY_NOTES_AT = 7;
export const isNoteUp = (day: string | null, now = new Date()) => !day || day < localDay(now) || (day === localDay(now) && now.getHours() >= DAY_NOTES_AT);

// What someone in the office hasn't seen yet. A day's note counts on its day, even
// to whoever wrote it, unless they wrote it that same day.
export function unreadNotes(notes: CrewNote[], reads: NoteRead[], me: { id: string; role: Role }) {
  const read = new Set([...Object.keys(pendingReads()), ...reads.filter((r) => r.user_id === me.id).map((r) => r.note_id)]);
  const today = localDay(new Date());
  return notes.filter(
    (n) =>
      isFor(n, me) && !n.done_at && !read.has(n.id) && (!n.day || n.day === today) && isNoteUp(n.day) &&
      (n.posted_by !== me.id || (Boolean(n.day) && localDay(new Date(n.created_at)) < n.day!))
  );
}

// High priority notes still waiting on something, for someone in the office. One asked of
// the office stays until it's checked off. Any other stays until it's been read: by you if
// it's to you, or by everyone it's for if you sent it.
export function highNotes(notes: CrewNote[], reads: NoteRead[], people: Person[], me: { id: string; role: Role }) {
  const read = new Set(reads.map((r) => `${r.note_id} ${r.user_id}`));
  for (const id of Object.keys(pendingReads())) read.add(`${id} ${me.id}`);
  return notes.filter((n) => {
    if (!n.high || n.done_at || !isNoteUp(n.day)) return false;
    const isMine = n.posted_by === me.id;
    // Tasks stay until they're all checked off.
    if (n.is_task) return true;
    if (n.audience === "office" || people.some((p) => p.id === n.to_user && p.role === "office")) return isMine || isFor(n, me);
    return isMine ? people.some((p) => p.id !== me.id && isFor(n, p) && !read.has(`${n.id} ${p.id}`)) : isFor(n, me) && !read.has(`${n.id} ${me.id}`);
  });
}

export const forgetPendingReads = () => {
  savePending({});
  saveChecks([]);
};

export const noteTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
