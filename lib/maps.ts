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
