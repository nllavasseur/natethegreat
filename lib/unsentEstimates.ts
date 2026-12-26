// Estimates saved on this device whose upload hasn't landed yet.
const KEY = "vf_unsent_estimates_v1";
export const UNSENT_EVENT = "vf-unsent-estimates";

function read(): string[] {
  try {
    const ids = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(UNSENT_EVENT));
}

export const unsentEstimates = () => (typeof window === "undefined" ? [] : read());
export const isUnsent = (id: string) => unsentEstimates().includes(id);

export function markUnsent(id: string) {
  if (!isUnsent(id)) write([...read(), id]);
}

export function clearUnsent(id: string) {
  if (isUnsent(id)) write(read().filter((x) => x !== id));
}
