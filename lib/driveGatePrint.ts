import { BUILDS, driveHinge, driveLoad, latchOf, driveSizes, isForPricing, toMake, PANEL_ROOM, POST, SCREW_IN, SLEEVE_WALL, type Cut, type DriveGate, type DriveKind, type DriveSizes } from "@/lib/driveGate";
import { gapText, type Hinge } from "@/lib/hinges";
import { matchOpener } from "@/lib/openers";
import { NATHAN } from "@/lib/salesperson";
import { sixteenths } from "@/lib/tape";

export const PAGE_W = 816;
export const PAGE_H = 1056;
export const PAD = 40;
export const INK = "#141a16";
const STEEL: Record<DriveGate["build"], [string, string]> = { wood: ["#c9ced1", "#4d565a"], rail: ["#c9ced1", "#4d565a"], vinyl: ["#3a3e41", "#0d0f10"] };
const FONT = "-apple-system,Helvetica,Arial,sans-serif";

export const n2 = (n: number) => String(+n.toFixed(2));
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const rect = (x: number, y: number, w: number, h: number, paint: string) => `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(Math.max(0, w))}" height="${n2(Math.max(0, h))}" ${paint}/>`;
export const path = (d: string, paint: string) => `<path d="${d}" ${paint}/>`;
export const line = (x1: number, y1: number, x2: number, y2: number, paint = `stroke="${INK}" stroke-width="1"`) => path(`M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}`, `fill="none" ${paint}`);
type Words = { size?: number; bold?: boolean; at?: "start" | "middle" | "end"; color?: string; turn?: boolean; backed?: boolean };
const wide = (s: string, size: number) => s.length * size * 0.56;
export function words(x: number, y: number, s: string, { size = 12, bold = false, at = "start", color = INK, turn = false, backed = false }: Words = {}) {
  const w = wide(s, size) + 6;
  const back = backed ? rect(at === "middle" ? x - w / 2 : at === "end" ? x - w + 3 : x - 3, y - size * 0.86, w, size * 1.16, `fill="#fff"`) : "";
  const text = `${back}<text x="${n2(x)}" y="${n2(y)}" font-family="${FONT}" font-size="${size}" font-weight="${bold ? 800 : 500}" fill="${color}" text-anchor="${at}">${safe(s)}</text>`;
  return turn ? `<g transform="rotate(-90 ${n2(x)} ${n2(y)})">${text}</g>` : text;
}
export function wrap(s: string, size: number, room: number) {
  const out: string[] = [];
  for (const para of s.split("\n")) {
    let now = "";
    for (const word of para.split(/\s+/)) {
      const next = `${now} ${word}`.trim();
      if (now && wide(next, size) > room) {
        out.push(now);
        now = word;
      } else now = next;
    }
    out.push(now);
  }
  return out;
}
const tick = `stroke="${INK}" stroke-width="1.6"`;
// A measurement along the top or bottom, with ticks at its ends.
export const across = (x1: number, x2: number, y: number, label: string, size = 13) => line(x1, y, x2, y) + line(x1 - 4, y + 4, x1 + 4, y - 4, tick) + line(x2 - 4, y + 4, x2 + 4, y - 4, tick) + words((x1 + x2) / 2, y + size * 0.36, label, { size, bold: true, at: "middle", backed: true });
export const down = (x: number, y1: number, y2: number, label: string, size = 13) => line(x, y1, x, y2) + line(x - 4, y1 + 4, x + 4, y1 - 4, tick) + line(x - 4, y2 + 4, x + 4, y2 - 4, tick) + words(x + size * 0.36, (y1 + y2) / 2, label, { size, bold: true, at: "middle", turn: true, backed: true });
export const thin = `stroke="#7c857f" stroke-width=".7"`;

