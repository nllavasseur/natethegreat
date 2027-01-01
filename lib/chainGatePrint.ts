import { chainGatePosts, chainGateSizes, chainGateTitle, chainHardware, chainLoad, PIPES, POST_OUT, STOCK_IN, type ChainGate, type ChainGateKind, type ChainGateSizes } from "@/lib/chainGate";
import { across, cutTable, down, frame, INK, line, n2, PAD, PAGE_H, PAGE_W, path, rect, table, thin, url, words, wrap, type PrintJob } from "@/lib/driveGatePrint";
import { matchOpener } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

const PIPE = `fill="#c9ced1" stroke="#4d565a" stroke-width=".8"`;
const RED = "#a52b2b";
const postName = (p: string) => `${p === "2-1/2" ? "2 3/8" : p === "3" ? "2 7/8" : p.replace("-", " ")}" round`;
const circle = (x: number, y: number, r: number, paint: string) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" ${paint}/>`;

// One leaf's frame. X: where a spot on it lands, from its front or its hinges. isBare: no mesh.
function leafArt(g: ChainGate, z: ChainGateSizes, X: (at: number) => number, top: number, s: number, isBare = false) {
  const box = (at: number, y: number, w: number, h: number, paint = PIPE) => rect(Math.min(X(at), X(at + w)), top + y * s, w * s, h * s, paint);
  const thick = g.type === "roll" ? PIPES.rail.out : PIPES.upright.out;
  const up = PIPES.upright.out;
  const out: string[] = [];
  if (!isBare) {
    const [lo, hi] = [Math.min(X(0), X(z.mesh)), Math.max(X(0), X(z.mesh))];
    const [y1, y2] = [top + thick * s, top + (z.frameHigh - thick) * s];
    const gap = Math.max(5, 3 * s);
    const d: string[] = [];
    for (let c = lo - (y2 - y1); c < hi; c += gap) {
      const [a, b] = [Math.max(c, lo), Math.min(c + (y2 - y1), hi)];
      if (b > a) d.push(`M${n2(a)} ${n2(y1 + (a - c))}L${n2(b)} ${n2(y1 + (b - c))}M${n2(a)} ${n2(y2 - (a - c))}L${n2(b)} ${n2(y2 - (b - c))}`);
    }
    out.push(path(d.join(""), `fill="none" stroke="#9aa39d" stroke-width=".45"`));
  }
  for (const [x1, y1, x2, y2] of z.braces) {
    const line2 = (w: number, c: string) => path(`M${n2(X(x1))} ${n2(top + y1 * s)}L${n2(X(x2))} ${n2(top + y2 * s)}`, `fill="none" stroke="${c}" stroke-width="${n2(w)}"`);
    out.push(line2(up * s + 1.4, "#4d565a"), line2(up * s, "#c9ced1"));
  }
  if (z.mid !== null) out.push(box(up, z.mid, z.long - up * 2, up));
  for (const c of z.uprights) out.push(box(c - up / 2, g.type === "roll" ? thick : 0, up, z.frameHigh - (g.type === "roll" ? thick * 2 : 0)));
  out.push(box(g.type === "roll" ? 0 : up, 0, z.long - (g.type === "roll" ? 0 : up * 2), thick), box(g.type === "roll" ? 0 : up, z.frameHigh - thick, z.long - (g.type === "roll" ? 0 : up * 2), thick));
  return out.join("");
}

// Where everything sits, left to right from the street, in inches from the left edge.
type Plan = { wide: number; posts: Array<{ at: number; out: number; kind: "roller" | "latch" | "gate" }>; leaves: Array<(at: number) => number>; open: [number, number] };
function plan(g: ChainGate, z: ChainGateSizes): Plan {
  const p = POST_OUT[z.post];
  if (g.type === "swing") {
    const right = p + z.opening;
    const one = (isRight: boolean) => (at: number) => (isRight ? right - z.endGap - at : p + z.endGap + at);
    return { wide: z.opening + p * 2, posts: [{ at: 0, out: p, kind: "gate" }, { at: right, out: p, kind: "gate" }], leaves: z.sides === 2 ? [one(false), one(true)] : [one(g.hinge === "right")], open: [p, right] };
  }
  const [a, b] = z.rollers!;
  if (z.sides === 2) {
    const mid = z.long + z.middleGap / 2;
    const wide = mid * 2;
    const right = (at: number) => mid + z.middleGap / 2 + at;
    const left = (at: number) => wide - right(at);
    return { wide, posts: [b, a].map((c) => ({ at: left(c) - p / 2, out: p, kind: "roller" as const })).concat([a, b].map((c) => ({ at: right(c) - p / 2, out: p, kind: "roller" as const }))), leaves: [left, right], open: [left(a) + p / 2, right(a) - p / 2] };
  }
  const wide = p + z.endGap + z.long;
  const to = (at: number) => p + z.endGap + at;
  const isLeft = g.rolls === "left";
  const turn = (x: number, w = 0) => (isLeft ? wide - x - w : x);
  return { wide, posts: [{ at: turn(0, p), out: p, kind: "latch" }, ...[a, b].map((c) => ({ at: turn(to(c) - p / 2, p), out: p, kind: "roller" as const }))], leaves: [(at: number) => turn(to(at))], open: isLeft ? [turn(p + z.opening), turn(p)] : [p, p + z.opening] };
}

