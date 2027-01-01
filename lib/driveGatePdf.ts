import { jpegDataUrlToLetterPdfBytes } from "@/lib/contractDoc";
import { PAGE_H, PAGE_W } from "@/lib/driveGatePrint";

const SCALE = 2.5;

// The pages from drivePages, as one PDF.
export async function drivePdf(pages: string[], title: string): Promise<File> {
  const [w, h] = [PAGE_W * SCALE, PAGE_H * SCALE];
  const jpegs: string[] = [];
  const sheet = document.createElement("canvas");
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext("2d")!;
  for (const src of pages) {
    const img = new Image();
    img.src = src;
    await img.decode();
    c.fillStyle = "#fff";
    c.fillRect(0, 0, w, h);
    c.drawImage(img, 0, 0, w, h);
    jpegs.push(sheet.toDataURL("image/jpeg", 0.9));
  }
  // Phones run out of room for canvases that are left around.
  sheet.width = sheet.height = 0;
  const name = title.replace(/[\\/:*?"<>|]+/g, "-").trim();
  return new File([jpegDataUrlToLetterPdfBytes(jpegs, w, h, name).slice().buffer as ArrayBuffer], `${name}.pdf`, { type: "application/pdf" });
}
