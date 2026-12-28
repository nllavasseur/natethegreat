"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { addGas, fetchGas, gasError, gasPhoto, gasPlace, removeGas, type Gas } from "@/lib/gas";
import { money } from "@/lib/money";
import { fetchJobOptions, type JobOption } from "@/lib/officeTime";
import { dayName, dayOf } from "@/lib/timeMath";

const ESTIMATES = "estimates";
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px] outline-none";

export function GasRow({ g, note, onChanged }: { g: Gas; note: string; onChanged: () => void }) {
  const [error, setError] = React.useState("");
  // Ready before the tap, or an iPhone blocks the new tab.
  const [src, setSrc] = React.useState("");
  React.useEffect(() => {
    let stopped = false;
    if (g.path) void gasPhoto(g.path).then((link) => !stopped && setSrc(link), () => null);
    return () => {
      stopped = true;
    };
  }, [g.path]);
  return (
    <div className="flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.2)] py-1 text-[13px]">
      <div className="min-w-0 py-1"><span className="font-extrabold">{money(g.amount)}</span> <span className="break-words">{[dayName(g.bought_on), note, g.added_by_name].filter(Boolean).join(" · ")}</span>{src ? <> · <a href={src} target="_blank" rel="noreferrer" className="font-extrabold underline underline-offset-2">Receipt</a></> : null}{error ? <div role="alert" className="font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}</div>
      <button type="button" className="min-h-10 shrink-0 font-extrabold underline underline-offset-2" onClick={() => window.confirm(`Delete this ${money(g.amount)} of gas?`) && void removeGas(g).then(onChanged, (e) => setError(gasError(e)))}>Delete</button>
    </div>
  );
}

// job: the one they're clocked in to, if any. jobs: what's on the calendar.
export default function AddGas({ job, jobs, isEstimating, onClose }: { isEstimating: boolean; job: { id: string; name: string } | null; jobs: Array<{ id: string; name: string }>; onClose: (isSaved: boolean) => void }) {
  const [amount, setAmount] = React.useState("");
  const [jobId, setJobId] = React.useState(job?.id ?? (isEstimating ? ESTIMATES : ""));
  const [boughtOn, setBoughtOn] = React.useState(() => dayOf(Date.now()));
  // Finished ones too, to name the last few fill-ups.
  const [known, setKnown] = React.useState<JobOption[]>([]);
  const [recent, setRecent] = React.useState<Gas[]>([]);
  const [photo, setPhoto] = React.useState<{ file: File; src: string } | null>(null);
  React.useEffect(() => () => void (photo && URL.revokeObjectURL(photo.src)), [photo]);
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
      void fetchJobOptions().then(setKnown, () => null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);
  const options = job && !jobs.some((j) => j.id === job.id) ? [job, ...jobs] : jobs;
  const cost = Number(amount);
  const canSave = amount.trim() !== "" && Number.isFinite(cost) && cost > 0 && cost <= 10000 && Boolean(boughtOn);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await addGas({ amount: cost, boughtOn, jobId: jobId && jobId !== ESTIMATES ? jobId : null, forEstimates: jobId === ESTIMATES, photo: photo?.file ?? null });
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
        <label className="grid gap-1 text-[13px] font-extrabold">What for?
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} className={FIELD}>
            <option value="">Company</option>
            <option value={ESTIMATES}>Estimates</option>
            {options.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-3">
          <label className={"relative grid min-h-14 min-w-0 flex-1 place-items-center rounded-xl border border-dashed border-[rgba(255,255,255,.45)] px-3 text-center text-[15px] font-extrabold" + (busy ? " opacity-50" : "")}>
            {photo ? "Change photo" : "Receipt photo (optional)"}
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              aria-label="Receipt photo"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPhoto({ file, src: URL.createObjectURL(file) });
                e.target.value = "";
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          {photo ? (
            <span className="relative h-14 w-14 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.src} alt="Receipt" className="h-full w-full rounded-xl object-cover" />
              <button type="button" aria-label="Remove photo" disabled={busy} onClick={() => setPhoto(null)} className="absolute right-0 top-0 grid h-8 w-8 place-items-center rounded-full border border-white bg-black text-base font-black leading-none">×</button>
            </span>
          ) : null}
        </div>
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={() => onClose(false)}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !canSave}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
        {recent.length ? <div><div className="mb-1 text-[13px] font-extrabold">Last few</div>{recent.map((g) => <GasRow key={g.id} g={g} note={g.job_id ? [...options, ...known].find((j) => j.id === g.job_id)?.name ?? "A job" : gasPlace(g)} onChanged={() => void load()} />)}</div> : null}
      </form>
    </Panel>
  );
}