// A hinge on its post and gate, from the front and from above. 640 by 300.
function hingeArt(h: Hinge, gap: number) {
  const s = 21;
  const metal = `fill="#c9ced1" stroke="#4d565a" stroke-width="1"`;
  const hw = `fill="#8b959b" stroke="#22282b" stroke-width="1"`;
  const black = `fill="#1d2022" stroke="#000" stroke-width="1"`;
  const rod = (d: string) => path(d, `fill="none" stroke="#22282b" stroke-width="${n2(0.625 * s + 2)}" stroke-linejoin="round"`) + path(d, `fill="none" stroke="#dfe3e5" stroke-width="${n2(0.625 * s)}" stroke-linejoin="round"`);
  const dot = (x: number, y: number, r = 3.4) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${r}" fill="#eef1f2" stroke="#22282b"/>`;
  const [px, post, leafW] = [34, POST * s, 2 * s];
  const gx = px + post;
  const fx = gx + gap * s;
  const mid = gx + (gap * s) / 2;
  const cy = 165;
  const out = [words(px, 20, "From the front", { size: 14, bold: true }), rect(px, 62, post, 226, metal), rect(fx, 76, leafW, 212, metal), words(px + post / 2, 282, "POST", { size: 11, bold: true, at: "middle" }), words(fx + leafW / 2, 282, "GATE", { size: 11, bold: true, at: "middle" })];
  out.push(line(gx, 40, gx, 62, thin), line(fx, 40, fx, 76, thin), across(gx, fx, 48, ""), words(fx + 10, 47, h.gap ? `${gapText(h)} gap` : `${sixteenths(gap)} gap. Measure to be sure`, { size: 13, bold: true }));
  // From above: the same post and upright, and the gate swung open.
  const ax = 378;
  const ay = 112;
  const agx = ax + post;
  const afx = agx + gap * s;
  const amid = agx + (gap * s) / 2;
  // On a plate, the gate hangs about even with the face of the post, so the bolt runs straight.
  const gy = h.key === "plate" ? ay + 2 * s + 6 : ay + s;
  const plan = [words(ax, 20, "From above", { size: 14, bold: true }), rect(ax, ay, post, post, metal), rect(afx, gy, leafW, leafW, metal), rect(afx + leafW, gy + 0.5 * s, 640 - afx - leafW - 8, s, metal)];
  let pivot: [number, number] = [amid, ay + 2 * s];
  if (h.key === "strap") {
    out.push(rect(px - 4, cy, post + 8, 26, hw), rect(gx + 4, cy + 7, mid - gx, 12, hw), rect(mid - 6, cy - 30, 12, 46, `fill="#dfe3e5" stroke="#22282b"`), rect(fx - 4, cy - 26, leafW + 8, 22, hw), rect(mid - 11, cy - 26, fx - mid + 8, 22, hw), dot(px + 14, cy + 13), dot(fx + leafW - 10, cy - 15));
    plan.push(rect(ax - 4, ay - 4, post + 8, post + 8, `fill="none" stroke="#22282b" stroke-width="4"`), rect(afx - 4, ay + s - 4, leafW + 8, leafW + 8, `fill="none" stroke="#22282b" stroke-width="4"`), line(agx, pivot[1], afx, pivot[1], `stroke="#22282b" stroke-width="5"`));
  } else if (h.key === "wrap") {
    out.push(rect(px - 4, cy - 24, post + 8, 44, hw), rect(fx - 4, cy - 24, leafW + 8, 44, hw), rect(gx + 3, cy - 14, gap * s - 6, 24, hw), rect(gx + 5, cy - 32, 9, 60, black), rect(fx - 14, cy - 32, 9, 60, black), ...[-14, 10].flatMap((d) => [dot(px + 12, cy + d), dot(fx + leafW - 9, cy + d)]));
    plan.push(rect(ax - 4, ay - 4, post + 8, post + 8, `fill="none" stroke="#22282b" stroke-width="4"`), rect(afx - 4, ay + s - 4, leafW + 8, leafW + 8, `fill="none" stroke="#22282b" stroke-width="4"`), line(agx, pivot[1], afx, pivot[1], `stroke="#22282b" stroke-width="9"`), dot(agx + 8, pivot[1]), dot(afx - 8, pivot[1]));
    pivot = [agx + 8, pivot[1]];
  } else if (h.key === "plate") {
    const bx = px + post * 0.62;
    out.push(rect(bx - 15, cy - 20, 30, 5 * s, black), ...[30, 48, 70].map((d) => dot(bx, cy + d)), rect(fx - 1, cy - 51, leafW + 2, 22, hw), rod(`M${n2(bx)} ${cy - 8}V${cy - 40}H${n2(fx + leafW + 22)}`), rect(fx - 1, cy - 51, leafW + 2, 22, hw), rect(fx - 11, cy - 50, 9, 20, `fill="#eef1f2" stroke="#22282b"`), rect(fx + leafW + 2, cy - 50, 9, 20, `fill="#eef1f2" stroke="#22282b"`), rect(bx - 12, cy - 12, 24, 10, hw));
    const face = ay + post;
    const px2 = ax + post * 0.62;
    plan.push(rect(px2 - 15, face, 30, 6, black), rod(`M${n2(px2)} ${n2(face + 15)}H${n2(afx + leafW + 16)}`), rect(afx, face + 6, leafW, 18, hw));
    pivot = [px2, face + 15];
  } else if (h.key === "barrel" || h.key === "tight" || h.key === "heavy") {
    const d = h.key === "heavy" ? 1.375 * s : s;
    if (h.key !== "tight") out.push(rect(gx, cy - 50, 8, 2 * s, hw), rect(fx - 8, cy + 8, 8, 2 * s, hw));
    out.push(rect(mid - d / 2, cy - 52, d, 2.45 * s, black), rect(mid - d / 2, cy + 1, d, 2.45 * s, black));
    plan.push(h.key === "tight" ? "" : rect(agx, pivot[1] - d / 2, gap * s, d, hw), `<circle cx="${n2(amid)}" cy="${n2(pivot[1])}" r="${n2(d / 2)}" fill="#1d2022"/>`);
  } else {
    const bx = gx + 0.375 * s + s / 2;
    out.push(rect(gx, cy - 8, 0.375 * s, 2 * s, hw), rod(`M${n2(bx)} ${cy}V${cy - 32}H${n2(fx + leafW + 24)}`), rect(bx - s / 2, cy - 8, s, 2 * s, black), rect(fx + 1, cy - 42, leafW - 2, 20, metal), rect(fx - 10, cy - 43, 9, 22, `fill="#eef1f2" stroke="#22282b"`), rect(fx + leafW + 1, cy - 43, 9, 22, `fill="#eef1f2" stroke="#22282b"`));
    pivot = [agx + 0.375 * s + s / 2, ay + 2 * s];
    plan.push(rect(agx, pivot[1] - s / 2, 0.375 * s, s, hw), rod(`M${n2(pivot[0])} ${n2(pivot[1])}H${n2(afx + leafW + 8)}`), `<circle cx="${n2(pivot[0])}" cy="${n2(pivot[1])}" r="${s / 2}" fill="#1d2022"/>`);
  }
  const reach = 640 - 10 - pivot[0];
  const r = Math.min(reach, 92, 262 - pivot[1]);
  plan.push(`<circle cx="${n2(pivot[0])}" cy="${n2(pivot[1])}" r="4.5" fill="#a52b2b"/>`, path(`M${n2(pivot[0] + r)} ${n2(pivot[1])}A${n2(r)} ${n2(r)} 0 0 1 ${n2(pivot[0] + r * 0.17)} ${n2(pivot[1] + r * 0.985)}`, `fill="none" stroke="#a52b2b" stroke-width="2" stroke-dasharray="5 4"`), words(ax, 282, "Red dot: where it turns", { size: 12, color: "#a52b2b", bold: true }));
  return [...out, ...plan].join("");
}
export const hingePicture = (h: Hinge, gap: number) => url(640, 300, rect(0, 0, 640, 300, `fill="#fff"`) + hingeArt(h, h.gap ? Math.max(h.gap, h.gapIs === "exact" ? h.gap : gap) : gap));

