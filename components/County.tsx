"use client";

import React from "react";
import { addressKey, findCounty, knownCounty } from "@/lib/county";

// The county an address is in, looked up once and kept on the phone. Nothing until it's known.
// isTyped: it's still being typed, so wait for a pause.
export default function County({ address, isTyped = false, className = "text-[13px] font-extrabold" }: { address: string; isTyped?: boolean; className?: string }) {
  const key = addressKey(address);
  const [found, setFound] = React.useState({ key: "", county: "" });
  React.useEffect(() => {
    if (!key) return;
    let stopped = false;
    const have = knownCounty(address);
    const t = window.setTimeout(
      () => {
        if (have !== null) return setFound({ key, county: have });
        void findCounty(address).then((county) => !stopped && setFound({ key, county }));
      },
      have !== null ? 0 : isTyped ? 900 : 150
    );
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
    // The key is the address, tidied up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isTyped]);
  return key && found.key === key && found.county ? <div className={className}>{found.county}</div> : null;
}
