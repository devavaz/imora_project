/**
 * Daily study allowance for vocabulary.
 *
 * Spaced repetition only works if the intake is rationed: introduce 12 new
 * words today and they come back on a schedule you can actually service.
 * Introduce 1,186 and every one of them is due tomorrow, forever.
 *
 * The counters live in localStorage. They pace a session, they do not gate
 * paid content — Pro access is still decided server-side — so a determined
 * user clearing storage costs nothing but their own schedule.
 */

export type DailyGoal = {
  /** New words introduced per day. */
  newPerDay: number;
  /** Ceiling on scheduled reviews per day. */
  reviewsPerDay: number;
};

export type DailyLog = {
  /** Local calendar day, `YYYY-MM-DD`. */
  date: string;
  newDone: number;
  reviewsDone: number;
};

export const PRO_DAILY_GOAL: DailyGoal = { newPerDay: 12, reviewsPerDay: 80 };

/**
 * Free learners get a real daily loop instead of the old single card: five new
 * words a day from the open decks, plus every review those words earn.
 */
export const FREE_DAILY_GOAL: DailyGoal = { newPerDay: 5, reviewsPerDay: 40 };

export function dailyGoal(isPro: boolean): DailyGoal {
  return isPro ? PRO_DAILY_GOAL : FREE_DAILY_GOAL;
}

const LS_KEY = "imora:vocab_daily_v1";

export function dayStamp(now: number = Date.now()): string {
  const d = new Date(now);
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function emptyLog(now: number): DailyLog {
  return { date: dayStamp(now), newDone: 0, reviewsDone: 0 };
}

export function readDailyLog(now: number = Date.now()): DailyLog {
  if (typeof window === "undefined") return emptyLog(now);
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return emptyLog(now);
    const parsed = JSON.parse(raw) as Partial<DailyLog> | null;
    if (!parsed || parsed.date !== dayStamp(now)) return emptyLog(now);
    return {
      date: parsed.date,
      newDone: Math.max(0, Number(parsed.newDone) || 0),
      reviewsDone: Math.max(0, Number(parsed.reviewsDone) || 0),
    };
  } catch {
    return emptyLog(now);
  }
}

export function writeDailyLog(log: DailyLog): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(log));
  } catch {
    // quota / private mode — pacing degrades, nothing breaks
  }
}

/* ── React-facing snapshot ────────────────────────────────────────────────
 * localStorage is client-only, so the log is exposed as an external store:
 * the server (and the first client render) sees an empty day, and the real
 * counts arrive on hydration without a setState-in-effect round trip. */

/** Stable empty log for server rendering — must keep its identity. */
export const SERVER_DAILY_LOG: DailyLog = {
  date: "",
  newDone: 0,
  reviewsDone: 0,
};

let cached: DailyLog = SERVER_DAILY_LOG;
let cachedKey = "";
const listeners = new Set<() => void>();

/** Referentially stable snapshot — re-reads only when the values change. */
export function dailySnapshot(): DailyLog {
  const log = readDailyLog();
  const key = `${log.date}:${log.newDone}:${log.reviewsDone}`;
  if (key !== cachedKey) {
    cached = log;
    cachedKey = key;
  }
  return cached;
}

export function serverDailySnapshot(): DailyLog {
  return SERVER_DAILY_LOG;
}

export function subscribeDaily(onChange: () => void): () => void {
  listeners.add(onChange);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onChange);
  }
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onChange);
    }
  };
}

/** Record one card studied. Returns the updated log. */
export function bumpDaily(
  kind: "new" | "review",
  now: number = Date.now(),
): DailyLog {
  const log = readDailyLog(now);
  const next: DailyLog =
    kind === "new"
      ? { ...log, newDone: log.newDone + 1 }
      : { ...log, reviewsDone: log.reviewsDone + 1 };
  writeDailyLog(next);
  for (const l of listeners) l();
  return next;
}

/** How much of today's allowance is left. */
export function remainingToday(
  goal: DailyGoal,
  log: DailyLog,
): { newLimit: number; reviewLimit: number } {
  return {
    newLimit: Math.max(0, goal.newPerDay - log.newDone),
    reviewLimit: Math.max(0, goal.reviewsPerDay - log.reviewsDone),
  };
}
