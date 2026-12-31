"use client";

import WoodDrawing from "@/components/WoodDrawing";
import type { MaterialsDetails } from "@/lib/materialsDetails";
import { woodBuild, woodPhoto, woodTitle } from "@/lib/woodSpecs";

export default function WoodSpecPicture({ name, details }: { name: string; details?: MaterialsDetails }) {
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={woodPhoto(name)} alt={`${woodTitle(name)}, one of yours`} className="mb-2 aspect-[16/9] w-full rounded-xl object-cover" />
      <WoodDrawing build={woodBuild(name, details).build} label={`${woodTitle(name)} drawing with sizes`} />
      <figcaption className="mt-1 text-[12px]">Sizes come from your materials. Where the rails sit and any design at the top are drawn from your photo.</figcaption>
    </figure>
  );
}
