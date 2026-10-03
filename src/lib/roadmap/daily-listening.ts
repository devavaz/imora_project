import "server-only";

import plan from "@content/roadmap/daily-listening.json";
import { arr, bool, nonEmpty, num, obj, str, ContentError, type Validator } from "@/lib/content/validate";
import type { TimedSegment, TimeRange } from "@/data/bbc/timings";

/**
 * The Listening step of the daily Challenge: which BBC podcast episode a day
 * plays — its table-completion task (`content/podcast/tables/<id>.json`) —
 * the lines that carried each answer, and the sentences its dictation replays.
 *
 * The plan is generated, not authored — `npm run roadmap:daily-listening`
 * picks the episodes and cuts the lines from their karaoke timings, and writes
 * `content/roadmap/daily-listening.json`. This module is the only thing that
 * opens it, and validates it on first read so a bad regeneration fails the
 * test rather than a reader's dictation.
 */

export interface DailyListening {
  day: number;
  episodeId: string;
  title: string;
  /** IELTS section the table imitates: 1 = beginner, 3 = discussion. */
  section: number;
  audioUrl: string;
  /** Seconds into the recording where the lesson starts, past the BBC's intro. */
  startAt: number;
  /** Plugs later in the recording, and their jingles: playback jumps over them. */
  skips: TimeRange[];
  /** True when every sentence carries one of the table's answers. */
  aimed: boolean;
  sentences: TimedSegment[];
  /** Question number → where its answer was said. */
  clips: Record<string, AnswerClip>;
}

/** The line that carried one answer, and the seconds to replay it. */
interface AnswerClip {
  from: number;
  to: number;
  text: string;
  /** The words in `text` that are the answer — what the card highlights. */
  term: string;
}

const speaker: Validator<string | null> = (v, p) => {
  if (v === null || typeof v === "string") return v || null;
  throw new ContentError(p, "expected a name or null");
};
const word = obj({ word: nonEmpty, start: num, end: num });
const segment: Validator<TimedSegment> = (v, p) => {
  const s = obj({ speaker, start: num, end: num, text: nonEmpty, words: arr(word) })(v, p);
  if (!(s.end > s.start)) throw new ContentError(`${p}.end`, "must be after start");
  if (!s.words.length) throw new ContentError(`${p}.words`, "is empty");
  return s;
};
const skip: Validator<TimeRange> = (v, p) => {
  const r = obj({ start: num, end: num })(v, p);
  if (!(r.end > r.start)) throw new ContentError(`${p}.end`, "must be after start");
  return r;
};
const clip = obj({ from: num, to: num, text: nonEmpty, term: nonEmpty });
const clips: Validator<Record<string, AnswerClip>> = (v, p) => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ContentError(p, "expected an object");
  const out: Record<string, AnswerClip> = {};
  for (const [k, c] of Object.entries(v)) {
    if (!/^\d+$/.test(k)) throw new ContentError(`${p}.${k}`, "expected a question number");
    out[k] = clip(c, `${p}.${k}`);
    if (!(out[k].to > out[k].from)) throw new ContentError(`${p}.${k}.to`, "must be after from");
  }
  return out;
};
const day = obj({
  day: num,
  episodeId: nonEmpty,
  title: nonEmpty,
  show: nonEmpty,
  section: num,
  audioUrl: nonEmpty,
  startAt: num,
  skips: arr(skip),
  aimed: bool,
  sentences: arr(segment),
  clips,
});
const validatePlan = obj({ source: str, days: arr(day) });

let parsed: ReturnType<typeof validatePlan> | null = null;

/** Exported for the test, which runs the shipped file through it. */
export function parsePlan(raw: unknown = plan) {
  return validatePlan(raw, "content/roadmap/daily-listening.json");
}

/** How many days the plan holds. A longer road starts it again from day 1. */
export function dailyListeningDays(): number {
  parsed ??= parsePlan();
  return parsed.days.length;
}

export function getDailyListening(dayNumber: number): DailyListening | null {
  parsed ??= parsePlan();
  const { days } = parsed;
  if (!days.length) return null;
  const entry = days[(Math.max(1, Math.floor(dayNumber)) - 1) % days.length];
  return {
    day: dayNumber,
    episodeId: entry.episodeId,
    title: entry.title,
    section: entry.section,
    audioUrl: entry.audioUrl,
    startAt: entry.startAt,
    skips: entry.skips,
    aimed: entry.aimed,
    sentences: entry.sentences,
    clips: entry.clips,
  };
}
