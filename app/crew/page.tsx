"use client";

import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import MyTasks from "@/components/crew/MyTasks";
import NotePhotos from "@/components/NotePhotos";
import TaskLines from "@/components/TaskLines";
import PullToRefresh from "@/components/PullToRefresh";
import PushCard from "@/components/PushCard";
import TimeClock from "@/components/crew/TimeClock";
import ContactButtons from "@/components/crew/ContactButtons";
import { installDates, useCrew, type Install } from "@/components/crew/CrewShell";
import { GlassCard, SecondaryButton } from "@/components/ui";
import { fetchCrewPhone, readSavedCrewJob } from "@/lib/crewStore";
import { isFor } from "@/lib/crewNotes";
import { addDays, toKey } from "@/lib/schedule";
import { isOffOn } from "@/lib/timeOff";
import { DAY_GAP_PX, useDaySwipe } from "@/lib/useDaySwipe";
import { useSwipe } from "@/lib/useSwipe";

const GAP_PX = 8;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const longDay = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

function InstallCard({ job }: { job: Install }) {
  return (
    <Link href={`/crew/job/${encodeURIComponent(job.id)}`} className="block rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.18)] p-3">
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: job.color }} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-base font-extrabold">{job.name}</span>
        <span className="shrink-0 text-[12px] font-extrabold underline underline-offset-2">Open</span>
      </div>
      <div className="mt-1 text-[13px] font-semibold">{installDates(job)}</div>
      <div className="mt-0.5 truncate text-[12px] text-[var(--muted)] first-letter:uppercase">
        {[job.style, job.lf ? `${job.lf} LF` : "", job.address].filter(Boolean).join(" · ")}
      </div>
    </Link>
  );
}

// A job in the day pop-up, with the buttons for reaching the customer.
function DayInstall({ job }: { job: Install }) {
  const [phone, setPhone] = React.useState(() => readSavedCrewJob(job.id)?.phoneNumber ?? "");
  React.useEffect(() => {
    let cancelled = false;
    void fetchCrewPhone(job.id).then((p) => !cancelled && setPhone(p ?? ""));
    return () => {
      cancelled = true;
    };
  }, [job.id]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <InstallCard job={job} />
      <ContactButtons name={job.customerName} phone={phone} address={job.address} />
    </div>
  );
}

