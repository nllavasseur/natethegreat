import type { DigTicket } from "./dig";
import type { JobGate } from "./gateSpacing";
import type { InstallPhoto } from "./installPhotos";
import { combinePreInstall } from "./preInstallPhotos";
import { chainJobs, type ChainJob } from "./chainSpecs";
import { vinylJobs, type VinylJob } from "./vinylSpecs";
import { woodJobs, type WoodJob } from "./woodSpecs";

// What a page is, in the order they're swiped through after the contract. Ones without a part were added to the job.
const PARTS = ["signed", "print", "style", "spec", "oups"] as const;
export type JobPart = (typeof PARTS)[number];
export type JobPhoto = { part?: JobPart; src: string; note: string; isStyle?: boolean; isInstall?: boolean; install?: InstallPhoto; isFront?: boolean; dig?: DigTicket; wood?: WoodJob; vinyl?: VinylJob; chain?: ChainJob; gatePosts?: JobGate; isPdf?: boolean };

function projectPhoto(d: any): JobPhoto[] {
  const src = String(d?.projectPhotoUrl || d?.projectPhotoDataUrl || "");
  return src ? [{ src, note: "", part: "print" }] : [];
}

// The picture of each fence style on the job, usually just one.
function stylePhotos(d: any): JobPhoto[] {
  const cards = Array.isArray(d?.comboCards) ? d.comboCards.map((c: any) => c?.selectedStyle) : [];
  return [...cards, d?.selectedStyle]
    .filter((s: any) => s?.thumb)
    .map((s: any) => ({ src: String(s.thumb), note: String(s.name || ""), isStyle: true, part: "style" }));
}

// Project photo, then the fence style, then pre-install photos. Pass copies of the job in order
// of preference: later ones only fill in what earlier ones don't have, since the
// calendar's trimmed copies carry no photos.
export function jobPhotos(...drafts: any[]): JobPhoto[] {
  const first = (pick: (d: any) => JobPhoto[]) => drafts.map(pick).find((list) => list.length) ?? [];
  const seen = new Set<string>();
  return [...first(projectPhoto), ...first(stylePhotos), ...combinePreInstall(...drafts).preInstallPhotos.map((p) => ({ src: p.src, note: String(p.note || "") }))].filter((p) => !seen.has(p.src) && seen.add(p.src));
}

const rankOf = ({ part }: JobPhoto) => (part ? PARTS.indexOf(part) : PARTS.length);
export const inOrder = (photos: JobPhoto[]) => [...photos].sort((a, b) => rankOf(a) - rankOf(b));

// How each fence is built, as pages for the swipe.
export const buildSlides = (builds: Parameters<typeof woodJobs>[0]): JobPhoto[] => [
  ...woodJobs(builds).map((wood, i) => ({ src: `wood:${i}:${wood.name}`, note: "", isFront: true, part: "spec" as const, wood })),
  ...vinylJobs(builds).map((vinyl, i) => ({ src: `vinyl:${i}:${vinyl.name}`, note: "", isFront: true, part: "spec" as const, vinyl })),
  ...chainJobs(builds).map((chain, i) => ({ src: `chain:${i}:${chain.name}`, note: "", isFront: true, part: "spec" as const, chain }))
];
// The fences on a job, each with its style and how it's built.
export function fencesOf(d: any): Array<{ fenceType: string; style: string; details: any }> {
  const cards = (Array.isArray(d?.comboCards) ? d.comboCards : []).filter((c: any) => c?.selectedStyle?.name);
  const list = cards.length ? cards : d?.selectedStyle?.name ? [{ fenceType: d.selectedFenceType, selectedStyle: d.selectedStyle, materialsDetails: d.materialsDetails }] : [];
  return list.map((c: any) => ({ fenceType: String(c.fenceType || ""), style: String(c.selectedStyle.name), details: c.materialsDetails }));
}
// From the first copy of the job that says what fence it is.
export const jobDrawings = (...drafts: any[]): JobPhoto[] => buildSlides(drafts.map(fencesOf).find((list) => list.length) ?? []);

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
