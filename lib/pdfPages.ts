const MAX_PAGES = 12;
const PAGE_PX = 1600;

// Each page as a picture, so it swipes and zooms like the photos.
export async function pdfPages(data: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data });
  const pages: string[] = [];
  try {
    const doc = await task.promise;
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const page = await doc.getPage(n);
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_PX / Math.max(natural.width, natural.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: "#fff" }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      // Phones run out of room for canvases that are left around.
      canvas.width = canvas.height = 0;
      if (!blob) throw new Error("pdf_page");
      pages.push(URL.createObjectURL(blob));
    }
    return pages;
  } finally {
    void task.destroy();
  }
}
