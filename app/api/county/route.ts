import { NextResponse } from "next/server";

const KEEP = { "Cache-Control": "public, s-maxage=2592000" };
const hasState = (s: string) => /\b(ohio|oh|[a-z]{2} \d{5}|\d{5}(-\d{4})?)\s*$/i.test(s.replace(/,?\s*(usa|united states)\s*$/i, "").trim());

// The Census Bureau's address lookup: free, and it's what decides county lines. Null when it
// couldn't be asked, "" when it doesn't know the address or it could be in more than one county.
async function fromCensus(address: string): Promise<string | null> {
  const url = new URL("https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress");
  Object.entries({ address, benchmark: "Public_AR_Current", vintage: "Current_Current", layers: "Counties", format: "json" }).forEach(([k, v]) => url.searchParams.set(k, v));
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const matches: any[] = (await res.json())?.result?.addressMatches ?? [];
    const names = [...new Set(matches.map((m) => String(m?.geographies?.Counties?.[0]?.NAME || "")).filter(Boolean))];
    return names.length === 1 ? names[0] : "";
  } catch {
    return null;
  }
}

// Knows some newer streets the other one doesn't.
async function fromStreetMap(address: string): Promise<string | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  Object.entries({ q: address, format: "json", addressdetails: "1", limit: "5", countrycodes: "us" }).forEach(([k, v]) => url.searchParams.set(k, v));
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "vasseur-estimator/1.0", Accept: "application/json" } });
    if (!res.ok) return null;
    const names = [...new Set(((await res.json()) as any[]).map((r) => String(r?.address?.county || "")).filter(Boolean))];
    return names.length === 1 ? names[0] : "";
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const typed = String(new URL(req.url).searchParams.get("address") || "").replace(/\s+/g, " ").trim().slice(0, 200);
  // A street with no number or town could be anywhere.
  if (!/\d/.test(typed) || typed.length < 8) return NextResponse.json({ ok: true, county: "" }, { headers: KEEP });
  const address = hasState(typed) ? typed : `${typed}, OH`;
  const first = await fromCensus(address);
  if (first) return NextResponse.json({ ok: true, county: first }, { headers: KEEP });
  const second = await fromStreetMap(address);
  if (second) return NextResponse.json({ ok: true, county: second }, { headers: KEEP });
  if (first === null || second === null) return NextResponse.json({ ok: false, county: "" }, { status: 502 });
  return NextResponse.json({ ok: true, county: "" });
}
