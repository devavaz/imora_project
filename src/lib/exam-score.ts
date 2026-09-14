/**
 * Server-side Reading/Listening scoring against Cambridge answer keys.
 * Never trust client-reported correct_count for these modules.
 */
import type {
  AnswerKey,
  CambridgeTest,
  ListeningSection,
  ReadingPassage,
} from "@/data/cambridge/types";
import { collectEvidence } from "@/lib/drills-wire";
import { scoreGroup, type AnswerValue } from "@/lib/scoring";
import { listeningRawToBand, readingRawToBand } from "@/lib/ielts-bands";

export type ExamModule = "reading" | "listening";

export function normalizeAnswers(
  raw: unknown,
): Record<number, AnswerValue> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<number, AnswerValue> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < 1 || n > 40) continue;
    if (typeof v === "string") {
      out[n] = v.slice(0, 200);
    } else if (Array.isArray(v)) {
      out[n] = v
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.slice(0, 80))
        .slice(0, 12);
    }
  }
  return out;
}

function keyToMap(
  key: AnswerKey["reading"] | AnswerKey["listening"] | undefined,
): Record<number, AnswerValue> {
  const map: Record<number, AnswerValue> = {};
  if (!key) return map;
  for (const [k, v] of Object.entries(key)) {
    map[Number(k)] = v as AnswerValue;
  }
  return map;
}

export interface ScoreExamResult {
  correct: number;
  total: number;
  band: number | null;
  activityType: string;
  correctAnswers: Record<number, AnswerValue>;
  /** Flattened for client review (JSON-safe). */
  correctAnswersJson: Record<string, AnswerValue>;
  /**
   * Listening only: section number → full transcript.
   * Omitted from the exam page payload; returned after submit for review.
   */
  transcripts?: Record<string, string>;
  /**
   * Per-question authored evidence, keyed by question number as a string.
   * Stripped from the page payload by `forClientExam` for the same reason the
   * key is — an excerpt that proves an answer settles it — so the listening
   * review reads it from here.
   */
  evidence?: Record<string, string | string[]>;
}

export function scoreReadingExam(
  test: CambridgeTest,
  answers: Record<number, AnswerValue>,
  restrictToPart?: 1 | 2 | 3,
): ScoreExamResult {
  const correctAnswers = keyToMap(test.answerKey?.reading);
  const passages: ReadingPassage[] = restrictToPart
    ? test.reading.filter((p) => p.number === restrictToPart)
    : test.reading;

  let correct = 0;
  let total = 0;
  for (const passage of passages) {
    const [start, end] = passage.questionRange;
    total += end - start + 1;
    for (const group of passage.groups) {
      correct += scoreGroup(group, answers, correctAnswers);
    }
  }

  const activityType = restrictToPart ? `passage-${restrictToPart}` : "full";
  const band = restrictToPart ? null : readingRawToBand(correct);

  return {
    correct,
    total,
    band,
    activityType,
    correctAnswers,
    correctAnswersJson: Object.fromEntries(
      Object.entries(correctAnswers).map(([k, v]) => [String(k), v]),
    ),
    evidence: collectEvidence(passages.flatMap((p) => p.groups ?? [])),
  };
}

export function scoreListeningExam(
  test: CambridgeTest,
  answers: Record<number, AnswerValue>,
  restrictToSection?: 1 | 2 | 3 | 4,
): ScoreExamResult {
  const correctAnswers = keyToMap(test.answerKey?.listening);
  const sections: ListeningSection[] = restrictToSection
    ? test.listening.filter((s) => s.number === restrictToSection)
    : test.listening;

  let correct = 0;
  let total = 0;
  for (const section of sections) {
    const [start, end] = section.questionRange;
    total += end - start + 1;
    for (const group of section.groups) {
      correct += scoreGroup(group, answers, correctAnswers);
    }
  }

  const activityType = restrictToSection
    ? `section-${restrictToSection}`
    : "full";
  const band = restrictToSection ? null : listeningRawToBand(correct);

  const transcripts: Record<string, string> = {};
  for (const section of sections) {
    if (typeof section.transcript === "string" && section.transcript) {
      transcripts[String(section.number)] = section.transcript;
    }
  }

  return {
    correct,
    total,
    band,
    activityType,
    correctAnswers,
    correctAnswersJson: Object.fromEntries(
      Object.entries(correctAnswers).map(([k, v]) => [String(k), v]),
    ),
    transcripts,
    evidence: collectEvidence(sections.flatMap((s) => s.groups ?? [])),
  };
}
