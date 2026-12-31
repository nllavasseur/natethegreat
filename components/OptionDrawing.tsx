import { PAINT } from "@/components/GateDrawing";
import type { AddOn, Cap, Extra } from "@/lib/aluminumDistributors";

type What = Extra | AddOn | `cap-${Cap}` | "latch-gravity" | "latch-pool" | "latch-lock" | "latch-both" | "latch-alarm";

// A tip for a picket at x, sitting on top of it at y.
function Tip({ what, x, y }: { what: What; x: number; y: number }) {
  if (what === "imperial") return <path d={`M${x - 5} ${y}L${x} ${y - 18}L${x + 5} ${y}ZM${x - 7} ${y}h14v3h-14Z`} />;
  if (what === "fleur") return <path d={`M${x} ${y - 20}q6 8 0 16q-6 -8 0 -16ZM${x - 2} ${y - 3}q-9 0 -8 -10q5 1 8 7ZM${x + 2} ${y - 3}q9 0 8 -10q-5 1 -8 7ZM${x - 7} ${y - 3}h14v3h-14Z`} />;
  return <path d={`M${x} ${y - 20}q8 9 3 15h-6q-5 -6 3 -15ZM${x - 6} ${y - 4}h12v4h-12Z`} />;
}

// A close-up of something that can be added, drawn. For telling them apart, not for exact shapes.
export default function OptionDrawing({ what, color }: { what: What; color: string }) {
  const paint = PAINT[color] ?? PAINT.Black;
  const isTip = what === "finials" || what === "monarch" || what === "imperial" || what === "fleur";
  const pickets = [20, 50, 80, 110, 140];
  const spaces = [35, 65, 95, 125];
  const isCap = what.startsWith("cap-");
  const isLatch = what.startsWith("latch-");
  return (
    <svg viewBox="0 0 160 100" className="aspect-[8/5] w-full rounded-lg" aria-hidden="true">
      <rect width="160" height="100" fill={color === "White" ? "#7f9a78" : "#cfdccb"} />
      {isCap ? (
        <g fill={paint}>
          <rect x="62" y="52" width="36" height="48" />
          <rect x="57" y="44" width="46" height="9" rx="1.5" />
          {what === "cap-ball" ? <><rect x="73" y="38" width="14" height="7" /><circle cx="80" cy="25" r="15" /></> : null}
          {what === "cap-solar" ? <><rect x="62" y="24" width="36" height="20" fill="#ffe9a3" stroke={paint} strokeWidth="3" /><path d="M54 24L66 13H94L106 24Z" /><path d="M69 15.500H91L97 21H63Z" fill="#3c5f8f" /></> : null}
        </g>
      ) : isLatch ? (
        <g fill={paint}>
          <rect x="24" y="0" width="22" height="100" />
          <rect x="60" y="0" width="12" height="100" />
          <rect x="72" y="20" width="88" height="8" />
          {[92, 116, 140].map((x) => <rect key={x} x={x} y="20" width="6" height="80" />)}
          {what === "latch-gravity" ? <g fill="#d8dadd" stroke="#33373c"><rect x="38" y="50" width="12" height="22" rx="2" /><path d="M46 58h20v5H46Z" /><circle cx="47" cy="60" r="3" /></g> : null}
          {what === "latch-pool" || what === "latch-alarm" ? <g fill="#3c4249" stroke="#e8e8e8"><rect x="44" y="8" width="13" height="76" rx="4" /><circle cx="50.500" cy="13" r="7" /><rect x="57" y="70" width="14" height="12" rx="2" /></g> : null}
          {what === "latch-alarm" ? <g fill="none" stroke="#c92b2b" strokeWidth="3"><path d="M33 5q-7 9 0 18M26 0q-10 14 0 28" /></g> : null}
          {what === "latch-lock" || what === "latch-both" ? <g fill="#3c4249" stroke="#e8e8e8"><rect x="38" y="42" width="32" height="26" rx="4" /><circle cx="48" cy="53" r="4" fill="#e6c45c" /><path d="M48 54v8" stroke="#e6c45c" strokeWidth="2.500" /></g> : null}
          {what === "latch-both" ? <g fill="#3c4249" stroke="#e8e8e8"><rect x="70" y="47" width="26" height="8" rx="4" /><rect x="12" y="47" width="26" height="8" rx="4" /></g> : null}
        </g>
      ) : what === "heavy" ? (
        <g fill={paint}>
          {[30, 48, 66].map((x) => <rect key={x} x={x - 2} y="10" width="4" height="82" />)}
          <rect x="10" y="10" width="5" height="82" /><rect x="10" y="10" width="62" height="5" /><rect x="10" y="78" width="62" height="5" />
          {[106, 124, 142].map((x) => <rect key={x} x={x - 2} y="10" width="4" height="74" />)}
          <rect x="86" y="10" width="11" height="82" /><rect x="86" y="10" width="74" height="11" /><rect x="86" y="81" width="74" height="11" />
        </g>
      ) : (
        <g fill={paint}>
          {pickets.map((x) => <rect key={x} x={x - 3} y={isTip ? 30 : 12} width="6" height="88" />)}
          <rect y={isTip ? 44 : 12} width="160" height="7" />
          <rect y={isTip ? 74 : 45} width="160" height="7" />
          {isTip ? pickets.map((x) => <Tip key={x} what={what} x={x} y={31} />) : null}
          <g fill="none" stroke={paint} strokeWidth="3">
            {what === "rings" ? spaces.map((x) => <circle key={x} cx={x} cy="32" r="11.500" />) : null}
            {what === "smallScrolls" ? spaces.map((x) => <path key={x} d={`M${x - 12} 43q0 -20 8 -20q6 0 5 6q-3 4 -5 0M${x + 12} 43q0 -20 -8 -20q-6 0 -5 6q3 4 5 0`} />) : null}
            {what === "largeScrolls" ? [50, 110].map((x) => <path key={x} d={`M${x} 98V56M${x} 76q-22 -2 -20 -14q3 -8 10 -3q2 6 -4 5M${x} 76q22 -2 20 -14q-3 -8 -10 -3q-2 6 4 5M${x} 78q-22 2 -20 13q4 7 10 2M${x} 78q22 2 20 13q-4 7 -10 2`} />) : null}
          </g>
        </g>
      )}
    </svg>
  );
}
