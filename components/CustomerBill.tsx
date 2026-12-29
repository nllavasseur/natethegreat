"use client";

import { useParams } from "next/navigation";
import React from "react";
import { money } from "@/lib/money";
import { dueNow, owedOn, PAYMENT_KINDS, type PaymentKind } from "@/lib/payments";
import { NATHAN } from "@/lib/salesperson";
import { readSavedMe } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

type Bill = { number: number; status: string; name: string; address: string; style: string; price: number; deposit: number; settled: boolean; payments: Array<{ amount: number; paid_on: string; kind: PaymentKind; method?: string }> };
const longDay = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const dayOn = (iso: string) => longDay(new Date(`${iso}T12:00:00`));

// The business account's Zelle tag.
const ZELLE = "vasseurfencing";

// The contract's colors.
const GREEN = "bg-[#244B2A]";
const BROWN = "bg-[#8A5A2B]";
const RED = "text-[#A52B2B]";

const Bar = ({ left, right }: { left: string; right?: string }) => <div className={`mt-4 flex justify-between gap-4 px-3 py-1.5 text-[15px] font-black text-white ${GREEN}`}><span>{left}</span><span>{right}</span></div>;
const Row = ({ title, about, value, isAlt }: { title: string; about?: string; value: string; isAlt?: boolean }) => (
  <div className={"flex justify-between gap-4 border-x border-b border-[#E6E6E6] px-3 py-2 text-[15px] " + (isAlt ? "bg-[#F4F4F4]" : "")}>
    <span className="min-w-0 break-words font-bold">{title}{about ? <span className="block text-[13px] font-normal">{about}</span> : null}</span>
    <span className="shrink-0 font-bold tabular-nums">{value}</span>
  </div>
);
const Total = ({ label, value }: { label: string; value: string }) => <div className={`ml-auto mt-2 flex w-full max-w-[300px] justify-between gap-4 px-3 py-2 text-[16px] font-black text-white ${BROWN}`}><span>{label}</span><span className="tabular-nums">{value}</span></div>;

