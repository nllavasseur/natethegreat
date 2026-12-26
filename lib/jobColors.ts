import { fetchDraft, upsertDraft } from "./draftsStore";

// Each sold job keeps the color it was given when it was sold, wherever it moves
// in the queue. Shared, so everyone sees the same color for the same job.
export type JobColors = Record<string, string>;

const DOC_ID = "vf_calendar_colors_v1";
// The database copies records into the quotes tables unless they're this kind.
const DOC_KIND = "calendar_tasks";
const LOCAL_KEY = "vf_calendar_colors_v1";
const MAX_SAVED = 300;

const hsla = (hue: number, sat: number, light: number) => `hsla(${hue}, ${sat}%, ${light}%, 0.80)`;
const PALETTE = [
  hsla(185, 92, 50),
  hsla(275, 90, 66),
  hsla(105, 78, 50),
  hsla(235, 92, 66),
  hsla(10, 92, 62),
  hsla(255, 92, 68),
  hsla(140, 78, 48),
  hsla(315, 92, 62),
  hsla(70, 84, 55),
  hsla(335, 92, 60),
  hsla(165, 86, 48),
  hsla(45, 92, 58),
  hsla(295, 90, 64),
  hsla(28, 92, 60),
  hsla(350, 92, 60)
];
// Scheduled estimates are blue or yellow.
const ESTIMATE_HUES = [210, 50];

const hueOf = (color: string) => Number(color.match(/hsla?\(\s*([\d.]+)/)?.[1]) || 0;
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

// Gives each job without a color the free one that stands out most from the rest.
export function assignJobColors(colors: JobColors, activeIds: string[]): JobColors {
  const out = { ...colors };
  const used = activeIds.map((id) => out[id]).filter(Boolean);
  for (const id of activeIds) {
    if (out[id]) continue;
    const times = (c: string) => used.filter((u) => u === c).length;
    const fewest = Math.min(...PALETTE.map(times));
    const hues = [...ESTIMATE_HUES, ...used.map(hueOf)];
    const room = (c: string) => Math.min(...hues.map((h) => hueGap(h, hueOf(c))));
    const pick = PALETTE.filter((c) => times(c) === fewest).reduce((best, c) => (room(c) > room(best) ? c : best));
    out[id] = pick;
    used.push(pick);
  }
  return out;
}

export function readLocalJobColors(): JobColors {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(LOCAL_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

// Saves colors for any jobs that don't have one yet. Null if the shared copy
// couldn't be read, so an offline device doesn't overwrite it.
export async function syncJobColors(activeIds: string[]): Promise<JobColors | null> {
  const res = await fetchDraft({ id: DOC_ID });
  if (!res.ok) return null;
  const shared: JobColors = res.draft?.colors ?? {};
  const colors = assignJobColors({ ...readLocalJobColors(), ...shared }, activeIds);
  if (activeIds.some((id) => !shared[id])) {
    const kept = Object.fromEntries(Object.entries(colors).slice(-MAX_SAVED));
    for (const id of activeIds) kept[id] = colors[id];
    await upsertDraft({ id: DOC_ID, data: { id: DOC_ID, kind: DOC_KIND, colors: kept, updatedAt: Date.now() } });
  }
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(colors));
  } catch {
    // ignore
  }
  return colors;
}
