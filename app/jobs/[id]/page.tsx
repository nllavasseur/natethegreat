"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React from "react";
import { askedFor, doneAsking } from "@/lib/openFrom";
import { keepAligned } from "@/lib/quotesPlace";
import { createPortal } from "react-dom";
import { GatePostsCard } from "@/components/GatePosts";
import { JobSpecsCard } from "@/components/JobSpecs";
import DigTickets from "@/components/DigTickets";
import AddJobFile, { FILE_KINDS, fileTitle } from "@/components/AddJobFile";
import JobBillMenu from "@/components/JobBillMenu";
import { PaymentsCard } from "@/components/Payments";
import PullToRefresh from "@/components/PullToRefresh";
import SwipeBar from "@/components/SwipeBar";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { markCalendarReturn } from "@/lib/calendarPlace";
import { ContractsCard } from "@/components/ContractActions";
import { WarrantyCard } from "@/components/WarrantyRequests";
import { CONTRACTS_CHANGED } from "@/lib/contracts";
import { fetchDraft } from "@/lib/draftsStore";
import { saveFile } from "@/lib/fileBundle";
import { GasRow } from "@/components/AddGas";
import { fetchGas, gasTotal, type Gas } from "@/lib/gas";
import { fetchInstallPhotos, type InstallPhoto } from "@/lib/installPhotos";
import { jobBundle } from "@/lib/jobBundle";
import { fetchJobCosts, fetchJobFiles, fileError, leaveOutJob, removeJobFile, saveJobCost, type FileKind, type JobCosts, type JobFile } from "@/lib/jobFiles";
import { COSTS, howLong, jobMoney, jobSize, jobStyle, partHours, perFor, type CostKind } from "@/lib/jobReport";
import { money } from "@/lib/money";
import { fetchJobTime, type JobTime } from "@/lib/officeTime";
import { clockTime, dayName, dayOf, duration, msOf } from "@/lib/timeMath";

const LINE = "border-t border-[rgba(255,255,255,.2)]";

function CostRow({ c, saved, store, onSave }: { saved: number | null; store: number; c: ReturnType<typeof jobMoney>["costs"][number]; onSave: (amount: number | null) => Promise<string> }) {
  const shown = c.from === "typed" ? String(c.cost) : "";
  const [typed, setTyped] = React.useState(shown);
  const [state, setState] = React.useState("");
  const amount = typed.trim() ? Number(typed) : null;
  const isValid = amount === null || (Number.isFinite(amount) && amount >= 0);
  const save = async (value: number | null) => {
    setState("saving");
    setState(await onSave(value));
  };
  return (
    <div className={"py-2 " + LINE}>
      <div className="flex items-center gap-2">
        <label htmlFor={`cost-${c.kind}`} className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold">{c.label}</span>
          <span className="block text-[12px] text-[var(--muted)]">{c.from === "typed" && c.added ? `${money(c.cost - c.added)} you typed, plus ${money(c.added)} added since` : { typed: "What you paid", store: "Store price from the quote, for now", receipts: "From your expenses", none: "Nothing yet" }[c.from]}</span>
        </label>
        <div className="flex h-10 w-[112px] shrink-0 items-center rounded-lg border border-[rgba(255,255,255,.2)] bg-[rgba(0,0,0,.2)] px-2">
          <span className="text-sm text-[var(--muted)]">$</span>
          <input id={`cost-${c.kind}`} type="number" inputMode="decimal" min={0} step="any" value={typed} placeholder={c.cost.toFixed(2)} onChange={(e) => setTyped(e.target.value)} className="min-w-0 flex-1 px-1 text-right text-[16px] font-bold outline-none" style={{ WebkitAppearance: "none", appearance: "none", background: "transparent", border: 0, boxShadow: "none" }} />
        </div>
        {typed !== shown ? <PrimaryButton className="min-h-10 shrink-0 !px-3" aria-label={`Save ${c.label}`} disabled={!isValid || state === "saving"} onClick={() => void save(amount)}>{state === "saving" ? "Saving…" : "Save"}</PrimaryButton> : null}
      </div>
      {saved == null ? null : (
        <div className={"mt-1 text-[13px] font-extrabold " + (saved < 0 ? "text-[rgb(255,214,10)]" : "text-[rgb(150,240,190)]")}>
          {saved < 0 ? `${money(-saved)} over` : `You saved ${money(saved)} off`} the {money(store)} store price{store > 0 ? ` (${Math.abs((saved / store) * 100).toFixed(1)}%)` : ""}
        </div>
      )}
      {c.from !== "typed" && c.receipt && c.receipt !== c.cost ? <button type="button" disabled={state === "saving"} onClick={() => void save(c.receipt)} className="min-h-10 text-[13px] font-extrabold underline underline-offset-2">Expenses add up to {money(c.receipt)}. Use that</button> : null}
      {state && state !== "saving" ? <div role="alert" className="text-[12px] font-extrabold text-[rgb(255,170,170)]">{state}</div> : null}
    </div>
  );
}

