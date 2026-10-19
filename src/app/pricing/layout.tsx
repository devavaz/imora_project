import type { Metadata } from "next";
import { ogImages } from "@/lib/og";
import { LOWEST_PLAN_AMOUNT } from "@/lib/plans";
import { formatCurrency, LAUNCH_OFF_PCT } from "./config";

import { SITE_URL } from "@/lib/seo";
const FROM = `${formatCurrency(LOWEST_PLAN_AMOUNT)} so'm`;

export const metadata: Metadata = {
  title: "Pricing — Imora Pro",
  description:
    `${LAUNCH_OFF_PCT}% off launch price: full Cambridge & real IELTS mocks, AI Writing and Speaking feedback, daily drills, courses, vocab, a personal study plan and the Admission Center from ${FROM}.`,
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    images: ogImages,
    title: `Imora Pro — ${LAUNCH_OFF_PCT}% off launch price`,
    description:
      `Full Pro on every plan from ${FROM}. Unlimited mocks, AI feedback, a study plan built for your exam date and the Admission Center — 1, 3, 6 or 12 months.`,
    url: `${SITE_URL}/pricing`,
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
