import type { AnswerValue, QuestionType, ReadingPassage } from "@/lib/drills-wire";
import type { CambridgeTest } from "@/data/cambridge/types";

/**
 * A reading mini test: one passage and its question groups in the Cambridge
 * question model, imported from the stand-alone practice pages by
 * `scripts/mini-tests/import-reading.mjs`. Because it is the same model, it
 * renders in `ReadingExam` and is scored by `scoreReadingExam`.
 */
export type MiniReadingTest = {
  id: string;
  title: string;
  /** The practice page it came from — provenance only. */
  source: string;
  passage: ReadingPassage;
  /** Question number → key, in the books' notation (`//`, `(optional)`). */
  answers: Record<string, AnswerValue>;
};

/** One row of the list page: `src/data/mini-tests/reading-index.json`. */
export type MiniReadingSummary = {
  id: string;
  title: string;
  questionCount: number;
  types: QuestionType[];
};

/**
 * The book id a mini test travels under through the exam shell and
 * `/api/exams/submit`. One namespace, so a session source reads
 * `mini-reading:<id>/test-1` and can never collide with a Cambridge book.
 */
const BOOK_PREFIX = "mini-reading:";

export const miniBookId = (id: string) => `${BOOK_PREFIX}${id}`;

/** The mini test id inside a book id, or null for every other book. */
export function miniIdFromBookId(bookId: string): string | null {
  return bookId.startsWith(BOOK_PREFIX) ? bookId.slice(BOOK_PREFIX.length) || null : null;
}

/** The completion key `/api/exams/submit` mints for a finished mini test. */
export const miniSessionKey = (id: string) => `reading:${miniBookId(id)}/test-1:passage-1`;

/**
 * A mini test as a one-passage `CambridgeTest`, which is everything the
 * reading shell and scorer read: `reading[0]` and `answerKey.reading`. The
 * other modules are empty — nothing on the reading path touches them.
 */
export function miniAsCambridgeTest(t: MiniReadingTest): CambridgeTest {
  const reading: Record<number, AnswerValue> = {};
  for (const [n, v] of Object.entries(t.answers)) reading[Number(n)] = v;
  return {
    bookId: miniBookId(t.id),
    testNumber: 1,
    reading: [t.passage] as unknown as CambridgeTest["reading"],
    listening: [] as unknown as CambridgeTest["listening"],
    writing: [] as unknown as CambridgeTest["writing"],
    speaking: [] as unknown as CambridgeTest["speaking"],
    answerKey: { reading, listening: {} } as CambridgeTest["answerKey"],
  };
}
