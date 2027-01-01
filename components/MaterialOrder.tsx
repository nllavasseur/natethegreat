"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import type { ToDoJob } from "@/components/ToDo";
import { fetchDraft } from "@/lib/draftsStore";
import { amount, materialList, materialMessage, type MaterialLine, skuFor } from "@/lib/materialList";

const BUTTON = "grid min-h-12 place-items-center rounded-xl border text-[15px] font-extrabold ";

// A job's materials, ready to send to a supplier. onOrdered checks the task off. Without it, this asks for prices.
export default function MaterialOrder({ job, isOrdered = false, onOrdered, onContract, onClose }: { job: Pick<ToDoJob, "id" | "name" | "address">; isOrdered?: boolean; onOrdered?: () => Promise<boolean>; onContract?: () => void; onClose: () => void }) {
  const isQuote = !onOrdered;
  const title = isQuote ? "Price request" : "Material list";
  const [draft, setDraft] = React.useState<any>(null);
  const [state, setState] = React.useState<"loading" | "ok" | "failed">("loading");
  const [skipped, setSkipped] = React.useState<Set<string>>(new Set());
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // The whole quote: the calendar's own copy doesn't have materials.
  const load = React.useCallback(async () => {
    setState("loading");
    const res = await fetchDraft({ id: job.id });
    setDraft(res.ok ? res.draft : null);
    setState(res.ok && res.draft ? "ok" : "failed");
  }, [job.id]);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const { lines, leftOut } = React.useMemo(() => materialList(draft), [draft]);
  const keyOf = (l: MaterialLine) => `${l.name}|${l.unit}`;
  const picked = lines.filter((l) => !skipped.has(keyOf(l)));
  const address = String(draft?.projectAddress || job.address).trim();
  const text = materialMessage({ name: job.name, address, lines: picked, isQuote });
  const toggle = (key: string) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <Panel label={title} onClose={onClose}>
      <div className="text-lg font-black">{title}</div>
      <div className="break-words text-[15px] font-extrabold">{job.name}</div>
      <div className="break-words text-[13px]">{address || <span className="font-extrabold text-[rgb(255,214,10)]">No address saved</span>}</div>
      {state === "ok" && lines.length ? (
        <>
          <div className="mt-2 text-[12px] text-[rgba(255,255,255,.85)]">{isQuote ? "Uses the last saved version. Uncheck anything you don't need a price on." : "Uncheck anything you don't need to order."}</div>
          <div className="mt-1 min-h-0 overflow-y-auto overscroll-contain">
            {lines.map((l) => {
              const key = keyOf(l);
              const isOn = !skipped.has(key);
              return (
                <button key={key} type="button" role="checkbox" aria-checked={isOn} onClick={() => toggle(key)} className="flex min-h-11 w-full items-center gap-3 border-t border-[rgba(255,255,255,.16)] py-1.5 text-left text-sm">
                  <span aria-hidden="true" className={"grid h-6 w-6 shrink-0 place-items-center rounded border-2 text-base font-black leading-none " + (isOn ? "border-[rgb(31,200,120)] bg-[rgb(31,200,120)] text-black" : "border-[rgba(255,255,255,.75)]")}>{isOn ? "✓" : ""}</span>
                  <span className={"min-w-0 flex-1 break-words" + (isOn ? "" : " text-[var(--muted)] line-through")}>{l.name}{skuFor(l.name) ? <span className="block text-[12px]">SKU {skuFor(l.name)}</span> : null}</span>
                  <span className={"shrink-0 font-extrabold tabular-nums" + (isOn ? "" : " text-[var(--muted)]")}>{amount(l)}</span>
                </button>
              );
            })}
            {leftOut.length ? <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[12px] text-[rgba(255,255,255,.85)]">Left out: {leftOut.map((l) => `${l.name} (${amount(l)})`).join(", ")}</div> : null}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {picked.length ? (
              <>
                <a href={`sms:?&body=${encodeURIComponent(text)}`} className={BUTTON + "border-[rgba(31,200,120,.5)] bg-[rgb(31,77,58)]"}>Text</a>
                <a href={`mailto:?subject=${encodeURIComponent(`${title}: ${[job.name, address].filter(Boolean).join(", ")}`)}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`} className={BUTTON + "border-[rgba(31,200,120,.5)] bg-[rgb(31,77,58)]"}>Email</a>
                <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => setNote("Copied."), () => setNote("Couldn't copy. Try again."))} className={BUTTON + "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.1)]"}>Copy</button>
              </>
            ) : <div className="col-span-3 text-sm">Nothing is checked.</div>}
          </div>
        </>
      ) : (
        <div className="mt-3 text-sm">
          {state === "loading" ? "Loading…" : state === "failed" ? "Couldn't load the materials. Check your signal and try again." : "This quote has no materials listed."}
          {state === "failed" ? <SecondaryButton className="mt-2 min-h-11 w-full" onClick={() => void load()}>Try again</SecondaryButton> : null}
        </div>
      )}
      {note ? <div role="status" className="mt-2 text-[13px] font-extrabold">{note}</div> : null}
      {onOrdered ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <SecondaryButton className="min-h-11" onClick={onContract}>Open contract</SecondaryButton>
          <PrimaryButton
            className="min-h-11"
            disabled={busy || isOrdered}
            onClick={() => {
              setBusy(true);
              void onOrdered().then((ok) => {
                setBusy(false);
                if (ok) onClose();
                else setNote("That didn't save. Check your signal and try again.");
              });
            }}
          >
            {isOrdered ? "✓ Ordered" : busy ? "Saving…" : "Mark ordered"}
          </PrimaryButton>
        </div>
      ) : null}
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
