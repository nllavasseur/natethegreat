// Pen strokes kept apart from the photo they were drawn on, so they can still be
// erased after saving. Points are x, y, thickness, repeated.
export type PhotoInk = {
  width: number;
  height: number;
  strokes: Array<{ color: string; erase: boolean; points: number[] }>;
};

export type SavedPhotoInk = PhotoInk & {
  // The photo before any drawing: a link or a data URL.
  original: string;
};

const keyFor = (photo: string) => photo.slice(-40);

// photo: the drawn-on version saved alongside. Remembering which one it was
// stops old strokes from turning up on a photo that has since been replaced.
export function inkForStorage(ink: SavedPhotoInk | null, photo: string | null | undefined) {
  if (!ink || !photo) return null;
  const { original, width, height, strokes } = ink;
  return { original, width, height, strokes, photoKey: keyFor(photo) };
}

export function inkFromStorage(saved: any, photo: string | null | undefined): SavedPhotoInk | null {
  if (!photo || !saved?.original || !Array.isArray(saved.strokes) || !(saved.width > 0) || saved.photoKey !== keyFor(photo)) return null;
  return { original: saved.original, width: saved.width, height: saved.height, strokes: saved.strokes };
}
