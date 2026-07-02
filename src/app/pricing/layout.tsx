import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Get9 Pro",
  description:
    "Unlock unlimited Cambridge IELTS mock tests, AI writing and speaking feedback, all 60+ BBC podcast episodes, and personalised study plans with Get9 Pro.",
  alternates: { canonical: "https://get9.uz/pricing" },
  openGraph: {
    title: "Get9 Pro — Unlimited IELTS Prep",
    description:
      "Everything you need to reach Band 7, 8, or 9. Unlimited tests, AI feedback, full vocab bank, and more.",
    url: "https://get9.uz/pricing",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