// One side's steel. x, y: its top left corner. s: how many points to an inch. mirror: hinges on the right.
function leaf(g: DriveGate, z: DriveSizes, x: number, y: number, s: number, mirror: boolean, isBare = false) {
  const [fill, edge] = STEEL[g.build];
  const metal = `fill="${fill}" stroke="${edge}" stroke-width=".8"`;
  const X = (at: number) => x + (mirror ? z.leaf - at : at) * s;
  const box = (b: { x: number; y: number; w: number; h: number }, paint: string) => rect(mirror ? X(b.x + b.w) : X(b.x), y + b.y * s, b.w * s, b.h * s, paint);
  const out: string[] = [];
  if (!isBare) {
    if (g.build === "wood") {
      const count = Math.max(1, Math.round(z.leaf / 5.5));
      for (let i = 0; i < count; i++) out.push(box({ x: (i * z.leaf) / count, y: 0, w: z.leaf / count, h: z.height }, `fill="#dcae78" stroke="#a87c4c" stroke-width=".6"`));
    } else if (g.build === "rail") {
      for (let i = 0; i < 4; i++) out.push(box({ x: 1, y: 2 + (i * (z.height - 9.5)) / 3, w: z.leaf - 2, h: 5.5 }, `fill="#e3c27c" stroke="#a98b4a" stroke-width=".6"`));
      for (let at = 4; at < z.leaf; at += 4) out.push(line(X(at), y, X(at), y + z.height * s, `stroke="#333" stroke-width=".35"`));
      for (let at = 4; at < z.height; at += 4) out.push(line(x, y + at * s, x + z.leaf * s, y + at * s, `stroke="#333" stroke-width=".35"`));
    } else {
      out.push(rect(x, y, z.leaf * s, z.height * s, `fill="#f7f8f6"`));
      const count = Math.max(1, Math.round(z.leaf / 6));
      for (let i = 1; i < count; i++) out.push(line(x + (i * z.leaf * s) / count, y, x + (i * z.leaf * s) / count, y + z.height * s, `stroke="#c3c9c4" stroke-width=".7"`));
    }
  }
  if (z.brace) out.push(path(`M${z.brace.points.map(([a, b]) => `${n2(X(a))} ${n2(y + b * s)}`).join("L")}Z`, metal));
  for (const t of z.tubes) out.push(box(t, metal));
  if (g.build === "vinyl" && isBare) {
    // The 1x1's corners are cut at 45.
    const [x1, x2, y1, y2] = [z.tubes[0].x, z.tubes[1].x + 1, z.tubes[0].y, z.tubes[0].y + z.tubes[0].h];
    for (const [cx, cy, dx, dy] of [[x1, y1, 1, 1], [x2, y1, -1, 1], [x1, y2, 1, -1], [x2, y2, -1, -1]]) out.push(line(X(cx), y + cy * s, X(cx + dx), y + (cy + dy) * s, `stroke="#fff" stroke-width="1.2"`));
  }
  if (g.build === "vinyl") {
    // The L's face, seen through so the 1x1 behind it shows.
    out.push(rect(x, y, z.leaf * s, z.height * s, `fill="none" stroke="${edge}" stroke-width="1.6"`), rect(x + 2 * s, y + 2 * s, (z.leaf - 4) * s, (z.height - 4) * s, `fill="none" stroke="${isBare ? "#5b646a" : edge}" stroke-width="1" stroke-dasharray="5 3"`));
  }
  return out.join("");
}

