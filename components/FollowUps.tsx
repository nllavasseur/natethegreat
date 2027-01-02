"use client";

import Link from "next/link";
import React from "react";
import { Panel } from "@/components/CrewNotes";
import { SwipeAway } from "@/components/NoteTrash";
import { AddPayment, BillButtons } from "@/components/Payments";
import { SecondaryButton } from "@/components/ui";
import { followUpText, FOR_GOOD_DAYS, GIVE_UP_DAYS, QUIET_DAYS, type useFollowUps, type Waiting } from "@/lib/followUps";
import { money } from "@/lib/money";
import { readSavedMe } from "@/lib/staff";

const GROUPS = [
  { title: "Collect payment", note: "Finished, and they still owe you", has: (q: Waiting) => q.why === "pay" },
  { title: "Waiting on an answer", note: `Only pending quotes, with no changes in ${QUIET_DAYS} days. Reminds you every ${QUIET_DAYS} days`, has: (q: Waiting) => q.why === "answer" },
  { title: "Estimates to schedule or finish", note: "No appointment coming up", has: (q: Waiting) => q.why === "book" || q.why === "quote" },
  { title: "Thank them and ask for a review", note: `Jobs finished ${QUIET_DAYS} days ago or more`, has: (q: Waiting) => q.why === "review" }
];
const BUTTON = "grid min-h-11 place-items-center rounded-xl border text-sm font-extrabold ";
const LINK = "min-h-11 underline underline-offset-2 disabled:opacity-50";
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const ago = (days: number) => (days < 1 ? "today" : days === 1 ? "yesterday" : `${days} days ago`);

const HOLD_MS = 500;
const HOLD_STILL_PX = 8;

// Someone off the list for now. Hold to take them off for good.
function HiddenRow({ name, note, busy, onPutBack, onRemove }: { name: string; note: string; busy: boolean; onPutBack: () => void; onRemove: () => void }) {
  const [asking, setAsking] = React.useState(false);
  const holdRef = React.useRef<{ x: number; y: number; timer: number } | null>(null);
  const stop = () => {
    window.clearTimeout(holdRef.current?.timer);
    holdRef.current = null;
  };
  React.useEffect(() => stop, []);
  const box = "flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ";
  if (asking)
    return (
      <div role="alertdialog" aria-label={`Remove ${name} from reminders for good?`} className={box + "border-[rgba(255,120,120,.6)] bg-[rgb(82,34,30)]"}>
        <div className="min-w-0 break-words text-sm font-extrabold">Remove {name} from reminders for good?</div>
        <div className="flex shrink-0 gap-2">
          <SecondaryButton className="min-h-11 min-w-14" disabled={busy} onClick={() => setAsking(false)}>No</SecondaryButton>
          <SecondaryButton className="min-h-11 min-w-14 !border-[rgb(255,140,140)]" disabled={busy} onClick={onRemove}>Yes</SecondaryButton>
        </div>
      </div>
    );
  return (
    <div
      data-hidden-row
      className={box + "select-none border-[rgba(255,255,255,.14)]"}
      style={{ WebkitTouchCallout: "none", touchAction: "pan-y" }}
      onPointerDown={(e) => {
        if (!e.isPrimary || (e.target as HTMLElement).closest("button")) return;
        stop();
        holdRef.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => setAsking(true), HOLD_MS) };
      }}
      onPointerMove={(e) => holdRef.current && Math.hypot(e.clientX - holdRef.current.x, e.clientY - holdRef.current.y) > HOLD_STILL_PX && stop()}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        setAsking(true);
      }}
    >
      <div className="min-w-0">
        <div className="break-words text-sm font-extrabold">{name}</div>
        <div className="text-[12px] text-[var(--muted)]">{note}</div>
      </div>
      <SecondaryButton className="min-h-11 shrink-0" disabled={busy} onClick={onPutBack}>Put back</SecondaryButton>
    </div>
  );
}

