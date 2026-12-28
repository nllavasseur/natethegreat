import React from "react";

const SMALLEST = 0.72;

// Shrinks a page of the swipe viewer until it fits, down to where it's still easy to
// read. Past that, or once something on it is opened, it scrolls.
export default function FitSlide({ children }: React.PropsWithChildren) {
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const pageRef = React.useRef<HTMLDivElement | null>(null);
  React.useLayoutEffect(() => {
    const fit = () => {
      const box = boxRef.current;
      const page = pageRef.current;
      if (!box || !page || page.querySelector("details[open]")) return;
      // Smaller words also wrap less, so step down instead of working it out.
      for (let zoom = 1; zoom >= SMALLEST; zoom -= 0.04) {
        page.style.setProperty("zoom", String(zoom));
        if (box.scrollHeight <= box.clientHeight + 1) break;
      }
    };
    fit();
    const watch = new ResizeObserver(fit);
    if (boxRef.current) watch.observe(boxRef.current);
    return () => watch.disconnect();
  }, [children]);
  return (
    <div ref={boxRef} className="vf-sharp" style={{ flex: "1 1 0", minHeight: 0, width: "100%", maxWidth: 620, overflowY: "auto", overflowX: "hidden", overscrollBehavior: "contain", touchAction: "pan-y", padding: "0 8px" }}>
      <div ref={pageRef}>{children}</div>
    </div>
  );
}
