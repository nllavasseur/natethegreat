"use client";

import React from "react";
import { NoteForm, NoteMessage, OFFICE_TARGET } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import { useCrew } from "@/components/crew/CrewShell";
import TimeClock from "@/components/crew/TimeClock";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { CLOCK_CHANGED, fetchTime, fetchTimeSettings } from "@/lib/timeClock";
import { clockTime, dayName, dayOf, DEFAULT_SETTINGS, duration, msOf, placeName, shiftDay, unpaidTime, weekOf, type TimeEntry } from "@/lib/timeMath";

const WEEKS_BACK = 8;

export default function CrewHoursPage() {
  const { me, installs, today, refresh } = useCrew();
  const [entries, setEntries] = React.useState<TimeEntry[] | "off" | null>(null);
  const [settings, setSettings] = React.useState(DEFAULT_SETTINGS);
  const [back, setBack] = React.useState(0);
  const [now, setNow] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const clearMessage = React.useCallback(() => setMessage(""), []);

  const load = React.useCallback(async () => {
    const [list, rules] = await Promise.all([fetchTime(shiftDay(dayOf(Date.now()), -7 * (WEEKS_BACK + 1))), fetchTimeSettings()]);
    setNow(Date.now());
    setSettings(rules);
    setFailed(!list);
    // An office login previewing this can read everyone's.
    if (list) setEntries(list === "off" ? list : list.filter((e) => e.user_id === me.id));
  }, [me.id]);
  React.useEffect(() => {
    const again = () => void load();
    const first = window.setTimeout(again, 0);
    const poll = window.setInterval(again, 60_000);
    window.addEventListener(CLOCK_CHANGED, again);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(CLOCK_CHANGED, again);
    };
  }, [load]);

  const first = shiftDay(weekOf(dayOf(now || 0), settings.week_start), -7 * back);
  const days = [...Array(7).keys()].map((i) => shiftDay(first, i));
  const list = Array.isArray(entries) ? entries : [];
  const week = list.filter((e) => days.includes(dayOf(e.in_at)));
  const unpaid = unpaidTime(list, settings.drive_paid);
  const total = (es: TimeEntry[]) => duration(es.reduce((sum, e) => sum + (unpaid.has(e.id) ? 0 : msOf(e, now)), 0));
  return (
    <div className="space-y-3">
      <PullToRefresh onRefresh={load} />
      {me.role === "crew" ? <TimeClock me={me} installs={installs} today={today} onPicking={refresh} /> : null}
      <div className="flex items-center justify-between gap-2">
        <SecondaryButton aria-label="Week before" className="min-h-11" disabled={back >= WEEKS_BACK} onClick={() => setBack((n) => n + 1)}>‹</SecondaryButton>
        <div className="min-w-0 text-center">
          <div className="text-base font-black">{back ? `${dayName(days[0])} – ${dayName(days[6])}` : "This week"}</div>
          <div className="text-xl font-black tabular-nums">{total(week)}</div>
        </div>
        <SecondaryButton aria-label="Week after" className="min-h-11" disabled={!back} onClick={() => setBack((n) => n - 1)}>›</SecondaryButton>
      </div>
      {failed ? <div role="alert" className="text-sm font-extrabold">Couldn&apos;t load your hours. This needs a signal.</div> : null}
      {entries === "off" ? <div className="text-sm">The time clock isn&apos;t turned on yet.</div> : null}
      {days.map((d) => {
        const mine = week.filter((e) => dayOf(e.in_at) === d);
        return mine.length ? (
          <GlassCard key={d} className="p-4">
            <div className="flex justify-between gap-3 text-base font-black"><span>{dayName(d)}</span><span className="tabular-nums">{total(mine)}</span></div>
            {mine.map((e) => (
              <div key={e.id} className="mt-2 flex justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block break-words font-extrabold">{placeName(e)}</span>
                  <span className="text-[13px] text-[rgba(255,255,255,.85)]">{clockTime(e.in_at)} – {e.out_at ? clockTime(e.out_at) : "now"}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">{duration(msOf(e, now))}{e.approved_at ? <span className="block text-[12px] text-[rgb(150,240,190)]">✓ Approved</span> : null}{unpaid.has(e.id) ? <span className="block text-[12px]">Not counted</span> : null}</span>
              </div>
            ))}
          </GlassCard>
        ) : null;
      })}
      {settings.drive_paid === "between" && week.some((e) => e.kind === "drive" && unpaid.has(e.id)) ? <div className="text-[12px]">Driving to your first stop and home from your last isn&apos;t counted.</div> : null}
      {week.some((e) => e.kind === "lunch") ? <div className="text-[12px]">Lunch isn&apos;t counted. Breaks are.</div> : null}
      {Array.isArray(entries) && !week.length ? <div className="text-sm">No hours this week.</div> : null}
      {me.role === "crew" && Array.isArray(entries) ? <SecondaryButton className="min-h-11 w-full" onClick={() => setWriting(true)}>Something&apos;s wrong with my hours</SecondaryButton> : null}
      {writing ? (
        <NoteForm
          title="Fix my hours"
          targets={[{ ...OFFICE_TARGET, help: "Say which day, and the right times. The office fixes it." }]}
          onClose={() => setWriting(false)}
          onPosted={(text) => {
            setWriting(false);
            setMessage(text);
          }}
        />
      ) : null}
      {message ? <NoteMessage text={message} onClose={clearMessage} /> : null}
    </div>
  );
}
