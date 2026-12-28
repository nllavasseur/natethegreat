"use client";

import Link from "next/link";
import React from "react";
import { GasRow } from "@/components/AddGas";
import { Panel } from "@/components/CrewNotes";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { saveFile } from "@/lib/fileBundle";
import { csv, type JobNumbers } from "@/lib/jobReport";
import { gasPlace, gasTotal, type Gas } from "@/lib/gas";
import { money } from "@/lib/money";
import { endBill, EVERY, isDue, monthAfter, monthlyMoney, saveBill, type Bill, type MoneyRow, type MonthWages } from "@/lib/monthly";
import { owedOn, type Balances } from "@/lib/payments";
import { isNotSetUp } from "@/lib/staff";
import { lastMonthly, loadMonthly } from "@/lib/totalsData";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px] outline-none";
// Bottom of the stack first.
const OUT = [
  { key: "bills", label: "Bills", color: "rgb(255,99,99)" },
  { key: "owners", label: "Your salaries", color: "rgb(178,132,255)" },
  { key: "crew", label: "Crew wages", color: "rgb(255,176,64)" },
  { key: "gas", label: "Gas", color: "rgb(255,232,90)" },
  { key: "materials", label: "Materials and job costs", color: "rgb(96,170,255)" }
] as const;
const IN_COLOR = "rgb(60,215,130)";
const monthLabel = (m: string, style: "long" | "narrow" | "short" = "long") => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: style, ...(style === "long" ? { year: "numeric" } : {}) });
const short = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n < 9950 && n % 1000 ? 1 : 0)}k` : `$${Math.round(n)}`);
const signed = (n: number) => (n <= -0.005 ? `-${money(-n)}` : money(Math.abs(n)));
const tone = (n: number) => (n < 0 ? "text-[rgb(255,140,140)]" : "text-[rgb(150,240,190)]");
const problem = (e: unknown) => (isNotSetUp(e) ? "Bills aren't set up in Supabase yet." : /bill_gone/.test(String((e as any)?.message)) ? "Someone already removed that bill." : "That didn't save. Check your signal and try again.");

const W = 340;
const H = 210;
const LEFT = 34;
const FLOOR = 180;
function Graph({ rows, picked, onPick }: { rows: MoneyRow[]; picked: string; onPick: (key: string) => void }) {
  const most = Math.max(1, ...rows.flatMap((r) => [r.in, r.out]));
  // A round number a little over the tallest bar.
  const unit = 10 ** Math.floor(Math.log10(most));
  const top = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * unit).find((n) => n >= most) ?? most;
  const y = (n: number) => FLOOR - (n / top) * (FLOOR - 14);
  const slot = (W - LEFT) / rows.length;
  const bar = Math.min(18, slot * 0.38);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full touch-manipulation select-none" role="group" aria-label="Money in and out">
      {[0, 0.5, 1].map((n) => (
        <g key={n}>
          <line x1={LEFT} x2={W} y1={y(top * n)} y2={y(top * n)} stroke="rgba(255,255,255,.22)" strokeWidth="1" />
          <text x={LEFT - 5} y={y(top * n) + 3.5} textAnchor="end" fontSize="10" fill="rgba(255,255,255,.85)">{short(top * n)}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const x = LEFT + slot * i;
        const mid = x + slot / 2;
        const isOn = r.month === picked;
        const isYear = r.month.length === 4;
        return (
          <g
            key={r.month}
            role="button"
            tabIndex={0}
            aria-pressed={isOn}
            aria-label={`${isYear ? r.month : monthLabel(r.month)}: ${money(r.in)} in, ${money(r.out)} out`}
            onClick={() => onPick(r.month)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onPick(r.month)}
            style={{ cursor: "pointer", outline: "none" }}
          >
            <rect x={x} y={0} width={slot} height={H} rx="5" fill={isOn ? "rgba(255,255,255,.14)" : "transparent"} />
            <rect x={mid - bar - 0.75} y={y(r.in)} width={bar} height={FLOOR - y(r.in)} fill={IN_COLOR} />
            {OUT.map((o, k) => {
              const under = OUT.slice(0, k).reduce((n, q) => n + r[q.key], 0);
              return <rect key={o.key} x={mid + 0.75} y={y(under + r[o.key])} width={bar} height={Math.max(0, y(under) - y(under + r[o.key]))} fill={o.color} />;
            })}
            <text x={mid} y={H - 13} textAnchor="middle" fontSize="11" fontWeight={isOn ? 800 : 500} fill="white">{isYear ? r.month : monthLabel(r.month, "narrow")}</text>
          </g>
        );
      })}
    </svg>
  );
}

function BillForm({ bill, thisMonth, onDone, onClose }: { bill: Bill | null; thisMonth: string; onDone: () => void; onClose: () => void }) {
  const [name, setName] = React.useState(bill?.name ?? "");
  const [amount, setAmount] = React.useState(bill ? String(bill.amount) : "");
  const [every, setEvery] = React.useState(bill?.every_months ?? 1);
  const [first, setFirst] = React.useState(bill?.first_month.slice(0, 7) ?? thisMonth);
  const [isFix, setIsFix] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const cost = Number(amount);
  const canSave = Boolean(name.trim()) && amount.trim() !== "" && Number.isFinite(cost) && cost >= 0;
  // A new amount can start now, or be a correction to every month.
  const isStarted = Boolean(bill && bill.every_months && bill.first_month.slice(0, 7) < thisMonth);
  const hasChoice = isStarted && canSave && (cost !== bill!.amount || every !== bill!.every_months);
  const firstYear = Math.min(Number(thisMonth.slice(0, 4)) - 2, Number(first.slice(0, 4)));
  const months = [...Array((Number(thisMonth.slice(0, 4)) + 2 - firstYear) * 12).keys()].map((n) => monthAfter(`${firstYear}-01`, n));
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      onDone();
    } catch (e) {
      setBusy(false);
      setError(problem(e));
    }
  };
  return (
    <Panel label={bill ? "Edit bill" : "Add a bill"} onClose={() => !busy && onClose()}>
      <form
        className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto overscroll-contain"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => saveBill({ id: bill?.id ?? null, name, amount: cost, every, first, from: hasChoice && !isFix ? thisMonth : null }));
        }}
      >
        <div className="text-lg font-black">{bill ? "Edit bill" : "Add a bill"}</div>
        <label className="grid gap-1 text-[13px] font-extrabold">What is it?<Input autoFocus={!bill} required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Truck insurance" /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Amount<Input required type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$" /></label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">How often
            <select value={every} onChange={(e) => setEvery(Number(e.target.value))} className={FIELD}>{[1, 3, 6, 12, 0].map((n) => <option key={n} value={n}>{EVERY[n]}</option>)}</select>
          </label>
        </div>
        {hasChoice ? (
          <div className="grid gap-2" role="group" aria-label="When does this change start?">
            {[false, true].map((v) => (
              <button key={String(v)} type="button" aria-pressed={isFix === v} onClick={() => setIsFix(v)} className={"min-h-11 rounded-xl border px-3 text-left text-[14px] font-extrabold " + (isFix === v ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.06)]")}>
                {v ? "It was always this. Fix every month" : `It changed. Start in ${monthLabel(thisMonth)}`}
              </button>
            ))}
          </div>
        ) : (
          <label className="grid gap-1 text-[13px] font-extrabold">{every ? "First month" : "Month"}
            <select value={first} onChange={(e) => setFirst(e.target.value)} className={FIELD}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
          </label>
        )}
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !canSave}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
        {bill && !asking ? (
          <div className={"grid gap-2 " + (isStarted ? "grid-cols-2" : "")}>
            {isStarted ? <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={() => void run(() => endBill(bill.id, monthAfter(thisMonth, -1)))}>Stop it this month</SecondaryButton> : null}
            <button type="button" disabled={busy} onClick={() => setAsking(true)} className="min-h-11 rounded-xl border border-[rgba(255,120,120,.6)] text-[15px] font-extrabold text-[rgb(255,170,170)]">Delete</button>
          </div>
        ) : null}
        {bill && asking ? (
          <div role="alertdialog" aria-label="Delete this bill?" className="rounded-xl border border-[rgba(255,120,120,.6)] bg-[rgb(82,34,30)] p-3">
            <div className="text-[15px] font-extrabold">Delete {bill.name}?</div>
            <div className="text-[13px]">It comes off every month, past ones too.{isStarted ? " To keep the past, stop it instead." : ""}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={() => setAsking(false)}>No</SecondaryButton>
              <SecondaryButton type="button" className="min-h-11 !border-[rgb(255,140,140)]" disabled={busy} onClick={() => void run(() => endBill(bill.id, null))}>Yes</SecondaryButton>
            </div>
          </div>
        ) : null}
      </form>
    </Panel>
  );
}

// Holds the page's shape while it loads, so nothing jumps.
export function Placeholder() {
  return (
    <div role="status" aria-label="Loading">
      <GlassCard className="grid min-h-[340px] place-items-center p-4 text-sm">Loading…</GlassCard>
    </div>
  );
}

// Every fill-up in the year picked. Months open one at a time, so only the receipts
// being looked at are fetched.
function GasCard({ gas, names, onChanged }: { gas: Gas[]; names: Map<string, string>; onChanged: () => void }) {
  const [only, setOnly] = React.useState<"all" | "company" | "estimates" | "jobs">("all");
  const [openMonth, setOpenMonth] = React.useState("");
  const list = gas.filter((g) => only === "all" || only === (g.job_id ? "jobs" : g.for_estimates ? "estimates" : "company"));
  const months = [...new Set(list.map((g) => g.bought_on.slice(0, 7)))].sort().reverse();
  return (
    <GlassCard className="p-4">
      <div className="flex items-baseline justify-between gap-3"><div className="text-base font-black">Gas</div><div className="text-[15px] font-black tabular-nums">{money(gasTotal(list))}</div></div>
      <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Which gas">
        {([["all", "All"], ["company", "Company"], ["estimates", "Estimates"], ["jobs", "Jobs"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={key === only} onClick={() => setOnly(key)} className={"min-h-11 min-w-0 rounded-xl border text-[13px] font-extrabold " + (key === only ? "border-[rgb(31,200,120)] bg-[rgb(31,77,58)]" : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.22)]")}>{label}</button>
        ))}
      </div>
      {months.map((m) => {
        const mine = list.filter((g) => g.bought_on.startsWith(m));
        const isOpen = openMonth === m;
        return (
          <div key={m} className={"mt-2 " + LINE}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpenMonth(isOpen ? "" : m)} className="flex min-h-11 w-full items-center justify-between gap-3 pt-1 text-left text-sm">
              <span className="font-extrabold">{monthLabel(m)} <span className="text-[12px] font-normal">{mine.length} fill-up{mine.length === 1 ? "" : "s"}</span></span>
              <span className="shrink-0 font-extrabold tabular-nums">{money(gasTotal(mine))} <span aria-hidden="true" className="inline-block text-xs">{isOpen ? "▴" : "▾"}</span></span>
            </button>
            {isOpen ? mine.map((g) => <GasRow key={g.id} g={g} note={g.job_id ? names.get(g.job_id) ?? "A job" : gasPlace(g)} onChanged={onChanged} />) : null}
          </div>
        );
      })}
      {months.length ? null : <div className="mt-2 text-sm">None yet. Add it from your clock card on Crew.</div>}
    </GlassCard>
  );
}

// jobs: completed ones. since: when there started being anything to count.
export default function MonthlyMoney({ jobs, weekly, year, since, today, refreshKey, onChanged }: { onChanged: () => void; jobs: JobNumbers[]; weekly: number; year: string; since: string; today: string; refreshKey: number }) {
  const [bills, setBills] = React.useState<Bill[] | "off" | null>(() => lastMonthly()?.bills ?? null);
  const [wages, setWages] = React.useState<MonthWages | null>(() => lastMonthly()?.wages ?? null);
  const [balances, setBalances] = React.useState<Balances | "off" | null>(() => lastMonthly()?.balances ?? null);
  const [gas, setGas] = React.useState<Gas[]>(() => lastMonthly()?.gas ?? []);
  const [failed, setFailed] = React.useState(false);
  const [picked, setPicked] = React.useState("");
  const [editing, setEditing] = React.useState<Bill | "new" | null>(null);
  const load = React.useCallback(async () => {
    const { bills: b, wages: w, balances: p, gas: g } = await loadMonthly();
    if (g) setGas(g);
    if (p) setBalances(p);
    if (b) setBills(b);
    if (w) setWages(w);
    setFailed(!b || !p || !g || (b !== "off" && !w));
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load, refreshKey]);

  const thisMonth = today.slice(0, 7);
  const isAll = year === "all";
  const list = Array.isArray(bills) ? bills : [];
  const paid = balances === "off" ? null : balances;
  const owing = (paid?.jobs ?? []).filter((b) => b.status === "complete" && owedOn(b) > 0).sort((a, b) => owedOn(b) - owedOn(a));
  // Only up to now: what hasn't happened would look like money lost.
  const span = (y: string) => [...Array(12).keys()].map((n) => `${y}-${String(n + 1).padStart(2, "0")}`);
  const rowsFor = (y: string) => monthlyMoney({ months: span(y).filter((m) => m <= thisMonth), jobs, wages: wages ?? {}, bills: list, balances: paid, gas, weekly, since, today });
  const addRows = (rows: MoneyRow[], month: string): MoneyRow => rows.reduce((sum, r) => ({ ...sum, in: sum.in + r.in, materials: sum.materials + r.materials, gas: sum.gas + r.gas, crew: sum.crew + r.crew, owners: sum.owners + r.owners, bills: sum.bills + r.bills, out: sum.out + r.out, left: sum.left + r.left, jobs: sum.jobs + r.jobs, hours: sum.hours + r.hours }), { month, in: 0, materials: 0, gas: 0, crew: 0, owners: 0, bills: 0, out: 0, left: 0, jobs: 0, hours: 0 });
  const years = [...Array(Number(today.slice(0, 4)) - Number(since.slice(0, 4)) + 1).keys()].map((n) => String(Number(since.slice(0, 4)) + n));
  const past = isAll ? years.map((y) => addRows(rowsFor(y), y)) : rowsFor(year);
  const blank = (month: string) => addRows([], month);
  const rows = isAll ? past : span(year).map((m) => past.find((r) => r.month === m) ?? blank(m));
  const total = addRows(past, year);
  const on = rows.find((r) => r.month === picked) ?? past.at(-1);
  const active = list.filter((b) => !b.last_month || b.last_month.slice(0, 7) >= thisMonth).filter((b) => b.every_months || b.first_month.slice(0, 7) >= thisMonth);
  const old = list.filter((b) => !active.includes(b));
  const aMonth = active.filter((b) => b.every_months && b.first_month.slice(0, 7) <= thisMonth).reduce((n, b) => n + b.amount / b.every_months, 0);
  const noHours = !isAll && past.some((r) => r.jobs && !r.hours);

  const detail = (r: MoneyRow) => (
    <div className="mt-2 grid gap-1 text-sm">
      <div className="flex justify-between gap-3"><span className="flex items-center gap-2"><i className="h-3 w-3 shrink-0" style={{ background: IN_COLOR }} />Money in{r.jobs ? <span className="text-[12px] text-[var(--muted)]">{r.jobs} job{r.jobs === 1 ? "" : "s"}</span> : null}</span><span className="font-extrabold tabular-nums">{money(r.in)}</span></div>
      {[...OUT].reverse().map((o) => <div key={o.key} className="flex justify-between gap-3"><span className="flex items-center gap-2"><i className="h-3 w-3 shrink-0" style={{ background: o.color }} />{o.label}</span><span className="font-extrabold tabular-nums">{signed(-r[o.key])}</span></div>)}
      <div className={"mt-1 flex items-baseline justify-between gap-3 pt-2 text-lg font-black " + LINE}><span>{r.left < 0 ? "Short" : "Left"}</span><span className={"tabular-nums " + tone(r.left)}>{signed(r.left)}</span></div>
    </div>
  );
  const billRow = (b: Bill) => (
    <button key={b.id} type="button" onClick={() => setEditing(b)} className={"mt-2 flex min-h-11 w-full items-start justify-between gap-3 pt-2 text-left text-sm " + LINE}>
      <span className="min-w-0"><span className="block break-words font-extrabold underline underline-offset-2">{b.name}</span><span className="block text-[12px]">{EVERY[b.every_months]}{b.every_months === 0 ? `, ${monthLabel(b.first_month.slice(0, 7))}` : b.last_month ? `, ${monthLabel(b.first_month.slice(0, 7), "short")} ${b.first_month.slice(0, 4)} to ${monthLabel(b.last_month.slice(0, 7), "short")} ${b.last_month.slice(0, 4)}` : b.first_month.slice(0, 7) > thisMonth ? `, starts ${monthLabel(b.first_month.slice(0, 7))}` : ""}</span></span>
      <span className="shrink-0 font-extrabold tabular-nums">{money(b.amount)}</span>
    </button>
  );
  const download = () => {
    const text = csv([["Month", "Jobs finished", "Money in", "Materials and job costs", "Gas", "Crew wages", "Salaries", "Bills", "Money out", "Left"], ...past.map((r) => [r.month, r.jobs, ...[r.in, r.materials, r.gas, r.crew, r.owners, r.bills, r.out, r.left].map((n) => Number(n.toFixed(2)))])]);
    void saveFile(new File([text], `Money by month ${isAll ? "all years" : year}.csv`, { type: "text/csv" })).catch(() => null);
  };

  if (bills === "off") return <GlassCard className="p-4 text-sm">Bills aren&apos;t set up in Supabase yet.</GlassCard>;
  return (
    <>
      {failed ? <div role="alert" className="text-sm font-extrabold">Couldn&apos;t load your bills and wages. Check your signal and pull down to try again.</div> : null}
      {!bills || !wages || !balances ? failed ? null : <Placeholder /> : (
        <>
          <GlassCard className="p-4">
            <div className="flex items-baseline justify-between gap-3"><div className="text-base font-black">Money in and out</div><div className={"text-[15px] font-black tabular-nums " + tone(total.left)}>{signed(total.left)}</div></div>
            {past.length ? (
              <>
                <Graph rows={rows} picked={on?.month ?? ""} onPick={setPicked} />
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                  {[{ label: "Money in", color: IN_COLOR }, ...[...OUT].reverse()].map((o) => <span key={o.label} className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5" style={{ background: o.color }} />{o.label}</span>)}
                </div>
              </>
            ) : <div className="mt-1 text-sm">{year} hasn&apos;t started yet.</div>}
          </GlassCard>
          {on && past.length ? (
            <GlassCard className="p-4">
              <div className="text-base font-black">{isAll ? on.month : monthLabel(on.month)}{on.month === thisMonth ? " so far" : ""}</div>
              {on.month > thisMonth && !isAll ? <div className="mt-1 text-sm">Not here yet. Bills due: {money(list.filter((b) => isDue(b, on.month)).reduce((n, b) => n + b.amount, 0))}</div> : detail(on)}
            </GlassCard>
          ) : null}
          <GlassCard className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div><div className="text-base font-black">Bills</div><div className="text-[13px]">{active.length ? `${money(aMonth)} a month on average` : "None yet"}</div></div>
              <PrimaryButton className="min-h-11 shrink-0" onClick={() => setEditing("new")}>Add a bill</PrimaryButton>
            </div>
            {active.map(billRow)}
            {old.length ? <details className="mt-3"><summary className="min-h-10 cursor-pointer text-[13px] font-extrabold">Stopped and past, {old.length}</summary>{old.map(billRow)}</details> : null}
          </GlassCard>
          <GasCard gas={gas.filter((g) => isAll || g.bought_on.startsWith(year))} names={new Map((paid?.jobs ?? []).map((b) => [b.id, b.name]))} onChanged={onChanged} />
          {owing.length ? (
            <GlassCard className="p-4">
              <div className="flex items-baseline justify-between gap-3"><div className="text-base font-black">Customers owe you</div><div className="text-[15px] font-black tabular-nums text-[rgb(255,214,10)]">{money(owing.reduce((n, b) => n + owedOn(b), 0))}</div></div>
              {owing.map((b) => <Link key={b.id} href={`/jobs/${encodeURIComponent(b.id)}`} className={"mt-2 flex min-h-11 items-start justify-between gap-3 pt-2 text-sm " + LINE}><span className="min-w-0 break-words font-extrabold underline underline-offset-2">{b.name}</span><span className="shrink-0 font-extrabold tabular-nums">{money(owedOn(b))}</span></Link>)}
            </GlassCard>
          ) : null}
          {past.length > 1 ? (
            <GlassCard className="p-4"><div className="text-base font-black">{isAll ? "All years" : `All of ${year}${year === today.slice(0, 4) ? " so far" : ""}`}</div>{detail(total)}</GlassCard>
          ) : null}
          <div className="px-1 text-[12px]">{paid ? "Money in is by the day you were paid. Jobs finished before you tracked payments count in the month they were finished. Materials count in the month the job was finished." : "Money in counts a job's full price in the month it was finished, not when they paid."}{noHours ? " Some months have finished jobs but no crew hours, so those look better than they were." : ""}</div>
          {past.length ? <SecondaryButton className="min-h-12 w-full" onClick={download}>Download as a spreadsheet</SecondaryButton> : null}
        </>
      )}
      {editing ? <BillForm key={editing === "new" ? "new" : editing.id} bill={editing === "new" ? null : editing} thisMonth={thisMonth} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void load(); }} /> : null}
    </>
  );
}
