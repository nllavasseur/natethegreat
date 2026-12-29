"use client";

import React from "react";
import { Panel } from "@/components/CrewNotes";
import { GlassCard, Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { fetchCanonicalCalendarBlockouts } from "@/lib/canonicalStore";
import { LOST_REASONS, lostInYear, lostText, type LostReason, type LostYear } from "@/lib/lostDays";
import { dayName } from "@/lib/timeMath";
import { fetchWeekends } from "@/lib/weekends";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
export type Move = { id: string; name: string; from: string; to: string };

// moves: the jobs that change days once this one is lost.
export function LostDayForm({ day, moves, onSave, onClose }: { day: string; moves: Move[]; onSave: (description: string) => void; onClose: () => void }) {
  const [reason, setReason] = React.useState<LostReason | "">("");
  const [note, setNote] = React.useState("");
  return (
    <Panel label="Lost day" onClose={onClose}>
      <form
        className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto overscroll-contain"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason) onSave(lostText(reason, note));
        }}
      >
        <div>
          <div className="text-lg font-black">Lost day</div>
          <div className="text-[13px]">{dayName(day)}. What happened?</div>
        </div>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Reason">
          {LOST_REASONS.map((r) => (
            <button key={r} type="button" aria-pressed={r === reason} onClick={() => setReason(r)} className={"min-h-12 rounded-xl border text-[15px] font-extrabold " + (r === reason ? "border-[rgb(255,120,120)] bg-[rgba(200,40,40,.45)]" : "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.07)]")}>{r}</button>
          ))}
        </div>
        <label className="grid gap-1 text-[13px] font-extrabold">{reason === "Other" ? "What was it?" : "Note (optional)"}<Input maxLength={90} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className={"pt-2 text-[13px] " + LINE}>
          <div className="font-extrabold">{moves.length ? "These jobs move" : "No jobs have to move"}</div>
          {moves.slice(0, 6).map((m) => <div key={m.id} className="mt-1 flex justify-between gap-3"><span className="min-w-0 break-words">{m.name}</span><span className="shrink-0 font-extrabold">{m.from === m.to ? "ends later" : `${dayName(m.from)} → ${dayName(m.to)}`}</span></div>)}
          {moves.length > 6 ? <div className="mt-1">And {moves.length - 6} more</div> : null}
          <div className="mt-2 text-[12px] text-[var(--muted)]">Estimates and site revisits stay where they are.</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" className="min-h-11" onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" className="min-h-11" disabled={!reason || (reason === "Other" && !note.trim())}>Mark it lost</PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}

// For one year, on the Analytics page.
export function LostDaysCard({ year, today, refreshKey }: { year: string; today: string; refreshKey: number }) {
  const [blocks, setBlocks] = React.useState<Parameters<typeof lostInYear>[0] | null>(null);
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let stopped = false;
    void Promise.all([fetchCanonicalCalendarBlockouts(), fetchWeekends()]).then(([res, weekends]) => {
      if (stopped) return;
      if (weekends) setOpen(new Set(weekends));
      setFailed(!res.ok);
      if (res.ok) setBlocks(res.blockouts.map((b) => ({ startIso: b.start_date, endIso: b.end_date, description: b.description })));
    });
    return () => {
      stopped = true;
    };
  }, [refreshKey]);
  if (!blocks) return failed ? <GlassCard className="p-4 text-sm">Couldn&apos;t load your lost days. Check your signal and pull down to try again.</GlassCard> : null;
  const y: LostYear = lostInYear(blocks, year, today, open);
  const past = y.lost.filter((d) => d.day <= today).length;
  const isNow = year === today.slice(0, 4);
  const reasons = LOST_REASONS.map((r) => ({ reason: r, days: y.lost.filter((d) => d.reason === r).length })).filter((r) => r.days).sort((a, b) => b.days - a.days);
  const row = (label: string, value: string) => <div className="flex justify-between gap-3"><span>{label}</span><span className="font-extrabold tabular-nums">{value}</span></div>;
  return (
    <GlassCard className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-base font-black">Lost days in {year}</div>
        <div className="text-xl font-black tabular-nums">{y.lost.length}</div>
      </div>
      <div className="mt-2 grid gap-1 text-sm">
        {row("Working days this year", String(y.available))}
        {isNow ? row("Working days so far", String(y.soFar)) : null}
        {isNow ? row("Working days left", String(y.available - y.soFar)) : null}
        {isNow && y.soFar ? row("Lost so far", `${((past / y.soFar) * 100).toFixed(1)}%`) : null}
        {!isNow && y.available ? row("Lost", `${((y.lost.length / y.available) * 100).toFixed(1)}%`) : null}
      </div>
      {reasons.length ? (
        <div className={"mt-3 grid gap-2 pt-3 text-sm " + LINE}>
          {reasons.map((r) => (
            <div key={r.reason}>
              {row(r.reason, `${r.days} day${r.days === 1 ? "" : "s"}`)}
              <div className="mt-1 h-2 rounded-full bg-[rgba(255,255,255,.12)]"><div className="h-2 rounded-full bg-[rgb(255,120,120)]" style={{ width: `${(r.days / y.lost.length) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      ) : null}
      {y.lost.length ? (
        <details className="mt-2">
          <summary className="min-h-10 cursor-pointer py-2 text-[13px] font-extrabold">Each day</summary>
          {y.lost.map((d) => <div key={d.day} className={"flex justify-between gap-3 py-2 text-[13px] " + LINE}><span className="shrink-0">{dayName(d.day)}</span><span className="min-w-0 break-words text-right font-extrabold">{d.reason}{d.note ? `: ${d.note}` : ""}</span></div>)}
        </details>
      ) : null}
      <div className="mt-2 text-[12px] text-[var(--muted)]">Monday to Friday{y.off ? `, not counting ${y.off} day${y.off === 1 ? "" : "s"} you blocked off` : ""}. To add one, open the day on the calendar and tap ⋯.</div>
    </GlassCard>
  );
}
