import type { Metadata } from "next";
import { ogImages } from "@/lib/og";

export const metadata: Metadata = {
  title: "Pricing — Imora Pro",
  description:
    "50% off launch price: full Cambridge & real IELTS mocks, AI Writing and Speaking feedback, daily drills, courses, vocab, and a personal study plan from 59 000 so'm. The 6-month plan adds the Admission Center.",
  alternates: { canonical: "https://imora.uz/pricing" },
  openGraph: {
    images: ogImages,
    title: "Imora Pro — 50% off launch price",
    description:
      "Full Pro on every plan from 59 000 so'm. Unlimited mocks, AI feedback and a study plan built for your exam date — 6 months adds the Admission Center.",
    url: "https://imora.uz/pricing",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
