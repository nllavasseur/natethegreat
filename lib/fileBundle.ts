// Files made here on the phone: a zip, and a plain PDF of text.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Not squeezed: photos and PDFs already are.
export function zip(files: Array<{ name: string; data: Uint8Array }>): Blob {
  const parts: BlobPart[] = [];
  const index: Uint8Array[] = [];
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let at = 0;
  const head = (size: number, fields: Array<[number, number, number]>, name: Uint8Array) => {
    const out = new Uint8Array(size + name.length);
    const v = new DataView(out.buffer);
    for (const [pos, bytes, value] of fields) if (bytes === 4) v.setUint32(pos, value, true); else v.setUint16(pos, value, true);
    out.set(name, size);
    return out;
  };
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;
    const local = head(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x800], [10, 2, time], [12, 2, date], [14, 4, crc], [18, 4, size], [22, 4, size], [26, 2, name.length]], name);
    index.push(head(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x800], [12, 2, time], [14, 2, date], [16, 4, crc], [20, 4, size], [24, 4, size], [28, 2, name.length], [42, 4, at]], name));
    parts.push(local as BlobPart, f.data as BlobPart);
    at += local.length + size;
  }
  const length = index.reduce((n, b) => n + b.length, 0);
  const end = head(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, length], [16, 4, at]], new Uint8Array());
  return new Blob([...parts, ...(index as BlobPart[]), end as BlobPart], { type: "application/zip" });
}

// left and right sit at each edge. cells are spread at the given places across the page.
export type PdfLine = { left?: string; right?: string; cells?: Array<[number, string]>; bold?: boolean; size?: number; gap?: number; rule?: boolean };
const PAGE = { w: 612, h: 792, margin: 54 };
// How wide Helvetica is, near enough to line up a right edge. Numbers are exact.
const WIDTHS: Array<[RegExp, number, number]> = [[/[0-9$]/, 0.556, 0.556], [/[., ]/, 0.278, 0.278], [/[:;]/, 0.278, 0.333], [/[()-]/, 0.333, 0.333], [/%/, 0.889, 0.889], [/[il]/, 0.222, 0.278], [/[fjrt]/, 0.29, 0.34], [/[mw]/, 0.8, 0.86], [/[A-Z]/, 0.68, 0.71]];
const width = (s: string, size: number, bold?: boolean) => [...s].reduce((n, c) => n + (WIDTHS.find(([re]) => re.test(c))?.[bold ? 2 : 1] ?? (bold ? 0.58 : 0.545)), 0) * size;
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/·/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
const escaped = (s: string) => [...plain(s)].map((c) => (/[\\()]/.test(c) ? `\\${c}` : c.charCodeAt(0) > 126 ? `\\${c.charCodeAt(0).toString(8)}` : c)).join("");

function wrap(s: string, size: number, room: number, bold?: boolean) {
  const lines: string[] = [];
  for (const word of s.split(/\s+/)) {
    const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && width(next, size, bold) <= room) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

export function textPdf(title: string, lines: PdfLine[]): Uint8Array {
  const pages: string[] = [""];
  let y = PAGE.h - PAGE.margin;
  const text = (x: number, at: number, s: string, size: number, bold?: boolean) => {
    pages[pages.length - 1] += `BT /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(1)} ${at.toFixed(1)} Td (${escaped(s)}) Tj ET\n`;
  };
  const inner = PAGE.w - PAGE.margin * 2;
  for (const l of lines) {
    const size = l.size ?? 10;
    const rightW = l.right ? width(l.right, size, l.bold) : 0;
    const wrapped = l.left ? wrap(l.left, size, inner - rightW - (rightW ? 16 : 0), l.bold) : [""];
    const high = wrapped.length * size * 1.45;
    y -= l.gap ?? 0;
    if (y - high < PAGE.margin) {
      pages.push("");
      y = PAGE.h - PAGE.margin;
    }
    if (l.rule) pages[pages.length - 1] += `0.7 G 0.5 w ${PAGE.margin} ${(y + 3).toFixed(1)} m ${PAGE.w - PAGE.margin} ${(y + 3).toFixed(1)} l S\n`;
    wrapped.forEach((s, i) => s && text(PAGE.margin, y - size - i * size * 1.45, s, size, l.bold));
    if (l.right) text(PAGE.w - PAGE.margin - rightW, y - size, l.right, size, l.bold);
    l.cells?.forEach(([at, s], i) => {
      const room = ((l.cells![i + 1]?.[0] ?? 1) - at) * inner - 6;
      let short = plain(s);
      while (short.length > 1 && width(short, size, l.bold) > room) short = short.slice(0, -1);
      text(PAGE.margin + at * inner, y - size, short, size, l.bold);
    });
    y -= high;
  }
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escaped(title)}) >>`,
    ...pages.flatMap((p, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`,
      `<< /Length ${p.length} >>\nstream\n${p}endstream`
    ])
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const start = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  // Plain characters only, so each one is a byte and the offsets hold.
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}

// To Files, Mail and the rest on a phone; a normal download on a computer.
export async function saveFile(file: File, ...more: File[]) {
  const files = [file, ...more];
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files })) return navigator.share({ files });
  for (const f of more) await saveFile(f);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
