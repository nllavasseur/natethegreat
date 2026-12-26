import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const maxDuration = 60;

const MODEL = "claude-sonnet-5-6";
const MAX_IMAGE_CHARS = 4_000_000;

const PROMPT = `This is a photo a fence contractor marked up by hand. It is usually a screenshot of a county auditor property map with handwriting drawn on top, most often in bright blue.

List every fence run the contractor wrote a length for.

Rules:
- Use ONLY handwritten marks. Ignore everything printed on the map: lot dimensions (often red, pink or purple, such as 152.95 or CH=45), parcel numbers, house numbers, street names, the scale bar and any phone or browser interface.
- Handwriting can be sideways or upside down. Read each number in its own orientation.
- Hand-drawn dots mark the ends of a run. They are not digits or decimal points.
- length is in feet. Convert feet and inches to decimal feet, so 38'6" is 38.5.
- gate is the gate marked on or beside that run. "double" for a double gate: written as DG, dbl or double, or a small squiggle of two joined humps, like a cursive "w" or "m", next to the length. "walk" for a single gate: WG, walk, gate, or one hump or arc. Otherwise "none".
- Order the runs as they connect around the property, starting from one end.
- Set unsure to true if you had to guess at any digit or at the gate.
- Never estimate a length from the map or its scale. If there is no handwritten length, return an empty list.`;

const SCHEMA = {
  type: "object",
  properties: {
    runs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          length: { type: "number" },
          gate: { type: "string", enum: ["none", "walk", "double"] },
          unsure: { type: "boolean" }
        },
        required: ["length", "gate", "unsure"],
        additionalProperties: false
      }
    }
  },
  required: ["runs"],
  additionalProperties: false
};

function fail(reason: string, status: number) {
  return NextResponse.json({ ok: false, reason }, { status });
}

// Each scan costs money, so only the office may run one. When
// PHOTO_SCAN_EMAILS is set, only those addresses can.
async function isAllowedUser(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !anon) return false;
  const client = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return false;
  // Not for employees. Missing only until scripts/supabase_crew.sql has been run.
  const office = await client.rpc("vf_is_office");
  if (office.error ? office.error.code !== "PGRST202" : !office.data) return false;
  const allowed = (process.env.PHOTO_SCAN_EMAILS || "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  return allowed.length === 0 || allowed.includes(String(data.user.email || "").toLowerCase());
}

export async function POST(req: Request) {
  try {
    if (!(await isAllowedUser(req))) return fail("not_signed_in", 401);
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return fail("not_configured", 503);

    const { image } = (await req.json()) as { image?: unknown };
    const match = typeof image === "string" ? image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null;
    if (!match || match[2].length > MAX_IMAGE_CHARS) return fail("bad_image", 400);

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2026-10-21"
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 8000,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: match[1], data: match[2] } },
              { type: "text", text: PROMPT }
            ]
          }
        ],
        output_config: { format: { type: "json_schema", schema: SCHEMA } }
      }),
      signal: AbortSignal.timeout(55_000)
    });
    if (!res.ok) {
      console.error("photo-dimensions: upstream", res.status, (await res.text()).slice(0, 300));
      return fail("upstream_error", 502);
    }

    const message = await res.json();
    const text = (message?.content ?? []).find((b: any) => b?.type === "text")?.text;
    const parsed = JSON.parse(String(text || ""));
    const runs = (Array.isArray(parsed?.runs) ? parsed.runs : [])
      .map((r: any) => ({
        length: Math.round(Number(r?.length) * 100) / 100,
        gate: r?.gate === "walk" || r?.gate === "double" ? r.gate : "none",
        unsure: Boolean(r?.unsure)
      }))
      .filter((r: any) => r.length > 0 && r.length < 10_000)
      .slice(0, 25);
    return NextResponse.json({ ok: true, runs });
  } catch (e) {
    console.error("photo-dimensions:", e instanceof Error ? e.message : "error");
    return fail("error", 500);
  }
}
