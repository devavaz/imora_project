import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { VocabularyClient } from "./vocabulary-client";
import { VOCAB_DISTINCT_WORDS } from "./corpus";
import { ogImages } from "@/lib/og";

const vocabCount = VOCAB_DISTINCT_WORDS.toLocaleString("en-US");

export const metadata: Metadata = {
  title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words`,
  description:
    "Build the vocabulary you need to score Band 7+ in IELTS. Six ways to drill one corpus of academic words — self-graded recall, meaning matching, a sixty-second speed round, true-or-false meanings, a memory board, and collocations. Free includes five new words a day.",
  alternates: { canonical: "https://imora.uz/vocabulary" },
  openGraph: {
    images: ogImages,
    title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words | Imora`,
    description:
      "Master IELTS vocabulary with spaced repetition. Learn, match, speed round, true or false, memory and collocation practice over one Academic Word List corpus.",
    url: "https://imora.uz/vocabulary",
  },
};

export default function VocabularyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <VocabularyClient />
    </div>
  );
}
