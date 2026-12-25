import { supabase } from "@/lib/supabaseClient";

export type PhotoRun = {
  length: number;
  gate: "none" | "walk" | "double";
  unsure: boolean;
};

export type PhotoScanResult =
  | { ok: true; runs: PhotoRun[] }
  | { ok: false; reason: "not_configured" | "not_signed_in" | "failed" };

// Takes a JPEG/PNG/WebP data URL and returns the handwritten fence runs on it.
export async function readPhotoDimensions(dataUrl: string): Promise<PhotoScanResult> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, reason: "not_signed_in" };
    const res = await fetch("/api/photo-dimensions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ image: dataUrl })
    });
    const body = await res.json();
    if (body?.ok && Array.isArray(body.runs)) return { ok: true, runs: body.runs };
    return { ok: false, reason: body?.reason === "not_configured" || body?.reason === "not_signed_in" ? body.reason : "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
