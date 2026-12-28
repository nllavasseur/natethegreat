"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { addJobFile, fileError, type FileKind } from "@/lib/jobFiles";
import { COSTS, type CostKind } from "@/lib/jobReport";

export const FILE_KINDS: Record<FileKind, { add: string; one: string }> = {
  receipt: { add: "Add expense", one: "Receipt" },
  dig: { add: "Dig ticket #", one: "Dig ticket" },
  contract: { add: "Signed contract", one: "Signed contract" },
  other: { add: "Other file", one: "File" }
};

// An expense doesn't need a photo.
export const fileTitle = (f: { kind: FileKind; path: string | null }) => (f.kind === "receipt" && !f.path ? "Expense" : FILE_KINDS[f.kind].one);

export default function AddJobFile({ job, kind, onDone, onClose }: { job: { id: string; name: string }; kind: FileKind; onDone: () => void; onClose: () => void }) {
  const [files, setFiles] = React.useState<File[]>([]);
  const [label, setLabel] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [costKind, setCostKind] = React.useState<CostKind>("materials");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const isDig = kind === "dig";
  const isReceipt = kind === "receipt";
  const title = isReceipt ? "Add expense" : FILE_KINDS[kind].one;
  const cost = amount.trim() ? Number(amount) : null;
  const canSave = (isDig ? Boolean(label.trim()) : files.length > 0 || (isReceipt && cost !== null && cost > 0)) && (cost === null || (Number.isFinite(cost) && cost >= 0));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const left = files.length ? [...files] : [null];
    let isFirst = files.length === 0 || !saved;
    try {
      while (left.length) {
        // A receipt in several photos counts its amount once.
        await addJobFile(job.id, { kind, file: left[0], label: label.trim() || (isReceipt && !left[0] ? COSTS[costKind] : ""), amount: isReceipt && isFirst ? cost : null, costKind: isReceipt ? costKind : null });
        isFirst = false;
        setSaved(true);
        left.shift();
        setFiles(left.filter((f) => f !== null));
      }
      onDone();
    } catch (err) {
      setBusy(false);
      setError(fileError(err));
    }
  };
  // Some of several went through before one failed.
  const [saved, setSaved] = React.useState(false);

  return (
    <Panel label={title} onClose={() => !busy && onClose()}>
      <form onSubmit={(e) => void save(e)} className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto overscroll-contain">
        <div>
          <div className="text-lg font-black">{title}</div>
          <div className="break-words text-[13px]">{job.name}</div>
        </div>
        {isDig ? <label className="grid gap-1 text-[13px] font-extrabold">Ticket number<Input autoFocus required maxLength={200} autoCorrect="off" value={label} onChange={(e) => setLabel(e.target.value)} /></label> : null}
        {isReceipt ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Cost<Input autoFocus={isReceipt} type="number" inputMode="decimal" min={0} step="any" placeholder="$" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
              <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">What for
                <select value={costKind} onChange={(e) => setCostKind(e.target.value as CostKind)} className="min-h-11 w-full min-w-0 rounded-xl border bg-[rgb(28,38,32)] px-3 text-[16px]">
                  {Object.entries(COSTS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                </select>
              </label>
            </div>
            <label className="grid gap-1 text-[13px] font-extrabold">What or where (optional)<Input maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Lowe's" /></label>
          </>
        ) : kind === "other" ? <label className="grid gap-1 text-[13px] font-extrabold">What is it? (optional)<Input maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} /></label> : null}
        <label className="grid min-h-14 cursor-pointer place-items-center rounded-xl border border-dashed border-[rgba(255,255,255,.4)] bg-[rgba(255,255,255,.07)] px-3 py-2 text-center text-[15px] font-extrabold">
          <span className="min-w-0 max-w-full break-words">{files.length ? files.map((f) => f.name).join(", ") : isReceipt ? "Receipt photo or PDF (optional)" : isDig ? "Add a photo or PDF (optional)" : "Take a photo or pick a file"}</span>
          <input type="file" multiple accept="image/*,application/pdf" className="sr-only" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy || !canSave}>{busy ? "Saving…" : "Save"}</PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}
