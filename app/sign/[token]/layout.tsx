import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your contract from Vasseur Fencing",
  description: "Read and sign your fence contract with Vasseur Fencing",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default function SignLayout({ children }: { children: React.ReactNode }) {
  return children;
}