export default function CrewSchedulePage() {
  const { me, installs, installsOn, blocked, today, timeOff, notes, ready, refresh, month, setMonth, day, setDay, dayOpen, setDayOpen } = useCrew();
  // Which way the month is sliding, so the list below changes as the finger lifts
  // instead of when the slide ends.
  const [heading, setHeading] = React.useState<-1 | 0 | 1>(0);
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const swipe = useSwipe({
    el: () => trackRef.current,
    width: () => (trackRef.current?.offsetWidth ?? window.innerWidth) + GAP_PX,
    has: () => true,
    onRelease: setHeading,
    commit: (side) => {
      setHeading(0);
      setMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + side, 1));
    }
  });
  const area = React.useCallback((el: HTMLDivElement | null) => swipe.area(el), [swipe]);
  const { swipe: daySwipe, trackRef: dayTrackRef, cardRef: dayCardRef, area: dayArea } = useDaySwipe((side) => {
    const next = addDays(day, side);
    setDay(next);
    setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  });
  // An employee only gets their own; the office preview has everyone's.
  const offLabel = (key: string) => {
    const names = (timeOff ?? []).filter((t) => isOffOn(t, key)).map((t) => t.name);
    return !names.length ? "" : me.role === "crew" ? "You're off" : `Off: ${names.join(", ")}`;
  };

  const notesOn = (key: string) => (notes ?? []).filter((n) => n.day === key && isFor(n, { id: me.id, role: "crew" }));
  const renderMonth = (m: Date) => {
    const start = addDays(m, -m.getDay());
    return (
      <GlassCard className="p-3">
        <div className="text-center text-xl font-black tracking-tight">{m.toLocaleString("en-US", { month: "long", year: "numeric" })}</div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-extrabold text-[var(--muted)]">
          {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {[...Array(42).keys()].map((i) => {
            const d = addDays(start, i);
            const key = toKey(d);
            const jobs = installsOn(key);
            const isBlocked = blocked.has(key);
            const hasNote = notesOn(key).length > 0;
            return (
              <button
                key={key}
                type="button"
                aria-label={[longDay(d), ...jobs.map((j) => j.name), isBlocked ? "Blocked" : "", offLabel(key), hasNote ? "Has a note" : ""].filter(Boolean).join(", ")}
                aria-pressed={key === toKey(day)}
                onClick={() => {
                  setDay(d);
                  setDayOpen(true);
                }}
                className={
                  "flex h-14 flex-col items-stretch rounded-xl border p-1 text-left " +
                  (isBlocked ? "border-[rgba(255,80,80,.55)] bg-[rgba(180,20,20,.36)] " : "border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.2)] ") +
                  (d.getMonth() !== m.getMonth() || d < today ? "opacity-50 " : "") +
                  (key === toKey(day) ? "ring-2 ring-white" : key === toKey(today) ? "ring-2 ring-[rgb(31,200,120)]" : "")
                }
              >
                <span className="flex items-start justify-between">
                  <span className="text-sm font-black leading-none">{d.getDate()}</span>
                  {hasNote ? (
                    <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0 text-[rgb(255,214,10)]" aria-hidden="true">
                      <path d="M1.5 1h9v6.5L7.5 11h-6Z" fill="currentColor" />
                      <path d="M3.5 4h5M3.5 6.5h3" stroke="rgb(40,40,20)" strokeWidth="1.1" />
                    </svg>
                  ) : null}
                </span>
                <span className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-sm">
                  {jobs.slice(0, 3).map((j) => <span key={j.id} className="flex-1" style={{ background: j.color }} />)}
                </span>
                {offLabel(key) ? <span className="mt-auto text-[10px] font-extrabold leading-none text-[rgb(255,214,10)]">Off</span> : null}
              </button>
            );
          })}
        </div>
      </GlassCard>
    );
  };

  const renderDay = (d: Date) => {
    const key = toKey(d);
    const jobs = installsOn(key);
    return (
      <>
        <div className="text-xl font-black tracking-tight">{longDay(d)}</div>
        {blocked.has(key) ? <div className="mt-1 text-sm font-extrabold text-[rgb(255,150,150)]">Blocked</div> : null}
        {offLabel(key) ? <div className="mt-1 text-sm font-extrabold text-[rgb(255,214,10)]">{offLabel(key)}</div> : null}
        {notesOn(key).map((n) => (
          <div key={n.id} className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-[rgba(255,214,10,.5)] bg-[rgba(255,214,10,.12)] p-3 text-[15px]">
            {n.is_task ? <TaskLines note={n} readOnly={me.role !== "crew"} /> : n.body}
            <NotePhotos paths={n.photos} />
            <div className="mt-1 text-[12px] text-[var(--muted)]">{n.is_task ? "Tasks" : "Note"} from {n.posted_by_name}</div>
          </div>
        ))}
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4">
          {jobs.map((j) => <DayInstall key={j.id} job={j} />)}
          {jobs.length ? null : <div className="text-sm text-[var(--muted)]">{ready ? "No installs this day." : "Loading…"}</div>}
        </div>
      </>
    );
  };

  const listMonth = new Date(month.getFullYear(), month.getMonth() + heading, 1);
  const monthKey = toKey(listMonth).slice(0, 7);
  const monthInstalls = installs.filter((j) => j.days.some((d) => d.startsWith(monthKey)));

  return (
    <div className="space-y-4">
      <PullToRefresh onRefresh={refresh} />
      {me.role === "crew" ? <TimeClock me={me} installs={installs} today={today} onPicking={refresh} /> : null}
      <MyTasks />
      {me.role === "crew" ? <PushCard scope="/crew" about="Get a notification when the office posts a note." /> : null}
      <div
        ref={area}
        onPointerDown={(e) => swipe.down(e)}
        onPointerMove={(e) => swipe.move(e)}
        onPointerUp={(e) => swipe.end(e)}
        onPointerCancel={(e) => swipe.end(e, true)}
        onClickCapture={(e) => {
          if (!swipe.justSwiped()) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        style={{ touchAction: "pan-y", overflow: "clip" }}
      >
        <div ref={trackRef} className="vf-swipe-track relative">
          {[-1, 0, 1].map((side) => {
            const m = new Date(month.getFullYear(), month.getMonth() + side, 1);
            return (
              <div key={toKey(m)} inert={side !== 0} className={side ? "absolute top-0 w-full" : undefined} style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${GAP_PX}px)` } : undefined}>
                {renderMonth(m)}
              </div>
            );
          })}
        </div>
      </div>

      <GlassCard className="p-3">
        <div className="text-base font-extrabold">{listMonth.toLocaleString("en-US", { month: "long" })} installs</div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
          {monthInstalls.map((j) => <InstallCard key={j.id} job={j} />)}
          {monthInstalls.length ? null : <div className="text-sm text-[var(--muted)]">{ready ? "No installs this month." : "Loading…"}</div>}
        </div>
      </GlassCard>

      {dayOpen ? createPortal(
        <div
          className="vf-sharp fixed inset-0 z-[70] grid place-items-center overflow-x-clip p-3"
          role="dialog"
          aria-modal="true"
          aria-label={longDay(day)}
          ref={dayArea}
          // On the whole screen, not just the card: a fast swipe can start where
          // the card hasn't slid in yet.
          onPointerDown={(e) => daySwipe.down(e)}
          onPointerMove={(e) => daySwipe.move(e)}
          onPointerUp={(e) => daySwipe.end(e)}
          onPointerCancel={(e) => daySwipe.end(e, true)}
          style={{ touchAction: "pan-y" }}
        >
          <div
            className="absolute inset-0 bg-black/50"
            // A tap closes, but not one that lands in the middle of fast swiping.
            onClick={() => !daySwipe.justSwiped(700) && setDayOpen(false)}
          />
          <div
            ref={dayTrackRef}
            className="vf-swipe-track vf-day-track relative w-full max-w-[520px] select-none"
            onClickCapture={(e) => {
              if (!daySwipe.justSwiped()) return;
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{ willChange: "transform", WebkitTouchCallout: "none" }}
          >
            {[-1, 0, 1].map((side) => {
              const d = addDays(day, side);
              return (
                <div
                  key={toKey(d)}
                  ref={side ? undefined : dayCardRef}
                  data-side={side}
                  inert={side !== 0}
                  className={"flex max-h-[80dvh] min-h-[45dvh] flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-[rgba(255,255,255,.2)] p-4 pb-0 shadow-glass" + (side ? " absolute top-1/2 w-full -translate-y-1/2" : "")}
                  style={side ? { [side === 1 ? "left" : "right"]: `calc(100% + ${DAY_GAP_PX}px)` } : undefined}
                >
                  {renderDay(d)}
                  <div className="sticky bottom-0 mt-auto bg-[rgb(24,33,27)] py-3">
                    <SecondaryButton onClick={() => setDayOpen(false)}>Close</SecondaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
