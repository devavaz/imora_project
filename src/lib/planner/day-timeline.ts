/**
 * The day planner's timeline — what the reader practised, placed on a clock.
 *
 * Pure: the route projects `practice_sessions` rows through `toDaySession`,
 * and the panel lays them out with `layoutDay`. Neither touches the network,
 * so both are tested without one.
 *
 * The clock runs **newest at the top**, the way the reference does: the panel
 * opens on "now" and reads downward into the day already spent. A session is
 * stored with the moment it was *finished* (`completed_at`) and how long it
 * took, so its start is derived — the only honest placement the data allows.
 */

export type DaySkill = "listening" | "reading" | "writing" | "speaking" | "vocab" | "other";

export interface DaySession {
  id: string;
  skill: DaySkill;
  title: string;
  /** ISO instants. `startAt` is `endAt` less the recorded duration. */
  startAt: string;
  endAt: string;
  minutes: number;
  /** `9/13`, `Band 6.5`, or null when the session scores neither. */
  score: string | null;
}

/** How far back the panel reaches. A little over a day, so last night shows. */
export const DAY_WINDOW_HOURS = 26;

/** A recorded duration longer than this is a tab left open, not study. */
const MAX_SESSION_MINUTES = 240;

const SKILLS = new Set<DaySkill>(["listening", "reading", "writing", "speaking", "vocab"]);

function skillOf(row: Record<string, unknown>): DaySkill {
  for (const key of ["skill", "module", "mode"]) {
    const v = row[key];
    if (typeof v === "string" && SKILLS.has(v as DaySkill)) return v as DaySkill;
  }
  return "other";
}

function scoreOf(row: Record<string, unknown>): string | null {
  const band = row.band_estimate;
  if (typeof band === "number" && Number.isFinite(band) && band > 0) return `Band ${band}`;
  const total = row.total_questions;
  const correct = row.correct_count;
  if (typeof total === "number" && total > 0 && typeof correct === "number") {
    return `${Math.min(correct, total)}/${total}`;
  }
  return null;
}

const SKILL_TITLE: Record<DaySkill, string> = {
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  speaking: "Speaking",
  vocab: "Vocabulary",
  other: "Practice",
};

/** One `practice_sessions` row → a timeline entry, or null when it has no time. */
export function toDaySession(id: string, row: Record<string, unknown>): DaySession | null {
  const endRaw = row.completed_at;
  const end = typeof endRaw === "string" ? Date.parse(endRaw) : NaN;
  if (!Number.isFinite(end)) return null;
  const secs = typeof row.time_spent_seconds === "number" ? row.time_spent_seconds : 0;
  const minutes = Math.max(0, Math.min(MAX_SESSION_MINUTES, Math.round(secs / 60)));
  const skill = skillOf(row);
  const topic = typeof row.topic === "string" ? row.topic.trim() : "";
  // `topic` falls back to the module name on the write path, so a bare
  // "reading" says nothing the skill doesn't already.
  const title = topic && topic.toLowerCase() !== skill ? topic : SKILL_TITLE[skill];
  return {
    id,
    skill,
    title,
    startAt: new Date(end - minutes * 60_000).toISOString(),
    endAt: new Date(end).toISOString(),
    minutes,
    score: scoreOf(row),
  };
}

// ── Layout ──────────────────────────────────────────────────────────────────

/**
 * Pixels per hour on the rail. A week plan lays tasks 20 minutes apart
 * (15-minute drill, 5-minute break), and at 2.4px a minute that is 48px —
 * room for one pill before the next begins. The reference's 67 would stack
 * three a hour on top of each other.
 */
export const HOUR_PX = 144;
const MINUTE_PX = HOUR_PX / 60;
/**
 * A short event is a pill this tall, **centred on its time** — the reference's
 * rule, and the reason a card labelled 06:45 reads as 06:45 rather than as
 * whatever hour line its top edge happens to touch.
 */
export const PILL_PX = 46;
/** A task at least this long is drawn as a span of its own length instead. */
export const BLOCK_MIN_MINUTES = 40;
/** What a dragged task snaps to. */
export const SNAP_MINUTES = 5;
const GAP_PX = 4;

export interface PlacedSession {
  session: DaySession;
  top: number;
  height: number;
  /** Tall enough to be drawn as a span (title left, time right), not a pill. */
  block: boolean;
}

/** A plan task with a start time, on the rail. */
export interface TimedTask {
  id: string;
  startMs: number;
  minutes: number;
}

export interface PlacedTask {
  id: string;
  top: number;
  height: number;
  block: boolean;
  /** Side-by-side slot when tasks overlap in time: column `col` of `cols`. */
  col: number;
  cols: number;
}

/**
 * Give overlapping boxes columns, the way a calendar does: each run of boxes
 * that overlap one another is split into as many columns as it needs at its
 * busiest, and each box takes the first column free at its top. Two tasks at
 * the same time — a re-plan's fresh task beside one already done there, or a
 * drop onto a taken slot — sit next to each other instead of on top.
 */
