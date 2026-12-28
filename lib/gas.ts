import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export type Gas = { id: string; amount: number; bought_on: string; job_id: string | null; added_by_name: string };
const PAGE = 1000;

// Newest first. Null when it couldn't be read.
export async function fetchGas(): Promise<Gas[] | "off" | null> {
  const all: Gas[] = [];
  for (;;) {
    const { data, error } = await supabase.from("vf_gas").select("id,amount,bought_on,job_id,added_by_name").order("bought_on", { ascending: false }).order("id").range(all.length, all.length + PAGE - 1);
    if (error) return isNotSetUp(error) ? "off" : null;
    all.push(...data.map((g: any) => ({ ...g, amount: Number(g.amount), bought_on: String(g.bought_on).slice(0, 10) })));
    if (data.length < PAGE) return all;
  }
}
export async function addGas(g: { amount: number; boughtOn: string; jobId: string | null }) {
  const { error } = await supabase.from("vf_gas").insert({ amount: g.amount, bought_on: g.boughtOn, job_id: g.jobId });
  if (error) throw error;
}
export async function removeGas(id: string) {
  const { error } = await supabase.from("vf_gas").delete().eq("id", id);
  if (error) throw error;
}
export const gasTotal = (list: Gas[]) => Math.round(list.reduce((n, g) => n + g.amount, 0) * 100) / 100;
export const gasError = (e: unknown) => (isNotSetUp(e) ? "Gas isn't set up in Supabase yet." : "That didn't save. Check your signal and try again.");
