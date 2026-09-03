import {
  BookText,
  Bookmark,
  Briefcase,
  Building2,
  Cpu,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  Landmark,
  Leaf,
  Newspaper,
  Palette,
  Plane,
  Scale,
  Train,
  Utensils,
  Brain,
  Bird,
  Languages,
  Users,
} from "lucide-react";

/* ─────────────────────────────────────────────────────────────────────────
 * Vocabulary decks + curated IELTS word content. The words are real and
 * browsable as flashcards. Spaced-repetition progress (mastery, streaks,
 * due-today scheduling) is not persisted yet — every word starts fresh — so
 * the UI shows no fabricated progress. Wire to Firestore SRS later.
 * ──────────────────────────────────────────────────────────────────────── */

export type Tint = { accent: string; surface: string; ring: string };

export const TINTS = {
  green: { accent: "#6db802", surface: "#e9f9f0", ring: "#6db802" },
  blue: { accent: "#4a90d9", surface: "#eaf3fb", ring: "#4a90d9" },
  violet: { accent: "#8b5cf6", surface: "#f2edfe", ring: "#8b5cf6" },
  coral: { accent: "#ff6b6b", surface: "#ffeceb", ring: "#ff6b6b" },
  emerald: { accent: "#10b981", surface: "#e7f8f1", ring: "#10b981" },
  amber: { accent: "#f59e0b", surface: "#fef3e2", ring: "#f59e0b" },
  // Added for the practice board: one hue per game tile, spread far enough
  // apart in hue that a glyph is identifiable before its heading is read.
  // Magenta rather than a second green — teal sat 13 degrees off emerald and
  // the two read as one colour stacked in the same column.
  pink: { accent: "#ec4899", surface: "#fdeaf4", ring: "#ec4899" },
  indigo: { accent: "#6366f1", surface: "#eceefe", ring: "#6366f1" },
} satisfies Record<string, Tint>;

export type WordState = "mastered" | "learning" | "new";

export type Word = {
  word: string;
  ipa: string;
  pos: string;
  band: string;
  definition: string;
  example: string;
  collocations: string[];
  /** Leitner box 1–5; new words sit at 0. */
  box: number;
  state: WordState;
  /** Due label for the interface, e.g. "Due today" / "in 3d". */
  due: string;
};

export type Deck = {
  id: string;
  title: string;
  blurb: string;
  icon: React.ElementType;
  tint: Tint;
  /** Deduped headword count — kept in sync by scripts/vocab/gen-deck-words.mjs. */
  total: number;
  pinned?: boolean;
};

/** Free sample deck id (Essential IELTS Words). Not the personal "My words" deck. */
export const FREE_VOCAB_DECK_ID = "saved";

/** Personal deck — words the user saved. Content comes from /api/vocab/saved. */
export const MY_WORDS_DECK_ID = "mine";

/** Sentinel deck id for the cross-deck "Due today" review queue (not a real deck). */
export const DUE_REVIEW_ID = "due";

