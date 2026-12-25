// Read once by the Estimates page as it opens, to put everything back on screen.
const RESUME_KEY = "vf_estimate_resume_v1";
// The estimate left behind by swiping to another page. Only swiping back brings
// it up again; opening Estimates any other way starts the usual way.
const LEFT_KEY = "vf_estimate_left_v1";

export function readEstimateResume(): any {
  try {
    return JSON.parse(window.sessionStorage.getItem(RESUME_KEY) || "null");
  } catch {
    return null;
  }
}

export function clearEstimateResume() {
  try {
    window.sessionStorage.removeItem(RESUME_KEY);
    window.sessionStorage.removeItem(LEFT_KEY);
  } catch {
    // ignore
  }
}

// Throw when storage is full, so callers don't leave without a copy.
export function saveEstimateForReload(estimate: any) {
  window.sessionStorage.setItem(RESUME_KEY, JSON.stringify(estimate));
}

export function saveEstimateForReturn(estimate: any) {
  window.sessionStorage.setItem(LEFT_KEY, JSON.stringify({ estimate, search: window.location.search }));
}

export function estimateReturnHref() {
  try {
    const left = JSON.parse(window.sessionStorage.getItem(LEFT_KEY) || "null");
    if (!left?.estimate) return "/estimates";
    saveEstimateForReload(left.estimate);
    return `/estimates${left.search || ""}`;
  } catch {
    return "/estimates";
  }
}
