import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Get9 Pro",
  description:
    "Unlock full Cambridge & real IELTS mocks, AI Writing and Speaking feedback, daily drills, courses, vocab, and a personal study plan. 3- and 6-month plans include a free 1-on-1 agency consultation.",
  alternates: { canonical: "https://get9.uz/pricing" },
  openGraph: {
    title: "Get9 Pro — Practice like the real exam",
    description:
      "Full Pro on every plan. Hit your target band with unlimited mocks, AI feedback, and a study plan built for your exam date.",
    url: "https://get9.uz/pricing",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
