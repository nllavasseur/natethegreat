export const CloseX = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
);

// To leave what's open: on the left, just above the bar at the bottom of the page.
// What's open leaves CORNER_X_ROOM under it so this never covers it.
export const CORNER_X_ROOM = "calc(env(safe-area-inset-bottom) + 172px)";
export function CornerX({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" data-no-swipe="true" aria-label="Close" onClick={onClose} className="fixed left-4 z-10 grid h-14 w-14 place-items-center rounded-full border border-[rgba(255,255,255,.35)] bg-[rgb(20,30,24)] text-white" style={{ bottom: "calc(env(safe-area-inset-bottom) + 108px)" }}>
      <CloseX />
    </button>
  );
}
