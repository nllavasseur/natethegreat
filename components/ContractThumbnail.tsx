"use client";

import React from "react";

const FRAME_W = 720;

// The whole contract, shrunk to fit. Tapping it opens the real one.
export default function ContractThumbnail({ draftId, onOpen }: { draftId: string; onOpen: () => void }) {
  const boxRef = React.useRef<HTMLButtonElement | null>(null);
  const [boxW, setBoxW] = React.useState(326);
  // Where the contract sits inside the frame, to crop out what surrounds it.
  const [page, setPage] = React.useState({ x: 24, y: 24, w: 672, h: 1000 });
  const watcherRef = React.useRef<MutationObserver | null>(null);

  React.useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(() => box.clientWidth && setBoxW(box.clientWidth));
    ro.observe(box);
    return () => {
      ro.disconnect();
      watcherRef.current?.disconnect();
    };
  }, []);

  // The contract fills in after its data loads, so measure again as it changes.
  const onLoad = (e: React.SyntheticEvent<HTMLIFrameElement>) => {
    const doc = e.currentTarget.contentDocument;
    if (!doc) return;
    const measure = () => {
      const box = doc.querySelector<HTMLElement>(".page")?.getBoundingClientRect();
      if (!box?.width) return;
      const next = { x: box.left, y: box.top + (doc.defaultView?.scrollY ?? 0), w: box.width, h: box.height };
      setPage((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    watcherRef.current?.disconnect();
    watcherRef.current = new MutationObserver(measure);
    watcherRef.current.observe(doc.body, { childList: true, subtree: true, characterData: true });
    doc.addEventListener("load", measure, true); // the logo
    measure();
  };

  const scale = boxW / page.w;
  return (
    <button
      ref={boxRef}
      type="button"
      data-no-swipe="true"
      aria-label="Open contract"
      onClick={onOpen}
      className="relative mx-auto block w-full max-w-[420px] overflow-hidden rounded-2xl border border-[rgba(255,255,255,.12)] bg-white"
      style={{ height: page.h * scale }}
    >
      <iframe
        title="Contract preview"
        src={`/estimates/contract?draft=${encodeURIComponent(draftId)}&embed=1`}
        onLoad={onLoad}
        tabIndex={-1}
        scrolling="no"
        className="absolute left-0 top-0 block border-0 pointer-events-none"
        style={{
          width: FRAME_W,
          height: page.y + page.h + 24,
          transformOrigin: "top left",
          transform: `scale(${scale}) translate(${-page.x}px, ${-page.y}px)`
        }}
      />
    </button>
  );
}
