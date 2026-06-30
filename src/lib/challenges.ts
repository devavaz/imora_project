/**
 * Daily Challenge — a small, date-seeded set of concrete practice actions.
 *
 * Replaces the old abstract "solve N problems / complete N lessons" goals. Each
 * day the learner gets three suggested activities — one Daily reading drill, one
 * listening drill, and one Writing-or-Speaking test (alternating day to day) —
 * chosen deterministically from whatever content is actually available. Items
 * the learner has already finished today are filtered out by the caller
 * (see `sessionFulfils`), so the card only ever shows what's left to do.
 *
 * No XP is granted here: completing the underlying drill/test records a
 * practice_session, which is what awards XP. The challenge card is purely a
 * curated, self-clearing to-do list.
 */
import type { QuestionType } from "@/data/cambridge/types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";

export type ChallengeCategory = "reading" | "listening" | "writing" | "speaking";

/** Icon name resolved to a phosphor component on the client. */
export type ChallengeIcon = "BookOpen" | "Headphones" | "PencilLine" | "Microphone";

/** How to recognise a practice_sessions doc that fulfils a challenge item. */
export interface ChallengeMatch {
  /** practice_sessions `module` (or the legacy `mode` field). */
  module: string;
  /** When set, the session's `activity_type` must equal this. */
  activityType?: string;
  /**
   * When set, the session's `source` must start with this. Disambiguates
   * Daily-reading vs listening drills, which both record `module: "drill"` —
   * daily reading sources start with "ai-gen", listening sources with "tts/".
   */
  sourcePrefix?: string;
}

export interface DailyChallengeItem {
  id: string;
  category: ChallengeCategory;
  questionType: QuestionType | null;
  title: string;
  desc: string;
  href: string;
  icon: ChallengeIcon;
  color: string;
  bg: string;
  /** Suggested reward shown on the tile (informational — sessions grant real XP). */
  xp: number;
  match: ChallengeMatch;
}

/** Content available to draw challenges from (computed from the drill library). */
export interface ChallengePools {
  /** Daily (reading) question types that have at least one drill, in display order. */
  readingTypes: QuestionType[];
  /** Listening question types that have at least one drill, in display order. */
  listeningTypes: QuestionType[];
}

const READING_DEF = new Map(DRILL_TYPES.map((t) => [t.type, t] as const));
const LISTENING_DEF = new Map(LISTENING_DRILL_TYPES.map((t) => [t.type, t] as const));

// Deterministic per-day hash. Independent picks come from bit-shifts of it.
function hashDate(dateStr: string): number {
  let h = 0;
  for (let i = 0; i < dateStr.length; i++) {
    h = (Math.imul(31, h) + dateStr.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function readingItem(type: QuestionType): DailyChallengeItem {
  const def = READING_DEF.get(type);
  return {
    id: `dc_reading_${type}`,
    category: "reading",
    questionType: type,
    title: `Reading: ${def?.label ?? type}`,
    desc: "A fresh Daily reading drill",
    href: `/drills/${def?.slug ?? type}?source=daily&level=all`,
    icon: "BookOpen",
    color: "text-blue-500",
    bg: "bg-blue-500/10",
    xp: 30,
    match: { module: "drill", activityType: type, sourcePrefix: "ai-gen" },
  };
}

function listeningItem(type: QuestionType): DailyChallengeItem {
  const def = LISTENING_DEF.get(type);
  return {
    id: `dc_listening_${type}`,
    category: "listening",
    questionType: type,
    title: `Listening: ${def?.label ?? type}`,
    desc: "An exam-style listening drill",
    href: `/drills/${def?.slug ?? type}?skill=listening`,
    icon: "Headphones",
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    xp: 30,
    match: { module: "drill", activityType: type, sourcePrefix: "tts/" },
  };
}

function writingItem(): DailyChallengeItem {
  return {
    id: "dc_writing",
    category: "writing",
    questionType: null,
    title: "Writing: a full task",
    desc: "Plan and write one essay",
    href: "/tests?skill=Writing",
    icon: "PencilLine",
    color: "text-coral",
    bg: "bg-coral/10",
    xp: 50,
    match: { module: "writing" },
  };
}

function speakingItem(): DailyChallengeItem {
  return {
    id: "dc_speaking",
    category: "speaking",
    questionType: null,
    title: "Speaking: a cue card",
    desc: "Record a Part 2 long turn",
    href: "/tests?skill=Speaking",
    icon: "Microphone",
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
    xp: 50,
    match: { module: "speaking" },
  };
}

/**
 * Build today's challenge set — one Daily reading drill, one listening drill,
 * and one Writing/Speaking test (alternating by day). A category with no
 * available content is skipped rather than shown as a dead link.
 */
export function buildDailyChallenges(
  dateStr: string,
  pools: ChallengePools,
): DailyChallengeItem[] {
  const h = hashDate(dateStr);
  const items: DailyChallengeItem[] = [];

  if (pools.readingTypes.length > 0) {
    items.push(readingItem(pools.readingTypes[h % pools.readingTypes.length]));
  }
  if (pools.listeningTypes.length > 0) {
    // Shift the hash so the listening pick isn't coupled to the reading pick.
    items.push(
      listeningItem(pools.listeningTypes[(h >> 4) % pools.listeningTypes.length]),
    );
  }
  // Alternate Writing and Speaking day to day.
  items.push((h & 1) === 0 ? speakingItem() : writingItem());

  return items;
}

/** A practice_sessions doc, as far as challenge matching cares. */
export interface SessionLike {
  module?: unknown;
  mode?: unknown;
  activity_type?: unknown;
  source?: unknown;
}

/**
 * True when `session` fulfils `item` — same module, matching activity_type, and
 * matching source provenance when the item specifies one. Date filtering
 * ("finished today") is the caller's responsibility.
 */
export function sessionFulfils(item: DailyChallengeItem, session: SessionLike): boolean {
  const mod =
    (typeof session.module === "string" ? session.module : null) ??
    (typeof session.mode === "string" ? session.mode : null);
  if (mod !== item.match.module) return false;
  if (item.match.activityType && session.activity_type !== item.match.activityType) {
    return false;
  }
  if (item.match.sourcePrefix) {
    const src = typeof session.source === "string" ? session.source : "";
    if (!src.startsWith(item.match.sourcePrefix)) return false;
  }
  return true;
}
