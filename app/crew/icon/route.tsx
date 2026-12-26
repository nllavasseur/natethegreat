import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#1F4D3A", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 14 }}>
          {[150, 176, 190, 176, 150].map((h, i) => (
            <div key={i} style={{ width: 46, height: h, background: "#B4742C", borderTopLeftRadius: 23, borderTopRightRadius: 23 }} />
          ))}
        </div>
        <div style={{ width: 330, height: 18, marginTop: -90, background: "#8A5520" }} />
        <div style={{ marginTop: 104, fontSize: 96, fontWeight: 700, letterSpacing: 6 }}>CREW</div>
      </div>
    ),
    { width: 512, height: 512 }
  );
}
