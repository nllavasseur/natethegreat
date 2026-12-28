import { photoLinks, shrink } from "@/lib/installPhotos";
import type { CostKind, JobNumbers } from "@/lib/jobReport";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

const BUCKET = "job-files";
const MAX_BYTES = 25 * 1024 * 1024;
export type FileKind = "receipt" | "dig" | "contract" | "other";
export type JobFile = { id: string; kind: FileKind; path: string | null; file_name: string; label: string; amount: number | null; cost_kind: CostKind | null; added_by_name: string; created_at: string; src: string };
export type JobCosts = { paid: Partial<Record<CostKind, number>>; left_out: boolean; typed_at: Partial<Record<CostKind, string>> };

export async function fetchJobFiles(jobId: string): Promise<JobFile[] | "off" | null> {
  const { data, error } = await supabase.from("vf_job_files").select("id,kind,path,file_name,label,amount,cost_kind,added_by_name,created_at").eq("quote_id", jobId).order("created_at");
  if (error) return isNotSetUp(error) ? "off" : null;
  return Promise.all(data.map(async (f: any) => ({ ...f, amount: f.amount == null ? null : Number(f.amount), src: f.path ? (await photoLinks(BUCKET, [f.path]))[0] ?? "" : "" })));
}

export async function addJobFile(jobId: string, f: { kind: FileKind; file: File | null; label: string; amount: number | null; costKind: CostKind | null }) {
  let path: string | null = null;
  const bucket = supabase.storage.from(BUCKET);
  if (f.file) {
    const isPdf = f.file.type === "application/pdf" || /\.pdf$/i.test(f.file.name);
    if (!isPdf && f.file.type && !f.file.type.startsWith("image/")) throw new Error("bad_file");
    const body = isPdf ? f.file : await shrink(f.file);
    if (body.size > MAX_BYTES) throw new Error("too_big");
    path = `${jobId}/${crypto.randomUUID()}.${isPdf ? "pdf" : "jpg"}`;
    const { error } = await bucket.upload(path, body, { contentType: isPdf ? "application/pdf" : "image/jpeg" });
    if (error) throw error;
  }
  const { error } = await supabase.from("vf_job_files").insert({ quote_id: jobId, kind: f.kind, path, file_name: (f.file?.name ?? "").slice(0, 200), label: f.label.trim().slice(0, 200), amount: f.amount, cost_kind: f.costKind });
  if (!error) return;
  if (path) await bucket.remove([path]).catch(() => null);
  throw error;
}

export async function removeJobFile(f: JobFile) {
  const { error } = await supabase.from("vf_job_files").delete().eq("id", f.id);
  if (error) throw error;
  if (f.path) await supabase.storage.from(BUCKET).remove([f.path]).catch(() => null);
}

export async function fetchJobCosts(jobId: string): Promise<JobCosts | null> {
  const { data, error } = await supabase.from("vf_job_costs").select("paid,left_out,typed_at").eq("quote_id", jobId).limit(1);
  if (error) return null;
  return { paid: (data[0]?.paid ?? {}) as JobCosts["paid"], left_out: Boolean(data[0]?.left_out), typed_at: (data[0]?.typed_at ?? {}) as JobCosts["typed_at"] };
}

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}
export const saveJobCost = (jobId: string, kind: CostKind, amount: number | null) => call("vf_set_job_cost", { p_job: jobId, p_kind: kind, p_amount: amount });
export const leaveOutJob = (jobId: string, isOut: boolean) => call("vf_leave_out_job", { p_job: jobId, p_out: isOut });
export const fetchJobNumbers = async () => (await call("vf_job_numbers", {})) as JobNumbers[];

export function fileError(e: any) {
  const raw = `${e?.code ?? ""} ${e?.message ?? ""}`;
  return isNotSetUp(e) || /bucket not found/i.test(raw)
    ? "This isn't set up in Supabase yet."
    : /bad_file/.test(raw)
      ? "Pick a photo or a PDF."
      : /too_big/.test(raw)
        ? "That file is over 25 MB. Try a photo of it instead."
        : /decod|photo_unreadable/i.test(raw)
          ? "That photo couldn't be opened. Try taking it again."
          : "That didn't save. Check your signal and try again.";
}
