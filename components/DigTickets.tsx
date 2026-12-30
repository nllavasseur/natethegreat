"use client";

import Link from "next/link";
import React from "react";
import DigReplies from "@/components/DigReplies";
import { openPhotos } from "@/components/PhotoHost";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { DIG_CHANGED, digState, fetchDigs, splitDigs, setDigJob, setDigNote, type DigState, type DigTicket } from "@/lib/dig";
import { addInstallPhoto, fetchInstallPhotos, type InstallPhoto } from "@/lib/installPhotos";
import { supabase } from "@/lib/supabaseClient";

const STATES: Record<DigState, [string, string]> = {
  clear: ["All answers in", "text-[rgb(150,240,190)]"],
  look: ["Needs a look", "text-[rgb(255,150,150)]"],
  waiting: ["Waiting on answers", "text-[rgb(255,214,10)]"],
  expired: ["Expired", "text-[rgba(255,255,255,.75)]"]
};
const FAILED = "That didn't save. Check your signal and try again.";
const photoNote = (ticket: string) => `Dig ticket ${ticket}`;

function Ticket({ dig, jobId, isOffice, canAdd, photos, onPhotos }: { dig: DigTicket; jobId: string; isOffice: boolean; canAdd: boolean; photos: InstallPhoto[]; onPhotos: () => Promise<void> }) {
  const [note, setNote] = React.useState(dig.note);
  const [state, setState] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const run = async (doing: string, work: () => Promise<unknown>) => {
    setState(doing);
    try {
      await work();
      setState("");
    } catch {
      setState(FAILED);
    }
  };
  const add = (files: File[]) =>
    run("Adding…", async () => {
      const me = (await supabase.auth.getSession()).data.session?.user.id;
      if (!me) throw new Error("signed_out");
      try {
        for (const f of files) await addInstallPhoto(jobId, me, f, photoNote(dig.ticket));
      } finally {
        await onPhotos();
      }
    });
  const mine = photos.filter((p) => p.note === photoNote(dig.ticket));
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 overflow-x-hidden border-t border-[rgba(255,255,255,.2)] py-3 first:border-0 first:pt-0">
      <DigReplies dig={dig} />
      {isOffice ? (
        <label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 text-[13px] font-extrabold">Your notes
          <textarea value={note} maxLength={2000} rows={2} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-[rgba(255,255,255,.25)] bg-[rgba(0,0,0,.2)] px-3 py-2 text-[16px] font-normal outline-none" />
        </label>
      ) : dig.note ? <div className="whitespace-pre-wrap break-words text-[14px]"><b>Note: </b>{dig.note}</div> : null}
      {isOffice && note.trim() !== dig.note ? <PrimaryButton className="min-h-11" onClick={() => void run("Saving…", () => setDigNote(dig.ticket, note))}>Save note</PrimaryButton> : null}
      {mine.length ? (
        <div className="grid grid-cols-4 gap-2">
          {mine.map((p, i) => (
            <button key={p.id} type="button" aria-label={`Open picture ${i + 1}`} onClick={() => openPhotos(mine.map((x) => x.src), i + 1)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" className="aspect-square w-full rounded-xl object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      {canAdd ? (
        <>
          <input ref={fileRef} type="file" accept="image/*" multiple aria-label="Add pictures to this ticket" tabIndex={-1} className="sr-only" onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void add(files);
          }} />
          <SecondaryButton className="min-h-11" onClick={() => fileRef.current?.click()}>Add pictures of the marks</SecondaryButton>
        </>
      ) : null}
      {isOffice ? <button type="button" onClick={() => window.confirm("Take this ticket off this job? It won't be matched again by itself.") && void run("Saving…", () => setDigJob(dig.ticket, null))} className="min-h-10 justify-self-start text-[12px] font-extrabold underline underline-offset-2">Wrong job</button> : null}
      {state ? <div role="status" className="text-[13px] font-extrabold">{state}</div> : null}
    </div>
  );
}

// Every dig ticket on one job. empty: what to show when there are none.
export default function DigTickets({ jobId, isOffice, canAdd = true, empty = null, frame = (x) => x, onShown }: { onShown?: (digs: DigTicket[]) => void; jobId: string; isOffice: boolean; canAdd?: boolean; empty?: React.ReactNode; frame?: (x: React.ReactNode) => React.ReactNode }) {
  const [digs, setDigs] = React.useState<DigTicket[] | "off" | null>(null);
  const [photos, setPhotos] = React.useState<InstallPhoto[]>([]);
  const [failed, setFailed] = React.useState(false);
  const loadPhotos = React.useCallback(async () => {
    const list = await fetchInstallPhotos(jobId);
    if (list) setPhotos(list);
  }, [jobId]);
  React.useEffect(() => {
    const load = () => {
      if (document.visibilityState !== "visible") return;
      void fetchDigs(jobId).catch(() => null).then((d) => {
        setFailed(!d);
        if (d) setDigs(d);
      });
      void loadPhotos();
    };
    const first = window.setTimeout(load, 0);
    window.addEventListener(DIG_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener(DIG_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [jobId, loadPhotos]);
  React.useEffect(() => {
    if (Array.isArray(digs)) onShown?.(digs);
  }, [digs, onShown]);
  if (digs === "off") return isOffice && empty ? <div className="text-sm">Dig tickets aren&apos;t set up in Supabase yet.</div> : null;
  if (!digs) return empty ? <div className="text-sm">{failed ? "Couldn't load these. Check your signal." : "Loading…"}</div> : null;
  if (!digs.length) return empty;
  const { now, older } = splitDigs(digs);
  const ticket = (d: DigTicket) => <Ticket key={d.ticket} dig={d} jobId={jobId} isOffice={isOffice} canAdd={canAdd} photos={photos} onPhotos={loadPhotos} />;
  return frame(
    <>
      {digs.length > 1 ? (
        <div className="mb-3 rounded-xl border border-[rgba(255,255,255,.22)] p-3 text-[14px]">
          <div className="font-extrabold">{digs.length} tickets on this job</div>
          {[...now, ...older].map((d) => {
            const [text, color] = STATES[digState(d)];
            return <div key={d.ticket} className="mt-1 flex justify-between gap-3"><span className="font-extrabold tabular-nums">{d.ticket}</span><span className={"text-right font-extrabold " + color}>{text}</span></div>;
          })}
        </div>
      ) : null}
      {now.map(ticket)}
      {older.length ? (
        <details className="border-t border-[rgba(255,255,255,.2)] pt-2">
          <summary className="min-h-10 cursor-pointer py-2 text-[13px] font-extrabold">Older ticket{older.length === 1 ? "" : "s"}, {older.length}{older.some((d) => d.replies.some((r) => r.high)) ? <span className="text-[rgb(255,150,150)]"> · High priority line. Read it</span> : null}</summary>
          {older.map(ticket)}
        </details>
      ) : null}
    </>
  );
}

export const DigSetupLink = () => <Link href="/leads/dig" className="inline-block min-h-10 py-2 text-[13px] font-extrabold underline underline-offset-2">Connect a Gmail</Link>;
