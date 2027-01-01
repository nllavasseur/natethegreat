"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { BUILDS, driveSizes, isForPricing, toMake, type DriveGate, type DriveKind } from "@/lib/driveGate";
import { drivePdf } from "@/lib/driveGatePdf";
import { drivePages } from "@/lib/driveGatePrint";
import { saveFile } from "@/lib/fileBundle";

// The fabricator's print: both pages, and a PDF to send. No prices on it, so the crew can open it too.
export default function DriveGatePrint({ gate, kind, job, onClose }: { gate: DriveGate; kind: DriveKind; job: { name: string; address: string; run: string; feet: number }; onClose: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState("");
  const [date] = React.useState(() => new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }));
  const sizes = driveSizes(toMake(gate), kind, job.feet);
  const isReady = !sizes.problems.length;
  const { name, address, run, feet } = job;
  const pages = React.useMemo(() => (isReady ? drivePages(gate, kind, { name, address, run, feet, date }) : []), [address, date, feet, gate, isReady, kind, name, run]);
  const isPricing = isForPricing(gate);
  const title = `Driveway gate ${isPricing ? "for pricing" : "print"}${name ? `, ${name}` : ""}${run ? `, ${run}` : ""}`;
  // Made ahead: a phone's share menu only opens right after a tap.
  React.useEffect(() => {
    if (!pages.length) return;
    let stopped = false;
    void drivePdf(pages, title).then((f) => !stopped && setFile(f), () => !stopped && setError("The PDF couldn't be made. Close this and try again."));
    return () => {
      stopped = true;
    };
  }, [pages, title]);
  const send = async () => {
    if (!file) return;
    setError("");
    try {
      await saveFile(file);
    } catch (e: any) {
      if (e?.name !== "AbortError") setError("That didn't open. Try again.");
    }
  };
  return (
    <Panel label="Fabricator print" onClose={onClose}>
      <div className="text-lg font-black">Fabricator print</div>
      <div className="break-words text-[13px]">{[name, run && `Run ${run}`, `${BUILDS[gate.build].name} ${kind === "double" ? "double" : "single"} gate`].filter(Boolean).join(", ")}</div>
      <div className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
        {isReady ? (
          <>
            {isPricing ? <div role="status" className="mb-2 rounded-xl border border-[rgba(255,120,120,.6)] bg-[rgb(82,34,30)] px-3 py-2 text-[13px] font-extrabold">For pricing only. It says DO NOT CUT until you type the post to post size in Details.</div> : null}
            {sizes.warnings.map((w) => <div key={w} role="status" className="mb-2 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{w}</div>)}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pages.map((src, i) => <img key={i} src={src} alt={`Print page ${i + 1}`} className="mb-3 block w-full rounded-lg bg-white" />)}
          </>
        ) : (
          <div role="alert" className="text-[14px] font-extrabold text-[rgb(255,214,10)]">This needs a few more sizes first:{sizes.problems.map((p) => <div key={p} className="mt-1">{p}</div>)}</div>
        )}
      </div>
      {error ? <div role="alert" className="mt-2 text-[13px] font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      {isReady ? <PrimaryButton className="mt-2 min-h-12" disabled={!file} onClick={() => void send()}>{file ? "Send print" : error ? "Send print" : "Making the PDF…"}</PrimaryButton> : null}
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