function front(g: ChainGate, z: ChainGateSizes, x: number, y: number, s: number) {
  const pl = plan(g, z);
  const ground = y + (z.postLength - (g.postDepth ?? 48)) * s;
  const top = ground - (z.groundGap + z.frameHigh) * s;
  const bottom = top + z.frameHigh * s;
  const foot = y + z.postLength * s;
  const end = x + pl.wide * s;
  const out = [rect(x - 24, ground, end - x + 48, foot - ground + 8, `fill="#e9dfc9"`), line(x - 24, ground, end + 24, ground, `stroke="#5d7a45" stroke-width="3"`)];
  for (const p of pl.posts) out.push(rect(x + (p.at + p.out / 2 - 9) * s, ground, 18 * s, foot - ground + 4, `fill="#c4c1b8" stroke="#918e84" stroke-width=".8"`));
  for (const L of pl.leaves) out.push(leafArt(g, z, (at) => x + L(at) * s, top, s));
  for (const p of pl.posts) {
    const c = x + (p.at + p.out / 2) * s;
    out.push(rect(x + p.at * s, y, p.out * s, foot - y, `fill="#dfe3e5" stroke="#4d565a" stroke-width="1"`));
    if (p.kind === "roller") for (const at of [top - 3.2 * s, bottom + 3.2 * s]) out.push(circle(c, at, Math.max(3.5, 3.5 * s), `fill="#22282b" stroke="#000"`), circle(c, at, Math.max(1, s), `fill="#fff"`));
  }
  if (g.type === "swing") for (const L of pl.leaves) for (const at of [8, z.frameHigh - 8]) out.push(rect(Math.min(x + L(-z.endGap - 1) * s, x + L(2) * s), top + at * s - 2 * s, (z.endGap + 3) * s, 4 * s, `fill="#111"`));
  return { art: out.join(""), pl, ground, top, bottom, foot, end, X: (at: number) => x + at * s };
}

// For the builder, changing as it's typed.
export function chainGatePicture(g: ChainGate, kind: ChainGateKind, fence: number) {
  const z = chainGateSizes(g, kind, fence);
  const pl = plan(g, z);
  const s = Math.min(580 / pl.wide, 2.6);
  const above = z.postLength - (g.postDepth ?? 48);
  const high = 40 + above * s + 16;
  const f = front(g, z, (640 - pl.wide * s) / 2, 34, s);
  const says = g.opening === null ? "Type in the opening" : g.type === "roll" ? `${sixteenths(z.opening)} opening, ${z.sides === 2 ? "each frame" : "frame"} ${sixteenths(z.long)}` : `${sixteenths(z.opening)} opening, ${z.sides === 2 ? `${sixteenths(z.long)} each side` : `${sixteenths(z.long)} gate`}`;
  return url(640, high, rect(0, 0, 640, high, `fill="#dfe8e1"`) + `<svg x="0" y="0" width="640" height="${n2(high)}" viewBox="0 0 640 ${n2(high)}">${f.art}</svg>` + words(320, 22, says, { size: 19, bold: true, at: "middle" }));
}

const HEAD = (g: ChainGate) => (g.type === "roll" ? "ROLLING GATE" : "SWING GATE");

