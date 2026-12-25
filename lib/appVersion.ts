const BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA || "";

export async function fetchLiveVersion(): Promise<string> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    const json = await res.json();
    return typeof json?.sha === "string" ? json.sha : "";
  } catch {
    return "";
  }
}

// Whether a newer version than the one running has been deployed.
export function isOutdated(liveVersion: string) {
  return Boolean(BUILD_SHA && liveVersion && liveVersion !== BUILD_SHA);
}
