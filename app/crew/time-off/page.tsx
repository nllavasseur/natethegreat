"use client";

import React from "react";
import PullToRefresh from "@/components/PullToRefresh";
import { useCrew } from "@/components/crew/CrewShell";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { toKey } from "@/lib/schedule";
import { supabase } from "@/lib/supabaseClient";
import { askForTimeOff, cancelTimeOff, isUpcoming, timeOffDates } from "@/lib/timeOff";

const STATUS = {
  pending: { label: "Waiting", className: "border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.2)]" },
  approved: { label: "Approved", className: "border-[rgba(31,200,120,.5)] bg-[rgba(31,200,120,.22)]" },
  denied: { label: "Denied", className: "border-[rgba(255,80,80,.5)] bg-[rgba(255,80,80,.22)]" }
};

// An iPhone draws date boxes wider than their space, and collapses empty ones,
// unless its own styling is off.
const DATE_BOX = "vf-date-box block box-border min-h-[46px] min-w-0 max-w-full appearance-none";

export default function CrewTimeOffPage() {
  const { me, timeOff, refresh, today } = useCrew();
  const [start, setStart] = React.useState("");
  const [end, setEnd] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [message, setMessage] = React.useState("");

  if (me.role === "office")
    return <GlassCard className="p-4 text-sm">Your crew asks for days off here. Their requests show up on your calendar.</GlassCard>;

  const run = async (what: string, work: () => Promise<void>, done: string, failed: string) => {
    setBusy(what);
    setMessage("");
    try {
      await work();
      setMessage(done);
    } catch {
      setMessage(failed);
    }
    await refresh();
    setBusy("");
  };

  const last = end || start;
  const badDates = Boolean(start && last < start);
  const mine = (timeOff ?? []).filter(isUpcoming);

  return (
    <div className="space-y-4">
      <PullToRefresh onRefresh={refresh} />
      <GlassCard className="p-4">
        <form
          className="grid grid-cols-[minmax(0,1fr)] gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              "ask",
              async () => {
                await askForTimeOff(start, last, reason);
                setStart("");
                setEnd("");
                setReason("");
              },
              "Request sent.",
              "Couldn't send that. Check your signal and try again."
            );
          }}
        >
          <div className="text-base font-extrabold">Ask for a day off</div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
            <label className="grid min-w-0 gap-1">
              <span className="text-[12px] text-[var(--muted)]">First day</span>
              <Input type="date" className={DATE_BOX} required min={toKey(today)} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="grid min-w-0 gap-1">
              <span className="text-[12px] text-[var(--muted)]">Last day (if more than one)</span>
              <Input type="date" className={DATE_BOX} min={start || toKey(today)} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <label className="grid gap-1">
            <span className="text-[12px] text-[var(--muted)]">Reason (optional)</span>
            <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </label>
          {badDates ? <div role="alert" className="text-[12px] font-extrabold">The last day is before the first day.</div> : null}
          {message ? <div role="status" className="text-[12px] font-extrabold">{message}</div> : null}
          <PrimaryButton type="submit" className="py-3" disabled={Boolean(busy) || !start || badDates}>{busy === "ask" ? "Sending…" : "Send request"}</PrimaryButton>
        </form>
      </GlassCard>

      <GlassCard className="p-4">
        <div className="text-base font-extrabold">Your requests</div>
        <div className="mt-2 grid gap-3">
          {mine.map((t) => (
            <div key={t.id} className="flex items-start justify-between gap-3 border-t border-[rgba(255,255,255,.14)] pt-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold">{timeOffDates(t)}</div>
                {t.reason ? <div className="break-words text-[12px] text-[var(--muted)]">{t.reason}</div> : null}
                {t.decided_by_name ? <div className="text-[12px] text-[var(--muted)]">{STATUS[t.status].label} by {t.decided_by_name}</div> : null}
              </div>
              <div className="grid shrink-0 justify-items-end gap-2">
                <span className={"rounded-full border px-2 py-0.5 text-[12px] font-extrabold " + STATUS[t.status].className}>{STATUS[t.status].label}</span>
                {t.status === "pending" ? (
                  <button type="button" disabled={Boolean(busy)} className="py-1 text-[12px] font-extrabold underline underline-offset-2" onClick={() => void run(t.id, () => cancelTimeOff(t.id), "Request canceled.", "Couldn't cancel that. Try again.")}>
                    Cancel request
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          {mine.length ? null : <div className="text-sm text-[var(--muted)]">{timeOff ? "Nothing coming up." : "Couldn't load your requests."}</div>}
        </div>
      </GlassCard>

      <SecondaryButton onClick={() => window.confirm("Sign out on this phone?") && void supabase.auth.signOut({ scope: "local" })}>Sign out</SecondaryButton>
    </div>
  );
}
