"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import ReceiptPdf from "@/components/ReceiptPdf";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { money } from "@/lib/money";
import { addPayment, dueNow, fetchBalances, billEmailUrl, billTextUrl, invoiceLink, owedOn, PAYMENT_KINDS, paymentError, receiptLink, removePayment, setSettled, type Balance, type Balances, type BillKind, type PaymentKind } from "@/lib/payments";
import { readSavedMe } from "@/lib/staff";
import { dayName, dayOf } from "@/lib/timeMath";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px] outline-none";

export function AddPayment({ job, onDone, onClose }: { job: { id: string; name: string }; onDone: () => void; onClose: () => void }) {
  const [balance, setBalance] = React.useState<Balance | null>(null);
  const [kind, setKind] = React.useState<PaymentKind>("final");
  const [amount, setAmount] = React.useState("");
  const [paidOn, setPaidOn] = React.useState(() => dayOf(Date.now()));
  const [method, setMethod] = React.useState("Check");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  // Saved, and ready to send them a receipt.
  const [saved, setSaved] = React.useState<Balance | null>(null);
  React.useEffect(() => {
    let stopped = false;
    void fetchBalances().then((all) => {
      if (stopped) return;
      if (all === "off") return setError("Payments aren't set up in Supabase yet.");
      const b = all?.jobs.find((x) => x.id === job.id);
      if (!b) return;
      setBalance(b);
      const isDeposit = b.status === "sold" && !b.paid && b.deposit > 0;
      setKind(isDeposit ? "deposit" : "final");
      setAmount((typed) => typed || String((isDeposit ? dueNow(b) : owedOn(b)) || ""));
    });
    return () => {
      stopped = true;
    };
  }, [job.id]);
  const value = Number(amount);
  const owed = balance ? owedOn(balance) : 0;
  const canSave = amount.trim() !== "" && Number.isFinite(value) && value > 0 && Boolean(paidOn);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // Not the final one if it leaves something owed.
      const isPart = kind === "final" && balance && !balance.settled && value < owed - 0.004;
      await addPayment({ jobId: job.id, amount: value, paidOn, kind: isPart ? "other" : kind, method });
    } catch (err) {
      setBusy(false);
      return setError(paymentError(err));
    }
    const all = await fetchBalances();
    const now = all && all !== "off" ? all.jobs.find((x) => x.id === job.id) : null;
    if (now) setSaved(now);
    else onDone();
  };
  if (saved)
    return (
      <Panel label="Payment saved" onClose={onDone}>
        <div className="text-lg font-black">✓ {money(value)} saved</div>
        <div className="mb-3 break-words text-[13px]">{job.name}, {owedOn(saved) ? `${money(owedOn(saved))} left` : "paid in full"}. Want to send a receipt?</div>
        <ReceiptPdf balance={saved} />
        <div className="mb-1 mt-3 text-[13px] font-extrabold">Or send a link to it</div>
        <BillButtons kind="receipt" balance={saved} />
        <SecondaryButton type="button" className="mt-2 min-h-11" onClick={onDone}>Done</SecondaryButton>
      </Panel>
    );
  return (
    <Panel label="Add payment" onClose={() => !busy && onClose()}>
      <form onSubmit={(e) => void save(e)} className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto overscroll-contain">
        <div>
          <div className="text-lg font-black">Add payment</div>
          <div className="break-words text-[13px]">{job.name}{balance && !balance.settled ? `, owes ${money(owed)}` : ""}</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Amount<Input required type="number" inputMode="decimal" min={0} step="any" placeholder="$" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Paid on<input required type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={FIELD} style={{ WebkitAppearance: "none", appearance: "none" }} /></label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">What for
            <select value={kind} onChange={(e) => setKind(e.target.value as PaymentKind)} className={FIELD}>{Object.entries(PAYMENT_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">How
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={FIELD}>{["Check", "Zelle", "Cash", "Card", "Bank transfer", "Other"].map((m) => <option key={m}>{m}</option>)}</select>
          </label>
        </div>
        {balance && !balance.settled && canSave && value > owed + 0.004 ? <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">That&apos;s {money(value - owed)} more than they owe.</div> : null}
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !canSave}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}

// The link is made first, so the tap that opens Messages or Mail isn't kept waiting.
export function BillButtons({ kind = "invoice", balance, onSent }: { kind?: BillKind; balance: Balance; onSent?: () => void }) {
  const [link, setLink] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let stopped = false;
    invoiceLink(balance.id).then((l) => !stopped && setLink(l), (e) => !stopped && setError(paymentError(e)));
    return () => {
      stopped = true;
    };
  }, [balance.id]);
  const sender = readSavedMe()?.name ?? "";
  const url = kind === "receipt" ? receiptLink(link) : link;
  const button = (label: string, href: string, missing: string) =>
    link && href ? (
      <a href={href} onClick={onSent} className="grid min-h-11 place-items-center rounded-xl border border-[rgba(31,200,120,.5)] bg-[rgb(31,77,58)] text-sm font-extrabold">{label}</a>
    ) : (
      <span className="grid min-h-11 place-items-center rounded-xl border border-[rgba(255,255,255,.2)] text-[13px] text-[var(--muted)]">{href ? "Loading…" : missing}</span>
    );
  if (error) return <div role="alert" className="text-[13px] font-extrabold">{error}</div>;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {button(`Text ${kind}`, balance.phone.trim() ? billTextUrl(kind, balance, url, sender) : "", "No phone number")}
        {button(`Email ${kind}`, balance.email.trim() ? billEmailUrl(kind, balance, url, sender) : "", "No email")}
      </div>
      {link ? <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-block py-2 text-[13px] font-extrabold underline underline-offset-2">See the {kind}</a> : null}
    </>
  );
}

