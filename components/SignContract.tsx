"use client";

import React from "react";
import { createPortal } from "react-dom";
import { Input, PrimaryButton, SecondaryButton } from "@/components/ui";
import { contractSigners, renderContractPdfFile, traceStroke, type ContractData, type ContractSignature, type SignaturePoint } from "@/lib/contractDoc";
import { loadLogo } from "@/lib/billPdf";
import { contractError, type SavedSignature } from "@/lib/contracts";
import { money } from "@/lib/money";

type Ink = Pick<ContractSignature, "strokes">;

// Where a finger or a pencil draws. Keeps the lines, not a picture, so they come out
// sharp on the contract.
function SignaturePad({ label, onInk }: { label: string; onInk: (ink: Ink | null) => void }) {
  const ref = React.useRef<HTMLCanvasElement | null>(null);
  const strokes = React.useRef<SignaturePoint[][]>([]);
  const size = React.useRef({ w: 0, h: 0 });
  // The finger or pencil that's down, and where the pad was when it came down.
  const active = React.useRef<{ id: number; left: number; top: number } | null>(null);
  // Once there's a pencil, a touch is only the hand holding it.
  const hasPen = React.useRef(false);
  const [isBlank, setIsBlank] = React.useState(true);
  const inkRef = React.useRef(onInk);
  React.useEffect(() => {
    inkRef.current = onInk;
  }, [onInk]);
  const pen = () => {
    const c = ref.current!.getContext("2d")!;
    c.lineWidth = 2.8;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = "#0b1f5c";
    return c;
  };
  const report = React.useCallback(() => {
    // A stray tap isn't a signature.
    const length = strokes.current.reduce((n, s) => n + s.reduce((m, p, i) => (i ? m + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : m), 0), 0);
    inkRef.current(length > 40 ? { strokes: strokes.current.map((s) => [...s]) } : null);
  }, []);
  React.useEffect(() => {
    const el = ref.current!;
    const scale = Math.max(2, window.devicePixelRatio || 1);
    const fit = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      // Hidden while they check the page.
      if (!w || !h || (w === size.current.w && h === size.current.h)) return;
      const k = size.current.w ? Math.min(w / size.current.w, h / size.current.h) : 1;
      size.current = { w, h };
      el.width = w * scale;
      el.height = h * scale;
      const c = pen();
      c.scale(scale, scale);
      // Turning the tablet changes the pad, so the signature is kept to fit it.
      if (k !== 1) strokes.current = strokes.current.map((s) => s.map((p) => ({ x: p.x * k, y: p.y * k })));
      strokes.current.forEach((s) => traceStroke(c, s));
      if (k !== 1 && strokes.current.length) report();
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [report]);
  const add = (e: { clientX: number; clientY: number }) => {
    const p = { x: Math.round((e.clientX - active.current!.left) * 10) / 10, y: Math.round((e.clientY - active.current!.top) * 10) / 10 };
    const s = strokes.current.at(-1)!;
    const [b, a] = [s.at(-1), s.at(-2)];
    if (b && Math.hypot(p.x - b.x, p.y - b.y) < 0.6) return;
    s.push(p);
    const c = pen();
    c.beginPath();
    if (!b) {
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + 0.1, p.y);
    } else {
      c.moveTo(a ? (a.x + b.x) / 2 : b.x, a ? (a.y + b.y) / 2 : b.y);
      c.quadraticCurveTo(b.x, b.y, (b.x + p.x) / 2, (b.y + p.y) / 2);
    }
    c.stroke();
  };
  const stop = (e: React.PointerEvent) => {
    if (active.current?.id !== e.pointerId) return;
    active.current = null;
    report();
  };
  return (
    <div className="relative">
      <canvas
        ref={ref}
        role="img"
        aria-label={`${label}: sign here`}
        className="block h-[150px] w-full rounded-xl border-2 border-[rgba(0,0,0,.35)] bg-white min-[700px]:h-[210px]"
        style={{ touchAction: "none", WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" }}
        onPointerDown={(e) => {
          if (e.pointerType === "pen" && !hasPen.current) {
            hasPen.current = true;
            // The palm can land first and leave a mark.
            if (active.current) {
              strokes.current.pop();
              active.current = null;
              const c = pen();
              c.clearRect(0, 0, size.current.w, size.current.h);
              strokes.current.forEach((s) => traceStroke(c, s));
            }
          }
          if (active.current || (hasPen.current && e.pointerType !== "pen")) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const box = e.currentTarget.getBoundingClientRect();
          active.current = { id: e.pointerId, left: box.left, top: box.top };
          setIsBlank(false);
          strokes.current.push([]);
          add(e);
        }}
        onPointerMove={(e) => {
          if (active.current?.id !== e.pointerId) return;
          // Every point since the last frame, so fast loops stay round.
          const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
          (all.length ? all : [e.nativeEvent]).forEach(add);
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-9 border-t border-[rgba(0,0,0,.45)]" />
      {isBlank ? <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[13px] text-[rgba(0,0,0,.6)]">Sign here</div> : (
        <button
          type="button"
          onClick={() => {
            strokes.current = [];
            setIsBlank(true);
            onInk(null);
            ref.current!.getContext("2d")!.clearRect(0, 0, size.current.w, size.current.h);
          }}
          className="absolute right-1 top-1 min-h-11 px-3 text-[14px] font-extrabold text-[rgb(140,30,30)] underline underline-offset-2"
        >
          Clear
        </button>
      )}
    </div>
  );
}

// The pages as they'll be saved, one under the other. Tap to read up close.
export function Pages({ images, label, showSignature = false }: { images: string[]; label: string; showSignature?: boolean }) {
  const [isBig, setIsBig] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  // Goes to the spot that was tapped.
  const zoom = (e: React.MouseEvent) => {
    const box = boxRef.current!;
    const r = box.firstElementChild!.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    setIsBig(!isBig);
    requestAnimationFrame(() => box.scrollTo(x * box.scrollWidth - box.clientWidth / 2, y * box.scrollHeight - box.clientHeight / 2));
  };
  return (
    <div ref={boxRef} className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-xl bg-[rgb(120,120,120)]">
      <div className={isBig ? "w-[240%] min-[700px]:w-[180%]" : "w-full"}>
        {images.map((src, i) => (
          <button key={i} type="button" aria-label={isBig ? "Make it smaller" : "Read it up close"} onClick={zoom} className="mb-2 block w-full touch-manipulation bg-white last:mb-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${label}, page ${i + 1}`} className="block w-full" onLoad={(e) => i === 0 && showSignature && boxRef.current?.scrollTo(0, e.currentTarget.offsetHeight - boxRef.current.clientHeight + 60)} />
          </button>
        ))}
      </div>
    </div>
  );
}

const WIDE = "(min-width: 700px)";
const onWide = (changed: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", changed);
  return () => m.removeEventListener("change", changed);
};

// Signing on this phone or tablet, theirs or ours. A tablet has the pages and the
// signature on one screen; a phone takes them one at a time. onSubmit saves it.
export default function SignContract({ data, title, was, note, onSubmit, onSendLink, onClose, done }: { data: ContractData; title: string; was: number | null; note?: string; onSubmit: (signatures: SavedSignature[]) => Promise<void>; onSendLink?: () => void; onClose: () => void; done: React.ReactNode }) {
  const [signers] = React.useState(() => contractSigners(data));
  const [names, setNames] = React.useState(() => signers.map((s) => s.name));
  const [ink, setInk] = React.useState<Array<Ink | null>>(() => signers.map(() => null));
  const [agreed, setAgreed] = React.useState(false);
  const [step, setStep] = React.useState<"read" | "sign" | "check" | "done">("read");
  const [made, setMade] = React.useState<string[]>([]);
  const [state, setState] = React.useState("");
  const [plain, setPlain] = React.useState<string[]>([]);
  const logo = React.useRef<HTMLImageElement | null>(null);
  React.useEffect(() => {
    let stopped = false;
    void loadLogo().catch(() => null).then((mark) => {
      if (stopped) return;
      logo.current = mark;
      setPlain(renderContractPdfFile(data, title, "auto", { was, logo: mark })?.images ?? []);
    });
    return () => {
      stopped = true;
    };
  }, [data, title, was]);
  const isSaving = state === "Saving…";
  const isReady = plain.length > 0 && agreed && ink.some(Boolean) && ink.every((x, i) => !x || names[i].trim());
  const signatures = (): SavedSignature[] => ink.map((x, i) => (x ? { strokes: x.strokes, name: names[i].trim() } : null));
  const both = data.warranty?.length ? " and warranty" : "";

  const review = () => {
    const at = new Date();
    const res = renderContractPdfFile(data, title, "auto", { signatures: signatures().map((s) => s && { ...s, at }), was, logo: logo.current });
    if (!res) return setState("That contract couldn't be made. Close this and try again.");
    setState("");
    setMade(res.images);
    setStep("check");
  };
  const submit = async () => {
    setState("Saving…");
    try {
      await onSubmit(signatures());
      setState("");
      setStep("done");
    } catch (e) {
      setState(`${contractError(e)} The signature is still here.`);
    }
  };
  const close = () => {
    if (isSaving) return;
    if (step !== "done" && ink.some(Boolean) && !window.confirm("Close without saving? You'd have to sign again.")) return;
    onClose();
  };
  const alert = state && !isSaving ? <div role="alert" className="mt-2 text-[13px] font-extrabold text-[rgb(255,170,170)]">{state}</div> : null;
  const sendLink = onSendLink ? <button type="button" onClick={onSendLink} className="mt-2 min-h-11 w-full text-[14px] font-extrabold underline underline-offset-2">Not here? Send a link to sign</button> : null;

  const isWide = React.useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
  const isSigning = step === "read" || step === "sign";
  const showsPage = isSigning && (isWide || step === "read");
  const showsPad = isSigning && (isWide || step === "sign");
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[94] grid grid-cols-[minmax(0,1fr)] place-items-center p-3 text-white" role="dialog" aria-modal="true" aria-label="Sign the contract" data-no-swipe="true">
      <div className="absolute inset-0 touch-none bg-black/70" />
      <div className={"relative flex w-full flex-col rounded-3xl border border-[rgba(255,255,255,.2)] bg-[rgb(28,38,32)] p-4 " + (step === "done" ? "max-w-[520px]" : "max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] max-w-[1180px] min-[700px]:h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)]")}>
        {/* Both stay in place, so turning the tablet or going back keeps the signature. */}
        <div className={isSigning ? "flex min-h-0 flex-1 flex-col gap-4 min-[700px]:landscape:grid min-[700px]:landscape:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]" : "hidden"}>
          <section className={showsPage ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <div className="text-lg font-black">Read the contract{both}</div>
            <div className="mb-2 text-[13px]">{both ? "The warranty is page 2, below the contract. " : ""}Tap to read up close.{note ? ` ${note}` : ""}</div>
            {plain.length ? <Pages images={plain} label="The contract" /> : <div className="grid min-h-0 flex-1 place-items-center text-sm">Loading…</div>}
            {isWide ? null : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <SecondaryButton type="button" className="min-h-12" onClick={close}>Close</SecondaryButton>
                <PrimaryButton type="button" className="min-h-12" disabled={!plain.length} onClick={() => setStep("sign")}>Sign it</PrimaryButton>
              </div>
            )}
            {isWide ? null : sendLink}
          </section>
          <section className={showsPad ? "flex min-h-0 flex-col min-[700px]:max-h-[58%] min-[700px]:shrink-0 min-[700px]:landscape:max-h-none" : "hidden"}>
            <div className="text-lg font-black">Sign the contract</div>
            <div className="text-[14px]">{was == null ? <>Total <b>{money(Number(data.totals.total))}</b>, with <b>{money(Number(data.estimate.depositTotal))}</b> due before materials are ordered.</> : <>Was {money(was)}. The new total is <b>{money(Number(data.totals.total))}</b>.</>}</div>
            <div className="mt-3 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto overscroll-contain">
              {signers.map((s, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  <label className="grid gap-1 text-[13px] font-extrabold">{s.role} name<Input className="!text-white" value={names[i]} maxLength={80} autoComplete="off" onChange={(e) => setNames((prev) => prev.map((n, k) => (k === i ? e.target.value : n)))} /></label>
                  <SignaturePad label={`${s.role} signature`} onInk={(x) => setInk((prev) => prev.map((o, k) => (k === i ? x : o)))} />
                </div>
              ))}
              {signers.length > 1 ? <div className="text-[13px]">Anyone who isn&apos;t here can be left blank and sign another time.</div> : null}
              <label className="flex min-h-11 touch-manipulation items-start gap-3 text-[14px]"><input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I&apos;ve read and accept this contract{both}. I agree to the terms of cost and scope of work, and I&apos;m signing electronically.</label>
            </div>
            {alert}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <SecondaryButton type="button" className="min-h-12" onClick={() => (isWide || ink.some(Boolean) ? close() : setStep("read"))}>{isWide || ink.some(Boolean) ? "Cancel" : "Back"}</SecondaryButton>
              <PrimaryButton type="button" className="min-h-12" disabled={!isReady} onClick={review}>Next</PrimaryButton>
            </div>
            {isWide ? sendLink : null}
          </section>
        </div>
        {step === "check" ? (
          <>
            <div className="text-lg font-black">Check it and submit</div>
            <div className="mb-2 text-[13px]">This is what gets saved, with the signature at the bottom.</div>
            <Pages images={made} label="The signed contract" showSignature />
            {alert}
            <div className="mt-3 grid w-full max-w-[560px] grid-cols-2 gap-2 self-center">
              <SecondaryButton type="button" className="min-h-12" disabled={isSaving} onClick={() => setStep("sign")}>Back</SecondaryButton>
              <PrimaryButton type="button" className="min-h-12" disabled={isSaving} onClick={() => void submit()}>{isSaving ? state : "Submit"}</PrimaryButton>
            </div>
          </>
        ) : null}
        {step === "done" ? done : null}
      </div>
    </div>,
    document.body
  );
}
