import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { SpeakingHub } from "./speaking-hub";
import { ogImages } from "@/lib/og";

export const metadata: Metadata = {
  title: "IELTS Speaking Drills | Imora",
  description:
    "Part 1 rapid fire, cue-card coverage, shadowing, Part 3 extension and word stress — graded instantly from your own recording.",
  alternates: { canonical: "https://imora.uz/drills/speaking" },
  openGraph: {
    images: ogImages,
    title: "IELTS Speaking Drills | Imora",
    description: "Part 1 rapid fire, cue-card coverage, shadowing, Part 3 extension and word stress — graded instantly from your own recording.",
    url: "https://imora.uz/drills/speaking",
  },
};

export default function SpeakingDrillsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <SpeakingHub />
    </div>
  );
}
