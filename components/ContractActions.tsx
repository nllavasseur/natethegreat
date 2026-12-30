"use client";

import Link from "next/link";
import React from "react";
import { Panel } from "@/components/CrewNotes";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import type { ContractData } from "@/lib/contractDoc";
import { cancelContract, contractError, contractLink, contractMailUrl, CONTRACTS_CHANGED, contractTextUrl, dueAfterSigning, fileSigned, listContracts, makeContract, openContract, PAPER, signedPdf, toSign, type Reach, type SentContract } from "@/lib/contracts";
import { saveFile } from "@/lib/fileBundle";
import type { JobFile } from "@/lib/jobFiles";
import { isAppSigned } from "@/lib/signedContracts";
import { money } from "@/lib/money";
import { readSavedMe } from "@/lib/staff";
import { fileWarrantyPhotos } from "@/lib/warrantyRequests";
import { clockTime, dayName, dayOf } from "@/lib/timeMath";

const LINE = "border-t border-[rgba(255,255,255,.2)]";
const CHECK_MS = 60_000;
const when = (iso: string) => `${dayName(dayOf(iso))}, ${clockTime(iso)}`;

// Text or email the link: to sign, or once it's signed, their copy.
export function ContractSend({ to, token, isSigned }: { to: Reach; token: string; isSigned: boolean }) {
  const [file, setFile] = React.useState<File | null>(null);
  // undefined: still looking.
  const [owes, setOwes] = React.useState<Reach["owes"]>(undefined);
  const [withPay, setWithPay] = React.useState(true);
  const [message, setMessage] = React.useState("");
  // Made ahead of the tap: a phone only opens its share menu right after one.
  React.useEffect(() => {
    if (!isSigned) return;
    let stopped = false;
    void (async () => {
      const c = await openContract(token).catch(() => null);
      if (c?.state !== "signed") return !stopped && setOwes(null);
      void dueAfterSigning(c).catch(() => null).then((x) => !stopped && setOwes(x));
      const made = await signedPdf(c).catch(() => null);
      if (!stopped && made) setFile(made.file);
    })();
    return () => {
      stopped = true;
    };
  }, [isSigned, token]);
  const copy = (value: string, said: string) => void navigator.clipboard.writeText(value).then(() => setMessage(said), () => setMessage("Couldn't copy that. Try again."));
  const isLooking = isSigned && owes === undefined;
  const full = { ...to, owes: withPay ? owes : null };
  return (
    <div className="grid grid-cols-2 gap-2">
      {isSigned && owes ? (
        <div className="col-span-2 grid gap-2">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="What to send">
            {[[true, "With invoice"], [false, "No pay link"]].map(([on, label]) => (
              <button key={String(label)} type="button" aria-pressed={withPay === on} onClick={() => setWithPay(Boolean(on))} className={"min-h-11 rounded-xl border text-[14px] font-extrabold " + (withPay === on ? "border-white bg-[rgba(255,255,255,.22)]" : "border-[rgba(255,255,255,.2)] bg-[rgba(255,255,255,.05)]")}>{withPay === on ? "✓ " : ""}{label}</button>
            ))}
          </div>
          <div className="text-[13px]">{withPay ? <>The confirmation has their invoice with it. <b>{money(owes.due)}</b> is due.</> : "Only confirms the contract, with their signed copy. Good for when they're paying by check."}</div>
        </div>
      ) : null}
      <PrimaryButton type="button" className="min-h-12" disabled={!to.phone.trim() || isLooking} onClick={() => window.location.assign(contractTextUrl(full, token, isSigned))}>{to.phone.trim() ? (isSigned ? "Text confirmation" : "Text link") : "No phone"}</PrimaryButton>
      <PrimaryButton type="button" className="min-h-12" disabled={!to.email.trim() || isLooking} onClick={() => window.location.assign(contractMailUrl(full, token, isSigned))}>{to.email.trim() ? (isSigned ? "Email confirmation" : "Email link") : "No email"}</PrimaryButton>
      {isSigned ? <SecondaryButton type="button" className="col-span-2 min-h-11" disabled={!file} onClick={() => void saveFile(file!).catch((e) => e?.name !== "AbortError" && setMessage("That didn't open. Try again."))}>{file ? "Send the PDF itself" : "Making the PDF…"}</SecondaryButton> : <SecondaryButton type="button" className="col-span-2 min-h-11" onClick={() => copy(contractLink(token), "Link copied.")}>Copy the link</SecondaryButton>}
      {message ? <div role="status" className="col-span-2 text-[13px] font-extrabold">{message}</div> : null}
    </div>
  );
}

