"use client";

import React from "react";
import { PrimaryButton } from "@/components/ui";
import { saveFile } from "@/lib/fileBundle";
import { invoiceLink, paymentError, type Balance } from "@/lib/payments";
import { receiptPdf } from "@/lib/receiptPdf";

// Made ahead of the tap: a phone only opens its share menu right after one. It can't
// fill in who it's to when there's a file, so their number and email are here to copy.
export default function ReceiptPdf({ balance, onSent }: { balance: Balance; onSent?: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [message, setMessage] = React.useState("");
  const [copied, setCopied] = React.useState("");
  React.useEffect(() => {
    let stopped = false;
    invoiceLink(balance.id).then(receiptPdf).then((f) => !stopped && setFile(f), (e) => !stopped && setMessage(paymentError(e)));
    return () => {
      stopped = true;
    };
  }, [balance.id, balance.paid]);
  const send = async () => {
    setMessage("");
    try {
      await saveFile(file!);
      onSent?.();
    } catch (e: any) {
      if (e?.name !== "AbortError") setMessage("That didn't open. Try again.");
    }
  };
  const copy = (value: string) => void navigator.clipboard.writeText(value).then(() => setCopied(value), () => setMessage("Couldn't copy that. Press and hold it instead."));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <PrimaryButton type="button" className="min-h-12" disabled={!file} onClick={() => void send()}>{file ? "Send receipt as a PDF" : message ? "No PDF" : "Making the PDF…"}</PrimaryButton>
      {[balance.phone.trim(), balance.email.trim()].filter(Boolean).map((v) => (
        <div key={v} className="flex items-center justify-between gap-3 text-[13px]"><span className="min-w-0 select-text break-all">{v}</span><button type="button" onClick={() => copy(v)} className="min-h-10 shrink-0 font-extrabold underline underline-offset-2">{copied === v ? "Copied" : "Copy"}</button></div>
      ))}
      {message ? <div role="alert" className="text-[13px] font-extrabold">{message}</div> : null}
    </div>
  );
}
