export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      id: "/crew",
      name: "Vasseur Crew",
      short_name: "Crew",
      start_url: "/crew",
      scope: "/crew",
      display: "standalone",
      background_color: "#1F4D3A",
      theme_color: "#1F4D3A",
      icons: [{ src: "/crew/icon", sizes: "512x512", type: "image/png" }]
    },
    { headers: { "content-type": "application/manifest+json" } }
  );
}
