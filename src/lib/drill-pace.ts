/**
 * Pacing feedback for reading drills.
 *
 * The paper is 60 minutes for 40 questions and most candidates lose the band
 * to the clock, not to comprehension — yet the drills had no clock at all, so
 * a student could practise a question type for months without ever finding out
 * they answer it at half exam speed. Accuracy alone cannot tell them.
 *
 * Listening is deliberately absent: the recording sets the pace there, and the
 * drill already runs on its own ten-minute clock. Timing a student against a
 * tape they cannot speed up would be feedback on nothing they control.
 */

/** 60 minutes for 40 questions, the published Academic Reading allowance. */
export const READING_SECONDS_PER_QUESTION = 90;

/**
 * A drill left open in a background tab is not practice. Anything past this is
 * counted as this much, so one abandoned tab cannot report a two-hour set.
 */
export const MAX_COUNTED_SECONDS_PER_DRILL = 20 * 60;

export type PaceLevel = "fast" | "on-pace" | "slow";

export interface PaceVerdict {
  level: PaceLevel;
  /** What the exam allows for this many questions. */
  targetSec: number;
  elapsedSec: number;
  /** Positive when over the allowance. */
  deltaSec: number;
  headline: string;
  detail: string;
}

/** "6:04", "58s" */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

/**
 * Within a fifth of the allowance reads as on pace. A tighter band would call
 * a normal run "slow" on the strength of one long question, which is the
 * opposite of useful.
 */
const TOLERANCE = 0.2;

export function pacePerQuestion(elapsedSec: number, questions: number): number {
  return questions > 0 ? elapsedSec / questions : 0;
}

/**
 * `wholePaper` drops the extrapolation.
 *
 * The slow verdict's job is to state the cost on the real paper, which for a
 * six-question drill means scaling up — "the full paper would run about 9
 * minutes long for every 6 questions". On an actual 40-question paper there
 * is nothing to scale: the reader already took the time they took, so the
 * sentence reads as arithmetic about the thing they just did. Same numbers,
 * one clause less.
 */
export function paceVerdict(
  elapsedSec: number,
  questions: number,
  accuracy: number,
  { wholePaper = false }: { wholePaper?: boolean } = {},
): PaceVerdict | null {
  if (!questions || elapsedSec <= 0) return null;
  const targetSec = questions * READING_SECONDS_PER_QUESTION;
  const deltaSec = elapsedSec - targetSec;
  const ratio = elapsedSec / targetSec;
  const per = pacePerQuestion(elapsedSec, questions);
  const perLine = `${formatDuration(per)} a question · exam pace is ${formatDuration(
    READING_SECONDS_PER_QUESTION,
  )}`;

  if (ratio > 1 + TOLERANCE) {
    // Stated as the cost on the real paper, because "you were slow" is not a
    // number anyone can act on and "you would run out before Passage 3" is.
    const over = Math.round(deltaSec / 60);
    return {
      level: "slow",
      targetSec,
      elapsedSec,
      deltaSec,
      headline: `${formatDuration(elapsedSec)} — over exam pace`,
      detail: wholePaper
        ? `${perLine}. That is about ${over} minute${over === 1 ? "" : "s"} past the ` +
          `allowance — on test day the paper is collected and the overrun comes out of Passage 3.`
        : `${perLine}. At this speed the full paper would run about ` +
          `${over} minute${over === 1 ? "" : "s"} long for every ${questions} questions, ` +
          `and the time comes out of Passage 3.`,
    };
  }

  if (ratio < 1 - TOLERANCE) {
    // Fast and wrong is the one case where speed is the problem, not the win.
    if (accuracy < 0.6) {
      return {
        level: "fast",
        targetSec,
        elapsedSec,
        deltaSec,
        headline: `${formatDuration(elapsedSec)} — faster than exam pace`,
        detail:
          `${perLine}. You have ${formatDuration(-deltaSec)} of unused time and ` +
          `under two-thirds correct — spend some of it checking the text before you answer.`,
      };
    }
    return {
      level: "fast",
      targetSec,
      elapsedSec,
      deltaSec,
      headline: `${formatDuration(elapsedSec)} — inside exam pace`,
      detail: `${perLine}. That leaves ${formatDuration(-deltaSec)} spare on a set this size.`,
    };
  }

  return {
    level: "on-pace",
    targetSec,
    elapsedSec,
    deltaSec,
    headline: `${formatDuration(elapsedSec)} — on exam pace`,
    detail: `${perLine}. Keep this rhythm and the full paper finishes on time.`,
  };
}