// Makes the link for a contract that's on screen.
export function SendContractLink({ jobId, data, title, was, onClose }: { jobId: string; data: ContractData; title: string; was: number | null; onClose: () => void }) {
  const [token, setToken] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let stopped = false;
    makeContract(jobId, toSign(data), title, was).then((t) => !stopped && setToken(t), (e) => !stopped && setError(contractError(e)));
    return () => {
      stopped = true;
    };
  }, [data, jobId, title, was]);
  const { customer } = data.estimate;
  return (
    <Panel label="Send a link to sign" onClose={onClose}>
      <div className="text-white">
        <div className="text-lg font-black">Send a link to sign</div>
        <div className="mb-3 text-[13px]">{customer.name || "They"} can read the contract and warranty and sign on their own phone. You and Cam get a notification when it&apos;s signed. If the price changes first, the link stops working.</div>
        {token ? <ContractSend to={{ name: customer.name, phone: customer.phone, email: customer.email, total: Number(data.totals.total), was }} token={token} isSigned={false} /> : <div role={error ? "alert" : undefined} className="text-sm font-extrabold">{error || "Making the link…"}</div>}
        <SecondaryButton type="button" className="mt-2 min-h-11 w-full" onClick={onClose}>Close</SecondaryButton>
      </div>
    </Panel>
  );
}

// jobId: one job, or null for everyone's.
export function useContracts(jobId: string | null) {
  const [list, setList] = React.useState<SentContract[] | "off" | null>(null);
  React.useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const mine = ++latest;
      void listContracts(jobId).then((next) => next && mine === latest && setList(next));
    };
    const first = window.setTimeout(load, 0);
    const poll = window.setInterval(load, CHECK_MS);
    window.addEventListener(CONTRACTS_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      latest = -1;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(CONTRACTS_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [jobId]);
  return list;
}

const reach = (c: SentContract): Reach => ({ name: c.name, phone: c.phone, email: c.email, total: Number(c.total), was: c.was == null ? null : Number(c.was) });
const isStale = (c: SentContract) => Math.abs(Number(c.price) - Number(c.quote_total)) > 0.004;

function Contract({ c, isNewest, withName }: { c: SentContract; isNewest: boolean; withName: boolean }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [error, setError] = React.useState("");
  const what = `${c.was == null ? "Contract" : "Added work"}, ${c.was == null ? "" : `${money(Number(c.was))} to `}${money(Number(c.total))}`;
  return (
    <div className={"py-2 text-sm " + LINE}>
      {withName ? <Link href={`/jobs/${encodeURIComponent(c.job)}`} className="font-extrabold underline underline-offset-2">{c.name}</Link> : null}
      <div className={withName ? "" : "font-extrabold"}>{what}</div>
      {c.signed_at ? (
        <div className="text-[13px] font-extrabold text-[rgb(150,240,190)]">✓ Signed by {c.signed_by}, {when(c.signed_at)}{c.signed_here ? "" : ", from the link"}</div>
      ) : (
        <div className="text-[13px]">Link made {when(c.created_at)} by {c.created_by_name}. <b className={c.opened_at ? "" : "text-[rgb(255,214,10)]"}>{c.opened_at ? `Opened ${when(c.opened_at)}, not signed yet.` : "Not opened yet."}</b></div>
      )}
      {isStale(c) && isNewest ? <div className="text-[13px] font-extrabold text-[rgb(255,214,10)]">{c.signed_at ? `The price is ${money(Number(c.price))} now, so it needs a new signature.` : `The price is ${money(Number(c.price))} now, so this link stopped working. Send a new one.`}</div> : null}
      {c.signed_at || !isStale(c) ? <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className="min-h-10 text-[13px] font-extrabold underline underline-offset-2">{c.signed_at ? "Send confirmation" : "Send it again"}</button> : null}
      {c.signed_at ? null : <button type="button" onClick={() => window.confirm("Turn off this link? They won't be able to sign with it.") && void cancelContract(c.token).catch((e) => setError(contractError(e)))} className="ml-4 min-h-10 text-[13px] font-extrabold underline underline-offset-2">Turn off</button>}
      {isOpen ? <div className="mt-1"><ContractSend to={reach(c)} token={c.token} isSigned={Boolean(c.signed_at)} /></div> : null}
      {error ? <div role="alert" className="text-[13px] font-extrabold">{error}</div> : null}
    </div>
  );
}
const contractRows = (list: SentContract[], withName: boolean) => list.map((c) => <Contract key={c.token} c={c} withName={withName} isNewest={list.find((x) => x.job === c.job)?.token === c.token} />);