// What the customer opens, laid out like the contract. No sign-in: the link itself is the key.
export default function CustomerBill({ kind }: { kind: "invoice" | "receipt" }) {
  const token = String(useParams<{ token: string }>().token || "");
  const [bill, setBill] = React.useState<Bill | null | "failed">();
  const [copied, setCopied] = React.useState(false);
  const [canGoBack, setCanGoBack] = React.useState(false);
  React.useEffect(() => {
    let stopped = false;
    void (async () => {
      const { data, error } = await supabase.rpc("vf_open_invoice", { p_token: token });
      if (stopped) return;
      // Only for the office, looking at it from the app.
      setCanGoBack(Boolean(readSavedMe()) && window.history.length > 1);
      // 22P02: not a real link.
      setBill(error && error.code !== "22P02" ? "failed" : ((data as Bill | null) ?? null));
    })().catch(() => !stopped && setBill("failed"));
    return () => {
      stopped = true;
    };
  }, [token]);

  if (!bill || bill === "failed")
    return (
      <main className="grid min-h-dvh place-items-center bg-white p-6 text-center text-black">
        <p>{bill === undefined ? "Loading…" : bill === null ? `This ${kind} isn't available. Please call or text ${NATHAN.phone}.` : "This couldn't load. Check your connection and refresh the page."}</p>
      </main>
    );
  const isReceipt = kind === "receipt";
  const paid = bill.payments.reduce((n, p) => n + Number(p.amount), 0);
  const owed = owedOn({ ...bill, paid });
  const due = dueNow({ ...bill, paid });
  const last = bill.payments.at(-1);
  const isDone = bill.status === "complete";
  return (
    <main className="min-h-dvh bg-white text-[#111] print:min-h-0" style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <style>{"@page{margin:.4in}@media print{html,body{background:#fff!important}}"}</style>
      <div className="mx-auto max-w-[720px] px-4 pb-10 pt-[calc(env(safe-area-inset-top)+16px)] print:p-0">
        <header className="flex items-start justify-between gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/IMG_3454.JPG" alt="Vasseur Fencing" className="h-[124px] w-auto min-w-0 object-contain" />
          <div className="min-w-0 text-right text-[12px] leading-snug">
            <div className="font-extrabold">{NATHAN.salespersonName}</div>
            {NATHAN.addressLines.map((l) => <div key={l}>{l}</div>)}
            <div className="break-words">{NATHAN.email}</div>
            <div>{NATHAN.phone}</div>
          </div>
        </header>
        <div className="text-center text-[32px] font-black leading-none">{isReceipt ? "Receipt" : "Invoice"}</div>
        <div className="my-2 h-[2px] bg-black opacity-60" />
        <section className="text-center text-[14px] leading-snug">
          <div><b>{isReceipt ? "Receipt" : "Invoice"} number:</b> {bill.number}</div>
          {isReceipt ? (last ? <div><b>Last payment:</b> {dayOn(last.paid_on)}</div> : null) : <div><b>Balance as of:</b> {longDay(new Date())}</div>}
          <div><b>{isReceipt ? "Received from" : "Invoice for"}:</b> {bill.name}</div>
          <div>{bill.address}</div>
        </section>
        <div className={`mt-3 px-3 py-1.5 text-center text-[15px] font-black capitalize text-white ${BROWN}`}>{bill.style || "Fence installation"}</div>

        {isReceipt ? null : (
          <>
            <Bar left="Work" right="Price" />
            <Row title="Fence installation" about={bill.address} value={money(Number(bill.price))} />
          </>
        )}
        {bill.payments.length || isReceipt ? (
          <>
            <Bar left="Payments Received" right="Amount" />
            {bill.payments.map((p, i) => <Row key={i} title={PAYMENT_KINDS[p.kind]} about={[dayOn(p.paid_on), p.method].filter(Boolean).join(", ")} value={money(Number(p.amount))} isAlt={i % 2 === 1} />)}
            {bill.payments.length ? <Total label="Total Paid" value={money(paid)} /> : <div className="border-x border-b border-[#E6E6E6] px-3 py-2 text-[15px]">No payments yet.</div>}
          </>
        ) : null}

        <section className="mt-5 break-inside-avoid text-center">
          <div className="text-[14px]"><b>Total price:</b> {money(Number(bill.price))}</div>
          {!owed ? (
            <div className={`mt-1 text-[28px] font-black leading-tight ${RED}`}>Paid in Full</div>
          ) : (
            <>
              <div className={`mt-1 text-[17px] font-black ${RED}`}>{isReceipt ? "Balance Left" : isDone ? "Balance Due" : due ? "Deposit Due" : "Nothing Due Yet"}</div>
              {isReceipt || due ? <div className="text-[26px] font-black leading-tight tabular-nums">{money(isReceipt ? owed : due)}</div> : null}
              {!isDone && (isReceipt || owed > due) ? <div className="mt-1 text-[14px]">{isReceipt ? (due ? `${money(due)} of that is the deposit. The rest is due` : "Due") : `${due ? "The other " : ""}${money(owed - due)} is due`} when your fence is finished.</div> : null}
            </>
          )}
        </section>

        {due && !isReceipt ? (
          <section className="break-inside-avoid">
            <Bar left="How to Pay" />
            <div className="border-x border-b border-[#E6E6E6] px-3 py-3 text-[15px]">
              <b>Zelle:</b> in your bank&apos;s app, send {money(due)} to our Zelle tag
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="break-all text-[17px] font-black">{ZELLE}</span>
                <button type="button" onClick={() => void navigator.clipboard.writeText(ZELLE).then(() => setCopied(true), () => null)} className="min-h-11 border border-[#8A5A2B] bg-white px-4 font-bold text-black print:hidden">{copied ? "Copied" : "Copy"}</button>
              </div>
              <div className="mt-1">Put &quot;Invoice {bill.number}&quot; in the memo.</div>
              <div className="mt-3 border-t border-[#E6E6E6] pt-3"><b>Check:</b> make it payable to Vasseur Fencing.</div>
            </div>
          </section>
        ) : null}
        <div className={`mt-5 break-inside-avoid px-3 py-2 text-center text-[14px] font-bold text-white ${BROWN}`}>Thank you for trusting us with your fence!<div className="font-normal">Questions? Call or text {NATHAN.phone}.</div></div>
        <div className="mt-5 grid gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className={`min-h-12 w-full font-bold text-white ${GREEN}`}>Print or save as PDF</button>
          {canGoBack ? <button type="button" onClick={() => window.history.back()} className="min-h-12 w-full border border-neutral-400 bg-white font-bold text-black">Back</button> : null}
        </div>
      </div>
    </main>
  );
}
