"use client";

import Link from "next/link";
import React from "react";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { readRestarts, type Restart } from "@/lib/restartLog";

const WHY = { update: "Loaded a new version", reload: "Reloaded", phone: "The phone shut the page down" };

export default function RestartsPage() {
  const [list, setList] = React.useState<Restart[] | null>(null);
  React.useEffect(() => {
    const t = window.setTimeout(() => setList(readRestarts()), 0);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="vf-sharp space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xl font-black tracking-tight">App restarts</div>
        <Link href="/team"><SecondaryButton>Back</SecondaryButton></Link>
      </div>
      <div className="text-sm">Times the app started over by itself on this device.</div>
      {list?.map((r) => (
        <GlassCard key={r.at} className="p-3 text-sm">
          <div className="font-black">{WHY[r.why]}</div>
          <div>{new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} on {r.page}</div>
          <div className="text-[12px] text-[rgba(255,255,255,.85)]">Open {r.afterSec} sec · {r.size} parts · {r.version}</div>
        </GlassCard>
      ))}
      {list && !list.length ? <div className="text-sm">None yet.</div> : null}
    </div>
  );
}
