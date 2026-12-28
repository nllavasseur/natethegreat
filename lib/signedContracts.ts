import { fetchJobFiles, type JobFile } from "@/lib/jobFiles";
import type { JobPhoto } from "@/lib/jobPhotos";
import { dayName, dayOf } from "@/lib/timeMath";

const MAX_PAGES = 12;
const PAGE_PX = 1600;
const WAIT_MS = 15_000;

// Each page as a picture, so it swipes and zooms like the photos.
async function pagesOf(src: string): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const res = await fetch(src);
  if (!res.ok) throw new Error("pdf_unread");
  const task = pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) });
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

// Kept, since the contract checks for changes often. One that failed is tried again.
const made = new Map<string, Promise<string[]>>();
function pagesFor(f: JobFile) {
  const key = f.path!;
  const pages = made.get(key) ?? pagesOf(f.src);
  made.set(key, pages);
  pages.catch(() => made.delete(key));
  return Promise.race([pages, new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("pdf_slow")), WAIT_MS))]);
}

// What they signed, to swipe through after the contract. Empty for anyone but the office.
export async function signedContracts(jobId: string): Promise<JobPhoto[]> {
  const files = await fetchJobFiles(jobId).catch(() => null);
  if (!Array.isArray(files)) return [];
  const pages = await Promise.all(
    files
      .filter((f) => f.kind === "contract" && f.path && f.src)
      .map(async (f): Promise<JobPhoto[]> => {
        const note = `Signed contract, added by ${f.added_by_name}, ${dayName(dayOf(f.created_at))}`;
        if (!f.path!.endsWith(".pdf")) return [{ src: f.src, note, isSigned: true }];
        try {
          const list = await pagesFor(f);
          return list.map((src, i) => ({ src, note: list.length > 1 ? `${note} (${i + 1} of ${list.length})` : note, isSigned: true }));
        } catch {
          return [{ src: f.src, note, isSigned: true, isPdf: true }];
        }
      })
  );
  return pages.flat();
}
