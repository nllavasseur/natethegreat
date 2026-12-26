"use client";

import React from "react";
import ContractPhotos from "@/components/ContractPhotos";

type Request = { links: string[]; startAt: number };
const OPEN = "vf-open-photos";

export const openPhotos = (links: string[], startAt: number) => window.dispatchEvent(new CustomEvent<Request>(OPEN, { detail: { links, startAt } }));

// Shows pictures from a note. Kept apart from the note itself: swiping a picture
// would otherwise also swipe whatever page or day the note is on.
export default function PhotoHost() {
  const [open, setOpen] = React.useState<Request | null>(null);
  React.useEffect(() => {
    const onOpen = (e: Event) => setOpen((e as CustomEvent<Request>).detail);
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, []);
  return open ? <ContractPhotos photos={open.links.map((src) => ({ src, note: "" }))} startAt={open.startAt} onTop onClose={() => setOpen(null)} /> : null;
}
