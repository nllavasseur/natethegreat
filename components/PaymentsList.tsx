"use client";

import Link from "next/link";
import React from "react";
import { Placeholder } from "@/components/MonthlyMoney";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { saveFile } from "@/lib/fileBundle";
import { csv } from "@/lib/jobReport";
import { money } from "@/lib/money";
import { checkStripe, clearsOn, dueNow, handleOnline, owedOn, PAYMENT_KINDS, PAYMENTS_CHANGED, paymentError, type Balances, type OnlinePayment, type Payment } from "@/lib/payments";
import { dayName, dayOf } from "@/lib/timeMath";
import { lastMonthly, loadMonthly } from "@/lib/totalsData";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const add = (list: Array<{ amount: number }>) => list.reduce((n, p) => n + Number(p.amount), 0);

function Item({ onOpen, job, name, about, value, tone = "" }: { onOpen: () => void; job: string; name: string; about: string; value: string; tone?: string }) {
  return (
    <Link href={`/jobs/${encodeURIComponent(job)}`} onClick={onOpen} className={"mt-2 flex min-h-11 items-start justify-between gap-3 pt-2 text-sm " + LINE}>
      <span className="min-w-0"><span className="block break-words font-extrabold underline underline-offset-2">{name}</span><span className="block text-[12px]">{about}</span></span>
      <span className={"shrink-0 font-extrabold tabular-nums " + tone}>{value}</span>
    </Link>
  );
}
const Head = ({ title, value, tone = "" }: { title: string; value: string; tone?: string }) => <div className="flex items-baseline justify-between gap-3"><div className="text-base font-black">{title}</div><div className={"text-[15px] font-black tabular-nums " + tone}>{value}</div></div>;
const YELLOW = "text-[rgb(255,214,10)]";

// Every payment in one place: coming, bounced, owed and received.
export default function PaymentsList({ year, refreshKey, onOpen }: { year: string; refreshKey: number; onOpen: () => void }) {
  const [balances, setBalances] = React.useState<Balances | "off" | null>(() => lastMonthly()?.balances ?? null);
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    const { balances: b } = await loadMonthly();
    if (b) setBalances(b);
    setError(b ? "" : "Couldn't load the payments. Check your signal and pull down to try again.");
  }, []);
  React.useEffect(() => {
    const onChange = () => void load();
    const t = window.setTimeout(() => {
      onChange();
      void checkStripe();
    }, 0);
    window.addEventListener(PAYMENTS_CHANGED, onChange);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(PAYMENTS_CHANGED, onChange);
    };
  }, [load, refreshKey]);

  if (balances === "off") return <GlassCard className="p-4 text-sm">Payments aren&apos;t set up in Supabase yet.</GlassCard>;
  if (!balances) return error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : <Placeholder />;
  const online = balances.online ?? [];
  const coming = online.filter((p) => p.status === "pending");
  const problems = online.filter((p) => p.status !== "pending");
  const owing = balances.jobs.map((b) => ({ b, due: dueNow(b) - Number(b.coming ?? 0) })).filter((x) => x.due > 0.004).sort((a, z) => z.due - a.due);
  const finished = owing.filter((x) => x.b.status === "complete");
  const deposits = owing.filter((x) => x.b.status === "sold");
  const received = balances.payments.filter((p) => year === "all" || p.paid_on.startsWith(year)).reverse().sort((a, z) => z.paid_on.localeCompare(a.paid_on));
  const months = new Map<string, Payment[]>();
  for (const p of received) months.set(p.paid_on.slice(0, 7), [...(months.get(p.paid_on.slice(0, 7)) ?? []), p]);
  const names = new Map(balances.jobs.map((b) => [b.id, b.name]));
  const nameOf = (p: Payment) => p.name || names.get(p.quote_id) || "Job";
  const test = (p: OnlinePayment) => (p.is_test ? "Test, not real money. " : "");
  const download = () => {
    const text = csv([["Day", "Customer", "For", "How", "Amount", "Added by"], ...received.map((p) => [p.paid_on, nameOf(p), PAYMENT_KINDS[p.kind], p.method, Number(p.amount).toFixed(2), p.added_by_name])]);
    void saveFile(new File([text], `Payments ${year === "all" ? "all years" : year}.csv`, { type: "text/csv" })).catch(() => null);
  };
  return (
    <>
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
      {problems.length ? (
        <GlassCard className="!border-[rgb(255,120,120)] !bg-[rgb(96,28,26)] p-4">
          <Head title="Didn't go through" value={money(add(problems))} />
          {problems.map((p) => (
            <div key={p.id}>
              <Item onOpen={onOpen} job={p.quote_id} name={p.name} about={`${test(p)}${p.status === "failed" ? "Their bank turned it down" : "Their bank took it back after it cleared"}, ${dayName(dayOf(p.changed_at))}. Still owed.`} value={money(Number(p.amount))} />
              <button type="button" onClick={() => void handleOnline(p.id).catch((e) => setError(paymentError(e)))} className="min-h-10 text-[13px] font-extrabold underline underline-offset-2">I&apos;ve handled this</button>
            </div>
          ))}
        </GlassCard>
      ) : null}
      <GlassCard className="p-4">
        <Head title="On its way" value={money(add(coming))} tone={coming.length ? YELLOW : ""} />
        {coming.length ? coming.map((p) => <Item onOpen={onOpen} key={p.id} job={p.quote_id} name={p.name} about={`${test(p)}Sent ${dayName(dayOf(p.at))}. Should clear around ${dayName(clearsOn(p.at))}.`} value={money(Number(p.amount))} />) : <div className="mt-1 text-sm">Nothing right now. Bank payments from your invoices show here until they clear.</div>}
      </GlassCard>
      {finished.length ? (
        <GlassCard className="p-4">
          <Head title="Customers owe you" value={money(finished.reduce((n, x) => n + x.due, 0))} tone={YELLOW} />
          {finished.map(({ b, due }) => <Item onOpen={onOpen} key={b.id} job={b.id} name={b.name} about="Finished, balance due" value={money(due)} />)}
        </GlassCard>
      ) : null}
      {deposits.length ? (
        <GlassCard className="p-4">
          <Head title="Deposits due" value={money(deposits.reduce((n, x) => n + x.due, 0))} />
          {deposits.map(({ b, due }) => <Item onOpen={onOpen} key={b.id} job={b.id} name={b.name} about={`Sold. ${money(owedOn(b))} left on the whole job`} value={money(due)} />)}
        </GlassCard>
      ) : null}
      <GlassCard className="p-4">
        <Head title={year === "all" ? "Received, all years" : `Received in ${year}`} value={money(add(received))} tone="text-[rgb(150,240,190)]" />
        {received.length ? [...months].map(([m, list], i) => (
          <details key={m} open={i === 0} className={"mt-2 pt-1 " + LINE}>
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-extrabold">{monthLabel(m)}, {money(add(list))}<span className="font-normal"> from {list.length}</span></summary>
            {list.map((p) => <Item onOpen={onOpen} key={p.id} job={p.quote_id} name={nameOf(p)} about={[PAYMENT_KINDS[p.kind], dayName(p.paid_on), p.method].filter(Boolean).join(" · ")} value={money(Number(p.amount))} />)}
          </details>
        )) : <div className="mt-1 text-sm">None yet.</div>}
      </GlassCard>
      <div className="px-1 text-[12px]">Bank payments count once they clear. After that, Stripe sends the money on to your bank, which you can see in Stripe under Payouts.</div>
      {received.length ? <SecondaryButton className="min-h-12 w-full" onClick={download}>Download as a spreadsheet</SecondaryButton> : null}
    </>
  );
}
