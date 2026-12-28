"use client";

import { useParams } from "next/navigation";
import React from "react";
import { money } from "@/lib/money";
import { dueNow, owedOn, PAYMENT_KINDS, type PaymentKind } from "@/lib/payments";
import { NATHAN } from "@/lib/salesperson";
import { supabase } from "@/lib/supabaseClient";

type Invoice = { number: number; status: string; name: string; address: string; style: string; price: number; deposit: number; settled: boolean; payments: Array<{ amount: number; paid_on: string; kind: PaymentKind }> };
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Where Zelle payments go. Has to be the one enrolled with the business account.
const ZELLE = "nathan@vasseurfencing.com";

// What the customer opens. No sign-in: the link itself is the key.
export default function InvoicePage() {
  const token = String(useParams<{ token: string }>().token || "");
  const [invoice, setInvoice] = React.useState<Invoice | null | "failed">();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    let stopped = false;
    void (async () => {
      const { data, error } = await supabase.rpc("vf_open_invoice", { p_token: token });
      // 22P02: not a real link.
      if (!stopped) setInvoice(error && error.code !== "22P02" ? "failed" : ((data as Invoice | null) ?? null));
    })().catch(() => !stopped && setInvoice("failed"));
    return () => {
      stopped = true;
    };
  }, [token]);

  if (!invoice || invoice === "failed")
    return (
      <main className="grid min-h-dvh place-items-center bg-white p-6 text-center text-black">
        <p>{invoice === undefined ? "Loading…" : invoice === null ? `This invoice isn't available. Please call or text ${NATHAN.phone}.` : "This couldn't load. Check your connection and refresh the page."}</p>
      </main>
    );
  const bill = { ...invoice, paid: invoice.payments.reduce((n, p) => n + Number(p.amount), 0) };
  const owed = owedOn(bill);
  const due = dueNow(bill);
  const row = (label: string, value: string, isBold = false) => <div className={"flex justify-between gap-4 border-b border-neutral-200 py-3 " + (isBold ? "text-lg font-bold" : "")}><span>{label}</span><span className="tabular-nums">{value}</span></div>;
  return (
    <main className="min-h-dvh bg-white text-black print:min-h-0">
      <div className="mx-auto max-w-[640px] px-5 pb-10 pt-[calc(env(safe-area-inset-top)+20px)]">
        <div className="flex items-start justify-between gap-4">
          <img src="/IMG_3454.JPG" alt="Vasseur Fencing" className="h-16 w-16 rounded" />
          <div className="text-right text-[13px] leading-snug"><div className="font-bold">Vasseur Fencing</div>{NATHAN.addressLines.map((l) => <div key={l}>{l}</div>)}<div>{NATHAN.phone}</div><div>{NATHAN.email}</div></div>
        </div>
        <div className="mt-6 bg-[#1F4D3A] px-4 py-3 text-white"><div className="text-2xl font-bold">Invoice {invoice.number}</div></div>
        <div className="mt-4 text-[15px]"><div className="font-bold">{invoice.name}</div><div>{invoice.address}</div></div>
        <div className="mt-4 text-[15px]">
          {row(`Fence installation${invoice.style ? `: ${invoice.style}` : ""}`, money(Number(invoice.price)))}
          {invoice.payments.map((p, i) => <React.Fragment key={i}>{row(`${PAYMENT_KINDS[p.kind]}, ${longDay(p.paid_on)}`, `-${money(Number(p.amount))}`)}</React.Fragment>)}
          {due !== owed ? row("Remaining balance", money(owed)) : null}
          {row(!owed ? "Paid in full" : invoice.status === "complete" ? "Balance due" : due ? "Deposit due now" : "Nothing due until your fence is finished", money(due), true)}
        </div>
        {due ? (
          <div className="mt-5 rounded-lg border border-neutral-300 p-4 text-[15px]">
            <div className="font-bold">How to pay</div>
            <div className="mt-2">
              <span className="font-bold">Zelle:</span> in your bank&apos;s app, send {money(due)} to
              <span className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="break-all font-bold">{ZELLE}</span>
                <button type="button" onClick={() => void navigator.clipboard.writeText(ZELLE).then(() => setCopied(true), () => null)} className="min-h-11 rounded-lg border border-neutral-400 bg-white px-4 font-bold text-black print:hidden">{copied ? "Copied" : "Copy"}</button>
              </span>
              <span className="mt-1 block">Put &quot;Invoice {invoice.number}&quot; in the memo.</span>
            </div>
            <div className="mt-3 border-t border-neutral-200 pt-3"><span className="font-bold">Check:</span> make it payable to Vasseur Fencing.</div>
            <div className="mt-3 text-[14px]">Questions? Call or text {NATHAN.phone}.</div>
          </div>
        ) : null}
        <p className="mt-3 text-[14px]">Thank you for trusting us with your fence!</p>
        <button type="button" onClick={() => window.print()} className="mt-6 min-h-12 w-full rounded-lg border border-neutral-400 bg-white font-bold text-black print:hidden">Print or save as PDF</button>
      </div>
    </main>
  );
}