function firstPage(g: ChainGate, kind: ChainGateKind, z: ChainGateSizes, job: PrintJob, mesh: string) {
  const isRoll = g.type === "roll";
  const p0 = plan(g, z);
  const s = Math.min(620 / p0.wide, 290 / z.postLength);
  const f = front(g, z, (PAGE_W - p0.wide * s) / 2, 214, s);
  const { X } = f;
  const out = [words(PAD, 134, "From the street, closed", { size: 14, bold: true }), f.art];
  const [o1, o2] = p0.open.map(X);
  out.push(line(o1, 150, o1, 214, thin), line(o2, 150, o2, 214, thin), across(o1, o2, 158, `Opening ${sixteenths(z.opening)}`));
  p0.leaves.forEach((L) => {
    const [a, b] = [X(L(0)), X(L(z.long))].sort((m, n) => m - n);
    out.push(line(a, 176, a, f.top, thin), line(b, 176, b, f.top, thin), across(a, b, 184, sixteenths(z.long)));
  });
  if (z.rollers) p0.leaves.forEach((L) => {
    const [a, b] = z.rollers!.map((c) => X(L(c))).sort((m, n) => m - n);
    out.push(line(a, f.foot, a, f.foot + 30, thin), line(b, f.foot, b, f.foot + 30, thin), across(a, b, f.foot + 24, `${sixteenths(z.span)} center to center`, 11.5));
  });
  const right = f.end + 22;
  out.push(line(f.end, f.top, right + 6, f.top, thin), line(f.end, f.bottom, right + 6, f.bottom, thin), down(right, f.top, f.bottom, sixteenths(z.frameHigh), 12), words(right + 8, (f.bottom + f.ground) / 2 + 4, sixteenths(z.groundGap), { size: 11.5, bold: true }), line(f.end, f.foot, right + 6, f.foot, thin), down(right, f.ground, f.foot, `${sixteenths(g.postDepth ?? 48)} deep`, 11.5));
  const left = X(0) - 24;
  out.push(line(left - 6, 214, X(0), 214, thin), line(left - 6, f.foot, X(0), f.foot, thin), down(left, 214, f.foot, `Post ${sixteenths(z.postLength)}`, 12));

  // From above, the house at the top. Rolling gates run on the house side of their posts.
  const y0 = f.foot + (isRoll ? 60 : 34);
  out.push(words(PAD, y0, "From above", { size: 14, bold: true }), words(PAGE_W / 2, y0, "HOUSE SIDE", { size: 12, bold: true, at: "middle" }));
  let planEnd: number;
  if (isRoll) {
    const opens = z.opening + (z.sides === 2 ? 0 : z.endGap);
    const reach = z.sides === 2 ? z.opening / 2 : opens;
    const lowest = Math.min(...p0.leaves.map((L) => Math.min(L(0), L(z.long + reach))));
    const most = Math.max(p0.wide, ...p0.leaves.map((L) => Math.max(L(0), L(z.long + reach))));
    const q = Math.min(700 / (most - lowest), 2.2);
    const P = (at: number) => (PAGE_W - (most - lowest) * q) / 2 + (at - lowest) * q;
    const wall = y0 + (g.opener ? 72 : 58);
    const gateY = wall - 11;
    for (const L of p0.leaves) {
      const [a, b] = [P(L(0)), P(L(z.long))].sort((m, n) => m - n);
      const [c, d] = [P(L(reach)), P(L(z.long + reach))].sort((m, n) => m - n);
      out.push(rect(c, gateY - 21, d - c, 5, `fill="none" stroke="${RED}" stroke-width="1.2" stroke-dasharray="5 3"`), rect(a, gateY - 2.5, b - a, 5, PIPE));
      const way = Math.sign(L(1) - L(0));
      const mid = (c + d) / 2;
      out.push(words(mid + (g.opener ? 70 * way : 0), gateY - 27, "Open", { size: 11, bold: true, at: "middle", color: RED }), path(`M${n2(mid + (g.opener ? 94 : 24) * way)} ${n2(gateY - 31)}h${28 * way}m${-7 * way} -4l${7 * way} 4l${-7 * way} 4`, `fill="none" stroke="${RED}" stroke-width="1.6"`));
      z.rollers!.forEach((r) => out.push(circle(P(L(r)), gateY - 9, 3.2, `fill="#fff" stroke="${INK}"`)));
      if (g.opener) out.push(rect(P(L((z.rollers![0] + z.rollers![1]) / 2)) - 9, gateY - 46, 18, 16, `fill="#ffe08a" stroke="${INK}"`), words(P(L((z.rollers![0] + z.rollers![1]) / 2)) + 14, gateY - 34, "Opener", { size: 10.5, bold: true }));
    }
    for (const p of p0.posts) out.push(circle(P(p.at + p.out / 2), wall, Math.max(3.5, (p.out / 2) * q), `fill="#dfe3e5" stroke="${INK}"`));
    // The fence on both sides of the opening.
    const [fl, fr] = p0.open;
    out.push(line(P(lowest), wall, P(fl) - 8, wall, `stroke="#4d565a" stroke-width="2" stroke-dasharray="9 3"`), line(P(fr) + 8, wall, P(most), wall, `stroke="#4d565a" stroke-width="2" stroke-dasharray="9 3"`));
    out.push(words(PAGE_W / 2, wall + 26, "STREET SIDE", { size: 12, bold: true, at: "middle" }), words(PAGE_W - PAD, wall + 26, "Small circles: guide posts", { size: 10.5, at: "end" }));
    planEnd = wall + 34;
  } else {
    const isIn = g.swing === "in";
    const q = Math.min(420 / p0.wide, 120 / z.long);
    const px = (PAGE_W - p0.wide * q) / 2;
    const wall = isIn ? y0 + 16 + z.long * q : y0 + 22;
    for (const p of p0.posts) out.push(circle(px + (p.at + p.out / 2) * q, wall, Math.max(4, (p.out / 2) * q), `fill="#dfe3e5" stroke="${INK}"`));
    p0.leaves.forEach((L) => {
      const [pivot, tip] = [px + L(0) * q, px + L(z.long) * q];
      const openY = wall + (isIn ? -1 : 1) * z.long * q;
      out.push(rect(Math.min(pivot, tip), wall - 2.5, Math.abs(tip - pivot), 5, PIPE), line(pivot, wall, pivot, openY, `stroke="#4d565a" stroke-width="2.4" stroke-dasharray="7 4"`), path(`M${n2(tip)} ${n2(wall)}A${n2(z.long * q)} ${n2(z.long * q)} 0 0 ${tip < pivot === isIn ? 1 : 0} ${n2(pivot)} ${n2(openY)}`, `fill="none" stroke="${RED}" stroke-width="1.4" stroke-dasharray="4 3"`), circle(pivot, wall, 3.5, `fill="${RED}"`));
    });
    planEnd = isIn ? wall + 26 : wall + z.long * q + 16;
    out.push(words(PAGE_W / 2, planEnd, "STREET SIDE", { size: 12, bold: true, at: "middle" }));
  }

  const opener = g.opener ? matchOpener(g.opener, chainLoad(g, z)).opener : null;
  const facts: Array<[string, string]> = [
    ["Build", `${chainGateTitle(g, kind)}, chain link`],
    isRoll ? ["Rolls", z.sides === 2 ? "Both ways, from the middle" : `To the ${g.rolls}, seen from the street`] : ["Swing", `${g.swing === "in" ? "IN, toward the house" : "OUT, toward the street"}${z.sides === 2 ? "" : `. Hinges on the ${g.hinge}`}`],
    ["Gaps", [isRoll ? (z.sides === 2 ? "" : `${sixteenths(z.endGap)} at the latch post`) : `${sixteenths(z.endGap)} at ${z.sides === 2 ? "each post" : "the hinges"}`, !isRoll && z.sides === 1 ? `${sixteenths(z.latchGap)} at the latch` : "", z.sides === 2 ? `${sixteenths(z.middleGap)} in the middle` : "", `${sixteenths(z.groundGap)} at the ground`].filter(Boolean).join(", ")],
    ...(isRoll ? ([["Room to roll", `${sixteenths(z.room)} past the opening${z.sides === 2 ? ", each side" : ""}, straight and level`]] as Array<[string, string]>) : []),
    ...chainGatePosts(g, z).map((p): [string, string] => [`${p.what} (${p.qty})`, `${postName(p.post)}, ${sixteenths(p.length)} long. Hole ${p.hole[0]}" x ${p.hole[1]}"`]),
    ["Hardware", chainHardware(g, z).map((h) => `(${h.qty}) ${h.name.replace(/^Cantilever gate |^Chain link /, "")}`).join("; ")],
    ...(opener ? ([["Opener", `${opener.name}, by Vasseur Fencing. Wired by an electrician${opener.mount === "pad" ? ". On a concrete pad, not by fabricator" : ""}`]] as Array<[string, string]>) : []),
    ["Mesh", `Installed by fabricator${g.isOurMesh ? ". Vasseur Fencing supplies it" : ""}. ${mesh}`],
    ["Run", job.run || "-"]
  ];
  const t = table(facts, planEnd + 12);
  out.push(t.art);
  if (g.notes.trim()) {
    const room = Math.max(1, Math.floor((PAGE_H - 62 - t.end - 14) / 14));
    const lines = wrap(`Notes: ${g.notes.trim()}`, 12, PAGE_W - PAD * 2);
    out.push(...lines.slice(0, room).map((l, i) => words(PAD, t.end + 16 + i * 14, i === room - 1 && lines.length > room ? `${l}…` : l, { size: 12, bold: true })));
  }
  return frame(job, 1, "Layout and posts", out.join(""), "", HEAD(g));
}