// What's between the left post and the gate: its hinges, or a single's latch.
const startGap = (g: DriveGate, z: DriveSizes) => (z.sides === 1 && g.hinge === "right" ? z.latchGap : z.postGap);
// The gate hung between its posts, from the street. Where things landed, for measuring beside them.
function front(g: DriveGate, z: DriveSizes, x: number, y: number, s: number) {
  const [fill, edge] = STEEL[g.build];
  const posts = [x, x + (z.postWide + z.opening) * s];
  const top = y + (g.postAbove ?? 2) * s;
  const bottom = top + z.height * s;
  const ground = bottom + z.groundGap * s;
  const foot = y + z.postLength * s;
  const end = posts[1] + z.postWide * s;
  const first = posts[0] + (z.postWide + startGap(g, z)) * s;
  const starts = z.sides === 2 ? [first, first + (z.leaf + z.middleGap) * s] : [first];
  const isMirror = (i: number) => (z.sides === 2 ? i === 1 : g.hinge === "right");
  const out = [rect(x - 26, ground, end - x + 52, foot - ground + 8, `fill="#e9dfc9"`), line(x - 26, ground, end + 26, ground, `stroke="#5d7a45" stroke-width="3"`)];
  for (const p of posts) {
    out.push(rect(p - 4 * s, ground, (z.postWide + 8) * s, foot - ground + 4, `fill="#c4c1b8" stroke="#918e84" stroke-width=".8"`));
    if (g.build === "vinyl") out.push(rect(p, y, z.postWide * s, ground - y, `fill="#fbfbf8" stroke="#8d958f" stroke-width="1"`), rect(p === posts[0] ? p + (z.postWide - SLEEVE_WALL - POST) * s : p + SLEEVE_WALL * s, y + 1, POST * s, foot - y, `fill="none" stroke="${edge}" stroke-width="1" stroke-dasharray="4 3"`));
    else out.push(rect(p, y, z.postWide * s, foot - y, `fill="${fill}" stroke="${edge}" stroke-width="1"`));
  }
  starts.forEach((at, i) => {
    const mirror = isMirror(i);
    out.push(leaf(g, z, at, top, s, mirror));
    const hx = mirror ? at + z.leaf * s : at - z.postGap * s;
    for (const h of [z.hingeTop, z.height - z.hingeBottom]) out.push(rect(hx - 1.5 * s, top + h * s - 2 * s, (z.postGap + 3) * s, 4 * s, `fill="#111" stroke="#000"`));
  });
  return { art: out.join(""), posts, starts, top, bottom, ground, foot, end };
}

export const url = (w: number, h: number, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(w)} ${n2(h)}" width="${Math.round(w)}" height="${Math.round(h)}">${body}</svg>`)}`;

// For the builder: the gate by itself, changing as it's typed.
export function drivePicture(g: DriveGate, kind: DriveKind) {
  const z = driveSizes(g, kind);
  const s = 560 / (z.opening + z.postWide * 2);
  const seen = z.postLength - Math.max(0, z.postLength - z.height - z.groundGap - (g.postAbove ?? 2)) + 8;
  const high = 24 + seen * s;
  const has = (n: number | null) => n !== null && Number.isFinite(n);
  const f = front(g, z, 40, 20, s);
  const ready = has(g.by === "opening" ? g.opening : g.leaf);
  const label = (v: string) => words(320, f.top - 24 < 14 ? 15 : f.top - 24, v, { size: 20, bold: true, at: "middle" });
  return url(640, high + 34, rect(0, 0, 640, high + 34, `fill="#dfe8e1"`) + `<g transform="translate(0 22)">${f.art}</g>` + label(ready ? `${sixteenths(z.opening)} opening${z.sides === 2 ? `, ${sixteenths(z.leaf)} each side` : `, ${sixteenths(z.leaf)} gate`}` : "Type in the width"));
}

const STAMP = "Final size comes after the posts are set";
export type PrintJob = { name: string; address: string; run: string; feet: number; date: string };

// stamp: across the top, when it isn't the one to cut from.
export function frame(job: PrintJob, page: number, title: string, body: string, stamp = "", heading = "DRIVEWAY GATE") {
  return url(PAGE_W, PAGE_H, [
    rect(0, 0, PAGE_W, PAGE_H, `fill="#fff"`),
    words(PAD, 58, heading, { size: 24, bold: true }),
    words(PAD, 78, title, { size: 14, bold: true }),
    ...(stamp ? [rect(270, 36, 300, 46, `fill="#a52b2b"`), words(420, 56, "FOR PRICING ONLY. DO NOT CUT", { size: 14, bold: true, at: "middle", color: "#fff" }), words(420, 73, stamp, { size: 11.5, at: "middle", color: "#fff" })] : []),
    words(PAGE_W - PAD, 48, "Vasseur Fencing", { size: 15, bold: true, at: "end" }),
    words(PAGE_W - PAD, 65, NATHAN.phone, { size: 12, at: "end" }),
    words(PAGE_W - PAD, 81, `${job.date}   Page ${page} of 2`, { size: 12, at: "end" }),
    line(PAD, 92, PAGE_W - PAD, 92, `stroke="${INK}" stroke-width="2"`),
    words(PAD, 110, [job.name, job.address].filter(Boolean).join(", ").slice(0, 95), { size: 13, bold: true }),
    body,
    line(PAD, PAGE_H - 48, PAGE_W - PAD, PAGE_H - 48),
    words(PAGE_W / 2, PAGE_H - 30, "Shop drawing from field measurements. Not engineered. All sizes in inches. Check every size before cutting.", { size: 11, at: "middle" })
  ].join(""));
}

// Facts in two columns. Gives back how far down it went.
export function table(rows: Array<[string, string]>, y: number, columns = 2) {
  const room = (PAGE_W - PAD * 2 - 20 * (columns - 1)) / columns;
  const out: string[] = [];
  const at = Array.from({ length: columns }, () => y);
  rows.forEach(([label, value]) => {
    const c = at.indexOf(Math.min(...at));
    const x = PAD + c * (room + 20);
    const lines = wrap(value, 12.5, room - 118);
    out.push(line(x, at[c], x + room, at[c], thin), words(x, at[c] + 15, label, { size: 11.5 }), ...lines.map((l, i) => words(x + 112, at[c] + 15 + i * 15, l, { size: 12.5, bold: true })));
    at[c] += 7 + lines.length * 15;
  });
  return { art: out.join(""), end: Math.max(...at) };
}

