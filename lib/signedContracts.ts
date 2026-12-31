import { fetchJobFiles, type JobFile } from "@/lib/jobFiles";
import type { JobPhoto } from "@/lib/jobPhotos";
import { pdfPages } from "@/lib/pdfPages";
import { dayName, dayOf } from "@/lib/timeMath";

const WAIT_MS = 15_000;

async function pagesOf(src: string) {
  const res = await fetch(src);
  if (!res.ok) throw new Error("pdf_unread");
  return pdfPages(new Uint8Array(await res.arrayBuffer()));
}

export const isAppSigned = (f: JobFile) => f.kind === "contract" && /^E-signed by |, e-signed by /.test(f.label);

// Kept, since the contract checks for changes often. One that failed is tried again.
const made = new Map<string, Promise<string[]>>();
function pagesFor(f: JobFile) {
  const key = f.path!;
  const pages = made.get(key) ?? pagesOf(f.src);
  made.set(key, pages);
  pages.catch(() => made.delete(key));
  return Promise.race([pages, new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("pdf_slow")), WAIT_MS))]);
}

// What they signed, then dig tickets added by hand, to swipe through after the contract. Empty for anyone but the office.
export async function signedContracts(jobId: string): Promise<JobPhoto[]> {
  const files = await fetchJobFiles(jobId).catch(() => null);
  if (!Array.isArray(files)) return [];
  const pages = await Promise.all(
    [...files]
      .sort((a, b) => a.kind.localeCompare(b.kind))
      .filter((f) => (f.kind === "contract" || f.kind === "dig") && f.path && f.src)
      .map(async (f): Promise<JobPhoto[]> => {
        const part = f.kind === "dig" ? "oups" : "signed";
        const note = `${f.kind === "dig" ? `Dig ticket ${f.label}` : "Signed contract"}, added by ${f.added_by_name}, ${dayName(dayOf(f.created_at))}`;
        if (!f.path!.endsWith(".pdf")) return [{ src: f.src, note, isFront: true, part }];
        try {
          const all = await pagesFor(f);
          // One signed in the app is the contract, then the warranty, which stays in the Job file.
          const list = isAppSigned(f) ? all.slice(0, 1) : all;
          return list.map((src, i) => ({ src, note: list.length > 1 ? `${note} (${i + 1} of ${list.length})` : note, isFront: true, part }));
        } catch {
          return [{ src: f.src, note, isFront: true, part, isPdf: true }];
        }
      })
  );
  return pages.flat();
}