export default function JobFilePage() {
  const id = decodeURIComponent(String(useParams<{ id: string }>().id || ""));
  const [draft, setDraft] = React.useState<any>(null);
  const [time, setTime] = React.useState<JobTime | null>(null);
  const [costs, setCosts] = React.useState<JobCosts | null>(null);
  const [files, setFiles] = React.useState<JobFile[] | "off" | null>(null);
  const [photos, setPhotos] = React.useState<InstallPhoto[] | null>(null);
  const [gas, setGas] = React.useState<Gas[]>([]);
  const [failed, setFailed] = React.useState(false);
  const [adding, setAdding] = React.useState<FileKind | null>(null);
  const [message, setMessage] = React.useState("");
  const [step, setStep] = React.useState("");
  const [made, setMade] = React.useState<{ file: File; missing: number } | null>(null);

  const router = useRouter();
  const [portalReady, setPortalReady] = React.useState(false);
  React.useEffect(() => {
    // Back on the calendar, the same day opens again.
    if (new URLSearchParams(window.location.search).get("from") === "calendar") markCalendarReturn();
    const t = window.setTimeout(() => setPortalReady(true), 0);
    return () => window.clearTimeout(t);
  }, []);
  // From a notification: straight to that part, once it has loaded.
  React.useEffect(() => {
    const part = askedFor("show");
    if (!part) return;
    doneAsking();
    return keepAligned(() => document.querySelector(`[data-show="${CSS.escape(part)}"]`)?.scrollIntoView({ block: "start" }), 6000);
  }, []);
  // The page before this one keeps its own place. Opened straight from a link, there isn't one.
  const goBack = React.useCallback(() => (window.history.length > 1 ? window.history.back() : router.push("/quotes")), [router]);
  const back = React.useMemo(() => ({ href: "/quotes", label: "Back", go: goBack }), [goBack]);

  const load = React.useCallback(async () => {
    const [d, t, c, f, p, g] = await Promise.all([fetchDraft({ id }), fetchJobTime(id), fetchJobCosts(id), fetchJobFiles(id).catch(() => null), fetchInstallPhotos(id), fetchGas().catch(() => null)]);
    setFailed(!d.ok || !d.draft || !t || !f || !p || !g);
    if (g) setGas(g === "off" ? [] : g.filter((x) => x.job_id === id));
    if (d.ok && d.draft) setDraft(d.draft);
    if (t) setTime(t);
    if (c) setCosts(c);
    if (f) setFiles(f);
    if (p) setPhotos(p);
    setMade(null);
  }, [id]);
  React.useEffect(() => {
    const again = () => void load();
    const t = window.setTimeout(again, 0);
    // A contract just signed gets filed while this is open.
    window.addEventListener(CONTRACTS_CHANGED, again);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(CONTRACTS_CHANGED, again);
    };
  }, [load]);

  const name = String(draft?.customerName || draft?.title || draft?.projectAddress || "Job").trim();
  const fileList = Array.isArray(files) ? files : [];
  const isReady = Boolean(draft && time && files && photos);
  const receipts: Partial<Record<CostKind, number>> = {};
  const since: Partial<Record<CostKind, number>> = {};
  for (const f of fileList) {
    if (!f.cost_kind || f.amount == null) continue;
    receipts[f.cost_kind] = (receipts[f.cost_kind] ?? 0) + f.amount;
    const typedAt = costs?.typed_at[f.cost_kind];
    if (typedAt && Date.parse(f.created_at) > Date.parse(typedAt)) since[f.cost_kind] = (since[f.cost_kind] ?? 0) + f.amount;
  }
  const noWage = (time?.rows ?? []).filter((r) => r.cost == null).map((r) => r.name);
  const m = draft && time ? jobMoney({ draft, paid: costs?.paid ?? {}, receipts, since, gas: gasTotal(gas), wages: time.rows.reduce((n, r) => n + (r.cost ?? 0), 0), hours: time.rows.reduce((n, r) => n + r.hours, 0), noWage: noWage.length > 0 }) : null;
  const size = jobSize(draft);
  const days = [...new Set((time?.entries ?? []).map((e) => dayOf(e.in_at)))];
  const isDone = draft?.status === "complete";

  const make = async () => {
    setStep("Starting…");
    setMessage("");
    try {
      setMade(await jobBundle({ id, name, draft, time: time!, money: m!, files: fileList, photos: photos!, gas }, setStep));
    } catch {
      setMessage("Couldn't make the file. Try again.");
    }
    setStep("");
  };

  return (
    <div className="vf-sharp space-y-4 pb-[calc(env(safe-area-inset-bottom)+136px)]">
      <PullToRefresh onRefresh={load} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words !text-xl font-black !normal-case !tracking-tight">{draft ? name : "Job file"}</h1>
          {draft ? <div className="text-[13px]">{[jobStyle(draft), `${size.feet} ft`, isDone ? "Complete" : ""].filter(Boolean).join(" · ")}</div> : null}
        </div>
        {draft ? (
          <div className="flex shrink-0 items-center gap-2">
            <Link href={`/estimates?draft=${encodeURIComponent(id)}`}><SecondaryButton className="min-h-11 whitespace-nowrap">Edit quote</SecondaryButton></Link>
            <JobBillMenu job={{ id, name }} refreshKey={draft} isSold={String(draft.status) === "sold"} />
          </div>
        ) : null}
      </div>
      {failed ? <div role="alert" className="text-sm font-extrabold">Some of this couldn&apos;t load. Check your signal and pull down to try again.</div> : null}
      {!draft && !failed ? <div className="text-sm">Loading…</div> : null}
      {message ? <div role="alert" className="text-sm font-extrabold">{message}</div> : null}

      {draft ? (
        <>
          <GlassCard className="p-4">
            <div className="text-base font-black">Expenses and files</div>
            {files === "off" ? <div className="mt-1 text-sm">This isn&apos;t set up in Supabase yet.</div> : (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(Object.keys(FILE_KINDS) as FileKind[]).map((k) => <SecondaryButton key={k} className="min-h-11" onClick={() => setAdding(k)}>{FILE_KINDS[k].add}</SecondaryButton>)}
                </div>
                {fileList.map((f) => (
                  <div key={f.id} className={"mt-2 flex items-start justify-between gap-3 pt-2 text-sm " + LINE}>
                    <div className="min-w-0">
                      <div className="break-words font-extrabold">
                        {f.src ? <a href={f.src} target="_blank" rel="noreferrer" className="underline underline-offset-2">{fileTitle(f)}{f.label ? `: ${f.label}` : ""}</a> : `${fileTitle(f)}${f.label ? `: ${f.label}` : ""}`}
                      </div>
                      <div className="text-[12px]">{[f.amount == null ? "" : `${money(f.amount)}${f.cost_kind ? ` for ${COSTS[f.cost_kind].toLowerCase()}` : ""}`, `${f.added_by_name}, ${dayName(dayOf(f.created_at))}`].filter(Boolean).join(" · ")}</div>
                    </div>
                    <button
                      type="button"
                      className="min-h-10 shrink-0 text-[13px] font-extrabold underline underline-offset-2"
                      onClick={() => {
                        if (!window.confirm(`Delete this ${fileTitle(f).toLowerCase()}? It can't be brought back.`)) return;
                        setMessage("");
                        void removeJobFile(f).then(load, (e) => setMessage(fileError(e)));
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </>
            )}
          </GlassCard>

          <JobSpecsCard draft={draft} />
      <GatePostsCard draft={draft} />

          <div data-show="contract" className="scroll-mt-32 empty:hidden"><ContractsCard jobId={id} signHref={`/estimates/contract?draft=${encodeURIComponent(id)}&sign=1`} files={fileList} to={{ name: String(draft.customerName || ""), phone: String(draft.phoneNumber || ""), email: String(draft.email || ""), total: Number(draft.totals?.total) || 0, was: null }} /></div>

          <div data-show="warranty" className="scroll-mt-32 empty:hidden"><WarrantyCard jobId={id} /></div>

          <div data-show="payments" className="scroll-mt-32 empty:hidden"><PaymentsCard job={{ id, name }} refreshKey={draft} /></div>

          {m && time ? (
            <GlassCard className="p-4">
              <div className="text-base font-black">Money{isDone ? "" : " so far"}</div>
              <div className="mt-1 text-[13px] font-extrabold">What you charged</div>
              <div className="mt-2 grid gap-1 text-sm">
                {m.charged.filter(([, v]) => v).map(([l, v]) => <div key={l} className="flex justify-between gap-3"><span>{l}</span><span className="shrink-0 tabular-nums">{v < 0 ? `-${money(-v)}` : money(v)}</span></div>)}
                <div className={"flex justify-between gap-3 pt-2 text-base font-black " + LINE}><span>Customer price</span><span className="tabular-nums">{money(m.price)}</span></div>
              </div>
              <div className="mt-4 text-[13px] font-extrabold">What it cost you</div>
              {files === "off" || !costs ? null : <div className="text-[12px] text-[var(--muted)]">Your markup isn&apos;t in here. Type in what you really paid for materials, after your discount. After that, any expense you add goes on top. The rest is $0 until you add a cost or an expense.</div>}
              <div className="mt-2">
                {m.costs.map((c) => <CostRow key={`${c.kind} ${c.from} ${c.cost}`} c={c} store={m.store} saved={c.kind === "materials" ? m.saved : null} onSave={(v) => saveJobCost(id, c.kind, v).then(async () => (await load(), ""), fileError)} />)}
                {gas.length ? (
                  <div className={"py-3 text-sm " + LINE}>
                    <div className="flex justify-between gap-3 font-extrabold"><span>Gas</span><span className="tabular-nums">{money(m.gas)}</span></div>
                    <details><summary className="min-h-10 cursor-pointer py-2 text-[12px]">{gas.length} fill-up{gas.length === 1 ? "" : "s"}</summary>{gas.map((g) => <GasRow key={g.id} g={g} note="" onChanged={() => void load()} />)}</details>
                  </div>
                ) : null}
                <div className={"flex justify-between gap-3 py-3 text-sm " + LINE}>
                  <div className="min-w-0"><span className="font-extrabold">Wages</span><span className="block text-[12px] text-[var(--muted)]">{m.hours ? `${howLong(m.hours)} on the clock` : "No one clocked in to this job"}</span>{(time?.rows ?? []).filter((r) => r.isSalaried && r.cost).map((r) => <span key={r.user_id} className="block text-[12px]">{money(r.cost!)} is {r.name}&apos;s salary, {howLong(r.hours)} at {money(r.cost! / r.hours)} an hour</span>)}</div>
                  <div className="font-extrabold tabular-nums">{money(m.wages)}</div>
                </div>
              </div>
              <div className={"flex items-baseline justify-between gap-3 pt-3 text-xl font-black " + LINE}>
                <span>{isDone ? "Profit" : "Profit so far"}</span>
                <span className={"tabular-nums " + (m.profit < 0 ? "text-[rgb(255,140,140)]" : "text-[rgb(150,240,190)]")}>{money(m.profit)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[13px]"><span>{m.margin.toFixed(1)}% of the price</span><span>{m.hours ? `${money(m.profit / m.hours)} for each man-hour` : ""}</span></div>
              {!m.hours || noWage.length ? <div className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">{!m.hours ? "This is too high: no labor is counted yet." : `This is too high: ${noWage.join(" and ")} ${noWage.length === 1 ? "has" : "have"} no hourly wage in Payroll setup.`}</div> : null}
              {m.costs[0].from === "store" ? <div className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">Materials are at store price until you type in what you paid.</div> : null}
              <div className="mt-2 text-[12px] text-[var(--muted)]">Before payroll taxes, insurance and other overhead.</div>
            </GlassCard>
          ) : null}

          {time ? (
            <GlassCard className="p-4">
              <div className="text-base font-black">Time on this job</div>
              {time.entries.length ? (
                <>
                  <div className="mt-2 grid gap-1 text-sm">
                    {partHours(time.rows).map(([task, n]) => {
                      const per = perFor(task);
                      const by = per ? per.size(size) : 0;
                      return (
                        <div key={task} className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 break-words font-extrabold">{task || "No part picked"}</span>
                          <span className="shrink-0 text-right tabular-nums">{by ? <span className="mr-2 text-[12px] text-[var(--muted)]">{howLong(n / by)} {per!.label}</span> : null}<b>{howLong(n)}</b></span>
                        </div>
                      );
                    })}
                    <div className={"flex justify-between gap-3 pt-2 text-base font-black " + LINE}><span>Total</span><span className="tabular-nums">{howLong(m?.hours ?? 0)}</span></div>
                  </div>
                  <details className="mt-3">
                    <summary className="min-h-10 cursor-pointer text-sm font-extrabold">Time sheet, {days.length} day{days.length === 1 ? "" : "s"}</summary>
                    {days.map((d) => (
                      <div key={d} className={"py-2 " + LINE}>
                        <div className="text-[13px] font-extrabold">{dayName(d)}</div>
                        {time.entries.filter((e) => dayOf(e.in_at) === d).map((e) => (
                          <div key={e.id} className="mt-1 flex justify-between gap-3 text-[13px]">
                            <span className="min-w-0 break-words">{e.name}{e.task ? `: ${e.task}` : ""}<span className="block text-[12px] text-[var(--muted)]">{clockTime(e.in_at)} – {e.out_at ? clockTime(e.out_at) : "now"}</span></span>
                            <span className="shrink-0 tabular-nums">{duration(msOf(e, Date.now()))}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </details>
                  {costs && isDone ? (
                    <label className={"mt-2 flex min-h-11 items-center gap-3 pt-2 text-[13px] " + LINE}>
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0"
                        checked={costs.left_out}
                        onChange={(e) => {
                          setMessage("");
                          void leaveOutJob(id, e.target.checked).then(load, (err) => setMessage(fileError(err)));
                        }}
                      />
                      Leave this job out of the averages
                    </label>
                  ) : null}
                </>
              ) : <div className="mt-1 text-sm">No one has clocked in to this job.</div>}
              <Link href="/totals?view=times" className="mt-2 inline-block py-2 text-[13px] font-extrabold underline underline-offset-2">Totals and analytics for every job</Link>
            </GlassCard>
          ) : null}

          <DigTickets jobId={id} isOffice frame={(list) => <GlassCard className="p-4"><div className="mb-2 text-base font-black">Dig tickets</div>{list}</GlassCard>} />

          <GlassCard className="p-4">
            <div className="text-base font-black">Save it all</div>
            <div className="mt-1 text-[13px]">One zip file with the contract, a report with the money and hours, receipts, signed papers and every photo.</div>
            {made ? (
              <>
                <PrimaryButton className="mt-3 min-h-12 w-full" onClick={() => void saveFile(made.file).catch((e) => e?.name !== "AbortError" && setMessage("Couldn't save it. Try again."))}>Save {made.file.name} ({Math.max(0.1, made.file.size / 1_048_576).toFixed(1)} MB)</PrimaryButton>
                {made.missing ? <div role="alert" className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">{made.missing} file{made.missing === 1 ? "" : "s"} couldn&apos;t be added. Pull down to refresh, then make it again.</div> : null}
              </>
            ) : <PrimaryButton className="mt-3 min-h-12 w-full" disabled={!isReady || Boolean(step)} onClick={() => void make()}>{step || "Make the file"}</PrimaryButton>}
          </GlassCard>
        </>
      ) : null}

      {adding ? (
        <AddJobFile
          job={{ id, name }}
          kind={adding}
          onClose={() => {
            setAdding(null);
            void load();
          }}
          onDone={() => {
            setAdding(null);
            void load();
          }}
        />
      ) : null}
      {portalReady
        ? createPortal(
            <div className="vf-sharp fixed bottom-0 left-0 right-0 z-50 transform-gpu will-change-transform isolate" aria-label="Job file actions">
              <div className="mx-auto max-w-[980px] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
                <SwipeBar page="/quotes" back={back}>
                  <div className="mx-auto grid w-full max-w-[560px]">
                    <button type="button" onClick={goBack} className="min-h-12 rounded-2xl border border-[rgba(255,255,255,.22)] bg-[rgba(255,255,255,.10)] px-3 text-[15px] font-black">Back</button>
                  </div>
                </SwipeBar>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
