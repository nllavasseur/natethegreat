export type JobPhoto = { src: string; note: string };

function projectPhoto(d: any): JobPhoto[] {
  const src = String(d?.projectPhotoUrl || d?.projectPhotoDataUrl || "");
  return src ? [{ src, note: "" }] : [];
}

function preInstallPhotos(d: any): JobPhoto[] {
  const list = Array.isArray(d?.preInstallPhotos) ? d.preInstallPhotos : [];
  return list
    .map((p: any) => (typeof p === "string" ? { src: p, note: "" } : { src: String(p?.src || ""), note: String(p?.note || "") }))
    .filter((p: JobPhoto) => p.src);
}

// Project photo first, then pre-install photos. Pass copies of the job in order
// of preference: later ones only fill in what earlier ones don't have, since the
// calendar's trimmed copies carry no photos.
export function jobPhotos(...drafts: any[]): JobPhoto[] {
  const first = (pick: (d: any) => JobPhoto[]) => drafts.map(pick).find((list) => list.length) ?? [];
  const seen = new Set<string>();
  return [...first(projectPhoto), ...first(preInstallPhotos)].filter((p) => !seen.has(p.src) && seen.add(p.src));
}
