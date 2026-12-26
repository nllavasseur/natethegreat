import { photoLinks, shrink } from "@/lib/installPhotos";
import { supabase } from "@/lib/supabaseClient";

const BUCKET = "note-photos";
export const MAX_NOTE_PHOTOS = 6;

export const notePhotoLinks = (paths: string[]) => photoLinks(BUCKET, paths);

export async function uploadNotePhotos(files: Blob[]) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("signed_out");
  const paths: string[] = [];
  try {
    // One at a time, which holds up better on a weak signal.
    for (const file of files) {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, await shrink(file), { contentType: "image/jpeg" });
      if (error) throw error;
      paths.push(path);
    }
  } catch (e) {
    await removeNotePhotos(paths);
    throw e;
  }
  return paths;
}

export async function removeNotePhotos(paths: string[]) {
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths).catch(() => null);
}
