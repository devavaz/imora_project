import "server-only";

import plan from "@content/roadmap/daily-reading.json";
import { arr, bool, nonEmpty, num, obj, opt, str } from "@/lib/content/validate";
import { DRILL_TYPES, type AnswerValue } from "@/lib/drills-wire";
import { getDrillById } from "@/data/drills/queries";
import { formatDrillSource } from "@/lib/drills/source-label";
import {
  buildReadingReview,
  shortQuestions,
  shortRead,
  trimToShortRead,
  type ReadingReview,
  type ShortQuestion,
} from "./reading-review";

/**
 * The Reading step of the daily Challenge: a short text and three questions.
 *
 * The plan holds drill ids only — `npm run roadmap:daily-reading` picks them.
 * Each request reads the drill live and cuts it to its short read
 * (`shortRead`), so an admin edit reaches the Challenge like every other page.
 * The answers never leave the server until `checkDailyReading`.
 */

export interface DailyReading {
  day: number;
  /** The question type as the drill pages name it — "Note Completion". */
  typeLabel: string;
  title: string;
  /** An illustration of the text, when the day has one. Absent: none is drawn. */
  image?: string;
  /** "Adapted from Wikipedia: Lyrebird" — the licence asks for it — and where. */
  source?: { label: string; url?: string };
  paragraphs: { text: string }[];
  questions: ShortQuestion[];
}

export interface DailyReadingCheck extends ReadingReview {
  key: Record<number, AnswerValue>;
}

const validatePlan = obj({
  days: arr(
    obj({
      day: num,
      drillId: nonEmpty,
      questionType: nonEmpty,
      difficulty: str,
      image: opt(nonEmpty),
      /** Chosen by hand: `roadmap:daily-reading` keeps the day as it is. */
      pinned: opt(bool),
    }),
  ),
});

let parsed: ReturnType<typeof validatePlan> | null = null;

/** Exported for the test, which runs the shipped file through it. */
export function parsePlan(raw: unknown = plan) {
  return validatePlan(raw, "content/roadmap/daily-reading.json");
}

export function dailyReadingDays(): number {
  parsed ??= parsePlan();
  return parsed.days.length;
}

export function dailyReadingEntry(dayNumber: number) {
  parsed ??= parsePlan();
  const { days } = parsed;
  return days.length ? days[(Math.max(1, Math.floor(dayNumber)) - 1) % days.length] : null;
}

async function trimmedDrill(dayNumber: number) {
  const entry = dailyReadingEntry(dayNumber);
  if (!entry) return null;
  const drill = await getDrillById(entry.drillId);
  if (!drill?.passage) return null;
  const input = { id: drill.id, group: drill.group, answers: drill.answers, passage: drill.passage };
  const pick = shortRead(input);
  if (!pick) return null;
  return { entry, drill, trimmed: trimToShortRead(input, pick) };
}

export async function getDailyReading(dayNumber: number): Promise<DailyReading | null> {
  const found = await trimmedDrill(dayNumber);
  if (!found) return null;
  const { entry, drill, trimmed } = found;
  return {
    day: dayNumber,
    typeLabel: DRILL_TYPES.find((t) => t.type === entry.questionType)?.label ?? entry.questionType,
    title: drill.passage!.title,
    ...(entry.image ? { image: entry.image } : {}),
    ...sourceOf(drill.source),
    paragraphs: trimmed.passage.paragraphs.map((p) => ({ text: p.text })),
    questions: shortQuestions(trimmed.group),
  };
}

/** Only a real attribution — never a corpus coordinate like "cambridge-18/test-1/…". */
function sourceOf(raw: string | undefined): { source?: DailyReading["source"] } {
  const label = formatDrillSource(raw);
  if (!label.startsWith("Adapted from")) return {};
  const wiki = /^(wikipedia|wikivoyage)\/(.+)$/i.exec(raw ?? "");
  const url = wiki ? `https://en.${wiki[1].toLowerCase()}.org/wiki/${encodeURIComponent(wiki[2]).replace(/%2F/g, "/")}` : undefined;
  return { source: { label, ...(url ? { url } : {}) } };
}

/** The key for the three questions, where each answer sits, and the pairs. */
export async function checkDailyReading(dayNumber: number): Promise<DailyReadingCheck | null> {
  const found = await trimmedDrill(dayNumber);
  if (!found) return null;
  return { key: found.trimmed.answers, ...buildReadingReview(found.trimmed) };
}