export default function FollowUps({ list, onClose }: { list: ReturnType<typeof useFollowUps>; onClose: () => void }) {
  const { waiting, hidden, done, canSave, state, save, reload } = list;
  const [paying, setPaying] = React.useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = React.useState("");
  const [error, setError] = React.useState("");
  // Whoever was just called or texted, to ask how it went.
  const [reached, setReached] = React.useState("");
  const [showHidden, setShowHidden] = React.useState(false);
  const mark = async (id: string, days: number | null) => {
    setBusy(id);
    setError("");
    try {
      await save(id, days);
      setReached("");
    } catch {
      setError("That didn't save. Check your signal and try again.");
    }
    setBusy("");
  };

  const card = (q: Waiting) => {
    const number = q.phoneNumber.replace(/[^0-9+]/g, "");
    const name = q.customerName || q.phoneNumber;
    const body = (
      <div key={q.key} data-follow-up={q.key} className="rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(255,255,255,.06)] p-3">
        <Link href={q.why === "pay" ? `/jobs/${encodeURIComponent(q.id)}` : q.why === "answer" || q.why === "review" ? `/estimates/contract?draft=${encodeURIComponent(q.id)}` : `/estimates?draft=${encodeURIComponent(q.id)}`} className="block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-[15px] font-extrabold underline underline-offset-2">{name}</span>
            <span className="shrink-0 text-sm font-extrabold">{q.total ? money(q.total) : ""}</span>
          </span>
          <span className="mt-0.5 block break-words text-[13px]">
            {q.why === "pay" ? `Owes ${money(q.total)}. Finished about ${ago(q.days)}` : q.why === "review" ? `Finished about ${ago(q.days)}` : q.why === "quote" ? `Appointment was ${day(q.scheduledAt)}, still an estimate` : q.why === "book" ? `Not scheduled. Last changed ${ago(q.days)}` : `Last changed ${ago(q.days)}`}
          </span>
          {q.also?.length ? <span className="block text-[13px] font-extrabold">{q.also.length + 1} pending quotes. This is the newest</span> : null}
          {q.projectAddress ? <span className="block break-words text-[12px] text-[var(--muted)]">{q.projectAddress}</span> : null}
        </Link>
        {q.balance ? (
          <div className="mt-2">
            <BillButtons balance={q.balance} onSent={() => setReached(q.key)} />
            <div className="mt-1 grid grid-cols-2 gap-2">
              {number ? <a href={`tel:${number}`} onClick={() => setReached(q.key)} className={BUTTON + "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.1)]"}>Call</a> : <span />}
              <button type="button" onClick={() => setPaying({ id: q.id, name })} className={BUTTON + "border-[rgba(255,214,10,.6)] bg-[rgba(255,214,10,.16)]"}>They paid</button>
            </div>
          </div>
        ) : number ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <a href={`tel:${number}`} onClick={() => setReached(q.key)} className={BUTTON + "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.1)]"}>Call</a>
            <a href={`sms:${number}?&body=${encodeURIComponent(followUpText(q, readSavedMe()?.name ?? ""))}`} onClick={() => setReached(q.key)} className={BUTTON + "border-[rgba(31,200,120,.5)] bg-[rgb(31,77,58)]"}>Text</a>
          </div>
        ) : <div className="mt-2 text-[13px] font-extrabold text-[rgb(255,214,10)]">No phone number</div>}
        {canSave ? (
          <div className={"mt-2 flex items-center justify-between gap-3 text-[13px] font-extrabold " + (reached === q.key ? "rounded-xl bg-[rgba(255,214,10,.16)] px-3" : "")}>
            <button type="button" disabled={busy === q.key} onClick={() => void mark(q.key, QUIET_DAYS)} className={LINK}>{busy === q.key ? "Saving…" : reached === q.key && q.why !== "review" ? `Reached out? Hide ${QUIET_DAYS} days` : `Hide for ${QUIET_DAYS} days`}</button>
            <button type="button" disabled={busy === q.key} onClick={() => void mark(q.key, null)} className={LINK}>{q.why === "review" ? (reached === q.key ? "Sent it? Done" : "Done") : "Stop reminding"}</button>
          </div>
        ) : null}
      </div>
    );
    return canSave ? <SwipeAway key={q.key} onAway={() => void mark(q.key, q.why === "pay" ? QUIET_DAYS : null)}>{body}</SwipeAway> : body;
  };

  return (
    <Panel label="Follow up" onClose={onClose}>
      <div className="text-lg font-black">Follow up</div>
      {canSave && waiting.length ? <div className="text-[13px]">Swipe away anyone you don&apos;t want to reach back out to. Anyone who owes you comes back in {QUIET_DAYS} days.</div> : null}
      {error ? <div role="alert" className="mt-1 text-sm font-extrabold text-[rgb(255,170,170)]">{error}</div> : null}
      <div className="mt-2 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain">
        {GROUPS.map(({ title, note, has }) => {
          const group = waiting.filter(has);
          return group.length ? (
            <React.Fragment key={title}>
              <div className="pt-1">
                <div className="text-[15px] font-black">{title} · {group.length}</div>
                <div className="text-[12px] text-[var(--muted)]">{note}</div>
              </div>
              {group.map(card)}
            </React.Fragment>
          ) : null;
        })}
        {waiting.length ? null : <div className="py-2 text-sm">{state === "loading" ? "Loading…" : state === "failed" ? "Couldn't load this. Check your signal and try again." : "No one to follow up with right now."}</div>}
        {hidden.length ? (
          <button type="button" aria-expanded={showHidden} onClick={() => setShowHidden((v) => !v)} className="min-h-11 text-left text-[13px] font-extrabold underline underline-offset-2">{showHidden ? "Close" : "See"} hidden ({hidden.length})</button>
        ) : null}
        {showHidden && hidden.length ? <div className="text-[12px] text-[var(--muted)]">Hold on someone to remove them from reminders for good.</div> : null}
        {showHidden ? hidden.map((q) => {
          const m = done.get(q.key);
          return (
            <HiddenRow
              key={q.key}
              name={q.customerName || q.phoneNumber}
              note={`${m?.until ? `Back ${day(m.until)}` : q.why === "review" ? "Review done" : "Stopped"}, by ${m?.by_name}`}
              busy={busy === q.key}
              onPutBack={() => void mark(q.key, 0)}
              onRemove={() => void mark(q.key, FOR_GOOD_DAYS)}
            />
          );
        }) : null}
      </div>
      <div className="mt-2 text-[12px] text-[var(--muted)]">Quotes with no changes in {GIVE_UP_DAYS} days aren&apos;t listed. Once someone buys, neither are their other quotes.</div>
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
      {paying ? <AddPayment job={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); void reload(); }} /> : null}
    </Panel>
  );
}
