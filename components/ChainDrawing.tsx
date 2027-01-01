import { chainPicture } from "@/lib/chainPicture";
import { chainStyle, type ChainPick } from "@/lib/chainLink";

// isSmall: just the fence, for a picture.
export default function ChainDrawing({ name, pick, isSmall = false }: { name: string; pick?: Partial<ChainPick> | null; isSmall?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return chainStyle(name) ? <img src={chainPicture(name, pick, isSmall ? "plain" : "sizes")} alt={`${name} drawing${isSmall ? "" : " with sizes"}`} draggable={false} className="block w-full rounded-xl" /> : null;
}
