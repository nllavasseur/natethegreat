import { HOME } from "@/lib/pageTabs";

// The page someone asked for before being sent to sign in.
const KEY = "vf_after_sign_in_v1";

export function rememberPage() {
  try {
    window.sessionStorage.setItem(KEY, window.location.pathname + window.location.search);
  } catch {
    // ignore
  }
}

export function pageAfterSignIn() {
  try {
    const page = window.sessionStorage.getItem(KEY) || "";
    window.sessionStorage.removeItem(KEY);
    // Only a page of this app.
    if (/^\/[a-z]/i.test(page) && !page.startsWith("/auth")) return page;
  } catch {
    // ignore
  }
  return HOME;
}
