"use client";

import React from "react";
import { createPortal } from "react-dom";
import { Panel } from "@/components/CrewNotes";
import DigReplies from "@/components/DigReplies";
import { DigSetupLink } from "@/components/DigTickets";
import QuotePicker from "@/components/QuotePicker";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { DIG_CHANGED, DIGS_SEEN, fetchDigAlerts, fetchNewDigJobs, setDigJob, type DigTicket } from "@/lib/dig";

const CHECK_MS = 60_000;

export function useDigAlerts() {
  const [alerts, setAlerts] = React.useState<{ waiting: DigTicket[]; warned: Set<string> }>({ waiting: [], warned: new Set() });
  React.useEffect(() => {
    let stopped = false;
    const load = () => {
      if (document.visibilityState === "visible") void fetchDigAlerts().catch(() => null).then((a) => a && !stopped && setAlerts(a));
    };
    const first = window.setTimeout(load, 0);
    const poll = window.setInterval(load, CHECK_MS);
    window.addEventListener(DIG_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(DIG_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return alerts;
}

// Jobs with a ticket this phone hasn't opened yet.
export function useNewDigs() {
  const [jobs, setJobs] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const mine = ++latest;
      void fetchNewDigJobs().catch(() => null).then((next) => next && mine === latest && setJobs(next));
    };
    const first = window.setTimeout(load, 0);
    const poll = window.setInterval(load, CHECK_MS);
    const events = [DIG_CHANGED, DIGS_SEEN];
    events.forEach((e) => window.addEventListener(e, load));
    document.addEventListener("visibilitychange", load);
    return () => {
      latest = -1;
      window.clearTimeout(first);
      window.clearInterval(poll);
      events.forEach((e) => window.removeEventListener(e, load));
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return jobs;
}

export const WaitingBar = ({ count, onOpen }: { count: number; onOpen: () => void }) =>
  count ? (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-[rgba(255,214,10,.6)] bg-[rgb(76,64,16)] px-4 text-left text-sm font-extrabold">
      <span>{count} dig ticket{count === 1 ? " needs" : "s need"} a job</span><span className="underline underline-offset-2">Pick</span>
    </button>
  ) : null;

// Tickets whose address didn't fit exactly one job.
export default function WaitingDigs({ digs, known, onClose }: { digs: DigTicket[]; known: any[]; onClose: () => void }) {
  const [picking, setPicking] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  const save = async (ticket: string, jobId: string | null) => {
    setBusy(jobId ?? ticket);
    setError("");
    try {
      await setDigJob(ticket, jobId);
      setPicking("");
    } catch {
      setError("That didn't save. Check your signal and try again.");
    }
    setBusy("");
  };
  if (picking)
    return createPortal(<QuotePicker kind="visit" title={`Dig ticket ${picking}`} known={known} whenOf={() => ""} busyId={busy} error={error} onPick={(q) => void save(picking, q.id)} onClose={() => setPicking("")} />, document.body);
  return (
    <Panel label="Dig tickets" onClose={onClose}>
      <div className="text-lg font-black">Dig tickets</div>
      <div className="text-[13px]">{digs.length ? "The app couldn't tell which job these are for." : "Nothing's waiting. Each ticket is under its job's ⋯ menu."}</div>
      <div className="mt-3 min-h-0 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain">
        {digs.map((d) => (
          <div key={d.ticket} className="border-t border-[rgba(255,255,255,.2)] py-3">
            <DigReplies dig={d} />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <SecondaryButton className="min-h-11" disabled={Boolean(busy)} onClick={() => window.confirm("Hide this ticket? It won't show on any job.") && void save(d.ticket, null)}>Not a job here</SecondaryButton>
              <PrimaryButton className="min-h-11" disabled={Boolean(busy)} onClick={() => setPicking(d.ticket)}>Pick the job</PrimaryButton>
            </div>
          </div>
        ))}
        {error ? <div role="alert" className="text-[13px] font-extrabold">{error}</div> : null}
        <DigSetupLink />
      </div>
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}
