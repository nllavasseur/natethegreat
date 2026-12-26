// A job is saved in more than one place, and some copies are out of date or have
// had their photos trimmed off. These combine them so a photo is only gone once
// someone removes it.
type Photo = {
  src: string;
  note: string;
  createdAt: number;
  // When its picture or note last changed.
  editedAt?: number;
  [k: string]: any;
};

const srcKey = (src: string) => `s${src.slice(-40)}`;

// What to remember about a removed photo, so an older copy can't bring it back.
export function removedPhotoKeys(p: { src: string; createdAt?: number }) {
  return [...(p.createdAt ? [`t${p.createdAt}`] : []), ...(p.src ? [srcKey(p.src)] : [])];
}

function photosIn(d: any): Photo[] {
  const list = Array.isArray(d?.preInstallPhotos) ? d.preInstallPhotos : [];
  return list
    .map((p: any) => (typeof p === "string" ? { src: p, note: "", createdAt: 0 } : { ...p, src: String(p?.src || ""), createdAt: Number(p?.createdAt) || 0 }))
    .filter((p: Photo) => p.src);
}

function isBetter(a: Photo, b: Photo) {
  const rank = (p: Photo) => [Number(p.editedAt) || 0, p.ink?.strokes ? 1 : 0, p.src.startsWith("data:") ? 0 : 1];
  const [x, y] = [rank(a), rank(b)];
  const i = x.findIndex((v, n) => v !== y[n]);
  return i >= 0 && x[i] > y[i];
}

// Pass the preferred copy first; it wins when two versions of a photo are equal.
export function combinePreInstall(...drafts: any[]) {
  const removed = [...new Set(drafts.flatMap((d) => (Array.isArray(d?.preInstallRemoved) ? d.preInstallRemoved.map(String) : [])))].slice(-300);
  const gone = new Set(removed);
  const byKey = new Map<string, Photo>();
  const keyBySrc = new Map<string, string>();
  for (const p of drafts.flatMap(photosIn)) {
    if (removedPhotoKeys(p).some((k) => gone.has(k))) continue;
    const key = keyBySrc.get(p.src) ?? (p.createdAt ? `t${p.createdAt}` : srcKey(p.src));
    keyBySrc.set(p.src, key);
    const prev = byKey.get(key);
    if (!prev || isBetter(p, prev)) byKey.set(key, prev ? { ...p, createdAt: p.createdAt || prev.createdAt } : p);
  }
  return { preInstallPhotos: [...byKey.values()].sort((a, b) => a.createdAt - b.createdAt), preInstallRemoved: removed };
}

export function hasPreInstall(d: any) {
  return photosIn(d).length > 0 || (Array.isArray(d?.preInstallRemoved) && d.preInstallRemoved.length > 0);
}
