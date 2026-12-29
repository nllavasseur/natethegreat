import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Receipt from Vasseur Fencing",
  description: "Your fence receipt from Vasseur Fencing",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default function ReceiptLayout({ children }: { children: React.ReactNode }) {
  return children;
}