export const DECKS: Deck[] = [
  {
    id: MY_WORDS_DECK_ID,
    title: "My words",
    blurb: "Words you save from any deck — your personal review list.",
    icon: Bookmark,
    tint: TINTS.green,
    total: 0,
    pinned: true,
  },
  {
    id: "saved",
    title: "Essential IELTS Words",
    blurb: "A hand-picked starter set of high-frequency band 7+ vocabulary.",
    icon: BookText,
    tint: TINTS.green,
    total: 38,
  },
  {
    id: "awl-1",
    title: "Academic Word List · 1",
    blurb: "The 60 highest-frequency academic words. Band 7+ backbone.",
    icon: GraduationCap,
    tint: TINTS.blue,
    total: 60,
  },
  {
    id: "environment",
    title: "Environment & Nature",
    blurb: "Sustainability, climate, conservation — a top exam topic.",
    icon: Leaf,
    tint: TINTS.emerald,
    total: 70,
  },
  {
    id: "technology",
    title: "Technology & Innovation",
    blurb: "Automation, data, the digital world. High-yield for Task 2.",
    icon: Cpu,
    tint: TINTS.violet,
    total: 76,
  },
  {
    id: "education",
    title: "Education & Learning",
    blurb: "Schooling, pedagogy, skills — recurring Writing & Speaking theme.",
    icon: BookText,
    tint: TINTS.amber,
    total: 66,
  },
  {
    id: "health",
    title: "Health & Medicine",
    blurb: "Wellbeing, healthcare, lifestyle. Strong collocation practice.",
    icon: Heart,
    tint: TINTS.coral,
    total: 64,
  },
  {
    id: "work",
    title: "Work & Business",
    blurb: "Careers, economy, the workplace. Precise, formal lexis.",
    icon: Briefcase,
    tint: TINTS.blue,
    total: 60,
  },
  {
    id: "society",
    title: "Society & Culture",
    blurb: "Community, identity, tradition. Nuanced abstract vocabulary.",
    icon: Users,
    tint: TINTS.violet,
    total: 63,
  },
  {
    id: "crime",
    title: "Crime & Law",
    blurb: "Justice, regulation, ethics. Sharpens argument vocabulary.",
    icon: Scale,
    tint: TINTS.amber,
    total: 63,
  },
  {
    id: "media",
    title: "Media & Communication",
    blurb: "Press, journalism, advertising — high-yield for opinion essays.",
    icon: Newspaper,
    tint: TINTS.coral,
    total: 53,
  },
  {
    id: "travel",
    title: "Travel & Tourism",
    blurb: "Tourism, heritage, mobility. A common Speaking Part 1–2 theme.",
    icon: Plane,
    tint: TINTS.blue,
    total: 61,
  },
  {
    id: "government",
    title: "Government & Politics",
    blurb: "Policy, governance, public spending. Formal Task 2 lexis.",
    icon: Landmark,
    tint: TINTS.violet,
    total: 64,
  },
  {
    id: "science",
    title: "Science & Research",
    blurb: "Discovery, experiments, evidence. Precise academic vocabulary.",
    icon: FlaskConical,
    tint: TINTS.emerald,
    total: 68,
  },
  {
    id: "art",
    title: "Art & Culture",
    blurb: "Creativity, heritage, the arts. Adds colour to Speaking answers.",
    icon: Palette,
    tint: TINTS.amber,
    total: 62,
  },
  {
    id: "family",
    title: "Family & Relationships",
    blurb: "Upbringing, generations, social bonds. Everyday-to-formal range.",
    icon: HeartHandshake,
    tint: TINTS.coral,
    total: 48,
  },
  {
    id: "globalisation",
    title: "Globalisation & Trade",
    blurb: "World economy, trade, interdependence. Strong Task 2 backbone.",
    icon: Globe,
    tint: TINTS.blue,
    total: 48,
  },
  {
    id: "urban",
    title: "Urbanisation & Housing",
    blurb: "Cities, infrastructure, planning. A recurring development topic.",
    icon: Building2,
    tint: TINTS.violet,
    total: 47,
  },
  {
    id: "transport",
    title: "Transport & Infrastructure",
    blurb: "Roads, rail, aviation, logistics. Frequent Task 1 & Task 2 topic.",
    icon: Train,
    tint: TINTS.blue,
    total: 45,
  },
  {
    id: "food",
    title: "Food & Nutrition",
    blurb: "Diet, agriculture, food security. Versatile everyday-to-academic range.",
    icon: Utensils,
    tint: TINTS.amber,
    total: 42,
  },
  {
    id: "psychology",
    title: "Psychology & Wellbeing",
    blurb: "Mental health, behaviour, motivation. Growing IELTS essay topic.",
    icon: Brain,
    tint: TINTS.violet,
    total: 43,
  },
  {
    id: "wildlife",
    title: "Wildlife & Biodiversity",
    blurb: "Animals, ecosystems, conservation. Distinct from general environment vocab.",
    icon: Bird,
    tint: TINTS.emerald,
    total: 40,
  },
  {
    id: "language",
    title: "Language & Communication",
    blurb: "Linguistics, multilingualism, discourse. Precise academic register.",
    icon: Languages,
    tint: TINTS.coral,
    total: 44,
  },
];

export function getDeck(id: string): Deck | undefined {
  return DECKS.find((d) => d.id === id);
}
