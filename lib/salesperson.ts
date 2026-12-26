"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

export type Salesperson = { salespersonName: string; addressLines: string[]; email: string; phone: string };

export const NATHAN: Salesperson = {
  salespersonName: "Nathan LaVasseur",
  addressLines: ["1415 Snowmass Rd.", "Columbus, OH 43235"],
  email: "nathan@vasseurfencing.com",
  phone: "(231) 260-0635"
};

const CAMERON: Salesperson = {
  salespersonName: "Cameron LaVasseur",
  addressLines: ["2971 Crawfis Rd. SE", "Lancaster, OH 43130"],
  email: "cameron@vasseurfencing.com",
  phone: "(231) 373-3393"
};

const forEmail = (email: unknown) => (String(email || "").trim().toLowerCase() === CAMERON.email ? CAMERON : NATHAN);

// Read straight from the saved sign-in, so a contract never shows the wrong
// person while the session loads.
function savedSignInEmail() {
  if (typeof window === "undefined") return "";
  try {
    const key = Object.keys(window.localStorage).find((k) => /^sb-.+-auth-token$/.test(k));
    return String(JSON.parse(window.localStorage.getItem(key ?? "") || "{}")?.user?.email || "");
  } catch {
    return "";
  }
}

// Whose name and contact info go on contracts and emails: whoever is signed in.
export function useSalesperson() {
  const [person, setPerson] = useState(() => forEmail(savedSignInEmail()));
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) setPerson(forEmail(session.user.email));
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return person;
}