// A roller post from its side: the post, both rollers, the gate between them and the guide post.
function rollerPicture(z: ChainGateSizes, x: number, y: number, high: number) {
  const s = 7;
  const post = 4 * s;
  const px = x + 24;
  const cx = px + post + 4.6 * s;
  const [top, bottom] = [y + 52, y + high - 46];
  const roller = (at: number) => rect(px + post, at - 5, 2.4 * s, 10, `fill="#8b959b" stroke="#22282b"`) + rect(cx - 2.1 * s, at - 3.5 * s, 4.2 * s, 7 * s, `fill="#2b3034" stroke="#000" rx="4"`);
  const gate = 2.375 * s;
  return [
    words(x, y + 8, "At each roller post, from its side", { size: 13, bold: true }),
    rect(px, y + 20, post, high - 30, `fill="#dfe3e5" stroke="#4d565a"`), rect(cx + 6.4 * s - 8, y + 44, 2.875 * s, high - 54, `fill="#dfe3e5" stroke="#4d565a"`),
    roller(top), roller(bottom),
    rect(cx - 1.9 * s * 0.5, top + 3.5 * s + gate / 2, 1.9 * s, bottom - top - 7 * s - gate, PIPE),
    circle(cx, top + 3.5 * s + gate / 2 - 3, gate / 2, PIPE), circle(cx, bottom - 3.5 * s - gate / 2 + 3, gate / 2, PIPE),
    line(x, y + high - 10, x + 210, y + high - 10, `stroke="#5d7a45" stroke-width="3"`),
    words(px + post / 2, y + high / 2, `4" roller post`, { size: 11, bold: true, at: "middle", turn: true }), words(cx + 6.4 * s + 6, y + high / 2, "Guide post", { size: 11, bold: true, at: "middle", turn: true }),
    ...["Leave 1/4\" to 1/2\" over the", "top rail. Set both bottom", "rollers level. Not to scale."].map((l, i) => words(x + 172, y + 60 + i * 14, l, { size: 11, bold: true })),
    words(x + 172, y + 112, `${sixteenths(z.groundGap)} to the ground`, { size: 11 })
  ].join("");
}

