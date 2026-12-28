import { openPhotos } from "@/components/PhotoHost";
import { digPages, type DigTicket } from "@/lib/dig";
import { senderName } from "@/lib/digMail";
import { dayName, dayOf } from "@/lib/timeMath";
import React from "react";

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
  const warned = dig.replies.filter((r) => r.high);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 text-left">
      <div>
        <div className="text-base font-black">Dig ticket {dig.ticket}</div>
        <div className="break-words text-[13px]">{[dig.address, dig.place].filter(Boolean).join(", ") || "No address in the emails"}</div>
      </div>
      {warned.length ? (
        <div role="alert" className="rounded-xl border-2 border-[rgb(255,120,120)] bg-[rgb(120,28,26)] p-3 text-[14px] font-extrabold text-white">
          High priority line. {[...new Set(warned.map((r) => senderName(r.utility)))].join(" and ")} sent a warning. Read it before anyone digs.
        </div>
      ) : null}
      {dig.replies.map((r) => (
        <details key={r.id} open={r.high || isSlide} className={"rounded-xl border p-3 " + (r.high ? "border-[rgb(255,120,120)]" : "border-[rgba(255,255,255,.22)]")}>
          <summary className="min-h-8 cursor-pointer text-[14px] font-extrabold">{senderName(r.utility) || "Utility"}<span className="font-normal"> · {dayName(dayOf(r.received_at))}</span></summary>
          <div className="mt-1 whitespace-pre-wrap break-words text-[13px]">{r.body || r.subject}</div>
          {r.pdf_names.length && !isSlide ? <button type="button" disabled={opening === r.id} onClick={() => void open(r.id)} className="mt-1 min-h-11 text-[13px] font-extrabold underline underline-offset-2">{opening === r.id ? "Opening…" : "Open the PDF"}</button> : null}
        </details>
      ))}
      {error ? <div role="alert" className="text-[13px] font-extrabold">{error}</div> : null}
      {dig.note && isSlide ? <div className="whitespace-pre-wrap break-words rounded-xl border border-[rgba(255,214,10,.5)] p-3 text-[14px]"><b>Note: </b>{dig.note}</div> : null}
      <div className="text-[12px] text-[rgba(255,255,255,.8)]">Only the answers that came by email. It can&apos;t show who hasn&apos;t answered, so check the ticket with Ohio 811 before you dig.</div>
    </div>
  );
}
