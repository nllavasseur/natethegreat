import { buildContractFromDraft, renderContractPdfFile } from "@/lib/contractDoc";
import { textPdf, zip, type PdfLine } from "@/lib/fileBundle";
import type { InstallPhoto } from "@/lib/installPhotos";
import type { JobFile } from "@/lib/jobFiles";
import { csv, howLong, jobSize, jobStyle, partHours, type jobMoney } from "@/lib/jobReport";
import { gasPhoto, type Gas } from "@/lib/gas";
import { money } from "@/lib/money";
import type { JobTime } from "@/lib/officeTime";
import { clockTime, dayName, dayOf, msOf } from "@/lib/timeMath";

const fileName = (s: string) => s.replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).replace(/[. ]+$/, "") || "Job";
const hours = (n: number) => n.toFixed(2);

export type BundleJob = { id: string; name: string; draft: any; time: JobTime; money: ReturnType<typeof jobMoney>; files: JobFile[]; photos: InstallPhoto[]; gas: Gas[] };

function reportLines({ name, draft, time, money: m, files }: BundleJob): PdfLine[] {
  const size = jobSize(draft);
  const row = (left: string, right: string, x: Partial<PdfLine> = {}): PdfLine => ({ left, right, ...x });
  const head = (left: string): PdfLine => ({ left, bold: true, size: 13, gap: 16 });
  const noWage = time.rows.filter((r) => r.cost == null).map((r) => r.name);
  const tickets = files.filter((f) => f.kind === "dig" && f.label);
  return [
    { left: name, bold: true, size: 20 },
    { left: [draft.projectAddress, draft.phoneNumber, draft.email].filter(Boolean).join(" - "), gap: 4 },
    { left: [jobStyle(draft), `${size.feet} ft`, size.gates ? `${size.gates} gate${size.gates === 1 ? "" : "s"}` : "", size.removal ? `${size.removal} ft torn out` : ""].filter(Boolean).join(" - ") },
    ...(tickets.length ? [{ left: `Dig ticket: ${tickets.map((f) => f.label).join(", ")}` }] : []),
    head("Money"),
    ...m.charged.filter(([, v]) => v).map(([l, v]) => row(l, money(v))),
    row("Customer price", money(m.price), { bold: true, rule: true, gap: 4 }),
    ...m.costs.filter((c) => c.cost).map((c) => row(`${c.label}${c.from === "store" ? " (store price)" : ""}`, `-${money(c.cost)}`, { gap: c === m.costs[0] ? 6 : 0 })),
    ...(m.gas ? [row("Gas", `-${money(m.gas)}`)] : []),
    ...(m.saved == null ? [] : [row(m.saved < 0 ? "Materials over store price" : "Saved off store price", money(Math.abs(m.saved)), { size: 8 })]),
    row(`Wages, ${hours(m.hours)} hours${noWage.length ? ` (not counting ${noWage.join(", ")})` : ""}`, `-${money(m.wages)}`),
    row("Left over", `${money(m.profit)} (${m.margin.toFixed(1)}%)`, { bold: true, size: 12, rule: true, gap: 4 }),
    { left: "Owner hours are at that week's salary split over the hours they worked. Before payroll taxes, insurance and other overhead.", size: 8 },
    head("Time by part of the job"),
    ...partHours(time.rows).map(([task, n]) => row(task || "Not picked", howLong(n))),
    head("Time by person"),
    ...time.rows.map((r) => row(r.name, `${howLong(r.hours)}${r.cost == null ? "" : `, ${money(r.cost)}`}`)),
    head("Time sheet"),
    { cells: [[0, "Day"], [0.2, "Name"], [0.42, "Part"], [0.66, "In"], [0.78, "Out"], [0.9, "Hours"]], bold: true },
    ...time.entries.map((e): PdfLine => ({ size: 9, cells: [[0, dayName(dayOf(e.in_at))], [0.2, e.name], [0.42, e.task || "-"], [0.66, clockTime(e.in_at)], [0.78, e.out_at ? clockTime(e.out_at) : "now"], [0.9, hours(msOf(e, Date.now()) / 3_600_000)]] }))
  ];
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

// Everything about a job in one zip. missing: how many photos or files couldn't be read.
export async function jobBundle(job: BundleJob, onStep: (text: string) => void): Promise<{ file: File; missing: number }> {
  const { name, draft, time, files, photos } = job;
  const utf8 = (s: string) => new TextEncoder().encode(s);
  const folder = fileName(name);
  const out: Array<{ name: string; data: Uint8Array }> = [];
  const add = (path: string, data: Uint8Array) => {
    // Two receipts from the same place keep both.
    const dot = path.lastIndexOf(".");
    let unique = path;
    for (let n = 2; out.some((f) => f.name === `${folder}/${unique}`); n++) unique = `${path.slice(0, dot)} ${n}${path.slice(dot)}`;
    out.push({ name: `${folder}/${unique}`, data });
  };
  onStep("Writing the report…");
  add("Job report.pdf", textPdf(`Job report: ${name}`, reportLines(job)));
  add("Time sheet.csv", utf8(csv([["Day", "Name", "Part", "In", "Out", "Hours"], ...time.entries.map((e) => [dayOf(e.in_at), e.name, e.task || "", clockTime(e.in_at), e.out_at ? clockTime(e.out_at) : "", Number(hours(msOf(e, Date.now()) / 3_600_000))])])));
  let missing = 0;
  try {
    const data = buildContractFromDraft(job.id, draft);
    add("Quote items.csv", utf8(csv([["Item", "Qty", "Unit", "Unit price", "Total"], ...[...data.sections.materials, ...data.sections.labor, ...data.sections.additional].map((r) => [r.name, r.qty, r.unit, r.unitPrice, r.price])])));
    const pdf = renderContractPdfFile(data, name, "auto");
    if (pdf) add("Contract.pdf", await bytes(pdf.blob));
    else missing++;
  } catch {
    missing++;
  }
  const wanted = [
    ...files.filter((f) => f.path).map((f) => ({
      src: f.src,
      path: f.kind === "receipt" ? `Receipts/${fileName([f.label || "Receipt", f.amount == null ? "" : money(f.amount)].filter(Boolean).join(" "))}` : f.kind === "contract" ? "Signed contract" : f.kind === "dig" ? `Dig ticket ${fileName(f.label)}` : `Other/${fileName(f.label || f.file_name.replace(/\.\w+$/, "") || "File")}`
    })),
    ...(await Promise.all(job.gas.filter((g) => g.path).map(async (g) => ({ src: await gasPhoto(g.path!), path: `Receipts/Gas ${g.bought_on} ${money(g.amount)}` })))),
    ...[draft.projectPhotoUrl || draft.projectPhotoDataUrl].filter(Boolean).map((src: string) => ({ src, path: "Photos/Drawing" })),
    ...(Array.isArray(draft.preInstallPhotos) ? draft.preInstallPhotos : []).map((p: any) => String(typeof p === "string" ? p : p?.src || "")).filter(Boolean).map((src: string, i: number) => ({ src, path: `Photos/Before ${i + 1}` })),
    ...photos.map((p, i) => ({ src: p.src, path: `Photos/Install ${i + 1}` }))
  ];
  for (const [i, w] of wanted.entries()) {
    onStep(`Adding files, ${i + 1} of ${wanted.length}…`);
    try {
      const res = await fetch(w.src);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const kind = blob.type.includes("pdf") ? "pdf" : blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : blob.type.includes("svg") ? "svg" : "jpg";
      add(`${w.path}.${kind}`, await bytes(blob));
    } catch {
      missing++;
    }
  }
  return { file: new File([zip(out)], `${folder}.zip`, { type: "application/zip" }), missing };
}
