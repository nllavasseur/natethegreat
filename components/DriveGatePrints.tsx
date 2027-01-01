"use client";

import React from "react";
import DriveGatePrint from "@/components/DriveGatePrint";
import { PrimaryButton } from "@/components/ui";
import { driveRunsOf } from "@/lib/driveGate";

// A button for each driveway gate on a job, which opens its print. Nothing when there aren't any.
export default function DriveGatePrints({ draft, job }: { draft: unknown; job: { name: string; address: string } }) {
  const [openId, setOpenId] = React.useState("");
  const runs = React.useMemo(() => driveRunsOf(draft), [draft]);
  const open = runs.find((r) => r.id === openId);
  return (
    <>
      {runs.map((r) => <PrimaryButton key={r.id} className="min-h-12 w-full" onClick={() => setOpenId(r.id)}>Driveway gate print{runs.length > 1 || r.label ? `: run ${r.label}` : ""}</PrimaryButton>)}
      {open ? <DriveGatePrint gate={open.gate} kind={open.kind} job={{ ...job, run: open.label, feet: open.feet }} onClose={() => setOpenId("")} /> : null}
    </>
  );
}
