/**
 * The student snapshot: one compact record of where a learner stands, built
 * from data the app already stores. Every AI feature reads this instead of
 * assembling its own view — the daily coach note is the first.
 *
 * What goes in, and where it comes from:
 *
 *   bands        per-skill + overall, from the recent-sessions aggregate
 *                (`computeSkillStats`, the same numbers /home draws)
 *   types        accuracy per IELTS question type (the 17 in `QuestionType`),
 *                reading and listening kept apart
 *   writing /
 *   speaking     average band per criterion over recent graded work — split
 *                by module, because Lexical Resource and Grammatical Range
 *                appear in both and mean different things
 *   grammar      nodes the AI examiner flagged in the reader's own writing
 *   target, exam from the profile
 *   plan         ticked vs planned tasks, today and the seven days before
 *   activity     last practice day, sessions and minutes this week, streak
 *
 * Cached **once per user per local day** in `profiles/{uid}/aggregates/
 * student_snapshot`, with an in-process copy in front of it, so a second
 * reader that day costs one small read or nothing. It is a morning picture: a
 * session recorded at noon shows up tomorrow. Pass `fresh: true` to rebuild.
 *
 * Server-only.
 */

import "server-only";

import { db } from "@/lib/db";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { computeSkillStats, SKILL_KEYS, type SkillKey } from "@/lib/skill-stats";
import { DRILL_TYPES, LISTENING_DRILL_TYPES, type QuestionType } from "@/lib/drills-wire";
import { GRAMMAR_TAG_TITLES } from "@/lib/grammar/tags";
import {
  addCalendarDays,
  calendarDayDiff,
  localDateString,
  profileTimeZone,
} from "@/lib/local-day";

/** Bump when the shape changes, so a cached snapshot of the old shape is rebuilt. */
export const SNAPSHOT_VERSION = 1;
export const SNAPSHOT_DOC = "student_snapshot";

export interface TypeStat {
  skill: "reading" | "listening";
  type: QuestionType;
  label: string;
  /** Percent correct, whole number. */
  acc: number;
  /** Questions answered. */
  q: number;
  /** Sessions they came from. */
  n: number;
}

export interface CriterionStat {
  /** Criterion name as the grader writes it ("Task Response"). */
  c: string;
  band: number;
  n: number;
}

export interface StudentSnapshot {
  v: number;
  /** Local calendar day this was built for (YYYY-MM-DD). */
  day: string;
  tz: string;
  /** First name, or null when the profile only has the placeholder. */
  name: string | null;
  target: number | null;
  exam: string | null;
  daysToExam: number | null;
  overall: number | null;
  /** `target - overall`, when both exist — here so nobody has to compute it. */
  gap: number | null;
  bands: Record<SkillKey, number | null>;
  weakestSkill: SkillKey | null;
  /** Weakest first. */
  types: TypeStat[];
  writing: CriterionStat[];
  speaking: CriterionStat[];
  grammar: { id: string; title: string }[];
  plan: {
    today: { done: number; total: number; minutes: number };
    week: { done: number; total: number; pct: number | null };
  } | null;
  activity: {
    lastPractice: string | null;
    daysSincePractice: number | null;
    sessions7d: number;
    minutes7d: number;
    streak: number;
  };
}

const TYPE_KEYS = new Set<string>(DRILL_TYPES.map((t) => t.type));
for (const t of LISTENING_DRILL_TYPES) TYPE_KEYS.add(t.type);
/** Types that only exist on the listening side, for sessions saved without `skill`. */
const LISTENING_ONLY = new Set<string>(
  LISTENING_DRILL_TYPES.map((t) => t.type).filter((t) => !DRILL_TYPES.some((d) => d.type === t)),
);