function firstPage(g: DriveGate, kind: DriveKind, z: DriveSizes, job: PrintJob) {
  const s = Math.min(560 / (z.opening + z.postWide * 2), 330 / z.postLength);
  const x = (PAGE_W - (z.opening + z.postWide * 2) * s) / 2 - 6;
  const f = front(g, z, x, 206, s);
  const isVinyl = g.build === "vinyl";
  const inner: [number, number] = [f.posts[0] + z.postWide * s, f.posts[1]];
  const out = [words(PAD, 134, "From the street", { size: 14, bold: true }), f.art];
  for (const at of inner) out.push(line(at, 158, at, 204, thin));
  out.push(across(inner[0], inner[1], 162, `Opening ${sixteenths(z.opening)}${isForPricing(g) ? ", planned" : g.postsFirst ? ", measured" : ""}`));
  f.starts.forEach((at) => {
    out.push(line(at, 180, at, f.top, thin), line(at + z.leaf * s, 180, at + z.leaf * s, f.top, thin), across(at, at + z.leaf * s, 186, sixteenths(z.leaf), z.leaf * s < 170 ? 11 : 13));
  });
  const right = f.end + 30;
  for (const at of [f.top, f.bottom, f.ground, f.foot]) out.push(line(f.end, at, right + 6, at, thin));
  out.push(down(right, f.top, f.bottom, sixteenths(z.height)), down(right, f.ground, f.foot, `${sixteenths(z.postLength - z.height - z.groundGap - (g.postAbove ?? 2))} deep`, 12));
  out.push(words(right + 8, (f.bottom + f.ground) / 2 + 4, `${sixteenths(z.groundGap)} gap`, { size: 12, bold: true }));
  const left = f.posts[0] - 30;
  out.push(line(left - 6, 206, f.posts[0], 206, thin), line(left - 6, f.foot, f.posts[0], f.foot, thin), down(left, 206, f.foot, `Post ${sixteenths(z.postLength)}`));

  // From above, the house at the top.
  const y0 = 576;
  const total = z.opening + z.postWide * 2;
  const q = Math.min(460 / total, 150 / z.leaf);
  const px = (PAGE_W - total * q) / 2;
  const isIn = g.swing === "in";
  const wallY = isIn ? y0 + 34 + z.leaf * q : y0 + 40;
  out.push(words(PAD, y0, "From above", { size: 14, bold: true }), words(PAGE_W / 2, y0 + 12, "HOUSE SIDE", { size: 12, bold: true, at: "middle" }));
  const [fill, edge] = STEEL[g.build];
  for (const p of [px, px + (z.postWide + z.opening) * q]) out.push(rect(p, wallY - (z.postWide * q) / 2, z.postWide * q, z.postWide * q, `fill="${isVinyl ? "#fff" : fill}" stroke="${edge}" stroke-width="1"`));
  const start = px + (z.postWide + startGap(g, z)) * q;
  (z.sides === 2 ? [0, 1] : [0]).forEach((i) => {
    const at = start + i * (z.leaf + z.middleGap) * q;
    const mirror = z.sides === 2 ? i === 1 : g.hinge === "right";
    const [pivot, tip] = mirror ? [at + z.leaf * q, at] : [at, at + z.leaf * q];
    const openY = wallY + (isIn ? -1 : 1) * z.leaf * q;
    out.push(rect(at, wallY - 2.5, z.leaf * q, 5, `fill="${fill}" stroke="${edge}" stroke-width=".8"`), line(pivot, wallY, pivot, openY, `stroke="${edge}" stroke-width="2.4" stroke-dasharray="7 4"`));
    out.push(path(`M${n2(tip)} ${n2(wallY)}A${n2(z.leaf * q)} ${n2(z.leaf * q)} 0 0 ${mirror === isIn ? 1 : 0} ${n2(pivot)} ${n2(openY)}`, `fill="none" stroke="#a52b2b" stroke-width="1.4" stroke-dasharray="4 3"`), `<circle cx="${n2(pivot)}" cy="${n2(wallY)}" r="4" fill="#a52b2b"/>`);
  });
  const planEnd = isIn ? wallY + 34 : wallY + z.leaf * q + 20;
  out.push(words(PAGE_W / 2, planEnd, "STREET SIDE", { size: 12, bold: true, at: "middle" }));

  const hinge = driveHinge(g);
  const latch = latchOf(g, kind);
  const post = `4" x 4" x ${sixteenths(g.postWall ?? 0)} ${isVinyl ? "steel" : "galvanized"}, ${sixteenths(z.postLength)} long${isVinyl ? ". Vinyl sleeves go over them" : ""}`;
  const facts: Array<[string, string]> = [
    ["Build", BUILDS[g.build].name],
    ["Quantity", kind === "double" ? "1 double gate (2 sides)" : "1 single gate"],
    ["Swing", isIn ? "IN, toward the house" : "OUT, toward the street"],
    kind === "double" ? ["Opens first", `${g.first === "left" ? "Left" : "Right"} side, seen from the street`] : ["Hinges on", `${g.hinge === "left" ? "Left" : "Right"}, seen from the street`],
    ["Gaps", [`${sixteenths(z.postGap)} at ${z.sides === 2 ? "each post" : "the hinges"}`, z.sides === 1 ? `${sixteenths(z.latchGap)} at the latch` : "", z.sides === 2 ? `${sixteenths(z.middleGap)} in the middle` : "", `${sixteenths(z.groundGap)} at the ground`].filter(Boolean).join(", ")],
    ["Posts (2)", g.postsFirst ? `Set by Vasseur Fencing. Do not make. ${isForPricing(g) ? "Gate is made to fit them" : "Measured post to post"}` : isVinyl || g.postsIncluded ? post : `${post}. Not by fabricator`],
    ...(latch ? [["Latch", `${latch.name}, by Vasseur Fencing. Gap: ${latch.gapText}`] as [string, string]] : []),
    ["Hinges", hinge ? `${hinge.name}. ${hinge.fab}${z.hasSpots ? `. Centers ${sixteenths(z.hingeTop)} from the top and ${sixteenths(z.hingeBottom)} from the bottom of each side` : ". Bolt-on, by Vasseur Fencing"}` : g.hinges === "weld" ? `Welded${isVinyl ? "" : ", pin style"}. Centers ${sixteenths(z.hingeTop)} from the top and ${sixteenths(z.hingeBottom)} from the bottom of each side` : "Bolt-on, by Vasseur Fencing. Do not weld. Shown for reference"],
    ...(isVinyl && g.coat ? [["Finish", g.coat !== "none" ? `Powder coat${g.coatColor?.trim() ? `, ${g.coatColor.trim().toLowerCase()}` : ""}, after all welding. The removable piece too` : "No powder coat"] as [string, string]] : []),
    ...(g.opener && matchOpener(g.opener, driveLoad(g, z)).opener ? [["Opener", `${matchOpener(g.opener, driveLoad(g, z)).opener!.name}, by Vasseur Fencing. Wired by an electrician`] as [string, string]] : []),
    ["Frame faces", g.frameFaces === "house" ? "The house" : "The street"],
    ["Run", job.run || "-"]
  ];
  const t = table(facts, planEnd + 14);
  out.push(t.art);
  if (g.notes.trim()) {
    const room = Math.max(1, Math.floor((PAGE_H - 62 - t.end - 18) / 15));
    const lines = wrap(`Notes: ${g.notes.trim()}`, 12.5, PAGE_W - PAD * 2);
    out.push(...lines.slice(0, room).map((l, i) => words(PAD, t.end + 20 + i * 15, i === room - 1 && lines.length > room ? `${l}…` : l, { size: 12.5, bold: true })));
  }
  return frame(job, 1, "Layout and swing", out.join(""), isForPricing(g) ? STAMP : "");
}

