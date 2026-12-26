import type { Metadata } from "next";
import CrewShell from "@/components/crew/CrewShell";

export const metadata: Metadata = {
  title: "Vasseur Crew",
  description: "Install schedule for Vasseur Fencing",
  manifest: "/crew/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Vasseur Crew", statusBarStyle: "black-translucent" },
  icons: { icon: "/crew/icon", apple: "/crew/icon" }
};

export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return <CrewShell>{children}</CrewShell>;
}
