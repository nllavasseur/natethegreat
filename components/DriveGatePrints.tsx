"use client";

import React from "react";
import DriveGatePrint, { ChainGatePrint } from "@/components/DriveGatePrint";
import { PrimaryButton } from "@/components/ui";
import { chainGateRunsOf } from "@/lib/chainGateRuns";
import { driveRunsOf } from "@/lib/driveGate";

// A button for each gate made to order on a job, which opens its print. Nothing when there aren't any.
export default function DriveGatePrints({ draft, job }: { draft: unknown; job: { name: string; address: string } }) {
  const [openId, setOpenId] = React.useState("");
  const runs = React.useMemo(() => driveRunsOf(draft), [draft]);
  const chain = React.useMemo(() => chainGateRunsOf(draft), [draft]);
  const open = runs.find((r) => r.id === openId);
  const openChain = chain.find((r) => r.id === openId);
  const isMany = runs.length + chain.length > 1;
  const button = (id: string, what: string, label: string) => <PrimaryButton key={id} className="min-h-12 w-full" onClick={() => setOpenId(id)}>{what} print{isMany || label ? `: run ${label}` : ""}</PrimaryButton>;
  return (
    <>
      {runs.map((r) => button(r.id, "Driveway gate", r.label))}
      {chain.map((r) => button(r.id, r.gate.type === "roll" ? "Rolling gate" : "Swing gate", r.label))}
      {open ? <DriveGatePrint gate={open.gate} kind={open.kind} job={{ ...job, run: open.label, feet: open.feet }} onClose={() => setOpenId("")} /> : null}
      {openChain ? <ChainGatePrint gate={openChain.gate} kind={openChain.kind} fence={openChain.fence} mesh={openChain.mesh} job={{ ...job, run: openChain.label, feet: openChain.feet }} onClose={() => setOpenId("")} /> : null}
    </>
  );
}
