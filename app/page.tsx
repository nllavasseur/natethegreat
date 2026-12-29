"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { openingPage } from "@/lib/pageTabs";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    router.replace(openingPage());
  }, [router]);

  return null;
}
