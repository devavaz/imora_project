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
  title: "IELTS Listening Drills",
  description:
    "Sharpen your IELTS skills with targeted drills for every Listening question type: Multiple Choice, Note Completion, Map Labeling, and more.",
  alternates: { canonical: `${SITE_URL}/drills/listening` },
  openGraph: {
    images: ogImages,
    title: "IELTS Listening Drills | Imora",
    description:
      "Focus on the exact listening question types you struggle with. Original exam-style audio with British voices.",
    url: `${SITE_URL}/drills/listening`,
  },
};

export const dynamic = "force-dynamic";

export default async function ListeningDrillsPage() {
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
        activeSkill="listening"
      />
    </div>
  );
}
