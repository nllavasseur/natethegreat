import { money } from "@/lib/money";
import type { PaymentKind } from "@/lib/payments";

// What an invoice or receipt says, from vf_open_invoice.
export type Bill = { number: number; status: string; name: string; address: string; style: string; price: number; deposit: number; settled: boolean; coming?: number; title?: string; parts?: { materials: number; labor: number; removal: number }; fence?: { feet: number; torn_out: number; walk_gates: number; double_gates: number }; extras?: string[]; payments: Array<{ amount: number; paid_on: string; kind: PaymentKind; method?: string }> };

const many = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");
export const feetOf = (n: number) => `${Math.round(Number(n))} ft`;
export const longDay = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
export const dayOn = (iso: string) => longDay(new Date(`${iso}T12:00:00`));

export function fenceFacts(bill: Bill, withExtras: boolean): Array<[string, string]> {
  const { fence } = bill;
  const facts: Array<[string, string]> = [
    ["Project", bill.title ?? ""],
    ["Length", fence?.feet ? feetOf(fence.feet) : ""],
    ["Gates", fence ? [many(Number(fence.walk_gates), "walk gate"), many(Number(fence.double_gates), "double gate")].filter(Boolean).join(", ") : ""],
    ["Old fence removed", fence?.torn_out ? feetOf(fence.torn_out) : ""],
    ["Also included", withExtras ? (bill.extras ?? []).join(", ") : ""],
    ["Status", bill.status === "complete" ? "Finished" : ""]
  ];
  return facts.filter(([, v]) => v);
}
// What was left after each payment.
export const leftAfter = (bill: Bill) => bill.payments.map((_, i) => Math.max(0, Number(bill.price) - bill.payments.slice(0, i + 1).reduce((n, p) => n + Number(p.amount), 0)));
export const INCLUDED = "all labor, materials, taxes, the 811 dig ticket and a 12 month workmanship warranty, as in your contract.";
export const THANKS = "Thank you for trusting us with your fence!";
// The business account's Zelle tag.
export const ZELLE = "vasseurfencing";

// The price the way the contract splits it, or null if the parts don't add up to it.
export function billParts(bill: Bill): Array<{ name: string; about: string; amount: number }> | null {
  const { parts, fence } = bill;
  if (!parts || Math.abs(Number(parts.materials) + Number(parts.labor) + Number(parts.removal) - Number(bill.price)) >= 0.015) return null;
  return [
    { name: "Materials & Expenses", about: "Fence materials, tax and job expenses", amount: Number(parts.materials) },
    { name: "Installation", about: ["Labor", ...(bill.extras ?? [])].join(", "), amount: Number(parts.labor) },
    { name: "Fence Removal", about: `Old fence and concrete removed and hauled away${fence?.torn_out ? `, ${feetOf(fence.torn_out)}` : ""}`, amount: Number(parts.removal) }
  ].filter((p) => p.amount);
}
// What's left, or due, when it isn't paid in full.
export function whenDue(bill: Bill, isReceipt: boolean, owed: number, due: number): { label: string; amount: number; note: string } {
  const isDone = bill.status === "complete";
  const label = isReceipt ? "Balance Left" : isDone ? "Balance Due" : due ? "Deposit Due" : "Nothing Due Yet";
  const start = isReceipt ? (due ? `${money(due)} of that is the deposit. The rest is due` : "Due") : `${due ? "The other " : ""}${money(owed - due)} is due`;
  return { label, amount: isReceipt ? owed : due, note: !isDone && (isReceipt || owed > due) ? `${start} when your fence is finished.` : "" };
}
