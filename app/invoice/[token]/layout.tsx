import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Invoice from Vasseur Fencing",
  description: "Your fence invoice from Vasseur Fencing",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default function InvoiceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
