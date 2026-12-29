"use client";

import { useParams } from "next/navigation";
import React from "react";
import { billParts, dayOn, fenceFacts, INCLUDED, leftAfter, longDay, THANKS, whenDue, ZELLE, type Bill } from "@/lib/bill";
import { billPdf } from "@/lib/billPdf";
import { saveFile } from "@/lib/fileBundle";
import { money } from "@/lib/money";
import { dueNow, owedOn, PAYMENT_KINDS } from "@/lib/payments";
import { NATHAN } from "@/lib/salesperson";
import { readSavedMe } from "@/lib/staff";
import { supabase } from "@/lib/supabaseClient";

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
  const [pay, setPay] = React.useState<{ show: boolean; note: string; isOffice: boolean }>({ show: false, note: "", isOffice: false });
  const [paying, setPaying] = React.useState("");
  const [justPaid, setJustPaid] = React.useState("");
  const [pdf, setPdf] = React.useState<File | "making" | null>(null);
  const [saveError, setSaveError] = React.useState("");
  // Printing does nothing in an app on an iPhone's home screen, so a phone gets the PDF
  // and its own menu, which prints too. Made ahead: that menu only opens right after a tap.
  React.useEffect(() => {
    if (!bill || bill === "failed" || !navigator.maxTouchPoints) return;
    let stopped = false;
    void Promise.resolve()
      .then(() => {
        setPdf("making");
        return billPdf(bill, kind);
      })
      .then((f) => !stopped && setPdf(f))
      .catch(() => !stopped && setPdf(null));
    return () => {
      stopped = true;
    };
  }, [bill, kind]);
  const save = async () => {
    setSaveError("");
    if (!pdf || pdf === "making" || !navigator.canShare?.({ files: [pdf] })) return window.print();
    try {
      await saveFile(pdf);
    } catch (e: any) {
      if (e?.name !== "AbortError") setSaveError("That didn't open. Try again.");
    }
  };
  React.useEffect(() => {
    if (kind === "receipt") return;
    let stopped = false;
    void fetch("/api/pay").then((r) => r.json()).then((p: { on: boolean; open: boolean; test: boolean }) => {
      if (!stopped && p.on) setPay({ isOffice: readSavedMe()?.role === "office", show: p.open || readSavedMe()?.role === "office", note: p.open ? "" : p.test ? "Test only. No real money moves, and customers can't see this." : "Only you and Cam can see this until it's turned on. It moves real money." });
    }).catch(() => null);
    // Back from Stripe's page by the back button, the page is as it was left.
    const onShow = () => setPaying("");
    window.addEventListener("pageshow", onShow);
    return () => {
      stopped = true;
      window.removeEventListener("pageshow", onShow);
    };
  }, [kind]);
  const goPay = async (how: "bank" | "card") => {
    setPaying("Opening…");
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json", ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}) }, body: JSON.stringify({ token, how }) });
      const out = (await res.json()) as { ok: boolean; url?: string; reason?: string; why?: string };
      if (out.ok && out.url) return window.location.assign(out.url);
      setPaying(out.reason === "on_its_way" ? "A payment is already on its way, so there's nothing to do." : `That didn't open. Try again, or pay another way below.${pay.note ? ` (Only you see this: ${out.why || out.reason})` : ""}`);
    } catch {
      setPaying("That didn't open. Check your connection and try again.");
    }
  };
  React.useEffect(() => {
    let stopped = false;
    let again = 0;
    const isBack = new URLSearchParams(window.location.search).get("paid") ?? "";
    const read = async () => {
      const { data, error } = await supabase.rpc("vf_open_invoice", { p_token: token });
      if (stopped) return;
      setJustPaid(isBack);
      // Stripe's word can take a moment to get here.
      if (isBack && data && !Number((data as Bill).coming) && again++ < 5) window.setTimeout(() => void read().catch(() => null), 3000);
      // Only for the office, looking at it from the app.
      setCanGoBack(Boolean(readSavedMe()) && window.history.length > 1);
      // 22P02: not a real link.
      setBill(error && error.code !== "22P02" ? "failed" : ((data as Bill | null) ?? null));
    };
    void read().catch(() => !stopped && setBill("failed"));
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
  const coming = Number(bill.coming) || 0;
  const price = Number(bill.price);
  const parts = billParts(bill);
  // The invoice has the extra work beside the price.
  const facts = fenceFacts(bill, isReceipt || !parts);
  const left = leftAfter(bill);
  const when = whenDue(bill, isReceipt, owed, due);
  return (
    <main className="min-h-dvh bg-white text-[#111] print:min-h-0" style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <style>{"@page{margin:.4in}@media print{html,body{background:#fff!important}.vf-bill{zoom:.66}}"}</style>
      <div className="vf-bill mx-auto max-w-[720px] px-4 pb-10 pt-[calc(env(safe-area-inset-top)+16px)] print:max-w-none print:p-0">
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

        {facts.length ? <Bar left="Your Fence" /> : null}
        {facts.map(([label, value], i) => (
          <div key={label} className={"flex justify-between gap-4 border-x border-b border-[#E6E6E6] px-3 py-1.5 text-[14px] " + (i % 2 ? "bg-[#F4F4F4]" : "")}><span className="shrink-0 font-bold">{label}</span><span className="min-w-0 break-words text-right first-letter:uppercase">{value}</span></div>
        ))}
        {isReceipt ? null : (
          <>
            <Bar left="Work" right="Price" />
            {(parts ?? [{ name: "Fence installation", about: bill.address, amount: price }]).map((p, i) => <Row key={p.name} title={p.name} about={p.about} value={money(p.amount)} isAlt={i % 2 === 1} />)}
            <Total label="Total Price" value={money(price)} />
          </>
        )}
        {bill.payments.length || isReceipt ? (
          <>
            <Bar left="Payments Received" right="Amount" />
            {bill.payments.map((p, i) => <Row key={i} title={PAYMENT_KINDS[p.kind]} about={[[dayOn(p.paid_on), p.method].filter(Boolean).join(", "), left[i] ? `${money(left[i])} left after this` : "Paid in full with this one"].join(". ")} value={money(Number(p.amount))} isAlt={i % 2 === 1} />)}
            {bill.payments.length ? <Total label="Total Paid" value={money(paid)} /> : <div className="border-x border-b border-[#E6E6E6] px-3 py-2 text-[15px]">No payments yet.</div>}
          </>
        ) : null}

        <section className="mt-5 break-inside-avoid text-center">
          {isReceipt ? <div className="text-[14px]"><b>Total price:</b> {money(price)}</div> : null}
          {!owed ? (
            <div className={`mt-1 text-[28px] font-black leading-tight ${RED}`}>Paid in Full</div>
          ) : (
            <>
              <div className={`mt-1 text-[17px] font-black ${RED}`}>{when.label}</div>
              {when.amount ? <div className="text-[26px] font-black leading-tight tabular-nums">{money(when.amount)}</div> : null}
              {when.note ? <div className="mt-1 text-[14px]">{when.note}</div> : null}
            </>
          )}
        </section>

        {coming || (justPaid && due) ? (
          <div role="status" className="mt-4 border-2 border-[#244B2A] px-3 py-3 text-center text-[15px]">
            {justPaid === "card" && !coming ? (
              <><b>Thank you! Your card payment went through.</b><div>This page will show it in a moment.</div></>
            ) : (
              <><b>Thank you! Your {coming ? `${money(coming)} ` : ""}payment is on its way.</b><div>Bank payments take about 4 business days to clear. There&apos;s nothing else to do.</div></>
            )}
          </div>
        ) : null}
        {due && !isReceipt && !coming && !justPaid ? (
          <section className="break-inside-avoid">
            <Bar left="How to Pay" />
            <div className="border-x border-b border-[#E6E6E6] px-3 py-3 text-[15px]">
              {pay.show ? (
                <div className="mb-3 border-b border-[#E6E6E6] pb-3 print:hidden">
                  <button type="button" disabled={paying === "Opening…"} onClick={() => void goPay("bank")} className="mx-auto flex min-h-[60px] w-full max-w-[420px] items-center justify-center gap-3 rounded-full border-2 border-[#123f1b] bg-[#1c7a34] px-5 text-[18px] font-black leading-tight text-white shadow-[0_5px_0_#123f1b,0_10px_18px_rgba(0,0,0,.28)] transition active:translate-y-[4px] active:shadow-[0_1px_0_#123f1b] disabled:opacity-70">{paying === "Opening…" ? paying : <><span>Pay {money(due)} from your bank</span><span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[24px] leading-none text-[#1c7a34]">›</span></>}</button>
                  <div className="mt-4 text-center text-[13px]">Opens a secure page from Stripe, where you sign in to your bank. No fee to you.</div>
                  <button type="button" disabled={paying === "Opening…"} onClick={() => void goPay("card")} className="mx-auto mt-4 flex min-h-[52px] w-full max-w-[420px] items-center justify-center rounded-full border-2 border-[#1c7a34] bg-white px-5 text-[16px] font-black text-[#1c7a34] shadow-[0_3px_0_#1c7a34] transition active:translate-y-[2px] active:shadow-none disabled:opacity-70">Pay {money(due)} by card</button>
                  {pay.isOffice ? <div className="mt-3 text-center text-[13px]">Only you see this: a card costs you about {money(due * 0.029 + 0.3)}. Their bank costs about $6.50.</div> : null}
                  {pay.note ? <div className="mt-1 text-center text-[13px] font-bold">{pay.note}</div> : null}
                  {paying && paying !== "Opening…" ? <div role="alert" className={`mt-2 break-words text-center text-[14px] font-bold ${RED}`}>{paying}</div> : null}
                </div>
              ) : null}
              <b>Zelle:</b> in your bank&apos;s app, send {money(due)} to our Zelle tag
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="break-all text-[17px] font-black">{ZELLE}</span>
                <button type="button" onClick={() => void navigator.clipboard.writeText(ZELLE).then(() => setCopied(true), () => null)} className="min-h-11 rounded-full border-2 border-[#8A5A2B] bg-white px-5 font-bold text-[#6d4520] shadow print:hidden">{copied ? "Copied" : "Copy"}</button>
              </div>
              <div className="mt-1">Put &quot;Invoice {bill.number}&quot; in the memo.</div>
              <div className="mt-3 border-t border-[#E6E6E6] pt-3"><b>Check:</b> make it payable to Vasseur Fencing.</div>
            </div>
          </section>
        ) : null}
        <div className="mt-5 break-inside-avoid border-t border-black pt-2 text-[13px] leading-snug"><b>Included:</b> {INCLUDED}{isReceipt || !owed ? "" : isDone ? " The balance is due now that your fence is finished." : " The deposit is due before materials are ordered, and the rest when your fence is finished."}</div>
        <div className={`mt-4 break-inside-avoid px-3 py-2 text-center text-[14px] font-bold text-white ${BROWN}`}>{THANKS}<div className="font-normal">Questions? Call or text {NATHAN.phone}.</div></div>
        <div className="mt-5 grid gap-2 print:hidden">
          <button type="button" disabled={pdf === "making"} onClick={() => void save()} className="mx-auto min-h-12 w-full max-w-[420px] rounded-full border-2 border-[#244B2A] bg-white font-bold text-[#244B2A] shadow">{pdf === "making" ? "Making the PDF…" : "Print or save as PDF"}</button>
          {saveError ? <div role="alert" className={`text-center text-[14px] font-bold ${RED}`}>{saveError}</div> : null}
          {canGoBack ? <button type="button" onClick={() => window.history.back()} className="mx-auto min-h-12 w-full max-w-[420px] rounded-full border-2 border-neutral-400 bg-white font-bold text-black shadow">Back</button> : null}
        </div>
      </div>
    </main>
  );
}
