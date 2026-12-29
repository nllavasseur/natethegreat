import { customerFirstName } from "@/lib/contractEmail";
import { money } from "@/lib/money";
import { isNotSetUp } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";
import { dayOf, shiftDay } from "@/lib/timeMath";

export const PAYMENT_KINDS = { deposit: "Deposit", final: "Final payment", other: "Payment" } as const;
export type PaymentKind = keyof typeof PAYMENT_KINDS;
export type Payment = { id: string; quote_id: string; amount: number; paid_on: string; kind: PaymentKind; method: string; added_by_name: string; name?: string | null };
// Paid from their bank through Stripe, and either not cleared yet or turned down.
export type OnlinePayment = { id: string; quote_id: string; name: string; amount: number; status: "pending" | "failed" | "returned"; is_test: boolean; at: string; changed_at: string };
// coming: paid online from their bank, but not cleared yet.
// settled: finished before payments were tracked, so it's taken as paid.
export type Balance = { id: string; status: "sold" | "complete"; name: string; address: string; phone: string; email: string; price: number; deposit: number; paid: number; settled: boolean; coming?: number; updated_at: string };
export type Balances = { jobs: Balance[]; payments: Payment[]; online?: OnlinePayment[] };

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
export const PAYMENTS_CHANGED = "vf-payments-changed";
const changed = () => window.dispatchEvent(new Event(PAYMENTS_CHANGED));
export async function addPayment(p: { jobId: string; amount: number; paidOn: string; kind: PaymentKind; method: string }) {
  const { error } = await supabase.from("vf_payments").insert({ quote_id: p.jobId, amount: p.amount, paid_on: p.paidOn, kind: p.kind, method: p.method.trim() });
  if (error) throw error;
  changed();
}
export async function removePayment(id: string) {
  const { error } = await supabase.from("vf_payments").delete().eq("id", id);
  if (error) throw error;
  changed();
}
export async function setSettled(jobId: string, isSettled: boolean) {
  const { error } = await supabase.rpc("vf_set_settled", { p_job: jobId, p_settled: isSettled });
  if (error) throw error;
  changed();
}
export async function handleOnline(id: string) {
  const { error } = await supabase.rpc("vf_handle_online", { p_session: id });
  if (error) throw error;
  changed();
}
// Asks Stripe itself, in case its message never got here. True if something changed.
export async function checkStripe(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/pay/check", { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` } });
    const news = Number(((await res.json()) as { news?: number }).news) || 0;
    if (news) changed();
    return news > 0;
  } catch {
    return false;
  }
}
// About when a bank payment clears: four days the banks are open.
export function clearsOn(at: string) {
  let day = dayOf(at);
  for (let left = 4; left; ) {
    day = shiftDay(day, 1);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (weekday && weekday !== 6 && !/-(01-01|07-04|12-25)$/.test(day)) left--;
  }
  return day;
}
export async function invoiceLink(jobId: string) {
  const { data, error } = await supabase.rpc("vf_invoice_link", { p_job: jobId });
  if (error) throw error;
  return `${window.location.origin}/invoice/${data}`;
}
export const paymentError = (e: unknown) => (isNotSetUp(e) ? "Payments aren't set up in Supabase yet." : "That didn't work. Check your signal and try again.");

export type BillKind = "invoice" | "receipt";
// The same job and the same key, shown as what's been paid.
export const receiptLink = (link: string) => link.replace("/invoice/", "/receipt/");

function billWords(kind: BillKind, b: Balance, link: string, sender: string) {
  const isDone = b.status === "complete";
  const owed = owedOn(b);
  const due = dueNow(b);
  const hello = `Hi${customerFirstName(b.name) ? ` ${customerFirstName(b.name)}` : ""}, this is ${sender ? `${sender} with ` : ""}Vasseur Fencing.`;
  if (kind === "receipt")
    return [
      hello,
      `Thank you for your payment! You've paid ${money(Number(b.paid))}${owed ? `, and ${money(owed)} is left${isDone ? "" : " on the job"}.` : ". You're paid in full."}`,
      `Here's your receipt:\n${link}`,
      "Any questions, just let me know."
    ];
  return [
    hello,
    !owed
      ? "You're paid in full. Thank you!"
      : isDone
        ? `Your fence is finished, and we hope you love it! Your remaining balance is ${money(due)}.`
        : due
          ? `Thank you for choosing us for your fence! The deposit to order your materials is ${money(due)}.`
          : `Thank you for choosing us for your fence! Nothing is due right now. The remaining ${money(owed)} is due when it's finished.`,
    `Here's your invoice:\n${link}`,
    due ? "If you've already sent it, thank you, and please ignore this. Any questions, just let me know." : "Any questions, just let me know."
  ];
}
export const billTextUrl = (kind: BillKind, b: Balance, link: string, sender: string) => `sms:${b.phone.replace(/[^0-9+]/g, "")}?&body=${encodeURIComponent(billWords(kind, b, link, sender).join("\n\n"))}`;
export const billEmailUrl = (kind: BillKind, b: Balance, link: string, sender: string) =>
  `mailto:${encodeURIComponent(b.email.trim())}?subject=${encodeURIComponent(`Your ${kind} from Vasseur Fencing`)}&body=${encodeURIComponent([...billWords(kind, b, link, sender), `Thank you,\n${sender ? `${sender}\n` : ""}Vasseur Fencing`].join("\n\n").replace(/\n/g, "\r\n"))}`;
