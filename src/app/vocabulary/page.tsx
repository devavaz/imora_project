import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { VocabularyClient } from "./vocabulary-client";

export const metadata: Metadata = {
  title: "IELTS Vocabulary Builder — 3 000+ Academic Words",
  description:
    "Build the vocabulary you need to score Band 7+ in IELTS. Flashcard decks covering Academic Word List, common collocations, topic-specific vocabulary, and more.",
  alternates: { canonical: "https://imora.uz/vocabulary" },
  openGraph: {
    title: "IELTS Vocabulary Builder — 3 000+ Academic Words | Imora",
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
