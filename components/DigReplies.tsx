import { openPhotos } from "@/components/PhotoHost";
import { digPages, type DigTicket } from "@/lib/dig";
import { digAnswers, digDates, digMembers, isInfoOnly, needsLook, notOnList, senderName, type DigAnswer } from "@/lib/digMail";
import { clockTime, dayName, dayOf, momentOf } from "@/lib/timeMath";
import React from "react";

const Answer = ({ a, isShort }: { a: DigAnswer; isShort?: boolean }) => (
  <div className="break-words text-[13px]">
    <div className="flex justify-between gap-3 font-extrabold"><span className="min-w-0 flex-1">{a.name}</span><span className="min-w-0 max-w-[50%] text-right">{isShort && isInfoOnly(a) ? "Info only" : a.status}</span></div>
    {isShort ? null : <div>{a.kind}{a.at ? `, ${a.at}` : ""}. {a.says}</div>}
  </div>
);

// Who has answered a ticket, in their own words.
export default function DigReplies({ dig, isSlide }: { dig: DigTicket; isSlide?: boolean }) {
  const [error, setError] = React.useState("");
  const [opening, setOpening] = React.useState("");
  const open = async (id: string) => {
    setError("");
    setOpening(id);
    try {
      const pages = await digPages(id);
      if (!pages.length) throw new Error("empty");
      openPhotos(pages, 1);
    } catch {
      setError("That PDF couldn't be opened. Check your signal and try again.");
    }
    setOpening("");
  };
  // Ohio 811 sends its list again when more come in, so the newest one counts.
  const summary = dig.replies.filter((r) => senderName(r.utility) === "Ohio 811").map((r) => ({ r, ...digAnswers(r.body) })).filter((x) => x.list.length).at(-1);
  const told = dig.replies.filter((r) => senderName(r.utility) === "Ohio 811").map((r) => digMembers(r.body)).filter((l) => l.length).at(-1) ?? [];
  const missing = notOnList(told, summary?.list ?? []);
  const look = summary?.list.filter((a) => needsLook(a) && !isInfoOnly(a)) ?? [];
  const rest = summary?.list.filter((a) => !look.includes(a)) ?? [];
  const dates = dig.replies.filter((r) => senderName(r.utility) === "Ohio 811").map((r) => digDates(r.body)).filter((d) => d.from || d.by).at(-1);
  const [now] = React.useState(() => Date.now());
  const isPast = (d: { day: string; time: string }) => new Date(momentOf(d.day, d.time)).getTime() < now;
  const warned = dig.replies.filter((r) => r.high);
  const emails = dig.replies.map((r) => (
        <details key={r.id} open={r.high || dig.replies.length === 1} className={"rounded-xl border p-3 " + (r.high ? "border-[rgb(255,120,120)]" : "border-[rgba(255,255,255,.22)]")}>
          <summary className="min-h-8 cursor-pointer text-[14px] font-extrabold">{senderName(r.utility) || "Utility"}<span className="font-normal"> · {dayName(dayOf(r.received_at))}</span></summary>
          <div className="mt-1 whitespace-pre-line text-[13px] [overflow-wrap:anywhere]">{r.body || r.subject}</div>
          {r.pdf_names.length && !isSlide ? <button type="button" disabled={opening === r.id} onClick={() => void open(r.id)} className="mt-1 min-h-11 text-[13px] font-extrabold underline underline-offset-2">{opening === r.id ? "Opening…" : "Open the PDF"}</button> : null}
        </details>
      ));
  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-2 overflow-x-hidden text-left [overflow-wrap:anywhere]">
      <div>
        <div className="text-base font-black">Dig ticket {dig.ticket}</div>
        <div className="break-words text-[13px]">{[dig.address, dig.place].filter(Boolean).join(", ") || "No address in the emails"}</div>
      </div>
      {dates ? (
        <div className="text-[14px] font-extrabold">
          {dates.from ? <div className={isPast(dates.from) ? "" : "text-[rgb(255,214,10)]"}>{isPast(dates.from) ? "The wait ended" : "Don't dig before"} {dayName(dates.from.day)}, {clockTime(new Date(momentOf(dates.from.day, dates.from.time)).toISOString())}</div> : null}
          {dates.by ? <div className={isPast(dates.by) ? "text-[rgb(255,214,10)]" : ""}>Start by {dayName(dates.by.day)}{isPast(dates.by) ? ". That's passed, so if digging hasn't started, call for a new ticket." : ""}</div> : null}
        </div>
      ) : null}
      {warned.length ? (
        <div role="alert" className="rounded-xl border-2 border-[rgb(255,120,120)] bg-[rgb(120,28,26)] p-3 text-[14px] font-extrabold text-white">
          High priority line. {[...new Set(warned.map((r) => senderName(r.utility)))].join(" and ")} sent a warning. Read it before anyone digs.
        </div>
      ) : null}
      {missing.length ? (
        <div role={summary ? "alert" : undefined} className={"rounded-xl border-2 p-3 text-[13px] " + (summary ? "border-[rgb(255,120,120)] bg-[rgb(120,28,26)] text-white" : "border-[rgb(255,214,10)]")}>
          <div className="text-[14px] font-black">{summary ? `${missing.length === 1 ? "1 utility was" : `${missing.length} utilities were`} told about this dig but ${missing.length === 1 ? "isn't" : "aren't"} on the list of answers:` : "Ohio 811's list of answers hasn't come yet. It told:"}</div>
          {missing.map((t) => <div key={t.member} className="mt-1 break-words"><b>{t.name}</b>, {t.kind.toLowerCase()}</div>)}
        </div>
      ) : null}
      {look.length ? (
        <div role="alert" className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border-2 border-[rgb(255,120,120)] bg-[rgb(120,28,26)] p-3 text-white">
          <div className="text-[14px] font-black">{look.length === 1 ? "1 utility isn't" : `${look.length} utilities aren't`} &quot;No Conflict&quot; or &quot;Marked&quot;. Read this before anyone digs.</div>
          {look.map((a, i) => <Answer key={i} a={a} />)}
        </div>
      ) : null}
      {summary ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border border-[rgba(255,255,255,.22)] p-3">
          <div className="text-[14px] font-extrabold">Ohio 811&apos;s list, {dayName(dayOf(summary.r.received_at))}</div>
          {summary.isAll ? null : <div role="alert" className="text-[13px] font-extrabold text-[rgb(255,214,10)]">The app couldn&apos;t read all of it. Read the whole email below.</div>}
          {rest.map((a, i) => <Answer key={i} a={a} isShort />)}
        </div>
      ) : null}
      <details className="rounded-xl border border-[rgba(255,255,255,.22)] px-3 py-2">
        <summary className="min-h-8 cursor-pointer text-[14px] font-extrabold">Read the {dig.replies.length === 1 ? "email" : `${dig.replies.length} emails`}<span className="font-normal"> from {[...new Set(dig.replies.map((r) => senderName(r.utility)))].join(", ")}</span></summary>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">{emails}</div>
      </details>
      {error ? <div role="alert" className="text-[13px] font-extrabold">{error}</div> : null}
      {dig.note && isSlide ? <div className="whitespace-pre-wrap break-words rounded-xl border border-[rgba(255,214,10,.5)] p-3 text-[14px]"><b>Note: </b>{dig.note}</div> : null}
      <div className="text-[12px] text-[rgba(255,255,255,.8)]">{summary ? "This is only as new as the last email." : "Only the answers that came by email. It can't show who hasn't answered."} Check the ticket with Ohio 811 before you dig.</div>
    </div>
  );
}
