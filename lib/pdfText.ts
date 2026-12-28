// Server only. The words in a PDF, a line at a time.
export async function pdfText(data: Uint8Array): Promise<string> {
  // It expects these to be there even just to read text.
  const g = globalThis as any;
  g.DOMMatrix ??= class {};
  g.Path2D ??= class {};
  g.ImageData ??= class {};
  // Loaded here so it doesn't look for the file by itself, which isn't there on Vercel.
  g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs").catch(() => undefined);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 6); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      const rows = new Map<number, Array<{ x: number; text: string }>>();
      for (const i of items as any[]) {
        if (!i.str?.trim()) continue;
        const y = [...rows.keys()].find((k) => Math.abs(k - i.transform[5]) < 3) ?? i.transform[5];
        rows.set(y, [...(rows.get(y) ?? []), { x: i.transform[4], text: i.str.trim() }]);
      }
      for (const [, row] of [...rows].sort((a, b) => b[0] - a[0])) out.push(row.sort((a, b) => a.x - b.x).map((r) => r.text).join("  "));
    }
    return out.join("\n");
  } finally {
    void task.destroy();
  }
}
