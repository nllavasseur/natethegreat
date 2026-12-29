"use client";

import React from "react";
import { ActionMenu, DotsButton, type MenuAction, type OpenMenu } from "@/components/ActionMenu";
import { Panel } from "@/components/CrewNotes";
import ReceiptPdf from "@/components/ReceiptPdf";
import { SecondaryButton } from "@/components/ui";
import { billEmailUrl, billTextUrl, fetchBalances, invoiceLink, PAYMENTS_CHANGED, paymentError, receiptLink, type Balance, type BillKind } from "@/lib/payments";
import { readSavedMe } from "@/lib/staff";

// Added work, invoices and receipts, from the top of a job file.
export default function JobBillMenu({ job, refreshKey, isSold }: { job: { id: string; name: string }; refreshKey: unknown; isSold: boolean }) {
  const [menu, setMenu] = React.useState<OpenMenu | null>(null);
  const [balance, setBalance] = React.useState<Balance | null>(null);
  const [link, setLink] = React.useState("");
  const [why, setWhy] = React.useState("Loading. Close this and try again");
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const close = React.useCallback(() => setMenu(null), []);
  React.useEffect(() => {
    let stopped = false;
    const load = async () => {
      const all = await fetchBalances();
      if (stopped) return;
      if (!all || all === "off") return setWhy(all ? "Payments aren't set up in Supabase yet" : "Couldn't load. Pull down to try again");
      const b = all.jobs.find((x) => x.id === job.id) ?? null;
      setBalance(b);
      if (!b) return setWhy("Once this job is sold");
      // Made ahead, so the tap that opens Messages or Mail isn't kept waiting.
      await invoiceLink(job.id).then((l) => !stopped && setLink(l), (e) => !stopped && setWhy(paymentError(e)));
    };
    const onChange = () => void load();
    const first = window.setTimeout(onChange, 0);
    window.addEventListener(PAYMENTS_CHANGED, onChange);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.removeEventListener(PAYMENTS_CHANGED, onChange);
    };
  }, [job.id, refreshKey]);

  const sender = readSavedMe()?.name ?? "";
  const actionsFor = (kind: BillKind): MenuAction[] => {
    const url = kind === "receipt" ? receiptLink(link) : link;
    const missing = !balance || !link ? why : kind === "receipt" ? (Number(balance.paid) > 0 ? "" : "No payments added yet") : Number(balance.price) > 0 ? "" : "No price on this job";
    const phone = missing || (balance!.phone.trim() ? "" : "No phone number");
    const email = missing || (balance!.email.trim() ? "" : "No email");
    return [
      ...(kind === "receipt" ? [{ label: "Send receipt as PDF", note: missing || undefined, disabled: Boolean(missing), divider: true, onSelect: () => setPdfOpen(true) }] : []),
      { label: kind === "receipt" ? "Text receipt link" : "Text invoice", note: phone || undefined, disabled: Boolean(phone), onSelect: () => window.location.assign(billTextUrl(kind, balance!, url, sender)) },
      { label: kind === "receipt" ? "Email receipt link" : "Email invoice", note: email || undefined, disabled: Boolean(email), onSelect: () => window.location.assign(billEmailUrl(kind, balance!, url, sender)) },
      { label: `See the ${kind}`, note: missing || undefined, disabled: Boolean(missing), onSelect: () => window.location.assign(url) }
    ];
  };
  return (
    <>
      <DotsButton label={`Invoice and receipt for ${job.name}`} title={job.name} actions={[{ label: "Add-on work", note: isSold ? "Change the quote and get it signed" : "Only on a sold job", disabled: !isSold, onSelect: () => window.location.assign(`/estimates?draft=${encodeURIComponent(job.id)}&addon=1`) }, ...actionsFor("invoice").map((a, i) => (i ? a : { ...a, divider: true })), ...actionsFor("receipt")]} onOpen={setMenu} />
      {menu ? <ActionMenu menu={menu} onClose={close} /> : null}
      {pdfOpen && balance ? (
        <Panel label="Receipt PDF" onClose={() => setPdfOpen(false)}>
          <div className="text-lg font-black">Send the receipt</div>
          <div className="mb-3 break-words text-[13px]">Pick Messages or Mail, then add {balance.name}.</div>
          <ReceiptPdf balance={balance} />
          <SecondaryButton type="button" className="mt-2 min-h-11" onClick={() => setPdfOpen(false)}>Close</SecondaryButton>
        </Panel>
      ) : null}
    </>
  );
}
