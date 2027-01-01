"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { chainGateSizes, chainGateTitle, type ChainGate } from "@/lib/chainGate";
import { chainGatePages } from "@/lib/chainGatePrint";
import { BUILDS, driveSizes, isForPricing, toMake, type DriveGate, type DriveKind } from "@/lib/driveGate";
import { drivePdf } from "@/lib/driveGatePdf";
import { drivePages, type PrintJob } from "@/lib/driveGatePrint";
import { saveFile } from "@/lib/fileBundle";

type Job = { name: string; address: string; run: string; feet: number };
export default function DriveGatePrint({ gate, kind, job, onClose }: { gate: DriveGate; kind: DriveKind; job: Job; onClose: () => void }) {
  const sizes = driveSizes(toMake(gate), kind, job.feet);
  const draw = React.useCallback((j: PrintJob) => drivePages(gate, kind, j), [gate, kind]);
  return <GatePrint draw={draw} about={`${BUILDS[gate.build].name} ${kind === "double" ? "double" : "single"} gate`} what="Driveway gate" problems={sizes.problems} warnings={sizes.warnings} isPricing={isForPricing(gate)} job={job} onClose={onClose} />;
}
export function ChainGatePrint({ gate, kind, fence, mesh, job, onClose }: { gate: ChainGate; kind: DriveKind; fence: number; mesh: string; job: Job; onClose: () => void }) {
  const sizes = chainGateSizes(gate, kind, fence, job.feet);
  const draw = React.useCallback((j: PrintJob) => chainGatePages(gate, kind, fence, mesh, j), [fence, gate, kind, mesh]);
  return <GatePrint draw={draw} about={`${chainGateTitle(gate, kind)}, chain link`} what={gate.type === "roll" ? "Rolling gate" : "Swing gate"} problems={sizes.problems} warnings={sizes.warnings} isPricing={false} job={job} onClose={onClose} />;
}

// The fabricator's print: both pages, and a PDF to send. No prices on it, so the crew can open it too.
function GatePrint({ draw, about, what, problems, warnings, isPricing, job, onClose }: { draw: (job: PrintJob) => string[]; about: string; what: string; problems: string[]; warnings: string[]; isPricing: boolean; job: Job; onClose: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState("");
  const [date] = React.useState(() => new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }));
  const isReady = !problems.length;
  const { name, address, run, feet } = job;
  const pages = React.useMemo(() => (isReady ? draw({ name, address, run, feet, date }) : []), [address, date, draw, feet, isReady, name, run]);
  const title = `${what} ${isPricing ? "for pricing" : "print"}${name ? `, ${name}` : ""}${run ? `, ${run}` : ""}`;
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
      <div className="break-words text-[13px]">{[name, run && `Run ${run}`, about].filter(Boolean).join(", ")}</div>
      <div className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
        {isReady ? (
          <>
            {isPricing ? <div role="status" className="mb-2 rounded-xl border border-[rgba(255,120,120,.6)] bg-[rgb(82,34,30)] px-3 py-2 text-[13px] font-extrabold">For pricing only. It says DO NOT CUT until you type the post to post size in Details.</div> : null}
            {warnings.map((w) => <div key={w} role="status" className="mb-2 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{w}</div>)}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pages.map((src, i) => <img key={i} src={src} alt={`Print page ${i + 1}`} className="mb-3 block w-full rounded-lg bg-white" />)}
          </>
        ) : (
          <div role="alert" className="text-[14px] font-extrabold text-[rgb(255,214,10)]">This needs a few more sizes first:{problems.map((p) => <div key={p} className="mt-1">{p}</div>)}</div>
        )}
      </div>
      {error ? <div role="alert" className="mt-2 text-[13px] font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      {isReady ? <PrimaryButton className="mt-2 min-h-12" disabled={!file} onClick={() => void send()}>{file ? "Send print" : error ? "Send print" : "Making the PDF…"}</PrimaryButton> : null}
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
