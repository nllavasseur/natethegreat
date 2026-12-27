"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { toKey } from "@/lib/schedule";
import { visitError, type SiteVisit } from "@/lib/siteVisits";

const FIELD = "min-h-11 w-full min-w-0 rounded-xl border px-3 text-[16px] outline-none";
const PICKER = { WebkitAppearance: "none", appearance: "none" } as const;
const WHO = [["nate", "Nate"], ["cam", "Cam"]] as const;

export default function SiteVisitForm({ name, day, visit, onSave, onClose }: { name: string; day: string; visit?: SiteVisit; onSave: (at: string, who: SiteVisit["who"]) => Promise<void>; onClose: () => void }) {
  const was = visit ? new Date(visit.at) : null;
  const [date, setDate] = React.useState(was ? toKey(was) : day);
  const [time, setTime] = React.useState(was ? `${String(was.getHours()).padStart(2, "0")}:${String(was.getMinutes()).padStart(2, "0")}` : "18:00");
  const [who, setWho] = React.useState<SiteVisit["who"]>(visit?.who ?? null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(new Date(`${date}T${time}:00`).toISOString(), who);
    } catch (err) {
      setBusy(false);
      setError(visitError(err));
    }
  };
  return (
    <Panel label="Site revisit" onClose={() => !busy && onClose()}>
      <form onSubmit={(e) => void save(e)} className="grid gap-3">
        <div className="min-w-0 break-words text-lg font-black">Site revisit: {name}</div>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Day<input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} style={PICKER} /></label>
          <label className="grid min-w-0 gap-1 text-[13px] font-extrabold">Time<input required type="time" value={time} onChange={(e) => setTime(e.target.value)} className={FIELD} style={PICKER} /></label>
        </div>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Who's going">
          {WHO.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={who === key} onClick={() => setWho((prev) => (prev === key ? null : key))} className={"min-h-11 rounded-xl border text-sm font-extrabold " + (who === key ? "border-[rgb(31,200,120)] bg-[rgba(31,200,120,.3)]" : "border-[rgba(255,255,255,.2)] bg-[rgba(0,0,0,.2)]")}>{label}</button>
          ))}
        </div>
        {error ? <div role="alert" className="text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={busy}>{busy ? "Saving…" : visit ? "Save" : "Put on calendar"}</PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}
