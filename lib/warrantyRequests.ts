import { customerFirstName } from "@/lib/contractEmail";
import { shrink } from "@/lib/installPhotos";
import { isNotSetUp, readSavedMe } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export type WarrantyStatus = "new" | "scheduled" | "fixed" | "not_covered" | "dismissed";
export type WarrantyMail = { id: string; from_name: string; body: string; left_out: number; received_at: string; coming: number; files: Array<{ name: string; path: string }> };
export type WarrantyRequest = {
  id: string; from_name: string; from_email: string; subject: string; job: string | null; status: WarrantyStatus; visit_at: string | null; note: string; status_by: string; status_at: string | null; created_at: string;
  name: string; title: string; address: string; phone: string;
  // About when the fence was finished. Null if it isn't, or there's no job yet.
  finished: string | null;
  mails: WarrantyMail[];
};
export const BUCKET = "job-files";
export const WARRANTY_CHANGED = "vf-warranty-changed";
const changed = () => window.dispatchEvent(new Event(WARRANTY_CHANGED));
const isMissing = (e: any) => isNotSetUp(e) || e?.code === "PGRST202";
async function call(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

export async function listWarranty(jobId: string | null): Promise<WarrantyRequest[] | "off" | null> {
  try {
    return (await call("vf_list_warranty", { p_job: jobId })) as WarrantyRequest[];
  } catch (e) {
    return isMissing(e) ? "off" : null;
  }
}
export type WarrantySender = { name: string; is_me: boolean; seen_at: string | null };
export const listSenders = async () => (await call("vf_warranty_senders").catch(() => null)) as WarrantySender[] | null;
export async function changeWarranty(id: string, change: { job?: string; status?: WarrantyStatus; visit_at?: string; note?: string }) {
  await call("vf_change_warranty", { p_id: id, p_change: change });
  changed();
}

// They've written since anyone last did something about it.
export const wroteAgain = (r: WarrantyRequest) => r.status !== "new" && r.mails.some((m) => Date.parse(m.received_at) > Date.parse(r.status_at ?? ""));
export const needsYou = (r: WarrantyRequest) => r.status === "new" || wroteAgain(r);

export function yearUp(r: WarrantyRequest) {
  if (!r.finished) return null;
  const end = new Date(r.finished);
  end.setFullYear(end.getFullYear() + 1);
  return { end, isPast: end.getTime() < Date.parse(r.created_at) };
}

export function replyUrl(r: WarrantyRequest) {
  const first = customerFirstName(r.name || r.from_name);
  const me = readSavedMe()?.name;
  const body = [
    `Hi${first ? ` ${first}` : ""}, this is ${me ? `${me} with ` : ""}Vasseur Fencing.`,
    "We got your warranty request, and thank you for letting us know. We'll look it over and get back to you.",
    "If it's a minor gate adjustment, we'll get to it as our schedule allows, so it may not be right away.",
    `Thank you for your patience,\n${me ? `${me}\n` : ""}Vasseur Fencing`
  ];
  return `mailto:${encodeURIComponent(r.from_email)}?subject=${encodeURIComponent(/^\s*re:/i.test(r.subject) ? r.subject : `Re: ${r.subject}`)}&body=${encodeURIComponent(body.join("\n\n").replace(/\n/g, "\r\n"))}`;
}

type Piece = { mail: string; n: number; name: string; type: string; parts: number };
const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
let filing: Promise<void> | null = null;
// Puts together the photos that came in pieces, makes them smaller and files them.
export function fileWarrantyPhotos(): Promise<void> {
  filing ??= (async () => {
    const list = (await call("vf_take_warranty_files")) as Piece[];
    let isNews = false;
    for (const f of list) {
      try {
        let data = "";
        for (let part = 0; part < f.parts; part++) data += String((await call("vf_warranty_part", { p_mail: f.mail, p_n: f.n, p_part: part })) ?? "");
        const isPdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
        const raw = new Blob([bytesOf(data)], { type: isPdf ? "application/pdf" : f.type });
        const file = isPdf ? raw : await shrink(raw);
        const path = `warranty/${f.mail}/${crypto.randomUUID()}.${isPdf ? "pdf" : "jpg"}`;
        const bucket = supabase.storage.from(BUCKET);
        const { error } = await bucket.upload(path, file, { contentType: isPdf ? "application/pdf" : "image/jpeg" });
        if (error) throw error;
        const isMine = await call("vf_file_warranty", { p_mail: f.mail, p_n: f.n, p_path: path }).catch(() => false);
        if (!isMine) await bucket.remove([path]).catch(() => null);
        isNews = true;
      } catch {
        // One this device can't open, another might. It's offered again in a few minutes.
      }
    }
    if (isNews) changed();
  })()
    .catch(() => undefined)
    .finally(() => {
      filing = null;
    });
  return filing;
}
