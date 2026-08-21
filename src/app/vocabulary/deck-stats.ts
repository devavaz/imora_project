// Lightweight deck metadata for surfaces (home dashboard) that must not pull
// the full vocabulary dataset — importing DECKS from ./data drags ~160KB of
// word lists plus lucide icons into the bundle just to render a summary card.
//
// Keep in sync with DECKS in ./data.ts — deck-stats.test.ts fails if it drifts.

export interface DeckStat {
  id: string;
  title: string;
  total: number;
}

export const DECK_STATS: DeckStat[] = [
  { id: "mine", title: "My words", total: 0 },
  { id: "saved", title: "Essential IELTS Words", total: 38 },
  { id: "awl-1", title: "Academic Word List · 1", total: 60 },
  { id: "environment", title: "Environment & Nature", total: 70 },
  { id: "technology", title: "Technology & Innovation", total: 76 },
  { id: "education", title: "Education & Learning", total: 66 },
  { id: "health", title: "Health & Medicine", total: 64 },
  { id: "work", title: "Work & Business", total: 60 },
  { id: "society", title: "Society & Culture", total: 63 },
  { id: "crime", title: "Crime & Law", total: 63 },
  { id: "media", title: "Media & Communication", total: 53 },
  { id: "travel", title: "Travel & Tourism", total: 61 },
  { id: "government", title: "Government & Politics", total: 64 },
  { id: "science", title: "Science & Research", total: 68 },
  { id: "art", title: "Art & Culture", total: 62 },
  { id: "family", title: "Family & Relationships", total: 48 },
  { id: "globalisation", title: "Globalisation & Trade", total: 48 },
  { id: "urban", title: "Urbanisation & Housing", total: 47 },
  { id: "transport", title: "Transport & Infrastructure", total: 45 },
  { id: "food", title: "Food & Nutrition", total: 42 },
  { id: "psychology", title: "Psychology & Wellbeing", total: 43 },
  { id: "wildlife", title: "Wildlife & Biodiversity", total: 40 },
  { id: "language", title: "Language & Communication", total: 44 },
];

export const VOCAB_DECK_COUNT = DECK_STATS.length;
export const VOCAB_TOTAL_WORDS = DECK_STATS.reduce((sum, d) => sum + d.total, 0);
export const VOCAB_MAX_DECK = Math.max(...DECK_STATS.map((d) => d.total), 1);
