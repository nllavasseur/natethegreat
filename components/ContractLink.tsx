"use client";

import { useParams } from "next/navigation";
import React from "react";
import SignContract, { Pages } from "@/components/SignContract";
import { dueAfterSigning, openContract, signedPdf, type OpenedContract, type SavedSignature } from "@/lib/contracts";
import { customerFirstName } from "@/lib/contractEmail";
import { saveFile } from "@/lib/fileBundle";
import { money } from "@/lib/money";
import { NATHAN } from "@/lib/salesperson";
import { WARRANTY_SUBJECT } from "@/lib/warranty";

const BUTTON = "mx-auto min-h-14 w-full max-w-[420px] rounded-full border-2 px-5 text-[17px] font-black shadow disabled:opacity-60 ";
const GREEN = "border-[#123f1b] bg-[#1c7a34] text-white";
const PLAIN = "border-[#244B2A] bg-white text-[#244B2A]";

// What the customer opens from their link: read, sign, and come back for their copy. No
// sign-in: the link itself is the key.
export default function ContractLink() {
  const token = String(useParams<{ token: string }>().token || "");
  const [contract, setContract] = React.useState<OpenedContract | null | "failed">();
  const [isSigning, setIsSigning] = React.useState(false);
  const [justSigned, setJustSigned] = React.useState(false);
  const [pdf, setPdf] = React.useState<{ file: File; images: string[] } | null>(null);
  const [error, setError] = React.useState("");
  const [owes, setOwes] = React.useState<{ due: number; link: string } | null>(null);
  const load = React.useCallback(async () => {
    try {
      setContract(await openContract(token));
    } catch {
      setContract("failed");
    }
  }, [token]);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);
  const signed = contract && contract !== "failed" && contract.state === "signed" ? contract : null;
  React.useEffect(() => {
    if (!signed) return;
    let stopped = false;
    void dueAfterSigning(signed).then((x) => !stopped && setOwes(x), () => null);
    void signedPdf(signed).then((x) => !stopped && setPdf(x), () => !stopped && setError("Your copy couldn't be made. Refresh this page to try again."));
    return () => {
      stopped = true;
    };
  }, [signed]);

  const submit = async (signatures: SavedSignature[]) => {
    const res = await fetch("/api/sign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, signatures }) });
    const out = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
    if (!out?.ok) throw new Error(out?.reason ?? "failed");
    setJustSigned(true);
    await load();
    setIsSigning(false);
  };
  const say = (text: string) => <main className="grid min-h-dvh place-items-center bg-white px-6 text-center text-[16px] text-[#111]"><div>{text}</div></main>;
  if (contract === undefined) return say("Loading…");
  if (contract === "failed") return say("This couldn't load. Check your signal and refresh the page.");
  if (!contract) return say(`This link isn't right. Call or text us at ${NATHAN.phone}.`);
  if (contract.state === "old") return say(`This contract has been updated, so this link doesn't work anymore. We'll send you a new one, or you can call or text us at ${NATHAN.phone}.`);

  const { data } = contract;
  const first = customerFirstName(data.estimate.customer.name);
  const total = money(Number(data.totals.total));
  const ask = `mailto:${data.company.email}?subject=${encodeURIComponent(`${WARRANTY_SUBJECT}: ${[data.estimate.customer.name, data.estimate.projectAddress].filter(Boolean).join(", ")}`)}&body=${encodeURIComponent(`Name: ${data.estimate.customer.name}\r\nAddress: ${data.estimate.projectAddress}\r\n\r\nWhat's wrong:\r\n\r\n\r\n(Please attach a few photos.)`)}`;
  return (
    <main className="min-h-dvh bg-white text-[#111]">
      <div className="mx-auto max-w-[760px] px-4 pb-12 pt-[calc(env(safe-area-inset-top)+16px)] text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/IMG_3454.JPG" alt="Vasseur Fencing" className="mx-auto h-[120px] w-auto object-contain" />
        {signed ? (
          <>
            <h1 className="mt-2 !text-[26px] font-black !normal-case !tracking-tight">{justSigned ? `Thank you${first ? `, ${first}` : ""}!` : "Your signed contract"}</h1>
            <div className="mt-1 text-[16px]">{justSigned ? "It's signed, and we've been told. Save your copy below. This link will always bring you back to it." : `Signed ${new Date(signed.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}, for ${total}.`}</div>
            <div className="mt-5 grid gap-3">
              {owes ? (
                <>
                  <div className="text-[16px]"><b>Next: {signed.was == null ? "your deposit" : "the deposit for the added work"}.</b> We order your materials once it&apos;s in.</div>
                  <a href={owes.link} className={BUTTON + GREEN + " grid place-items-center"}>See your invoice and pay {money(owes.due)}</a>
                </>
              ) : null}
              <button type="button" disabled={!pdf} onClick={() => void saveFile(pdf!.file).catch((e) => e?.name !== "AbortError" && setError("That didn't open. Try again."))} className={BUTTON + (owes ? PLAIN : GREEN)}>{pdf ? "Save my copy (PDF)" : error ? "No copy yet" : "Making your copy…"}</button>
              <a href={ask} className={BUTTON + PLAIN + " grid place-items-center"}>Email a warranty request</a>
            </div>
            {error ? <div role="alert" className="mt-3 text-[15px] font-bold text-[#A52B2B]">{error}</div> : null}
            {pdf ? <div className="mt-6 border border-[#ccc]"><Pages images={pdf.images} label="Your signed contract" /></div> : null}
          </>
        ) : (
          <>
            <h1 className="mt-2 !text-[26px] font-black !normal-case !tracking-tight">{contract.was == null ? "Your fence contract" : "Your updated contract"}</h1>
            <div className="mt-1 text-[16px]">{first ? `Hi ${first}! ` : ""}{contract.was == null ? `Your contract for ${total} is ready to read and sign.` : `This has the added work in it. It was ${money(contract.was)}, and the new total is ${total}.`} Your one year workmanship warranty is with it.</div>
            <button type="button" onClick={() => setIsSigning(true)} className={BUTTON + GREEN + " mt-6"}>Read and sign</button>
          </>
        )}
        <div className="mt-6 text-[14px]">Questions? Call or text {data.company.salespersonName || "us"} at <a href={`tel:${data.company.phone.replace(/[^0-9+]/g, "")}`} className="font-bold underline">{data.company.phone}</a>.</div>
      </div>
      {isSigning && contract.state === "open" ? <SignContract data={data} title={contract.title} was={contract.was} onSubmit={submit} onClose={() => setIsSigning(false)} done={null} /> : null}
    </main>
  );
}