export function typeLabel(skill: "reading" | "listening", type: string): string {
  const list = skill === "listening" ? LISTENING_DRILL_TYPES : DRILL_TYPES;
  return (
    list.find((t) => t.type === type)?.label ??
    [...DRILL_TYPES, ...LISTENING_DRILL_TYPES].find((t) => t.type === type)?.label ??
    type
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function moduleOf(s: SessionFingerprint): string | null {
  if (typeof s.module === "string" && s.module) return s.module;
  if (typeof s.mode === "string" && s.mode) return s.mode;
  return null;
}

function firstName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const first = raw.trim().split(/\s+/)[0] ?? "";
  if (!first || first === "Student") return null;
  return first.slice(0, 40);
}

export interface SnapshotInputs {
  profile: Record<string, unknown>;
  /** Newest first — the recent-sessions aggregate. */
  sessions: SessionFingerprint[];
  /** `grammar_review/{uid}.flagged`, raw. */
  flagged?: unknown;
  /** `study_plans/{uid}.tasks`, raw. */
  planTasks?: unknown;
  /** Local day to build for; defaults to today in the profile's timezone. */
  day?: string;
  now?: Date;
}

/** Pure. Everything the loader reads, in; the snapshot, out. */
export function buildStudentSnapshot(input: SnapshotInputs): StudentSnapshot {
  const { profile } = input;
  const tz = profileTimeZone(profile);
  const now = input.now ?? new Date();
  const day = input.day ?? localDateString(tz, now);
  const sessions = input.sessions.filter((s) => s && typeof s === "object");

  const stats = computeSkillStats(sessions);
  const target =
    typeof profile.targetBand === "number" && profile.targetBand > 0 ? profile.targetBand : null;
  const exam =
    typeof profile.satTestDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(profile.satTestDate)
      ? profile.satTestDate.slice(0, 10)
      : null;
  const untilExam = exam ? calendarDayDiff(day, exam) : null;

  // Question types — drills only, and only the seventeen real IELTS types:
  // grammar checkpoints are saved as drills too and would read as a "type".
  const byType = new Map<string, { skill: "reading" | "listening"; type: QuestionType; c: number; t: number; n: number }>();
  // Criteria, per module.
  const crit = { writing: new Map<string, { sum: number; n: number }>(), speaking: new Map<string, { sum: number; n: number }>() };
  let lastPractice: string | null = null;
  let sessions7d = 0;
  let seconds7d = 0;
  const weekStart = addCalendarDays(day, -6);

  for (const s of sessions) {
    const done = typeof s.completed_at === "string" ? new Date(s.completed_at) : null;
    const doneDay = done && !Number.isNaN(done.getTime()) ? localDateString(tz, done) : null;
    if (doneDay && doneDay <= day) {
      if (!lastPractice || doneDay > lastPractice) lastPractice = doneDay;
      if (doneDay >= weekStart) {
        sessions7d++;
        if (typeof s.time_spent_seconds === "number" && s.time_spent_seconds > 0) {
          seconds7d += s.time_spent_seconds;
        }
      }
    }
    if (s.incomplete === true) continue;

    const mod = moduleOf(s);
    if (
      mod === "drill" &&
      typeof s.activity_type === "string" &&
      TYPE_KEYS.has(s.activity_type) &&
      typeof s.correct_count === "number" &&
      typeof s.total_questions === "number" &&
      s.total_questions > 0
    ) {
      const skill: "reading" | "listening" =
        s.skill === "listening" || (s.skill !== "reading" && LISTENING_ONLY.has(s.activity_type))
          ? "listening"
          : "reading";
      const key = `${skill}:${s.activity_type}`;
      const cur = byType.get(key) ?? { skill, type: s.activity_type as QuestionType, c: 0, t: 0, n: 0 };
      cur.c += Math.min(s.correct_count, s.total_questions);
      cur.t += s.total_questions;
      cur.n += 1;
      byType.set(key, cur);
    }

    if ((mod === "writing" || mod === "speaking") && Array.isArray(s.criteria)) {
      for (const c of s.criteria) {
        if (!c || typeof c.name !== "string" || typeof c.band !== "number") continue;
        if (c.band < 0 || c.band > 9) continue;
        const cur = crit[mod].get(c.name) ?? { sum: 0, n: 0 };
        cur.sum += c.band;
        cur.n += 1;
        crit[mod].set(c.name, cur);
      }
    }
  }

  const types: TypeStat[] = [...byType.values()]
    .map((v) => ({
      skill: v.skill,
      type: v.type,
      label: typeLabel(v.skill, v.type),
      acc: Math.round((v.c / v.t) * 100),
      q: v.t,
      n: v.n,
    }))
    // Weakest first; on a tie, the one with more evidence.
    .sort((a, b) => a.acc - b.acc || b.q - a.q);

  const critList = (m: Map<string, { sum: number; n: number }>): CriterionStat[] =>
    [...m.entries()]
      .map(([c, v]) => ({ c, band: round1(v.sum / v.n), n: v.n }))
      .sort((a, b) => a.band - b.band);

  return {
    v: SNAPSHOT_VERSION,
    day,
    tz,
    name: firstName(profile.displayName),
    target,
    exam,
    daysToExam: untilExam !== null && untilExam >= 0 ? untilExam : null,
    overall: stats.overallBand,
    gap: target !== null && stats.overallBand !== null ? round1(target - stats.overallBand) : null,
    bands: stats.skillBands,
    weakestSkill: stats.weakestSkill,
    types,
    writing: critList(crit.writing),
    speaking: critList(crit.speaking),
    grammar: flaggedGrammar(input.flagged),
    plan: planAdherence(input.planTasks, day),
    activity: {
      lastPractice,
      daysSincePractice: lastPractice ? calendarDayDiff(lastPractice, day) : null,
      sessions7d,
      minutes7d: Math.round(seconds7d / 60),
      streak: typeof profile.streak === "number" && profile.streak > 0 ? Math.floor(profile.streak) : 0,
    },
  };
}

/** Newest five flagged nodes that still exist in the course. */
function flaggedGrammar(raw: unknown): { id: string; title: string }[] {
  if (!raw || typeof raw !== "object") return [];
  return Object.entries(raw as Record<string, unknown>)
    .map(([id, v]) => ({ id, at: Number((v as { at?: unknown })?.at) }))
    .filter((f) => Number.isFinite(f.at) && GRAMMAR_TAG_TITLES[f.id])
    .sort((a, b) => b.at - a.at)
    .slice(0, 5)
    .map((f) => ({ id: f.id, title: GRAMMAR_TAG_TITLES[f.id] }));
}

/** Ticked vs planned: today, and the seven days before it (today excluded). */
function planAdherence(raw: unknown, day: string): StudentSnapshot["plan"] {
  if (!raw || typeof raw !== "object") return null;
  const tasks = raw as Record<string, unknown>;
  const list = (d: string) =>
    (Array.isArray(tasks[d]) ? (tasks[d] as unknown[]) : []).filter(
      (t): t is { done?: unknown; minutes?: unknown } => !!t && typeof t === "object",
    );

  const todays = list(day);
  let weekDone = 0;
  let weekTotal = 0;
  for (let i = 1; i <= 7; i++) {
    const past = list(addCalendarDays(day, -i));
    weekTotal += past.length;
    weekDone += past.filter((t) => t.done === true).length;
  }
  if (todays.length === 0 && weekTotal === 0) return null;
  return {
    today: {
      done: todays.filter((t) => t.done === true).length,
      total: todays.length,
      minutes: todays.reduce((m, t) => m + (typeof t.minutes === "number" ? t.minutes : 0), 0),
    },
    week: {
      done: weekDone,
      total: weekTotal,
      pct: weekTotal > 0 ? Math.round((weekDone / weekTotal) * 100) : null,
    },
  };
}

/** True when the snapshot holds anything a coach could talk about. */
export function hasPracticeData(s: StudentSnapshot): boolean {
  return (
    s.types.length > 0 ||
    s.writing.length > 0 ||
    s.speaking.length > 0 ||
    SKILL_KEYS.some((k) => s.bands[k] !== null)
  );
}

/**
 * The snapshot as the model sees it: one line of JSON, no indentation, empty
 * fields dropped. Pretty-printing a record this size costs ~30% more input
 * tokens for nothing a model reads differently.
 */
export function snapshotForModel(s: StudentSnapshot): string {
  const { tz: _tz, v: _v, ...rest } = s;
  return JSON.stringify(rest, (_k, v) => {
    if (v === null) return undefined;
    if (Array.isArray(v) && v.length === 0) return undefined;
    return v;
  });
}

// ── Loader + cache ─────────────────────────────────────────────────────────

const MEMO_MAX = 500;
const memo = new Map<string, StudentSnapshot>();

function remember(uid: string, snap: StudentSnapshot): void {
  if (memo.size >= MEMO_MAX) {
    const oldest = memo.keys().next().value;
    if (oldest) memo.delete(oldest);
  }
  memo.set(uid, snap);
}

async function recentSessions(uid: string): Promise<SessionFingerprint[]> {
  const profileRef = db.collection("profiles").doc(uid);
  const recent = await profileRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC).get();
  if (recent.exists) return (recent.data()?.sessions as SessionFingerprint[]) ?? [];
  // Same fallback /api/home uses for a reader whose aggregate was never built.
  const snap = await db
    .collection("practice_sessions")
    .where("user_id", "==", uid)
    .orderBy("completed_at", "desc")
    .limit(RECENT_SESSIONS_LIMIT)
    .get();
  return snap.docs.map((d) => toFingerprint(d.data()));
}

