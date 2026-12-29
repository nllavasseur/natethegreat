import { loadLogo } from "@/lib/billPdf";
import { renderContractPdfFile, type ContractData, type ContractSignature } from "@/lib/contractDoc";
import { customerFirstName } from "@/lib/contractEmail";
import type { Bill } from "@/lib/bill";
import { fetchDraft } from "@/lib/draftsStore";
import { money } from "@/lib/money";
import { dueNow } from "@/lib/payments";
import { setStatusFromQuotes } from "@/lib/queuePipeline";
import { isNotSetUp, readSavedMe } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";
import { warrantyFor } from "@/lib/warranty";

export type SavedSignature = { name: string; strokes: ContractSignature["strokes"] } | null;
export type SentContract = {
  token: string; job: string; total: number; was: number | null; created_at: string; created_by_name: string; opened_at: string | null; signed_at: string | null; signed_here: boolean; signed_by: string | null;
  name: string; phone: string; email: string; status: string;
  // What the job costs now, and what it cost when this was made.
  price: number; quote_total: number;
};
export type SignedContract = { data: ContractData; title: string; was: number | null; signatures: SavedSignature[]; signed_at: string; invoice?: string | null };

export const CONTRACTS_CHANGED = "vf-contracts-changed";
const changed = () => window.dispatchEvent(new Event(CONTRACTS_CHANGED));
const isMissing = (e: any) => isNotSetUp(e) || e?.code === "PGRST202";
async function call(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export function contractError(e: any) {
  if (isMissing(e)) return "This isn't set up in Supabase yet.";
  const why = String(e?.message);
  return /job_gone/.test(why) ? "Save the estimate first." : /contract_old/.test(why) ? "The price changed since this was opened. Close it and open it again." : "That didn't save. Check your signal and try again.";
}

// What they sign: the warranty with it, and no neighbor's phone or email.
export const toSign = (data: ContractData): ContractData => ({ ...data, warranty: warrantyFor(data.company.email), estimate: { ...data.estimate, parties: data.estimate.parties?.map((p) => ({ id: p.id, name: p.name })) } });
export const makeContract = async (jobId: string, data: ContractData, title: string, was: number | null) => {
  const token = String(await call("vf_make_contract", { p_job: jobId, p_data: data, p_title: title, p_total: Number(data.totals.total) || 0, p_was: was }));
  changed();
  return token;
};
export const cancelContract = async (token: string) => {
  await call("vf_cancel_contract", { p_token: token });
  changed();
};
export async function listContracts(jobId: string | null): Promise<SentContract[] | "off" | null> {
  try {
    return (await call("vf_list_contracts", { p_job: jobId })) as SentContract[];
  } catch (e) {
    return isMissing(e) ? "off" : null;
  }
}
export async function signHere(token: string, signatures: SavedSignature[]) {
  await call("vf_sign_contract", { p_proof: null, p_token: token, p_signatures: signatures });
  void fileSigned();
}
export type OpenedContract = { state: "old" } | { state: "open"; data: ContractData; title: string; was: number | null } | ({ state: "signed" } & SignedContract);
export const openContract = async (token: string) => (await call("vf_open_contract", { p_token: token })) as OpenedContract | null;

export async function signedPdf(c: SignedContract) {
  const at = new Date(c.signed_at);
  const res = renderContractPdfFile(c.data, `${c.title} signed`, "auto", { signatures: c.signatures.map((s) => s && { ...s, at }), was: c.was, logo: await loadLogo().catch(() => null) });
  if (!res) throw new Error("not_made");
  return res;
}

// What's due now that it's signed, and where they can pay it. Null when nothing is.
export async function dueAfterSigning(c: SignedContract): Promise<{ due: number; link: string } | null> {
  if (!c.invoice) return null;
  const bill = (await call("vf_open_invoice", { p_token: c.invoice })) as Bill | null;
  const due = bill ? dueNow({ ...bill, paid: bill.payments.reduce((n, p) => n + Number(p.amount), 0) + (Number(bill.coming) || 0) }) : 0;
  return due > 0.004 ? { due, link: `${window.location.origin}/invoice/${c.invoice}` } : null;
}

let filing: Promise<void> | null = null;
// Makes the PDF of each newly signed contract and files it with the job. The customer's
// phone can't: only the office can add to a job's files.
export function fileSigned(): Promise<void> {
  filing ??= (async () => {
    const list = (await call("vf_take_signed_contracts")) as Array<SignedContract & { token: string; job: string; total: number; status: string | null }>;
    for (const c of list) {
      // They signed, so it's sold. It goes at the end of the line.
      if (c.status === "estimate" || c.status === "pending") {
        const d = await fetchDraft({ id: c.job });
        if (!d.ok || !d.draft) throw new Error("job_unread");
        const sold = await setStatusFromQuotes({ id: c.job, status: "sold", draftSnapshot: d.draft, isNewest: true });
        if (!sold.remoteOk) throw new Error("not_sold");
      }
      const { file } = await signedPdf(c);
      const path = `${c.job}/${crypto.randomUUID()}.pdf`;
      const bucket = supabase.storage.from("job-files");
      const { error } = await bucket.upload(path, file, { contentType: "application/pdf" });
      if (error) throw error;
      const who = c.signatures.filter((s) => s !== null).map((s) => s.name.trim()).join(" and ");
      const label = `${c.was == null ? "E-signed" : `Added work, ${money(Number(c.was))} to ${money(Number(c.total))}, e-signed`} by ${who}`;
      const isMine = await call("vf_file_contract", { p_token: c.token, p_path: path, p_file_name: file.name, p_label: label }).catch(async (e) => {
        await bucket.remove([path]).catch(() => null);
        throw e;
      });
      if (!isMine) await bucket.remove([path]).catch(() => null);
    }
    if (!list.length) return;
    changed();
    // The contract page and the calendar look again on this.
    window.dispatchEvent(new Event("vf-drafts-changed"));
  })()
    // Tried again in a couple of minutes, by whichever phone is open.
    .catch(() => undefined)
    .finally(() => {
      filing = null;
    });
  return filing;
}

// isCopy: only their signed copy, with no invoice or pay button.
export const contractLink = (token: string, isCopy = false) => `${window.location.origin}/sign/${token}${isCopy ? "?copy=1" : ""}`;
export type Reach = { name: string; phone: string; email: string; total: number; was: number | null; owes?: { due: number; link: string } | null };
// Theirs is on paper, so there's no link: just that we have it.
export const PAPER = "";
function words(c: Reach, token: string, isSigned: boolean) {
  const sender = readSavedMe()?.name ?? "";
  const first = customerFirstName(c.name);
  const hello = `Hi${first ? ` ${first}` : ""}, this is ${sender ? `${sender} with ` : ""}Vasseur Fencing.`;
  if (isSigned && token === PAPER) return [hello, `Thank you for signing! This confirms we have your signed contract for ${money(c.total)}.`, "Any questions, just let me know."];
  return isSigned
    ? [hello, `Thank you for signing! This confirms your ${c.was == null ? "" : "updated "}contract for ${money(c.total)}.`, `Here's your signed copy to keep, with your one year workmanship warranty:\n${contractLink(token, !c.owes)}`, ...(c.owes ? [`${c.was == null ? "The deposit to order your materials" : "With the added work, the deposit due now"} is ${money(c.owes.due)}. Here's your invoice, and you can pay right from it:\n${c.owes.link}`] : []), "Any questions, just let me know."]
    : [hello, c.was == null ? `Your fence contract for ${money(c.total)} is ready.` : `Here's your updated contract with the added work. The new total is ${money(c.total)}.`, `You can read it, along with your one year workmanship warranty, and sign right from your phone:\n${contractLink(token)}`, "Any questions, just let me know."];
}
export const contractTextUrl = (c: Reach, token: string, isSigned: boolean) => `sms:${c.phone.replace(/[^0-9+]/g, "")}?&body=${encodeURIComponent(words(c, token, isSigned).join("\n\n"))}`;
export const contractMailUrl = (c: Reach, token: string, isSigned: boolean) =>
  `mailto:${encodeURIComponent(c.email.trim())}?subject=${encodeURIComponent(isSigned ? "Your signed contract with Vasseur Fencing" : "Your fence contract from Vasseur Fencing")}&body=${encodeURIComponent([...words(c, token, isSigned), `Thank you,\n${readSavedMe()?.name ? `${readSavedMe()!.name}\n` : ""}Vasseur Fencing`].join("\n\n").replace(/\n/g, "\r\n"))}`;

// What a sold job cost before work was added, kept while it's being changed and signed.
const ADDON = "vf_addon_v1";
export function readAddon(jobId: string): number | null {
  try {
    const a = JSON.parse(window.sessionStorage.getItem(ADDON) || "null") as { id: string; was: number } | null;
    return a?.id === jobId ? a.was : null;
  } catch {
    return null;
  }
}
export function saveAddon(jobId: string, was: number) {
  try {
    window.sessionStorage.setItem(ADDON, JSON.stringify({ id: jobId, was }));
  } catch {
    // storage is off
  }
}
export function clearAddon() {
  try {
    window.sessionStorage.removeItem(ADDON);
  } catch {
    // storage is off
  }
}
export async function priceOf(jobId: string): Promise<number | null> {
  const { data, error } = await supabase.from("vf_quotes").select("totals").eq("id", jobId).limit(1);
  const total = Number((data?.[0]?.totals as { total?: unknown } | undefined)?.total);
  return error || !data?.length || !Number.isFinite(total) ? null : total;
}