// Cut through the edge of a vinyl gate, big enough to read.
function slotPicture(g: DriveGate, z: DriveSizes, x: number, y: number) {
  const s = 48;
  const t = g.frameWall ?? 0.125;
  const slot = g.slot ?? 1.625;
  const steel = `fill="#5b646a" stroke="#111" stroke-width="1"`;
  const fx = x + 20;
  const [inner, back] = [fx + t * s, fx + (t + slot) * s];
  const tube = y + t * s;
  return [
    words(x, y - 34, "Cut through the edge", { size: 14, bold: true }),
    // L: its face, then the leg that runs back over the 1x1.
    path(`M${n2(fx)} ${n2(y)}h${2 * s}v${n2(t * s)}h${n2(-(2 - t) * s)}v${n2((2 - t) * s)}h${n2(-t * s)}Z`, steel),
    rect(back, tube, s, s, steel), rect(back + t * s, tube + t * s, s - t * s * 2, s - t * s * 2, `fill="#fff" stroke="#111"`),
    rect(inner + 3, tube + 12, 1.5 * s - 2, 2.35 * s, `fill="#f4f5f2" stroke="#8d958f" stroke-width="1.2" stroke-dasharray="5 3"`),
    words(inner + 0.75 * s + 2, tube + 70, "Vinyl", { size: 12, at: "middle" }), words(inner + 0.75 * s + 2, tube + 85, "panel", { size: 12, at: "middle" }),
    line(inner, y + 2.1 * s, inner, y + 3 * s, thin), line(back, tube + s, back, y + 3 * s, thin),
    across(inner, back, y + 2.9 * s, sixteenths(slot), 12),
    across(fx, fx + 2 * s, y - 12, '2" L', 12),
    words(back + s + 10, tube + 20, '1x1 frame', { size: 12, bold: true }), words(back + s + 10, tube + 36, `L laps it ${sixteenths(z.overlap)}`, { size: 12 }),
    words(fx, y + 3 * s + 24, g.frameFaces === "house" ? "L face: street side. 1x1: house side" : "L face: house side. 1x1: street side", { size: 12 })
  ].join("");
}

