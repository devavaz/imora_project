/**
 * Daily Challenge — a small, date-seeded set of concrete practice actions.
 *
 * Each day the learner gets three suggested activities — one Daily reading
 * drill, one listening drill, and one Writing-or-Speaking test — chosen from
 * content that actually exists (so new uploads show up automatically).
 *
 * When the learner has score history, one slot is biased toward their weakest
 * skill / question type so challenges stay connected to real performance.
 *
 * Finished items are not deleted from the set — callers keep them in a
 * progress strip with the session score, and only surface remaining tiles.
 *
 * XP on tiles is informational; real XP is granted by practice_sessions.
 */
import type { QuestionType } from "@/data/cambridge/types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import type { SkillKey } from "@/lib/skill-stats";
import { formatSessionScore } from "@/lib/skill-stats";
import type { SessionFingerprint } from "@/lib/aggregates";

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
   * daily reading sources start with "ai-gen" / "daily:"; listening with
   * "listening/" (new) or legacy "tts/".
   */
  sourcePrefix?: string;
  /** Alternate accepted prefixes (any match wins). */
  sourcePrefixes?: string[];
  /**
   * The skill a drill session must belong to. `module: "drill"` covers both
   * reading and listening, and 11 of the 15 question types are shared between
   * them, so `activity_type` cannot tell them apart — the source prefix used
   * to carry that alone, and it is a hand-kept list of strings written by the
   * content generators. This is the authoritative field: `skill` is set by the
   * drill runner, persisted by `/api/sessions`, and carried in the session
   * fingerprint. It is checked only when the session *has* it, so rows written
   * before the field existed still match on their prefix.
   */
  skill?: "reading" | "listening";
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
  /** True when this slot was swapped in for the learner's weak skill/type. */
  personalized?: boolean;
}

/** Content available to draw challenges from (computed from the drill library). */
export interface ChallengePools {
  /** Daily (reading) question types that have at least one drill, in display order. */
  readingTypes: QuestionType[];
  /** Listening question types that have at least one drill, in display order. */
  listeningTypes: QuestionType[];
}

