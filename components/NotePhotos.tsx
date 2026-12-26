"use client";

import React from "react";
import { openPhotos } from "@/components/PhotoHost";
import { notePhotoLinks } from "@/lib/notePhotos";

export default function NotePhotos({ paths }: { paths?: string[] }) {
  const key = (paths ?? []).join("|");
  const [loaded, setLoaded] = React.useState<{ key: string; links: string[] } | null>(null);

  React.useEffect(() => {
    if (!key) return;
    let stopped = false;
    void notePhotoLinks(key.split("|"))
      .catch(() => [])
      .then((links) => !stopped && setLoaded({ key, links }));
    return () => {
      stopped = true;
    };
  }, [key]);

  if (!key) return null;
  const links = loaded?.key === key ? loaded.links : null;
  if (links && !links.length) return <div className="mt-2 text-[12px] text-[var(--muted)]">Couldn&apos;t load the pictures.</div>;
  return (
      <div className="mt-2 flex flex-wrap gap-2">
        {(links ?? key.split("|").map(() => "")).map((src, i) =>
          src ? (
            <button key={src} type="button" aria-label={`Open picture ${i + 1}`} onClick={() => openPhotos(links ?? [], i + 1)} className="h-20 w-20 overflow-hidden rounded-xl border border-[rgba(255,255,255,.25)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
            </button>
          ) : (
            <div key={i} className="h-20 w-20 rounded-xl bg-[rgba(255,255,255,.1)]" />
          )
        )}
      </div>
  );
}