// The piece that comes off, and where it screws on.
function removablePicture(g: DriveGate, z: DriveSizes, x: number, y: number, room: number) {
  const long = g.removable === "top" ? z.leaf : z.height;
  const s = room / long;
  const spots = [SCREW_IN, long / 2, long - SCREW_IN];
  return [
    words(x, y - 44, `Removable ${g.removable === "top" ? "top" : `${g.removable} side`}, from its edge`, { size: 14, bold: true }),
    rect(x, y, room, 16, `fill="#5b646a" stroke="#111"`),
    ...spots.map((at) => rect(x + at * s - 7, y + 16, 14, 9, `fill="#9aa3a8" stroke="#111"`) + `<circle cx="${n2(x + at * s)}" cy="${n2(y + 20.5)}" r="2.2" fill="#fff" stroke="#111"/>` + line(x + at * s, y - 24, x + at * s, y, thin)),
    across(x + spots[0] * s, x + spots[1] * s, y - 18, sixteenths(long / 2 - SCREW_IN), 12), across(x + spots[1] * s, x + spots[2] * s, y - 18, sixteenths(long / 2 - SCREW_IN), 12),
    ...wrap(`3 plates: one ${SCREW_IN}" in from each end, one in the middle. Fasten this piece to the 1x1 frame with the plates and screws, so it comes off. Do not weld it on.`, 11.5, room).map((l, i) => words(x, y + 42 + i * 14, l, { size: 11.5, bold: true }))
  ].join("");
}

// Every piece to cut. Gives back how far down it went.
export function cutTable(cuts: Cut[], y: number) {
  const out: string[] = [];
  let y2 = y;
  out.push(rect(PAD, y2, PAGE_W - PAD * 2, 22, `fill="${INK}"`));
  const cols = [PAD + 8, PAD + 196, PAD + 432, PAD + 478, PAD + 522, PAD + 590];
  ["Cut list", "Steel", "Side", "Total", "Length", "Ends"].forEach((h, i) => out.push(words(cols[i], y2 + 15, h, { size: 12, bold: true, color: "#fff" })));
  y2 += 22;
  cuts.forEach((c, i) => {
    const ends = wrap(c.ends, 10.5, PAGE_W - PAD - cols[5]);
    const names = wrap(c.piece, 12, 182);
    const sizes = wrap(c.size, 11.5, 230);
    const high = Math.max(ends.length, names.length, sizes.length) * 13 + 8;
    if (i % 2) out.push(rect(PAD, y2, PAGE_W - PAD * 2, high, `fill="#f1f3f1"`));
    names.forEach((l, k) => out.push(words(cols[0], y2 + 15 + k * 13, l, { size: 12, bold: true })));
    sizes.forEach((l, k) => out.push(words(cols[1], y2 + 15 + k * 13, l, { size: 11.5 })));
    out.push(words(cols[2] + 6, y2 + 15, c.each ? String(c.each) : "-", { size: 12 }), words(cols[3] + 8, y2 + 15, String(c.total), { size: 12, bold: true }), words(cols[4], y2 + 15, c.length ? sixteenths(c.length) : "To fit", { size: 12.5, bold: true }));
    ends.forEach((l, k) => out.push(words(cols[5], y2 + 15 + k * 13, l, { size: 10.5 })));
    y2 += high;
  });
  return { art: out.join(""), end: y2 };
}

