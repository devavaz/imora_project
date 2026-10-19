import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { VocabularyClient } from "./vocabulary-client";
import { getVocabStats } from "@/lib/content/vocabulary";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
/**
 * The count in the title is the distinct headwords — 39 words sit in two
 * decks each, and the number a learner would recognise is the one without
 * the repeats. Read from the corpus at build, never typed here.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { distinctWords } = await getVocabStats();
  const vocabCount = distinctWords.toLocaleString("en-US");
  return {
    title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words`,
    description:
      "Build the vocabulary you need to score Band 7+ in IELTS. Six ways to drill one corpus of academic words — self-graded recall, meaning matching, a sixty-second speed round, true-or-false meanings, a memory board, and collocations. Free includes five new words a day.",
    alternates: { canonical: `${SITE_URL}/vocabulary` },
    openGraph: {
      images: ogImages,
      title: `IELTS Vocabulary Builder — ${vocabCount} Academic Words | Imora`,
      description:
        "Master IELTS vocabulary with spaced repetition. Learn, match, speed round, true or false, memory and collocation practice over one Academic Word List corpus.",
      url: `${SITE_URL}/vocabulary`,
    },
  };
}

export default function VocabularyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <VocabularyClient />
    </div>
  );
}
