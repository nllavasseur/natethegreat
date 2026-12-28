import { customerFirstName } from "@/lib/contractEmail";
import { money } from "@/lib/money";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

export const PAYMENT_KINDS = { deposit: "Deposit", final: "Final payment", other: "Payment" } as const;
export type PaymentKind = keyof typeof PAYMENT_KINDS;
export type Payment = { id: string; quote_id: string; amount: number; paid_on: string; kind: PaymentKind; method: string; added_by_name: string };
// settled: finished before payments were tracked, so it's taken as paid.
export type Balance = { id: string; status: "sold" | "complete"; name: string; address: string; phone: string; email: string; price: number; deposit: number; paid: number; settled: boolean; updated_at: string };
export type Balances = { jobs: Balance[]; payments: Payment[] };

type Owed = { status: string; price: number; deposit: number; paid: number; settled: boolean };
const cents = (n: number) => Math.round(n * 100) / 100;
export const owedOn = (b: Owed) => (b.settled ? 0 : Math.max(0, cents(b.price - b.paid)));
// Before the work is done only the deposit is due, like the contract says.
export const dueNow = (b: Owed) => (b.status === "complete" ? owedOn(b) : b.settled ? 0 : Math.min(owedOn(b), Math.max(0, cents(b.deposit - b.paid))));

export async function fetchBalances(): Promise<Balances | "off" | null> {
  try {
    const { data, error } = await supabase.rpc("vf_balances");
    if (error) return isNotSetUp(error) ? "off" : null;
    return data as Balances;
  } catch {
    return null;
  }
}
export async function addPayment(p: { jobId: string; amount: number; paidOn: string; kind: PaymentKind; method: string }) {
  const { error } = await supabase.from("vf_payments").insert({ quote_id: p.jobId, amount: p.amount, paid_on: p.paidOn, kind: p.kind, method: p.method.trim() });
  if (error) throw error;
}
export async function removePayment(id: string) {
  const { error } = await supabase.from("vf_payments").delete().eq("id", id);
  if (error) throw error;
}
export async function setSettled(jobId: string, isSettled: boolean) {
  const { error } = await supabase.rpc("vf_set_settled", { p_job: jobId, p_settled: isSettled });
  if (error) throw error;
}
export async function invoiceLink(jobId: string) {
  const { data, error } = await supabase.rpc("vf_invoice_link", { p_job: jobId });
  if (error) throw error;
  return `${window.location.origin}/invoice/${data}`;
}
export const paymentError = (e: unknown) => (isNotSetUp(e) ? "Payments aren't set up in Supabase yet." : "That didn't work. Check your signal and try again.");

function invoiceWords(b: Balance, link: string, sender: string) {
  const isDone = b.status === "complete";
  const due = money(dueNow(b));
  return [
    `Hi${customerFirstName(b.name) ? ` ${customerFirstName(b.name)}` : ""}, this is ${sender ? `${sender} with ` : ""}Vasseur Fencing.`,
    isDone ? `Your fence is finished, and we hope you love it! Your remaining balance is ${due}.` : `Thank you for choosing us for your fence! The deposit to order your materials is ${due}.`,
    `Here's your invoice:\n${link}`,
    "If you've already sent it, thank you, and please ignore this. Any questions, just let me know."
  ];
}
export const invoiceTextUrl = (b: Balance, link: string, sender: string) => `sms:${b.phone.replace(/[^0-9+]/g, "")}?&body=${encodeURIComponent(invoiceWords(b, link, sender).join("\n\n"))}`;
export const invoiceEmailUrl = (b: Balance, link: string, sender: string) =>
  `mailto:${encodeURIComponent(b.email.trim())}?subject=${encodeURIComponent("Your invoice from Vasseur Fencing")}&body=${encodeURIComponent([...invoiceWords(b, link, sender), `Thank you,\n${sender ? `${sender}\n` : ""}Vasseur Fencing`].join("\n\n").replace(/\n/g, "\r\n"))}`;
