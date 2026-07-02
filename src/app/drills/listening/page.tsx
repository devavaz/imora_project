import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  getDailyLevelMatrix,
  getDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import { DrillsClient } from "../drills-client";

export const metadata: Metadata = {
  title: "IELTS Listening Drills | Get9",
  description:
    "Sharpen your IELTS skills with targeted drills for every Listening question type: Multiple Choice, Note Completion, Map Labeling, and more.",
  alternates: { canonical: "https://get9.uz/drills/listening" },
  openGraph: {
    title: "IELTS Listening Drills | Get9",
    description:
      "Focus on the exact listening question types you struggle with. Original exam-style audio with British voices.",
    url: "https://get9.uz/drills/listening",
  },
};

export const revalidate = 3600;

export default async function ListeningDrillsPage() {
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
        activeSkill="listening"
      />
    </div>
  );
}
