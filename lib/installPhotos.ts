import type { JobPhoto } from "@/lib/jobPhotos";
import { supabase, supabaseConfigured } from "@/lib/supabaseClient";

const BUCKET = "install-photos";
const LINK_SECONDS = 3600;
const MAX_SIDE = 2000;

export type InstallPhoto = { id: string; path: string; note: string; addedBy: string; addedByName: string; createdAt: string; src: string };

// These folders are private, so each photo needs a temporary link. Kept while it
// still works, so refreshing a page doesn't download every photo again.
const links = new Map<string, { src: string; until: number }>();

async function linkFor(paths: string[], bucket = BUCKET) {
  const stale = paths.filter((p) => (links.get(`${bucket}/${p}`)?.until ?? 0) < Date.now());
  if (!stale.length) return;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(stale, LINK_SECONDS);
  data?.forEach((d) => {
    if (d.path && d.signedUrl) links.set(`${bucket}/${d.path}`, { src: d.signedUrl, until: Date.now() + (LINK_SECONDS - 300) * 1000 });
  });
}

export async function photoLinks(bucket: string, paths: string[]) {
  await linkFor(paths, bucket);
  return paths.map((p) => links.get(`${bucket}/${p}`)?.src ?? "").filter(Boolean);
}

// Null when they couldn't be read, such as with no signal.
export async function fetchInstallPhotos(jobId: string): Promise<InstallPhoto[] | null> {
  if (!supabaseConfigured || !jobId) return null;
  try {
    const { data, error } = await supabase
      .from("vf_install_photos")
      .select("id,path,note,added_by,added_by_name,created_at")
      .eq("job_id", jobId)
      .order("created_at");
    if (error) return null;
    await linkFor(data.map((r) => r.path));
    return data
      .map((r) => ({
        id: r.id,
        path: r.path,
        note: r.note,
        addedBy: r.added_by,
        addedByName: r.added_by_name,
        createdAt: r.created_at,
        src: links.get(`${BUCKET}/${r.path}`)?.src ?? ""
      }))
      .filter((p) => p.src);
  } catch {
    return null;
  }
}

export function installPhotoCaption(p: InstallPhoto) {
  const day = new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return [`${p.addedByName}, ${day}`, p.note].filter(Boolean).join(": ");
}

export const asJobPhotos = (list: InstallPhoto[] | null): JobPhoto[] => (list ?? []).map((p) => ({ src: p.src, note: installPhotoCaption(p), isInstall: true, install: p }));

export async function shrink(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!out) throw new Error("photo_unreadable");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function addInstallPhoto(jobId: string, userId: string, file: Blob, note = "") {
  const small = await shrink(file);
  const path = `${jobId}/${userId}/${crypto.randomUUID()}.jpg`;
  const bucket = supabase.storage.from(BUCKET);
  const { error } = await bucket.upload(path, small, { contentType: "image/jpeg" });
  if (error) throw error;
  const saved = await supabase.from("vf_install_photos").insert({ job_id: jobId, path, ...(note ? { note } : {}) });
  if (saved.error) {
    await bucket.remove([path]).catch(() => null);
    throw saved.error;
  }
}

export async function removeInstallPhoto(p: InstallPhoto) {
  const { error } = await supabase.from("vf_install_photos").delete().eq("id", p.id);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([p.path]).catch(() => null);
}