// One they signed on paper and someone added. Every page goes together.
function PaperContract({ files, to }: { files: JobFile[]; to: Reach }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [made, setMade] = React.useState<File[] | null>(null);
  const [message, setMessage] = React.useState("");
  const paths = files.map((f) => f.path).join("|");
  React.useEffect(() => {
    if (!isOpen) return;
    let stopped = false;
    void Promise.all(files.map(async (f, i) => {
      const res = await fetch(f.src);
      if (!res.ok) throw new Error("not_read");
      const isPdf = f.path!.endsWith(".pdf");
      return new File([await res.blob()], `Signed contract${files.length > 1 ? ` ${i + 1}` : ""}.${isPdf ? "pdf" : "jpg"}`, { type: isPdf ? "application/pdf" : "image/jpeg" });
    })).then((next) => !stopped && setMade(next), () => !stopped && setMessage("Couldn't get the contract. Check your signal and try again."));
    return () => {
      stopped = true;
    };
    // The links are new each time the files load; the files are the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, paths]);
  return (
    <div className={"py-2 text-sm " + LINE}>
      <div className="font-extrabold">Signed on paper{files.length > 1 ? `, ${files.length} pages` : ""}</div>
      <div className="text-[13px] font-extrabold text-[rgb(150,240,190)]">✓ Added by {files.at(-1)!.added_by_name}, {when(files.at(-1)!.created_at)}</div>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)} className="min-h-10 text-[13px] font-extrabold underline underline-offset-2">Send confirmation</button>
      {isOpen ? (
        <div className="mt-1 grid grid-cols-2 gap-2">
          <div className="col-span-2 text-[13px]">Says you have their signed contract. There&apos;s no link and nothing to pay on it.</div>
          <PrimaryButton type="button" className="min-h-12" disabled={!to.phone.trim()} onClick={() => window.location.assign(contractTextUrl(to, PAPER, true))}>{to.phone.trim() ? "Text confirmation" : "No phone"}</PrimaryButton>
          <PrimaryButton type="button" className="min-h-12" disabled={!to.email.trim()} onClick={() => window.location.assign(contractMailUrl(to, PAPER, true))}>{to.email.trim() ? "Email confirmation" : "No email"}</PrimaryButton>
          <SecondaryButton type="button" className="col-span-2 min-h-11" disabled={!made} onClick={() => void saveFile(made![0], ...made!.slice(1)).catch((e) => e?.name !== "AbortError" && setMessage("That didn't open. Try again."))}>{made ? "Send the contract itself" : "Getting the contract…"}</SecondaryButton>
          {message ? <div role="alert" className="col-span-2 text-[13px] font-extrabold">{message}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

// On a job: what's been sent, opened and signed.
export function ContractsCard({ jobId, signHref, files, to }: { jobId: string; signHref: string; files: JobFile[]; to: Reach }) {
  const list = useContracts(jobId);
  // The ones signed in the app are listed on their own.
  const paper = files.filter((f) => f.kind === "contract" && f.path && f.src && !isAppSigned(f));
  if (list === "off") return null;
  return (
    <GlassCard className="p-4">
      <div className="mb-2 text-base font-black">Contract</div>
      {paper.length ? <PaperContract files={paper} to={to} /> : null}
      {list?.length ? contractRows(list, false) : paper.length ? null : <div className={"py-2 text-sm " + LINE}>{list ? "Nothing signed in the app yet." : "Loading…"}</div>}
      <Link href={signHref} className="mt-2 block"><PrimaryButton className="min-h-11 w-full">{paper.length || list?.some((c) => c.signed_at) ? "Get a new signature" : "E-sign or send a link"}</PrimaryButton></Link>
    </GlassCard>
  );
}

// Everyone's, from the calendar's menu.
export function ContractsPanel({ list, onClose }: { list: SentContract[] | "off" | null; onClose: () => void }) {
  const all = Array.isArray(list) ? list : [];
  const groups = [["Waiting to be signed", all.filter((c) => !c.signed_at)], ["Signed", all.filter((c) => c.signed_at)]] as const;
  return (
    <Panel label="Contracts" onClose={onClose}>
      <div className="text-lg font-black">Contracts</div>
      <div className="mt-1 min-h-0 overflow-y-auto overscroll-contain">
        {list === "off" ? <div className="text-sm">This isn&apos;t set up in Supabase yet.</div> : !list ? <div className="text-sm">Loading…</div> : all.length ? groups.map(([title, rows]) => (rows.length ? <div key={title} className="mt-2"><div className="mb-1 text-[15px] font-black">{title}, {rows.length}</div>{contractRows(rows, true)}</div> : null)) : <div className="text-sm">None yet. Open a contract and tap E-sign.</div>}
      </div>
      <div className="mt-2 text-[12px] text-[var(--muted)]">From the last 4 months. Older ones are in their Job files.</div>
      <SecondaryButton className="mt-2 min-h-11" onClick={onClose}>Close</SecondaryButton>
    </Panel>
  );
}

// Whichever office phone is open files what's been signed, and photos from warranty emails.
export function SignedFiler() {
  React.useEffect(() => {
    const run = () => document.visibilityState === "visible" && readSavedMe()?.role === "office" && void Promise.all([fileSigned(), fileWarrantyPhotos()]);
    const first = window.setTimeout(run, 3000);
    const poll = window.setInterval(run, CHECK_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
  return null;
}
