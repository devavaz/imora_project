import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import CoursePath from "./course-path";
import { UNITS, CHAPTERS } from "@/lib/english-course/mock-data";

export const metadata: Metadata = {
  title: "The Road — English — Imora",
  description:
    "Learn English step by step: flashcards, pronunciation, dictation and comprehension on one road.",
};

export default function EnglishRoadmapPage() {
  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">The Road</h1>
        <CoursePath units={UNITS} chapters={CHAPTERS} />
      </main>
    </div>
  );
}
