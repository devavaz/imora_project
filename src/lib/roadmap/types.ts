/**
 * The Roadmap — one IELTS topic at a time, five steps per unit.
 *
 * The shape follows Engnovate's course lesson (flashcards → pronunciation →
 * dictation → think in English → shadowing), and every step is re-aimed at a
 * mark on the IELTS paper rather than at "English" in general: the words are
 * the ones a Band 5.5 answer is missing, dictation is Listening's spelling
 * penalty, Think in English is Reading's question types, shadowing is a
 * Speaking Part 3 answer. `why` is where each step says so.
 *
 * Pure — types and the pure key builder only — so the server loader, the
 * board and the lesson route all read one copy.
 */

import type { Exercise } from "@/lib/exercises/types";
import type { ShadowClip } from "@/data/drills/productive/shadowing-clips";
import type { TimedSegment } from "@/data/bbc/timings";
import { roadmapLessonKey } from "@/lib/lessons/keys";

export type RoadmapStepSlug = "flashcards" | "pronunciation" | "dictation" | "think" | "shadowing";

export interface RoadmapStep {
  slug: RoadmapStepSlug;
  title: string;
  /** The skill on the paper this step moves. */
  skill: string;
  /** "Why learn this?" — one sentence, tied to a mark the reader can lose. */
  why: string;
  minutes: number;
}

/** In order. A step opens once the one above it is done. */
export const ROADMAP_STEPS: readonly RoadmapStep[] = [
  {
    slug: "flashcards",
    title: "Word Bank",
    skill: "Lexical Resource",
    why: "A quarter of your Writing and Speaking band is vocabulary. These are words a Band 5.5 answer is usually missing.",
    minutes: 4,
  },
  {
    slug: "pronunciation",
    title: "Pronunciation",
    skill: "Pronunciation",
    why: "Stress on the wrong syllable makes a word the examiner cannot hear. Pronunciation is a quarter of your Speaking band.",
    minutes: 4,
  },
  {
    slug: "dictation",
    title: "Listen & Write",
    skill: "Listening",
    why: "A misspelled answer scores zero in IELTS Listening. Writing down what you hear is the fastest cure.",
    minutes: 6,
  },
  {
    slug: "think",
    title: "Think in English",
    skill: "Reading",
    why: "True, False or Not Given, with no translating in between. Reading's hardest question type, on a talk you already know.",
    minutes: 5,
  },
  {
    slug: "shadowing",
    title: "Shadowing",
    skill: "Fluency",
    why: "Speak over a model Part 3 answer until its rhythm is yours. Fluency is copied before it is created.",
    minutes: 4,
  },
] as const;

export function isRoadmapStep(value: unknown): value is RoadmapStepSlug {
  return typeof value === "string" && ROADMAP_STEPS.some((s) => s.slug === value);
}

/** "re·NEW·a·ble" → the syllables as written lower-case, and which one is loud. */
export function parseStress(pattern: string): { syllables: string[]; stressed: number } {
  const parts = pattern.split("·");
  const stressed = parts.findIndex((p) => p.length > 0 && p === p.toUpperCase() && /[A-Z]/.test(p));
  return { syllables: parts.map((p) => p.toLowerCase()), stressed: Math.max(0, stressed) };
}

/** One word card. Same fields a saved vocabulary word carries, plus the stress. */
export interface RoadmapWord {
  word: string;
  ipa: string;
  pos: string;
  /** Syllables with the stressed one in capitals: "re·NEW·a·ble". */
  stress: string;
  definition: string;
  example: string;
  collocations: string[];
  /** The plainer word this one replaces in an answer ("bad" → "harmful"). */
  upgrade?: string;
}

export interface RoadmapUnit {
  id: string;
  title: string;
  glyph: string;
  topic: string;
  goal: string;
  words: RoadmapWord[];
  dictation: { title: string; text: string };
  think: { exercises: Exercise[] };
  shadowing: { id: string; question: string; script: string };
}

/** Rendered audio for a unit — written by `scripts/roadmap/gen-audio.ts`. */
export interface RoadmapAudio {
  /** Per headword: the word alone, and its example sentence. */
  words: Record<string, { word: string; example: string }>;
  /** The dictation talk, timed word by word. */
  dictation: { url: string; seconds: number; segments: TimedSegment[] };
  /** The shadowing model answer — the same shape the Speaking drill plays. */
  shadowing: ShadowClip;
}

/** A tile on the road. `live` units have a file behind them; the rest are coming. */
export interface RoadmapNode {
  id: string;
  title: string;
  glyph: string;
  chapter: string;
  /** The rail calls it `rule`; here it is the unit's one-line goal. */
  rule: string;
  live: boolean;
}

export interface RoadmapRoad {
  band: string;
  target: string;
  title: string;
  chapters: Record<string, { label: string }>;
  nodes: RoadmapNode[];
}

/**
 * Completion key for one step — `roadmap/<unit>/<step>`, in the one completion
 * map every lesson surface shares (`lib/lessons/keys.ts`).
 */
export function roadmapStepKey(unitId: string, step: RoadmapStepSlug): string {
  return roadmapLessonKey(unitId, step);
}
