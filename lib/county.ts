const KEY = "vf_counties_v1";
const MOST = 1500;
// An address it couldn't place is tried again after this.
const RETRY_MS = 86_400_000;
type Saved = Record<string, { county: string; at: number }>;

export const addressKey = (address: string) => address.trim().toLowerCase().replace(/\s+/g, " ");
let saved: Saved | null = null;
function readSaved(): Saved {
  if (saved) return saved;
  try {
    saved = JSON.parse(window.localStorage.getItem(KEY) || "{}") || {};
  } catch {
    saved = {};
  }
  return saved!;
}
// Null when it hasn't been looked up. "" when it couldn't be placed.
export const knownCounty = (address: string) => {
  const hit = readSaved()[addressKey(address)];
  return hit && (hit.county || Date.now() - hit.at < RETRY_MS) ? hit.county : null;
};

// One at a time, so opening a long list doesn't ask for them all at once.
let line: Promise<unknown> = Promise.resolve();
const asking = new Map<string, Promise<string>>();
export function findCounty(address: string): Promise<string> {
  const key = addressKey(address);
  const already = asking.get(key);
  if (already) return already;
  const ask = line.then(async () => {
    try {
      const res = await fetch(`/api/county?address=${encodeURIComponent(address.trim())}`);
      const json = await res.json();
      if (!json.ok) return "";
      const entries = Object.entries({ ...readSaved(), [key]: { county: String(json.county || ""), at: Date.now() } });
      saved = Object.fromEntries(entries.slice(-MOST));
      window.localStorage.setItem(KEY, JSON.stringify(saved));
      return String(json.county || "");
    } catch {
      return "";
    } finally {
      asking.delete(key);
    }
  });
  line = ask;
  asking.set(key, ask);
  return ask;
}

// Each county auditor's own parcel map. Only Franklin's can be handed the address.
const FRANKLIN = "Franklin County";
const MAPS: Record<string, string> = {
  [FRANKLIN]: "https://gis.franklincountyohio.gov/parcelviewer/",
  "Delaware County": "https://auditor.delco-gis.org/",
  "Licking County": "https://apps.lickingcounty.gov/maps/taxparcelviewer/",
  "Fairfield County": "https://auditorrealestate.fairfieldcountyohio.gov/Map",
  "Union County": "https://www8.co.union.oh.us/mapunionoh/home/index.html",
  "Madison County": "https://auditor.co.madison.oh.us/Map",
  "Pickaway County": "https://auditor.pickawaycountyohio.gov/Map",
  "Morrow County": "https://auditor.co.morrow.oh.us/Map",
  "Knox County": "https://auditor.knoxcounty.oh.gov/"
};
// Not known yet, it's most likely Franklin, where most jobs are.
const countyFor = (address: string) => knownCounty(address) || FRANKLIN;
export const hasAuditorMap = (address: string) => countyFor(address) in MAPS;
export function auditorNote(address: string) {
  const county = countyFor(address);
  return county === FRANKLIN ? county : county in MAPS ? `${county}. Copies the address to paste in` : `No map saved for ${county}`;
}
export function openAuditorMap(address: string) {
  const county = countyFor(address);
  const map = MAPS[county];
  if (!map) return;
  if (county !== FRANKLIN) void navigator.clipboard?.writeText(address).catch(() => undefined);
  window.open(county === FRANKLIN ? `${map}?find=${encodeURIComponent(address)}` : map, "_blank", "noopener");
}
