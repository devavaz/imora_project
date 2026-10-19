import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  getDailyLevelMatrix,
  getListeningDrillTypeCounts,
} from "@/data/drills/counts";
import { DrillsClient } from "../drills-client";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "IELTS Reading Drills",
  description:
    "Sharpen your IELTS skills with targeted drills for every Reading question type: True/False/Not Given, Matching Headings, Sentence Completion, and more.",
  alternates: { canonical: `${SITE_URL}/drills/reading` },
  openGraph: {
    images: ogImages,
    title: "IELTS Reading Drills | Imora",
    description:
      "Focus on the exact reading question types you struggle with. Adaptive IELTS Reading drills, graded by difficulty.",
    url: `${SITE_URL}/drills/reading`,
  },
};

export const dynamic = "force-dynamic";

export default async function ReadingDrillsPage() {
  const [listeningCounts, dailyLevelMatrix] = await Promise.all([
    getListeningDrillTypeCounts(),
    getDailyLevelMatrix(),
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <DrillsClient
        listeningCounts={listeningCounts}
        dailyLevelMatrix={dailyLevelMatrix}
        activeSkill="reading"
      />
    </div>
  );
}
