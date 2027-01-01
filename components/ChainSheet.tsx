"use client";

import ChainDrawing from "@/components/ChainDrawing";
import { SpecRows } from "@/components/Specs";
import { chainSpec, type ChainJob } from "@/lib/chainSpecs";

// A chain link fence's drawing and sizes.
export default function ChainSheet({ name, pick }: ChainJob) {
  const spec = chainSpec(name, pick);
  return (
    <>
      <ChainDrawing name={name} pick={pick} />
      <SpecRows rows={spec.rows} />
      <div className="border-t border-[rgba(255,255,255,.16)] py-2 text-[13px]">{spec.note}</div>
    </>
  );
}

export function ChainSlide({ job }: { job: ChainJob }) {
  return (
    <div className="rounded-2xl bg-[rgb(38,50,34)] p-3 text-white">
      <div className="mb-2 text-lg font-black">How it&apos;s built: {job.name}</div>
      <ChainSheet {...job} />
    </div>
  );
}
