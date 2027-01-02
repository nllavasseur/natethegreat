import React from "react";
import type { JobPhoto } from "@/lib/jobPhotos";

// Big enough to look right going by. The full photo covers it once it stops.
const LONG_SIDE = 900;
const AT_ONCE = 3;

export const isPicture = (p: JobPhoto) => !p.dig && !p.wood && !p.vinyl && !p.chain && !p.gatePosts && !p.isPdf;

// Draws a small copy of every photo ahead of time, nearest first, so none has to load or
// unpack while they're moving. Canvases keep their picture; an img off screen may not.
export function usePhotoPreviews(photos: JobPhoto[], startAt: number) {
  const canvases = React.useRef(new Map<string, HTMLCanvasElement>());
  const startRef = React.useRef(startAt);
  React.useEffect(() => {
    let isStopped = false;
    const n = photos.length;
    const far = (i: number) => {
      const d = Math.abs(i - startRef.current);
      return Math.min(d, n - d);
    };
    const waiting = photos.map((p, i) => ({ p, i })).filter(({ p }) => isPicture(p)).sort((a, b) => far(a.i) - far(b.i));
    const work = async () => {
      for (let next = waiting.shift(); next && !isStopped; next = waiting.shift()) {
        const { src } = next.p;
        if (canvases.current.get(src)?.dataset.ready) continue;
        const img = new Image();
        img.src = src;
        await img.decode().catch(() => undefined);
        const canvas = canvases.current.get(src);
        if (isStopped || !canvas || !img.naturalWidth) continue;
        const scale = Math.min(1, LONG_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.dataset.ready = "1";
      }
    };
    for (let i = 0; i < AT_ONCE; i++) void work();
    return () => {
      isStopped = true;
    };
  }, [photos]);
  return React.useCallback((src: string, el: HTMLCanvasElement | null) => {
    const had = canvases.current.get(src);
    if (el) canvases.current.set(src, el);
    else if (had) {
      // iPhones hold on to a canvas's memory unless it's emptied.
      had.width = had.height = 0;
      canvases.current.delete(src);
    }
  }, []);
}
