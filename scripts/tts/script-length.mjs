/**
 * Shared length math for listening scripts.
 *
 * These are DRILLS, not mock exam sections. A drill is one focused practice
 * unit a student finishes in a sitting — it must stay under six minutes.
 * The old medium band (700–1100 words) estimated out at 6:30–8:00, which is
 * full-section length; it has been pulled back under the ceiling.
 *
 * easy (IELTS beginner): ~2:30–3:30 ≈ 320–420 non-narrator words
 * medium/hard (exam practice): ~4:30–5:45 ≈ 560–740 non-narrator words
 */
export const EASY_MIN_WORDS = 280;
export const EASY_MAX_WORDS = 480;
export const EASY_TARGET_MIN = 320;
export const EASY_TARGET_MAX = 420;

/** Exam-length (medium) — kept as MIN_WORDS/MAX_WORDS for older callers. */
export const MIN_WORDS = 560;
export const MAX_WORDS = 740;
export const TARGET_MIN_SEC = 260;
export const TARGET_MAX_SEC = 345;

/** Hard ceiling for any drill, whatever the difficulty. Six minutes. */
export const DRILL_MAX_SEC = 360;
/** A beginner drill past this stopped being a beginner drill. */
export const EASY_MAX_SEC = 240;

export function scriptDifficulty(script) {
  const d = String(script?.difficulty || "easy").toLowerCase();
  return d === "medium" || d === "hard" ? d : "easy";
}

export function nonNarrTurns(script) {
  return (script?.turns || []).filter((t) => t && t.speaker !== "Narrator");
}

export function nonNarrWords(script) {
  return nonNarrTurns(script)
    .map((t) => String(t.text || "").trim())
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}

/** Rough spoken duration: ~2.2 words/sec IELTS pace + inter-turn gaps + intro. */
export function estimateDurationSec(script) {
  const turns = nonNarrTurns(script);
  const words = nonNarrWords(script);
  const gapSec = turns.reduce((n, t) => n + (Number(t.gapAfterMs) || 350) / 1000, 0);
  return Math.round(words / 2.2 + gapSec + 8);
}

export function lengthErrors(script) {
  const words = nonNarrWords(script);
  const difficulty = scriptDifficulty(script);
  const errs = [];
  if (difficulty === "easy") {
    if (words < EASY_MIN_WORDS) {
      errs.push(
        `- too short: ${words} non-narrator words (need ${EASY_TARGET_MIN}–${EASY_TARGET_MAX} for ~3 min beginner audio).`,
      );
    } else if (words > EASY_MAX_WORDS) {
      errs.push(
        `- too long for easy: ${words} non-narrator words (trim toward ${EASY_TARGET_MIN}–${EASY_TARGET_MAX}, or tag medium for 5–6 min exam practice).`,
      );
    }
    return errs;
  }
  if (words < MIN_WORDS) {
    errs.push(
      `- too short: ${words} non-narrator words (need ${MIN_WORDS}–${MAX_WORDS} for ~5 min audio). Add turns, read-backs, and scene — do not dump one long paragraph.`,
    );
  } else if (words > MAX_WORDS) {
    errs.push(
      `- too long: ${words} non-narrator words (trim toward ${MIN_WORDS}–${MAX_WORDS}). A drill stays under six minutes — this is mock-exam length.`,
    );
  }
  return errs;
}

/**
 * Length-rewrite queue is for exam-length (medium) shorts only.
 * Never pad a tagged-easy beginner drill up to 5–6 minutes.
 */
export function needsLengthRewrite(script, episode) {
  if (scriptDifficulty(script) === "easy") return false;
  const words = nonNarrWords(script);
  const dur = Number(episode?.durationSec) || 0;
  if (words < MIN_WORDS) return true;
  if (dur > 0 && dur < TARGET_MIN_SEC) return true;
  return false;
}
