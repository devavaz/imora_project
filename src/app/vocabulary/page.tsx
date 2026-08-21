import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { VocabularyClient } from "./vocabulary-client";
import { VOCAB_TOTAL_WORDS } from "./deck-stats";
import { ogImages } from "@/lib/og";

const vocabCount = VOCAB_TOTAL_WORDS.toLocaleString("en-US");

export const metadata: Metadata = {
  title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words`,
  description:
    "Build the vocabulary you need to score Band 7+ in IELTS. Flashcard decks covering Academic Word List, common collocations, topic-specific vocabulary, and more. Free includes five new words a day.",
  alternates: { canonical: "https://imora.uz/vocabulary" },
  openGraph: {
    images: ogImages,
    title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words | Imora`,
    description:
      "Master IELTS vocabulary with spaced-repetition flashcards. Academic Word List, topic vocab, and collocations — all in one place.",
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