function secondPage(g: ChainGate, kind: ChainGateKind, z: ChainGateSizes, job: PrintJob, mesh: string) {
  const isRoll = g.type === "roll";
  const s = Math.min(690 / z.long, (isRoll ? 190 : 270) / z.frameHigh);
  const isLeft = isRoll ? z.sides === 1 && g.rolls === "left" : z.sides === 1 && g.hinge === "right";
  const x = (PAGE_W - z.long * s) / 2;
  const top = 196;
  const X = (at: number) => x + (isLeft ? z.long - at : at) * s;
  const bottom = top + z.frameHigh * s;
  const out = [
    words(PAD, 134, z.sides === 2 ? (isRoll ? "Right side, from the street. The left side is its mirror image" : "Left side, from the street. The right side is its mirror image") : "Gate frame, from the street", { size: 14, bold: true }),
    leafArt(g, z, X, top, s, true),
    line(x, 152, x, top, thin), line(x + z.long * s, 152, x + z.long * s, top, thin), across(x, x + z.long * s, 158, sixteenths(z.long)),
    down(Math.max(22, x - 20), top, bottom, sixteenths(z.frameHigh), 12),
    words(X(0), bottom + 46, isRoll ? "FRONT" : "HINGE", { size: 11, bold: true, at: isLeft ? "end" : "start" }), words(X(z.long), bottom + 46, isRoll ? "BACK" : "LATCH", { size: 11, bold: true, at: isLeft ? "start" : "end" })
  ];
  // Centers of the uprights, each one from the last.
  const spots = [0, ...z.uprights.slice(1, -1), z.long];
  spots.forEach((c) => out.push(line(X(c), bottom, X(c), bottom + 28, thin)));
  for (let i = 1; i < spots.length; i++) out.push(across(Math.min(X(spots[i - 1]), X(spots[i])), Math.max(X(spots[i - 1]), X(spots[i])), bottom + 21, sixteenths(spots[i] - spots[i - 1]), spots.length > 7 ? 10 : 11.5));
  if (z.mid !== null) out.push(words(x + z.long * s + 6, top + z.mid * s + 6, sixteenths(z.frameHigh - z.mid - PIPES.upright.out / 2), { size: 11, bold: true }));
  if (isRoll) out.push(line(X(z.mesh), top - 14, X(z.mesh), bottom, `stroke="${RED}" stroke-width="1.2" stroke-dasharray="5 3"`), words(X(z.mesh) + (isLeft === (z.mesh >= z.long) ? 5 : -5), top - 6, z.mesh >= z.long ? "Mesh the whole way" : "Mesh stops here", { size: 11, bold: true, color: RED, at: isLeft === (z.mesh >= z.long) ? "start" : "end" }));

  const list = cutTable(z.cuts, bottom + 58);
  out.push(list.art);
  const notes = [
    "Weld every joint all the way around. Coat the welds with cold galvanizing. Upright spacing is to centers.",
    isRoll && z.long > STOCK_IN ? `The rails are longer than a 21' pipe. Splice each with a sleeve inside, welded and ground smooth so the rollers pass over it. Put the top and bottom splices in different bays, and not in the ${sixteenths(z.opening / z.sides / 4)} in front of the first roller post.` : "",
    isRoll ? `Weld a stop near each end of ${z.sides === 2 ? "each frame" : "the frame"} so it can't roll off. Mark them at the job, fully open and fully closed.` : z.mid !== null && g.opener ? `The opener arm bolts to the middle rail. Its bracket goes on the post at the same height. The maker wants the arm's pivot 7" over and 7" back from the middle of the hinge.` : "",
    `Mesh: ${mesh}. Put it on after the welds are coated, stretched tight with a tension bar at each end and tied to the rails, uprights and braces. It covers ${sixteenths(z.mesh)} x ${sixteenths(z.frameHigh)}${z.sides === 2 ? " on each side" : ""}${isRoll && z.mesh < z.long ? ", from the front to the red line" : ""}. ${g.isOurMesh ? "Vasseur Fencing supplies the mesh." : "Include it in the price."}${isRoll ? " Keep ties and bar ends off the top of the top rail and the bottom of the bottom rail, where the rollers run." : ""}`,
    `Pipe to buy: ${z.steel.map((x) => `${x.size}, ${Math.ceil(x.feet)} feet (${x.sticks} of 21')`).join("; ")}. Posts are on page 1.`,
    `${z.sides === 2 ? "Each side" : "The gate"} weighs about ${Math.round(z.weight)} lb with its mesh.${z.loads ? ` Closed, the front bottom roller carries about ${Math.round(z.loads.front)} lb and the back top roller holds down about ${Math.round(Math.max(0, z.loads.back))} lb. That's without wind, ice or anyone hanging on it.` : " That's before hardware."}`
  ].filter(Boolean);
  const lines = notes.flatMap((n) => wrap(n, 11.5, (PAGE_W - PAD * 2) * 1.2));
  lines.forEach((l, i) => out.push(words(PAD, list.end + 18 + i * 14, l, { size: 11.5 })));
  const y = list.end + 30 + lines.length * 14;
  const room = PAGE_H - 60 - y;
  if (isRoll && room > 150) out.push(line(PAD, y - 6, PAGE_W - PAD, y - 6, thin), rollerPicture(z, PAD, y + 8, Math.min(room - 12, 230)));
  return frame(job, 2, "Frame and cut list", out.join(""), "", HEAD(g));
}

export function chainGatePages(g: ChainGate, kind: ChainGateKind, fence: number, mesh: string, job: PrintJob): string[] {
  const z = chainGateSizes(g, kind, fence, job.feet);
  return [firstPage(g, kind, z, job, mesh), secondPage(g, kind, z, job, mesh)];
}
