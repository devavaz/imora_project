import {
  BookOpenText,
  Bookmark,
  Briefcase,
  Buildings as Building2,
  Cpu,
  Flask,
  Globe,
  GraduationCap,
  Heart,
  Handshake,
  Bank,
  Leaf,
  Newspaper,
  Palette,
  Airplane,
  Scales,
  Train,
  ForkKnife,
  Brain,
  Bird,
  Translate,
  Users,
} from "@phosphor-icons/react/dist/ssr";

/* ─────────────────────────────────────────────────────────────────────────
 * The vocabulary deck catalogue — what a deck is called, how it is drawn.
 *
 * No word lives here. The bodies are content, in
 * `content/vocabulary/decks/<id>.json`, opened only by the server
 * (`src/lib/content/vocabulary.ts`) and handed to the browser by
 * `GET /api/vocab/corpus` — which is also where deck sizes come from, so
 * nothing in this file has to be kept in step with a count. This module is
 * safe to import from any client component: it is a list of titles, tints
 * and icons.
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
    pinned: true,
  },
  {
    id: "saved",
    title: "Essential IELTS Words",
    blurb: "A hand-picked starter set of high-frequency band 7+ vocabulary.",
    icon: BookOpenText,
    tint: TINTS.green,
  },
  {
    id: "awl-1",
    title: "Academic Word List · 1",
    blurb: "The 60 highest-frequency academic words. Band 7+ backbone.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-2",
    title: "Academic Word List · 2",
    blurb: "Sublist 2 of Coxhead's AWL — the next 60 by frequency.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-3",
    title: "Academic Word List · 3",
    blurb: "Sublist 3: reasoning, evidence and the shape of an argument.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-4",
    title: "Academic Word List · 4",
    blurb: "Sublist 4: process, evidence and the language of method.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-5",
    title: "Academic Word List · 5",
    blurb: "Sublist 5: change, capacity and the vocabulary of policy.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-6",
    title: "Academic Word List · 6",
    blurb: "Sublist 6: precision words that lift a Band 7 answer to 7.5.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-7",
    title: "Academic Word List · 7",
    blurb: "Sublist 7: comparison, category and abstract nouns.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-8",
    title: "Academic Word List · 8",
    blurb: "Sublist 8: nuance — bias, implicit, arbitrary, inevitable.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-9",
    title: "Academic Word List · 9",
    blurb: "Sublist 9: the formal register examiners reward in Task 2.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "awl-10",
    title: "Academic Word List · 10",
    blurb: "Sublist 10: the last 30, and the least common of the 570.",
    icon: GraduationCap,
    tint: TINTS.blue,
  },
  {
    id: "nawl-research",
    title: "Research & Evidence",
    blurb: "The language of method, data and proof — NAWL, for Reading and Task 1.",
    icon: Flask,
    tint: TINTS.violet,
  },
  {
    id: "nawl-science",
    title: "Science & the Natural World",
    blurb: "Academic science vocabulary — the register of the Reading passages.",
    icon: Leaf,
    tint: TINTS.violet,
  },
  {
    id: "nawl-society",
    title: "Society, Politics & Economy",
    blurb: "The abstract nouns Task 2 turns on — equality, autonomy, consensus.",
    icon: Bank,
    tint: TINTS.violet,
  },
  {
    id: "nawl-language-mind",
    title: "Language, Mind & Study",
    blurb: "How learning, thinking and language itself are talked about.",
    icon: Brain,
    tint: TINTS.violet,
  },
  {
    id: "nawl-health",
    title: "Health, Medicine & the Body",
    blurb: "Clinical and wellbeing vocabulary for a recurring Task 2 theme.",
    icon: Heart,
    tint: TINTS.violet,
  },
  {
    id: "nawl-measurement",
    title: "Numbers, Shapes & Measurement",
    blurb: "Axis, ratio, threshold — the words a Task 1 report is built from.",
    icon: BookOpenText,
    tint: TINTS.violet,
  },
  {
    id: "nawl-materials",
    title: "Objects, Materials & Making",
    blurb: "Concrete nouns and process verbs — the vocabulary of a diagram task.",
    icon: Cpu,
    tint: TINTS.violet,
  },
  {
    id: "sport",
    title: "Sport, Fitness & Leisure",
    blurb: "Health, habits and free time — a Speaking Part 1 staple.",
    icon: Handshake,
    tint: TINTS.amber,
  },
  {
    id: "money",
    title: "Money, Business & Finance",
    blurb: "Economy, work and personal finance — dense Task 2 territory.",
    icon: Briefcase,
    tint: TINTS.amber,
  },
  {
    id: "housing",
    title: "Housing, Architecture & Design",
    blurb: "Buildings, planning and the built environment — for map and plan tasks too.",
    icon: Building2,
    tint: TINTS.amber,
  },
  {
    id: "generations",
    title: "Generations & the Life Course",
    blurb: "Ageing, family and the stages of life — a Task 2 theme that keeps returning.",
    icon: Users,
    tint: TINTS.amber,
  },
  {
    id: "energy",
    title: "Energy, Climate & Sustainability",
    blurb: "The policy vocabulary behind the most common Task 2 topic of all.",
    icon: Globe,
    tint: TINTS.amber,
  },
  {
    id: "argument",
    title: "Ideas & Argument",
    blurb: "Concede, refute, qualify — how a Band 8 essay actually moves.",
    icon: Scales,
    tint: TINTS.amber,
  },
  {
    id: "precision",
    title: "Precision & Nuance",
    blurb: "Band 8 adjectives and verbs — the words that say one thing exactly.",
    icon: Palette,
    tint: TINTS.coral,
  },
  {
    id: "environment",
    title: "Environment & Nature",
    blurb: "Sustainability, climate, conservation — a top exam topic.",
    icon: Leaf,
    tint: TINTS.emerald,
  },
  {
    id: "technology",
    title: "Technology & Innovation",
    blurb: "Automation, data, the digital world. High-yield for Task 2.",
    icon: Cpu,
    tint: TINTS.violet,
  },
  {
    id: "education",
    title: "Education & Learning",
    blurb: "Schooling, pedagogy, skills — recurring Writing & Speaking theme.",
    icon: BookOpenText,
    tint: TINTS.amber,
  },
  {
    id: "health",
    title: "Health & Medicine",
    blurb: "Wellbeing, healthcare, lifestyle. Strong collocation practice.",
    icon: Heart,
    tint: TINTS.coral,
  },
  {
    id: "work",
    title: "Work & Business",
    blurb: "Careers, economy, the workplace. Precise, formal lexis.",
    icon: Briefcase,
    tint: TINTS.blue,
  },
  {
    id: "society",
    title: "Society & Culture",
    blurb: "Community, identity, tradition. Nuanced abstract vocabulary.",
    icon: Users,
    tint: TINTS.violet,
  },
  {
    id: "crime",
    title: "Crime & Law",
    blurb: "Justice, regulation, ethics. Sharpens argument vocabulary.",
    icon: Scales,
    tint: TINTS.amber,
  },
  {
    id: "media",
    title: "Media & Communication",
    blurb: "Press, journalism, advertising — high-yield for opinion essays.",
    icon: Newspaper,
    tint: TINTS.coral,
  },
  {
    id: "travel",
    title: "Travel & Tourism",
    blurb: "Tourism, heritage, mobility. A common Speaking Part 1–2 theme.",
    icon: Airplane,
    tint: TINTS.blue,
  },
  {
    id: "government",
    title: "Government & Politics",
    blurb: "Policy, governance, public spending. Formal Task 2 lexis.",
    icon: Bank,
    tint: TINTS.violet,
  },
  {
    id: "science",
    title: "Science & Research",
    blurb: "Discovery, experiments, evidence. Precise academic vocabulary.",
    icon: Flask,
    tint: TINTS.emerald,
  },
  {
    id: "art",
    title: "Art & Culture",
    blurb: "Creativity, heritage, the arts. Adds colour to Speaking answers.",
    icon: Palette,
    tint: TINTS.amber,
  },
  {
    id: "family",
    title: "Family & Relationships",
    blurb: "Upbringing, generations, social bonds. Everyday-to-formal range.",
    icon: Handshake,
    tint: TINTS.coral,
  },
  {
    id: "globalisation",
    title: "Globalisation & Trade",
    blurb: "World economy, trade, interdependence. Strong Task 2 backbone.",
    icon: Globe,
    tint: TINTS.blue,
  },
  {
    id: "urban",
    title: "Urbanisation & Housing",
    blurb: "Cities, infrastructure, planning. A recurring development topic.",
    icon: Building2,
    tint: TINTS.violet,
  },
  {
    id: "transport",
    title: "Transport & Infrastructure",
    blurb: "Roads, rail, aviation, logistics. Frequent Task 1 & Task 2 topic.",
    icon: Train,
    tint: TINTS.blue,
  },
  {
    id: "food",
    title: "Food & Nutrition",
    blurb: "Diet, agriculture, food security. Versatile everyday-to-academic range.",
    icon: ForkKnife,
    tint: TINTS.amber,
  },
  {
    id: "psychology",
    title: "Psychology & Wellbeing",
    blurb: "Mental health, behaviour, motivation. Growing IELTS essay topic.",
    icon: Brain,
    tint: TINTS.violet,
  },
  {
    id: "wildlife",
    title: "Wildlife & Biodiversity",
    blurb: "Animals, ecosystems, conservation. Distinct from general environment vocab.",
    icon: Bird,
    tint: TINTS.emerald,
  },
  {
    id: "language",
    title: "Language & Communication",
    blurb: "Linguistics, multilingualism, discourse. Precise academic register.",
    icon: Translate,
    tint: TINTS.coral,
  },
];

export function getDeck(id: string): Deck | undefined {
  return DECKS.find((d) => d.id === id);
}