function secondPage(g: DriveGate, kind: DriveKind, z: DriveSizes, job: PrintJob) {
  const isVinyl = g.build === "vinyl";
  const mirror = kind === "walk" && g.hinge === "right";
  const s = Math.min((isVinyl ? 380 : 540) / z.leaf, 320 / z.height);
  const x = isVinyl ? 104 : (PAGE_W - z.leaf * s) / 2;
  const y = 196;
  const right = x + z.leaf * s;
  const bottom = y + z.height * s;
  const X = (at: number) => x + (mirror ? z.leaf - at : at) * s;
  const out = [
    words(PAD, 134, kind === "double" ? "Left side, from the street. The right side is its mirror image" : `Gate frame, from the street. Hinges on the ${g.hinge}`, { size: 14, bold: true }),
    leaf(g, z, x, y, s, mirror, true),
    line(x, 160, x, y, thin), line(right, 160, right, y, thin), across(x, right, 166, sixteenths(z.leaf)),
    line(x - 42, y, x, y, thin), line(x - 42, bottom, x, bottom, thin), down(x - 36, y, bottom, sixteenths(z.height)),
    words(mirror ? right + 6 : x - 6, bottom + 18, "HINGE", { size: 11, bold: true, at: mirror ? "start" : "end" }), words(mirror ? x - 6 : right + 6, bottom + 18, "LATCH", { size: 11, bold: true, at: mirror ? "end" : "start" })
  ];
  if (z.hasSpots) {
    const hx = mirror ? right : x;
    const to = mirror ? right + 24 : x - 14;
    for (const at of [z.hingeTop, z.height - z.hingeBottom]) out.push(rect(hx - (mirror ? 1 : 7), y + at * s - 6, 8, 12, `fill="#a52b2b"`));
    out.push(words(mirror ? to - 8 : x + 8 + 1 * s, y + (z.hingeTop / 2) * s + 4, sixteenths(z.hingeTop), { size: 11.5, bold: true, color: "#a52b2b", backed: true }), words(mirror ? to - 8 : x + 8 + 1 * s, bottom - (z.hingeBottom / 2) * s + 4, sixteenths(z.hingeBottom), { size: 11.5, bold: true, color: "#a52b2b", backed: true }));
  }
  if (z.midRail) {
    const at = y + (z.height - z.midRail) * s;
    const dx = right + 18;
    // Framed: the top edge, down from the top. Or else its center, up from the bottom.
    const [from, to, label] = g.isFramed ? [y, at - s, `${sixteenths(z.height - z.midRail - 1)} to top of rail`] : [at, bottom, `${sixteenths(z.midRail)} to center`];
    const lx = mirror ? right + 46 : dx;
    out.push(line(right, from, lx + 6, from, thin), line(right, to, lx + 6, to, thin), down(lx, from, to, label, 12));
  }
  if (g.build === "rail") out.push(line(X(z.leaf / 2), bottom, X(z.leaf / 2), bottom + 20, thin), across(Math.min(X(0), X(z.leaf / 2)), Math.max(X(0), X(z.leaf / 2)), bottom + 16, `${sixteenths(z.leaf / 2)} to center`, 12));
  if (z.brace) {
    const [a, , , b] = z.brace.points;
    const cx = (X(a[0]) + X(b[0])) / 2;
    const cy = y + ((a[1] + b[1]) / 2) * s;
    out.push(words(cx, cy + 4, `Brace ${sixteenths(z.brace.length)}`, { size: 12, bold: true, at: "middle", backed: true }));
  }
  let y2 = Math.max(bottom + 46, isVinyl ? 586 : 0);
  if (isVinyl) out.push(slotPicture(g, z, 540, 214), removablePicture(g, z, 540, 462, 232));
  else if (!z.hasSpots) out.push(words(PAGE_W / 2, bottom + 36, "Bolt-on hinges go on at the job. Nothing to weld for them.", { size: 12, at: "middle" }));

  const list = cutTable(z.cuts.filter((c) => c.piece !== "Posts" || !g.postsFirst), y2);
  out.push(list.art);
  y2 = list.end;
  const notes = [
    isVinyl ? "All frame corners are cut at 45°. Those lengths are to the long point, before any weld shrink." : "Rails fit between the uprights. Lengths are finished sizes, before any weld shrink.",
    z.brace ? "Brace length is point to point, on center. It runs from the bottom hinge corner up to the latch side." : "",
    z.panel ? `Vinyl panel by Vasseur Fencing: ${sixteenths(z.panel.w)} x ${sixteenths(z.panel.h)}, ${sixteenths(PANEL_ROOM)} smaller than the gate each way. Keep welds out of the slot.` : g.build === "wood" ? "Wood boards by Vasseur Fencing." : "Wood rails and mesh by Vasseur Fencing.",
    `Steel to buy: ${z.steel.filter((x) => !(g.postsFirst && /^4"/.test(x.size))).map((x) => `${x.size}, ${Math.ceil(x.feet)} feet (${x.sticks} ${x.sticks === 1 ? "stick" : "sticks"} of 20')`).join("; ")}.`,
    `Steel in ${z.sides === 2 ? "each side" : "the gate"}: about ${Math.round(z.steelEach)} lb. The ${isVinyl ? "vinyl" : g.build === "wood" ? "wood" : "rails and mesh"} and hardware are on top of that, so pick hinges for the whole weight.`,
    g.opener && matchOpener(g.opener, driveLoad(g, z)).opener?.mount === "arm" ? `An opener arm pushes on this gate. ${g.build === "wood" ? "It bolts to the middle rail." : `Add a crossbar at ${sixteenths(z.height / 2)} up, or a plate where the arm bolts on. It isn't in the cut list, so agree on it first.`} The maker wants the arm's pivot 7" over and 7" back from the middle of the hinge.` : "",
    isVinyl && g.hinges === "weld" ? "Weld hinges to the 1x1 frame, never to the piece that comes off." : ""
  ].filter(Boolean);
  // Plain words run narrower than the guess wrap goes by.
  const noteLines = notes.flatMap((n) => wrap(n, 12, (PAGE_W - PAD * 2) * 1.2));
  const gap = Math.min(15, (PAGE_H - 54 - y2 - 20) / Math.max(1, noteLines.length));
  noteLines.forEach((l, i) => out.push(words(PAD, y2 + 20 + i * gap, l, { size: gap < 13 ? 11 : 12 })));
  const hinge = driveHinge(g);
  const hingeY = y2 + 34 + noteLines.length * 15;
  if (hinge && hingeY < 850) {
    const k = Math.min(0.72, (PAGE_H - 62 - hingeY - 22) / 300);
    out.push(line(PAD, hingeY - 8, PAGE_W - PAD, hingeY - 8, thin), words(PAD, hingeY + 10, `Hinge: ${hinge.name}`, { size: 14, bold: true }), `<g transform="translate(${PAD} ${n2(hingeY + 18)}) scale(${n2(k)})">${hingeArt(hinge, z.postGap)}</g>`);
    wrap(`${hinge.fab}. Holds: ${hinge.holds.charAt(0).toLowerCase()}${hinge.holds.slice(1)}. Not to scale.`, 11.5, PAGE_W - PAD * 2 - 640 * k - 20).forEach((l, i) => out.push(words(PAD + 640 * k + 20, hingeY + 44 + i * 15, l, { size: 11.5, bold: true })));
  }
  return frame(job, 2, "Frame and cut list", out.join(""), isForPricing(g) ? STAMP : "");
}

// Both pages, as pictures. The same ones go in the PDF.
export function drivePages(g: DriveGate, kind: DriveKind, job: PrintJob): string[] {
  const made = toMake(g);
  const z = driveSizes(made, kind, job.feet);
  return [firstPage(made, kind, z, job), secondPage(made, kind, z, job)];
}
