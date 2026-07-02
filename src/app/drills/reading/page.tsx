import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  getDailyLevelMatrix,
  getDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import { DrillsClient } from "../drills-client";

export const metadata: Metadata = {
  title: "IELTS Reading Drills | Get9",
  description:
    "Sharpen your IELTS skills with targeted drills for every Reading question type: True/False/Not Given, Matching Headings, Sentence Completion, and more.",
  alternates: { canonical: "https://get9.uz/drills/reading" },
  openGraph: {
    title: "IELTS Reading Drills | Get9",
    description:
      "Focus on the exact reading question types you struggle with. Adaptive IELTS Reading drills, graded by difficulty.",
    url: "https://get9.uz/drills/reading",
  },
};

export const revalidate = 3600;

export default async function ReadingDrillsPage() {
  const [cambridgeCounts, listeningCounts, dailyLevelMatrix] = await Promise.all([
    getDrillTypeCounts(),
    getListeningDrillTypeCounts(),
    getDailyLevelMatrix(),
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <DrillsClient
        cambridgeCounts={cambridgeCounts}
        listeningCounts={listeningCounts}
        dailyLevelMatrix={dailyLevelMatrix}
        activeSkill="reading"
      />
    </div>
  );
}
