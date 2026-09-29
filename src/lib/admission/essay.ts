/**
 * The motivation letter a student writes for one application.
 *
 * Pure and dependency-free, like `applications.ts`: the editor, the API route
 * and the tests all import it. It holds the numbers and the words the screen
 * shows, so none of them is invented inside a component.
 */

/** Guards against a runaway paste — a letter is a page, not a book. */
export const MAX_ESSAY_LENGTH = 12_000;

/**
 * Where a motivation letter usually lands, in words. Universities publish
 * their own limits and they vary, so this is a range to aim for, not a rule the
 * editor enforces — it only says "short" or "long" and never blocks typing.
 */
export const ESSAY_WORDS = { min: 400, max: 700 } as const;

/** Document ids are `<university>-ba|ma`; `/` is the path separator and cannot appear. */
export const ESSAY_ID_RE = /^[a-z0-9][a-z0-9-]{0,95}$/;

export function wordCount(text: string): number {
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

export type LengthVerdict = "empty" | "short" | "good" | "long";

export function lengthVerdict(words: number): LengthVerdict {
  if (words === 0) return "empty";
  if (words < ESSAY_WORDS.min) return "short";
  if (words > ESSAY_WORDS.max) return "long";
  return "good";
}

/** What a student sees before they have written a word. */
export const ESSAY_PLACEHOLDER =
  "Start with the moment you chose this field. Rough is fine — a mentor reads it before you submit.";

/**
 * The Telegram opener that goes with a draft.
 *
 * The draft itself is not in the link: a deep link carries about two thousand
 * characters and a letter is four to five times that, so it would be cut
 * silently. The editor copies the text to the clipboard and this line tells the
 * mentor what is about to be pasted.
 */
export function essayReviewTelegramMessage(opts: {
  university: string;
  words: number;
  deadlineLabel?: string;
}): string {
  const lines = [
    `Assalomu alaykum! Motivation letter'imni ko'rib chiqishingizni so'ramoqchiman.`,
    ``,
    `Universitet: ${opts.university}`,
    `So'zlar soni: ${opts.words}`,
  ];
  if (opts.deadlineLabel?.trim()) lines.push(`Deadline: ${opts.deadlineLabel.trim()}`);
  lines.push(``, `Matnni hozir yuboraman.`);
  return lines.join("\n");
}
