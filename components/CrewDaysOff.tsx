"use client";

import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import type { Install } from "@/components/crew/CrewShell";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { toKey } from "@/lib/schedule";
import { decideTimeOff, isUpcoming, timeOffChanged, timeOffDates, type TimeOff } from "@/lib/timeOff";

const PAST_SHOWN = 20;

export default function CrewDaysOff({ list, installs, onRefresh }: { list: TimeOff[] | null; installs: Install[]; onRefresh: () => Promise<void> }) {
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  const decide = async (t: TimeOff, approve: boolean) => {
    setBusy(t.id);
    setError("");
    try {
      await decideTimeOff(t.id, approve);
      timeOffChanged();
    } catch (e: any) {
      setError(String(e?.message).includes("request_gone") ? `${t.name} canceled that request.` : "That didn't save. Check your signal and try again.");
    }
    await onRefresh();
    setBusy("");
  };
  const all = list ?? [];
  const waiting = all.filter((t) => t.status === "pending");
  const coming = all.filter((t) => t.status === "approved" && isUpcoming(t));
  const past = all.filter((t) => t.status === "denied" || (t.status === "approved" && !isUpcoming(t))).sort((a, b) => b.start_date.localeCompare(a.start_date)).slice(0, PAST_SHOWN);
  const today = toKey(new Date());

  return (
    <>
      <PullToRefresh onRefresh={onRefresh} />
      {error ? <div role="alert" className="text-sm font-extrabold">{error}</div> : null}
      <GlassCard className="p-4">
        <div className="text-base font-black">Requests{waiting.length ? ` · ${waiting.length}` : ""}</div>
        {waiting.map((t) => {
          const then = installs.filter((j) => j.days.some((d) => d >= t.start_date && d <= t.end_date));
          return (
            <div key={t.id} className="mt-3 grid gap-2 border-t border-[rgba(255,255,255,.2)] pt-3">
              <div className="min-w-0">
                <div className="break-words text-[15px] font-extrabold">{t.name}: {timeOffDates(t)}</div>
                {t.reason ? <div className="break-words text-sm">{t.reason}</div> : null}
                <div className="break-words text-[13px]">{then.length ? `Installs then: ${then.map((j) => j.name).join(", ")}` : "No installs then"}</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <SecondaryButton className="min-h-11" disabled={Boolean(busy)} onClick={() => void decide(t, false)}>Deny</SecondaryButton>
                <PrimaryButton className="min-h-11" disabled={Boolean(busy)} onClick={() => void decide(t, true)}>{busy === t.id ? "Saving…" : "Approve"}</PrimaryButton>
              </div>
            </div>
          );
        })}
        {waiting.length ? null : <div className="mt-1 text-sm">{list ? "Nothing to approve." : "Loading…"}</div>}
      </GlassCard>

      <GlassCard className="p-4">
        <div className="text-base font-black">Coming up</div>
        {coming.map((t) => (
          <div key={t.id} className="mt-2 flex items-center justify-between gap-3 border-t border-[rgba(255,255,255,.2)] pt-2 text-sm">
            <div className="min-w-0 break-words">
              <span className="font-extrabold">{t.name}</span>{t.start_date <= today ? " is off now" : ""}: {timeOffDates(t)}
              {t.decided_by_name ? <span className="block text-[12px]">Approved by {t.decided_by_name}</span> : null}
            </div>
            <button type="button" disabled={Boolean(busy)} className="min-h-11 shrink-0 text-[13px] font-extrabold underline underline-offset-2" onClick={() => window.confirm(`Take back ${t.name}'s day off?`) && void decide(t, false)}>Take back</button>
          </div>
        ))}
        {coming.length ? null : <div className="mt-1 text-sm">{list ? "No days off coming up." : "Loading…"}</div>}
      </GlassCard>

      {past.length ? (
        <GlassCard className="p-4">
          <details>
            <summary className="cursor-pointer text-base font-black">Past and denied</summary>
            {past.map((t) => (
              <div key={t.id} className="mt-2 flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.2)] pt-2 text-sm">
                <span className="min-w-0 break-words"><span className="font-extrabold">{t.name}</span>: {timeOffDates(t)}</span>
                <span className="shrink-0 text-[13px]">{t.status === "denied" ? "Denied" : "Off"}</span>
              </div>
            ))}
          </details>
        </GlassCard>
      ) : null}
    </>
  );
}
