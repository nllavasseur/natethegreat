// A gate's color, the same on the estimate's Gate button and in Details.
export type GateLook = "walk" | "double" | "drive";
export const GATE_LOOKS: Record<GateLook, { name: string; card: string; bar: string }> = {
  walk: { name: "Single gate", card: "border-[rgba(31,200,120,.7)]", bar: "bg-[rgba(31,200,120,.26)]" },
  double: { name: "Double gate", card: "border-[rgba(90,160,255,.8)]", bar: "bg-[rgba(60,140,255,.32)]" },
  drive: { name: "Driveway gate", card: "border-[rgba(255,160,70,.85)]", bar: "bg-[rgba(255,140,40,.34)]" }
};
