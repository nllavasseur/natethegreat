// An https maps link makes the installed iOS app load a web page that then hands
// off to Maps, leaving a blank page to come back to. The maps: scheme opens the
// Maps app directly, so the current screen stays put.
export function openInMaps(address: string) {
  const q = encodeURIComponent(address.trim());
  if (!q) return;
  if (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) {
    window.location.href = `maps://?q=${q}`;
    return;
  }
  window.open(`https://maps.apple.com/?q=${q}`, "_blank", "noopener,noreferrer");
}

// The Google Maps app if it's on this phone, or else its website.
export function openInGoogleMaps(address: string) {
  const q = encodeURIComponent(address.trim());
  if (!q) return;
  const web = `https://www.google.com/maps/search/?api=1&query=${q}`;
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))) {
    window.open(web, "_blank", "noopener,noreferrer");
    return;
  }
  // Leaving for the app hides this page, and so does being asked first. If neither
  // happens, the app isn't there.
  const fallback = window.setTimeout(() => {
    if (document.visibilityState === "visible" && document.hasFocus()) window.location.href = web;
  }, 2000);
  const stop = () => window.clearTimeout(fallback);
  document.addEventListener("visibilitychange", stop, { once: true });
  window.addEventListener("blur", stop, { once: true });
  window.location.href = `comgooglemaps://?q=${q}`;
}

// The Franklin County Auditor's parcel map, which searches for whatever comes after find=.
export const openAuditorMap = (address: string) => window.open(`https://gis.franklincountyohio.gov/parcelviewer/?find=${encodeURIComponent(address)}`, "_blank", "noopener");
