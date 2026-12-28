"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { addGas, fetchGas, gasError, removeGas, type Gas } from "@/lib/gas";
import { money } from "@/lib/money";
import { fetchJobOptions, type JobOption } from "@/lib/officeTime";
import { dayName, dayOf } from "@/lib/timeMath";

const FIELD = "min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px] outline-none";

export function GasRow({ g, note, onChanged }: { g: Gas; note: string; onChanged: () => void }) {
  const [error, setError] = React.useState("");
  return (
    <div className="flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.2)] py-1 text-[13px]">
      <div className="min-w-0 py-1"><span className="font-extrabold">{money(g.amount)}</span> <span className="break-words">{[dayName(g.bought_on), note, g.added_by_name].filter(Boolean).join(" · ")}</span>{error ? <div role="alert" className="font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}</div>
      <button type="button" className="min-h-10 shrink-0 font-extrabold underline underline-offset-2" onClick={() => window.confirm(`Delete this ${money(g.amount)} of gas?`) && void removeGas(g.id).then(onChanged, (e) => setError(gasError(e)))}>Delete</button>
    </div>
  );
}

// job: the one they're clocked in to, if any.
export default function AddGas({ job, onClose }: { job: { id: string; name: string } | null; onClose: (isSaved: boolean) => void }) {
  const [amount, setAmount] = React.useState("");
  const [jobId, setJobId] = React.useState(job?.id ?? "");
  const [boughtOn, setBoughtOn] = React.useState(() => dayOf(Date.now()));
  const [jobs, setJobs] = React.useState<JobOption[]>([]);
  const [recent, setRecent] = React.useState<Gas[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    const list = await fetchGas().catch(() => null);
    if (list === "off") setError("Gas isn't set up in Supabase yet.");
    else if (list) setRecent(list.slice(0, 5));
  }, []);
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
      void fetchJobOptions().then(setJobs, () => null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);
  const options = job && !jobs.some((j) => j.id === job.id) ? [{ id: job.id, name: job.name, address: "" }, ...jobs] : jobs;
  const cost = Number(amount);
  const canSave = amount.trim() !== "" && Number.isFinite(cost) && cost > 0 && cost <= 10000 && Boolean(boughtOn);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await addGas({ amount: cost, boughtOn, jobId: jobId || null });
      onClose(true);
    } catch (err) {
      setBusy(false);
      setError(gasError(err));
    }
  };
  return (
    <Panel label="Add gas" onClose={() => !busy && onClose(false)}>
      <form onSubmit={(e) => void save(e)} className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto overscroll-contain">
        <div className="text-lg font-black">Add gas</div>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Cost<Input autoFocus required type="number" inputMode="decimal" min={0} step="any" placeholder="$" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Day<input required type="date" value={boughtOn} onChange={(e) => setBoughtOn(e.target.value)} className={FIELD} style={{ WebkitAppearance: "none", appearance: "none" }} /></label>
        </div>
        <label className="grid gap-1 text-[13px] font-extrabold">What job?
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} className={FIELD}>
            <option value="">No job, just the business</option>
            {options.map((j) => <option key={j.id} value={j.id}>{j.name}{j.address ? `, ${j.address}` : ""}</option>)}
          </select>
        </label>
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={() => onClose(false)}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !canSave}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
        {recent.length ? <div><div className="mb-1 text-[13px] font-extrabold">Last few</div>{recent.map((g) => <GasRow key={g.id} g={g} note={g.job_id ? options.find((j) => j.id === g.job_id)?.name ?? "A job" : "No job"} onChanged={() => void load()} />)}</div> : null}
      </form>
    </Panel>
  );
}
