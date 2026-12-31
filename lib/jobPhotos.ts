import type { DigTicket } from "./dig";
import type { InstallPhoto } from "./installPhotos";
import { combinePreInstall } from "./preInstallPhotos";
import { woodJobs, type WoodJob } from "./woodSpecs";

export type JobPhoto = { src: string; note: string; isStyle?: boolean; isInstall?: boolean; install?: InstallPhoto; isFront?: boolean; dig?: DigTicket; wood?: WoodJob; isPdf?: boolean };

function projectPhoto(d: any): JobPhoto[] {
  const src = String(d?.projectPhotoUrl || d?.projectPhotoDataUrl || "");
  return src ? [{ src, note: "" }] : [];
}

// The picture of each fence style on the job, usually just one.
function stylePhotos(d: any): JobPhoto[] {
  const cards = Array.isArray(d?.comboCards) ? d.comboCards.map((c: any) => c?.selectedStyle) : [];
  return [...cards, d?.selectedStyle]
    .filter((s: any) => s?.thumb)
    .map((s: any) => ({ src: String(s.thumb), note: String(s.name || ""), isStyle: true }));
}

// Project photo, then the fence style, then pre-install photos. Pass copies of the job in order
// of preference: later ones only fill in what earlier ones don't have, since the
// calendar's trimmed copies carry no photos.
export function jobPhotos(...drafts: any[]): JobPhoto[] {
  const first = (pick: (d: any) => JobPhoto[]) => drafts.map(pick).find((list) => list.length) ?? [];
  const seen = new Set<string>();
  return [...first(projectPhoto), ...first(stylePhotos), ...combinePreInstall(...drafts).preInstallPhotos.map((p) => ({ src: p.src, note: String(p.note || "") }))].filter((p) => !seen.has(p.src) && seen.add(p.src));
}

const asSlides = (jobs: WoodJob[]): JobPhoto[] => jobs.map((wood, i) => ({ src: `wood:${i}:${wood.name}`, note: "", isFront: true, wood }));
export const woodSlides = (builds: Parameters<typeof woodJobs>[0]) => asSlides(woodJobs(builds));
// From the first copy of the job that says what fence it is.
export function jobDrawings(...drafts: any[]): JobPhoto[] {
  for (const d of drafts) {
    const cards = (Array.isArray(d?.comboCards) ? d.comboCards : []).filter((c: any) => c?.selectedStyle?.name);
    const list = cards.length ? cards : d?.selectedStyle?.name ? [{ fenceType: d.selectedFenceType, selectedStyle: d.selectedStyle, materialsDetails: d.materialsDetails }] : [];
    const segments = (Array.isArray(d?.segments) ? d.segments : []).filter((s: any) => s && !s.removed && Number(s.length) > 0);
    // One with no fence of its own belongs to the first.
    const cardOf = (s: any) => cards.find((c: any) => c.id && c.id === s.cardId) ?? list[0];
    const runsOf = (c: any) => segments.filter((s: any) => cardOf(s) === c).map((s: any) => ({ label: String(s.label || ""), feet: Number(s.length), hasGate: s.gateType ? s.gateType !== "none" : Boolean(s.gate) }));
    if (list.length) return woodSlides(list.map((c: any) => ({ fenceType: c.fenceType, style: c.selectedStyle.name, details: c.materialsDetails, runs: runsOf(c) })));
  }
  return [];
}

function loads(src: string) {
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

// Some styles don't have a picture yet. Leaves those out rather than showing an
// empty page for them.
export async function withoutMissingStyles(photos: JobPhoto[]) {
  const ok = await Promise.all(photos.map((p) => !p.isStyle || loads(p.src)));
  return photos.filter((_, i) => ok[i]);
}
