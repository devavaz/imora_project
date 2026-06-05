/* Shared question bank data */

export type Topic = "English Reading" | "Writing" | "Math";

/**
 * Question format. Defaults to "mcq" when omitted (back-compat with the
 * existing bank). "grid-in" is used by Math student-produced response
 * questions where the user types a numeric answer instead of picking A–D.
 */
export type QuestionType = "mcq" | "grid-in";

export interface Choice {
  label: string;
  text: string;
}

export interface Question {
  id: number;
  passageId: number;
  topic: Topic;
  /** Defaults to "mcq" when missing. */
  type?: QuestionType;
  question: string;
  /** Empty array for grid-in questions. */
  choices: Choice[];
  /**
   * For mcq: one of "A" | "B" | "C" | "D".
   * For grid-in: the canonical answer string (e.g. "5", "0.5", "1/2").
   */
  correct: string;
  /**
   * Optional grid-in only — equivalent forms accepted as correct.
   * The College Board accepts e.g. "0.5" / ".5" / "1/2" interchangeably.
   * The matcher normalises numerically, so usually only edge cases need
   * to be listed here (mixed numbers, repeating decimals, etc).
   */
  acceptedAnswers?: string[];
  explanation: string;
  skill: string;
  subTopic: string;
  difficulty: "Easy" | "Medium" | "Hard";
}

/* ─── Numeric matcher for grid-in answers ─────────────────────────────── */

/**
 * Normalise a grid-in input string to a number. Supports:
 *   "5", "5.0", "-3", ".5", "0.5", "1/2", "-1/4", "  3 / 8 "
 * Returns null when the input doesn't parse cleanly.
 */
export function normalizeNumeric(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Fraction "a/b"
  const frac = /^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/.exec(trimmed);
  if (frac) {
    const num = parseFloat(frac[1]);
    const den = parseFloat(frac[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }
  // Plain number / decimal — reject anything else (e.g. trailing letters).
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const n = parseFloat(trimmed);
  return Number.isFinite(n) ? n : null;
}

/**
 * Compare a user's grid-in answer against the canonical correct value
 * and any explicitly listed accepted forms. Uses a small epsilon to
 * forgive floating-point representation noise.
 */
export function gridInMatches(
  userInput: string,
  correct: string,
  accepted?: string[],
): boolean {
  const userNum = normalizeNumeric(userInput);
  if (userNum === null) return false;
  const candidates = [correct, ...(accepted ?? [])];
  for (const c of candidates) {
    const cn = normalizeNumeric(c);
    if (cn === null) continue;
    if (Math.abs(userNum - cn) < 1e-6) return true;
  }
  return false;
}

export interface Passage {
  id: number;
  title: string;
  type: string;
  content: string;
}

export const passages: Passage[] = [];

export const questions: Question[] = [];

/* Topic structure for landing page */
export const topicSections = [
  {
    id: "English Reading" as const,
    title: "English Reading & Writing",
    color: "from-violet-500 to-purple-600",
    bg: "bg-violet-500",
    border: "border-violet-500/20",
    subTopics: [
      { id: "craft", label: "Craft and Structure", count: 0 },
      { id: "cross", label: "Cross-Text Connections", count: 0 },
      { id: "structure", label: "Text Structure and Purpose", count: 0 },
      { id: "words", label: "Words in Context", count: 0 },
      { id: "expression", label: "Expression of Ideas", count: 0 },
    ],
    totalQuestions: 0,
  },
  {
    id: "Writing" as const,
    title: "Writing",
    color: "from-amber-500 to-orange-500",
    bg: "bg-amber-500",
    border: "border-amber-500/20",
    subTopics: [
      { id: "expression", label: "Expression of Ideas", count: 0 },
      { id: "grammar", label: "Standard English Conventions", count: 0 },
    ],
    totalQuestions: 0,
  },
  {
    id: "Math" as const,
    title: "Math",
    color: "from-blue-500 to-indigo-600",
    bg: "bg-blue-500",
    border: "border-blue-500/20",
    subTopics: [
      { id: "algebra", label: "Algebra", count: 0 },
      { id: "linear1", label: "Linear equations in one variable", count: 0 },
      { id: "linear2", label: "Linear functions", count: 0 },
      { id: "linear3", label: "Linear equations in two variables", count: 0 },
      { id: "systems", label: "Systems of two linear equations in two variables", count: 0 },
    ],
    totalQuestions: 0,
  },
];
