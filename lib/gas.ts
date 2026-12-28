import { photoLinks, shrink } from "@/lib/installPhotos";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export type Gas = { id: string; amount: number; bought_on: string; job_id: string | null; added_by_name: string; path: string | null; for_estimates: boolean };
// What it was for, when it wasn't a job.
export const gasPlace = (g: Gas) => (g.for_estimates ? "Estimates" : "Company");
const PAGE = 1000;
const BUCKET = "job-files";

// Newest first. Null when it couldn't be read.
export async function fetchGas(): Promise<Gas[] | "off" | null> {
  const all: Gas[] = [];
  for (;;) {
    const { data, error } = await supabase.from("vf_gas").select("id,amount,bought_on,job_id,added_by_name,path,for_estimates").order("bought_on", { ascending: false }).order("id").range(all.length, all.length + PAGE - 1);
    if (error) return isNotSetUp(error) ? "off" : null;
    all.push(...data.map((g: any) => ({ ...g, amount: Number(g.amount), bought_on: String(g.bought_on).slice(0, 10) })));
    if (data.length < PAGE) return all;
  }
}
export async function addGas(g: { amount: number; boughtOn: string; jobId: string | null; forEstimates: boolean; photo: File | null }) {
  const bucket = supabase.storage.from(BUCKET);
  let path: string | null = null;
  if (g.photo) {
    const body = await shrink(g.photo);
    path = `gas/${crypto.randomUUID()}.jpg`;
    const { error } = await bucket.upload(path, body, { contentType: "image/jpeg" });
    if (error) throw error;
  }
  const { error } = await supabase.from("vf_gas").insert({ amount: g.amount, bought_on: g.boughtOn, job_id: g.jobId, for_estimates: g.forEstimates, ...(path ? { path } : {}) });
  if (!error) return;
  if (path) await bucket.remove([path]).catch(() => null);
  throw error;
}
export async function removeGas(g: Gas) {
  const { error } = await supabase.from("vf_gas").delete().eq("id", g.id);
  if (error) throw error;
  if (g.path) await supabase.storage.from(BUCKET).remove([g.path]).catch(() => null);
}
export const gasPhoto = async (path: string) => (await photoLinks(BUCKET, [path]))[0] ?? "";
export const gasTotal = (list: Gas[]) => Math.round(list.reduce((n, g) => n + g.amount, 0) * 100) / 100;
export const gasError = (e: unknown) => (isNotSetUp(e) || (e as any)?.code === "PGRST204" ? "Gas isn't set up in Supabase yet." : /decod|photo_unreadable/i.test(`${(e as any)?.name} ${(e as any)?.message}`) ? "That photo couldn't be opened. Try taking it again." : "That didn't save. Check your signal and try again.");