// On the job file.
export function PaymentsCard({ job, refreshKey }: { job: { id: string; name: string }; refreshKey: unknown }) {
  const [all, setAll] = React.useState<Balances | "off" | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    const next = await fetchBalances();
    if (next) setAll(next);
    setError(next ? "" : "Couldn't load the payments. Check your signal and pull down to try again.");
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load, refreshKey]);
  const run = (work: Promise<unknown>) => work.then(load, (e) => setError(paymentError(e)));
  if (all === "off") return null;
  const b = all?.jobs.find((x) => x.id === job.id);
  if (all && !b) return null;
  const payments = all?.payments.filter((p) => p.quote_id === job.id) ?? [];
  const owed = b ? owedOn(b) : 0;
  return (
    <GlassCard className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="text-base font-black">Payments</div>
        <PrimaryButton className="min-h-11 shrink-0" onClick={() => setAdding(true)}>Add payment</PrimaryButton>
      </div>
      {error ? <div role="alert" className="mt-1 text-sm font-extrabold">{error}</div> : null}
      {payments.map((p) => (
        <div key={p.id} className={"mt-2 flex items-start justify-between gap-3 pt-2 text-sm " + LINE}>
          <div className="min-w-0"><div className="font-extrabold">{PAYMENT_KINDS[p.kind]}: {money(Number(p.amount))}</div><div className="text-[12px]">{[dayName(p.paid_on), p.method, `added by ${p.added_by_name}`].filter(Boolean).join(" · ")}</div></div>
          <button type="button" className="min-h-10 shrink-0 text-[13px] font-extrabold underline underline-offset-2" onClick={() => window.confirm(`Delete this ${money(Number(p.amount))} payment?`) && void run(removePayment(p.id))}>Delete</button>
        </div>
      ))}
      {b?.settled ? (
        <div className={"mt-2 pt-2 text-[13px] " + LINE}>Finished before you tracked payments, so it counts as paid. <button type="button" className="min-h-10 font-extrabold underline underline-offset-2" onClick={() => void run(setSettled(job.id, false))}>They still owe me</button></div>
      ) : b ? (
        <>
          <div className={"mt-2 flex items-baseline justify-between gap-3 pt-2 text-lg font-black " + LINE}><span>{owed ? "Still owes" : "Paid in full"}</span><span className={"tabular-nums " + (owed ? "text-[rgb(255,214,10)]" : "text-[rgb(150,240,190)]")}>{money(owed || Number(b.paid))}</span></div>
          {(all?.online ?? []).filter((p) => p.quote_id === job.id && p.status !== "pending").map((p) => <div key={p.id} role="alert" className="mt-1 rounded-xl border border-[rgb(255,120,120)] bg-[rgb(96,28,26)] p-3 text-[13px] font-extrabold">{money(Number(p.amount))} {p.status === "failed" ? "didn't go through. Their bank turned it down." : "was taken back by their bank after it cleared."}</div>)}
          {Number(b.coming) ? <div className="mt-1 rounded-xl border border-[rgba(255,214,10,.6)] p-3 text-[13px] font-extrabold">{money(Number(b.coming))} is on its way from their bank. It isn&apos;t counted until it clears, in about 4 business days.</div> : null}
          {b.status === "sold" && dueNow(b) && !Number(b.coming) ? <div className="text-[13px]">{money(dueNow(b))} of that is the deposit.</div> : null}
          {dueNow(b) && !Number(b.coming) ? <div className="mt-3"><BillButtons balance={b} /></div> : null}
        </>
      ) : null}
      {adding ? <AddPayment job={job} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void load(); }} /> : null}
    </GlassCard>
  );
}