/**
 * Today's snapshot for `uid`: from memory, else the cached doc, else built.
 * Pass the profile when you already hold it — it saves a read.
 */
export async function getStudentSnapshot(
  uid: string,
  opts: { profile?: Record<string, unknown>; fresh?: boolean; now?: Date } = {},
): Promise<StudentSnapshot> {
  const profileRef = db.collection("profiles").doc(uid);
  const profile =
    opts.profile ?? ((await profileRef.get()).data() as Record<string, unknown> | undefined) ?? {};
  const day = localDateString(profileTimeZone(profile), opts.now ?? new Date());
  const cacheRef = profileRef.collection(AGGREGATES_COLLECTION).doc(SNAPSHOT_DOC);

  if (!opts.fresh) {
    const hit = memo.get(uid);
    if (hit && hit.day === day && hit.v === SNAPSHOT_VERSION) return hit;
    const cached = (await cacheRef.get()).data() as { snapshot?: StudentSnapshot } | undefined;
    const snap = cached?.snapshot;
    if (snap && snap.day === day && snap.v === SNAPSHOT_VERSION) {
      remember(uid, snap);
      return snap;
    }
  }

  const [sessions, grammarDoc, planDoc] = await Promise.all([
    recentSessions(uid),
    db.collection("grammar_review").doc(uid).get(),
    db.collection("study_plans").doc(uid).get(),
  ]);
  const snapshot = buildStudentSnapshot({
    profile,
    sessions,
    flagged: grammarDoc.data()?.flagged,
    planTasks: planDoc.data()?.tasks,
    day,
    now: opts.now,
  });
  remember(uid, snapshot);
  // Best-effort: a failed cache write only means the next reader rebuilds.
  await cacheRef
    .set({ snapshot, builtAt: new Date().toISOString() })
    .catch((e) => console.error("[ai/context] snapshot cache write failed:", e));
  return snapshot;
}

/** Test hook. */
export function _clearSnapshotMemo(): void {
  memo.clear();
}