function columns(boxes: { id: string; top: number; height: number; block: boolean }[]): PlacedTask[] {
  const sorted = [...boxes].sort((a, b) => a.top - b.top || b.height - a.height);
  const out: PlacedTask[] = [];
  let run: PlacedTask[] = [];
  let runBottom = -Infinity;
  let colEnds: number[] = [];
  const close = () => {
    const cols = Math.max(1, colEnds.length);
    for (const p of run) p.cols = cols;
    out.push(...run);
    run = [];
    colEnds = [];
  };
  for (const b of sorted) {
    if (b.top >= runBottom) close();
    let col = colEnds.findIndex((end) => end <= b.top);
    if (col === -1) col = colEnds.length;
    colEnds[col] = b.top + b.height;
    run.push({ ...b, col, cols: 1 });
    runBottom = Math.max(runBottom, b.top + b.height);
  }
  close();
  return out;
}

export interface DayLayout {
  /** The instant at the top edge of the rail. */
  topMs: number;
  height: number;
  /** One per hour line, newest first. */
  hours: { ms: number; y: number }[];
  nowY: number;
  placed: PlacedSession[];
  tasks: PlacedTask[];
}

/** Where an instant sits on a rail whose top edge is `topMs`. */
export function yOf(topMs: number, ms: number): number {
  return ((topMs - ms) / 60_000) * MINUTE_PX;
}

/**
 * A task's box. Short: a pill centred on its start. Long: a span whose top
 * edge is its end and bottom edge its start, since the rail runs newest first
 * — the reference's "Legs".
 */
export function taskBox(topMs: number, t: { startMs: number; minutes: number }) {
  if (t.minutes >= BLOCK_MIN_MINUTES) {
    return { top: yOf(topMs, t.startMs + t.minutes * 60_000), height: t.minutes * MINUTE_PX, block: true };
  }
  return { top: yOf(topMs, t.startMs) - PILL_PX / 2, height: PILL_PX, block: false };
}

/**
 * Where a task dropped with its box's top edge at `top` starts: the inverse
 * of `taskBox`, snapped to `SNAP_MINUTES` and kept inside the day so a task
 * can be moved within today but never off it.
 */
export function startFromTop(
  topMs: number,
  top: number,
  minutes: number,
  day: { startMs: number; endMs: number },
): number {
  const snap = SNAP_MINUTES * 60_000;
  const anchorY = minutes >= BLOCK_MIN_MINUTES ? top + minutes * MINUTE_PX : top + PILL_PX / 2;
  const startMs = topMs - (anchorY / MINUTE_PX) * 60_000;
  const start = Math.round(startMs / snap) * snap;
  return Math.max(day.startMs, Math.min(day.endMs - minutes * 60_000, start));
}

/**
 * The rail runs newest first from the end of today — or the hour after `now`,
 * when that is later — down `DAY_WINDOW_HOURS`, so all of today's plan and
 * last night's study are on it. Sessions are placed at the time they happened;
 * a pill that would sit on another is pushed down beneath it, which is how the
 * reference stacks two things logged in the same minute. Plan tasks are placed
 * exactly at their time and are not pushed: they are what the reader drags.
 */
export function layoutDay(
  sessions: DaySession[],
  nowMs: number,
  opts: { dayEndMs?: number; tasks?: TimedTask[] } = {},
): DayLayout {
  const hour = 3_600_000;
  const topMs = Math.max(opts.dayEndMs ?? 0, Math.ceil(nowMs / hour) * hour + hour);
  const hoursCount = DAY_WINDOW_HOURS + 1;
  const y = (ms: number) => yOf(topMs, ms);

  const hours = Array.from({ length: hoursCount + 1 }, (_, i) => ({
    ms: topMs - i * hour,
    y: i * HOUR_PX,
  }));

  // Only what happened on the rail's own span. The route returns the last
  // `DAY_WINDOW_HOURS` from *now*, but the rail is anchored at the end of
  // today, so yesterday morning is inside the one and below the other — and a
  // card placed under the last hour line stretched the scroller with an empty
  // tail a whole screen long.
  const bottomMs = topMs - hoursCount * hour;
  const onRail = sessions.filter(
    (s) => Date.parse(s.endAt) > bottomMs && Date.parse(s.startAt) < topMs,
  );
  const sorted = [...onRail].sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt));
  const placed: PlacedSession[] = [];
  let floor = -Infinity;
  for (const session of sorted) {
    const endY = y(Date.parse(session.endAt));
    const span = y(Date.parse(session.startAt)) - endY;
    const block = span >= PILL_PX;
    const height = block ? span : PILL_PX;
    const natural = block ? endY : (endY + span / 2) - PILL_PX / 2;
    const top = Math.max(natural, floor);
    placed.push({ session, top, height, block });
    floor = top + height + GAP_PX;
  }

  const tasks = columns((opts.tasks ?? []).map((t) => ({ id: t.id, ...taskBox(topMs, t) })));

  return { topMs, height: hoursCount * HOUR_PX, hours, nowY: y(nowMs), placed, tasks };
}