export interface ChallengePersonalization {
  /** Lowest assessed IELTS skill — biases Writing/Speaking or skill-family drills. */
  weakestSkill?: SkillKey | null;
  /** Weakest drill question type (activity_type slug) with enough attempts. */
  weakestType?: string | null;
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

function readingItem(type: QuestionType, personalized = false): DailyChallengeItem {
  const def = READING_DEF.get(type);
  return {
    id: `dc_reading_${type}`,
    category: "reading",
    questionType: type,
    title: `Reading: ${def?.label ?? type}`,
    desc: personalized ? "Your weak type — drill it today" : "A fresh Daily reading drill",
    href: `/drills/${def?.slug ?? type}?source=daily&level=all`,
    icon: "BookOpen",
    color: "text-blue-500",
    bg: "bg-blue-500/10",
    xp: 30,
    match: {
      module: "drill",
      activityType: type,
      skill: "reading",
      // Daily / AI-gen reading drills — both prefixes appear as content grows.
      // `daily:` is also the fallback source for *any* stored drill with no
      // source of its own (data/drills/list.ts), listening ones included —
      // `skill` is what keeps those off this tile.
      sourcePrefixes: ["ai-gen", "daily:"],
    },
    personalized,
  };
}

function listeningItem(type: QuestionType, personalized = false): DailyChallengeItem {
  const def = LISTENING_DEF.get(type);
  return {
    id: `dc_listening_${type}`,
    category: "listening",
    questionType: type,
    title: `Listening: ${def?.label ?? type}`,
    desc: personalized ? "Your weak type — drill it today" : "An exam-style listening drill",
    href: `/drills/${def?.slug ?? type}?skill=listening`,
    icon: "Headphones",
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    xp: 30,
    // New drills: source "listening/<id>". Legacy gen-drill rows: "tts/…-kokoro".
    // VOA episodes (scripts/voa/gen-drill.mjs) write "voa/<show>/<id>" — they
    // are listening drills served through the same shell, and were invisible
    // to this matcher until the prefix was added.
    match: {
      module: "drill",
      activityType: type,
      skill: "listening",
      sourcePrefixes: ["listening/", "tts/", "voa/"],
    },
    personalized,
  };
}

function writingItem(personalized = false): DailyChallengeItem {
  return {
    id: "dc_writing",
    category: "writing",
    questionType: null,
    title: "Writing: a full task",
    desc: personalized ? "Your weakest skill — practise a task" : "Plan and write one essay",
    href: "/tests?skill=Writing",
    icon: "PencilLine",
    color: "text-coral",
    bg: "bg-coral/10",
    xp: 50,
    match: { module: "writing" },
    personalized,
  };
}

function speakingItem(personalized = false): DailyChallengeItem {
  return {
    id: "dc_speaking",
    category: "speaking",
    questionType: null,
    title: "Speaking: a cue card",
    desc: personalized ? "Your weakest skill — record a long turn" : "Record a Part 2 long turn",
    // Direct Part 2 gym (not the tests hub filter) so the tile opens the cue card.
    href: "/tests/speaking",
    icon: "Microphone",
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
    xp: 50,
    // Any speaking practice session counts (Part 2 gym records module: "speaking").
    match: { module: "speaking" },
    personalized,
  };
}

/**
 * Build today's challenge set. Content pools come from live drill counts so
 * newly seeded Cambridge/AI drills appear without redeploying this file.
 */
export function buildDailyChallenges(
  dateStr: string,
  pools: ChallengePools,
  personalization?: ChallengePersonalization,
): DailyChallengeItem[] {
  const h = hashDate(dateStr);
  const items: DailyChallengeItem[] = [];

  const weakType = personalization?.weakestType ?? null;
  const weakSkill = personalization?.weakestSkill ?? null;

  // Reading drill — prefer weakest type when it exists in today's pool.
  if (pools.readingTypes.length > 0) {
    const preferReading =
      weakType && pools.readingTypes.includes(weakType as QuestionType)
        ? (weakType as QuestionType)
        : null;
    const type =
      preferReading ??
      pools.readingTypes[h % pools.readingTypes.length];
    items.push(readingItem(type, Boolean(preferReading)));
  }

  // Listening drill
  if (pools.listeningTypes.length > 0) {
    const preferListening =
      weakType && pools.listeningTypes.includes(weakType as QuestionType)
        ? (weakType as QuestionType)
        : null;
    const type =
      preferListening ??
      pools.listeningTypes[(h >> 4) % pools.listeningTypes.length];
    items.push(listeningItem(type, Boolean(preferListening)));
  }

  // Writing / Speaking — bias to weakest productive skill when relevant.
  if (weakSkill === "writing") {
    items.push(writingItem(true));
  } else if (weakSkill === "speaking") {
    items.push(speakingItem(true));
  } else {
    items.push((h & 1) === 0 ? speakingItem() : writingItem());
  }

  return items;
}

/** A practice_sessions doc, as far as challenge matching cares. */
export interface SessionLike {
  module?: unknown;
  mode?: unknown;
  /** "reading" | "listening" for drills — set since drills started recording it. */
  skill?: unknown;
  activity_type?: unknown;
  source?: unknown;
  correct_count?: unknown;
  total_questions?: unknown;
  band_estimate?: unknown;
  xp_earned?: unknown;
  completed_at?: unknown;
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
  // A guard, not a substitute: `skill` can only ever *reject* here. It rules
  // out the cross-skill false positive the prefixes cannot see (a listening
  // drill with no source of its own falls back to `daily:<id>`, which is on
  // the reading tile's prefix list), while the prefixes below keep deciding
  // provenance — a Cambridge-sliced reading drill is still not a Daily one.
  // Skipped when the session predates the field.
  if (
    item.match.skill &&
    typeof session.skill === "string" &&
    session.skill &&
    session.skill !== item.match.skill
  ) {
    return false;
  }
  const prefixes = [
    ...(item.match.sourcePrefixes ?? []),
    ...(item.match.sourcePrefix ? [item.match.sourcePrefix] : []),
  ];
  if (prefixes.length > 0) {
    const src = typeof session.source === "string" ? session.source : "";
    if (!prefixes.some((p) => src.startsWith(p))) return false;
  }
  return true;
}

export type ChallengeCompleted = {
  id: string;
  title: string;
  category: ChallengeCategory;
  scoreLabel: string;
  xpEarned: number;
};

export type ChallengeProgress = {
  done: number;
  total: number;
  completed: ChallengeCompleted[];
};

/**
 * Split today's set into remaining tiles + completed-with-score progress.
 * First matching session (newest-first list) wins per challenge item.
 */
export function resolveChallengeProgress(
  items: DailyChallengeItem[],
  todaysSessions: SessionLike[],
): { remaining: DailyChallengeItem[]; progress: ChallengeProgress } {
  const completed: ChallengeCompleted[] = [];
  const remaining: DailyChallengeItem[] = [];

  for (const item of items) {
    const match = todaysSessions.find((s) => sessionFulfils(item, s));
    if (match) {
      const fp = match as SessionFingerprint;
      completed.push({
        id: item.id,
        title: item.title,
        category: item.category,
        scoreLabel: formatSessionScore(fp),
        xpEarned:
          typeof match.xp_earned === "number"
            ? match.xp_earned
            : item.xp,
      });
    } else {
      remaining.push(item);
    }
  }

  return {
    remaining,
    progress: {
      done: completed.length,
      total: items.length,
      completed,
    },
  };
}
