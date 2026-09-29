/**
 * My Applications — the rules behind `/admission/applications`.
 *
 * A student picks up to ten rows from the researched university corpus and
 * this module answers the questions the screen asks of that list: which ones
 * their band already clears, what each degree can lead to, how balanced the
 * list is, and what has to happen before each deadline.
 *
 * Pure and dependency-free, like `band-fit.ts`: the store, the board and the
 * tests all import it, and it is the part with rules in it — the part that is
 * wrong in ways nobody sees on screen.
 *
 * ## What it refuses to invent
 *
 * Every university figure it touches is a cited field on `UniRow`. The task
 * dates are *suggestions derived from the cited deadline* ("ask for
 * recommendations six weeks out"), and the screen labels them that way. It
 * never prints a decision date, a visa timeline or a degree length, because
 * none of those are in the corpus.
 *
 * ## What it deliberately does not add up
 *
 * There is no "total cost" here. A list of annual fees plus a year of rent is
 * accurate and still the wrong first number: it is the one that makes a
 * student close the tab. The board leads with what a degree can *pay* and
 * shows fees one semester at a time, which is how they are actually billed.
 */

import { clearsBand, type UniRow } from "./university-row";

export const MAX_APPLICATIONS = 10;

/* ── Tasks ─────────────────────────────────────────────────────────────── */

export type TaskStatus = "todo" | "doing" | "done";

export type TaskKey =
  | "passport"
  | "ielts"
  | "transcript"
  | "recs"
  | "essay"
  | "review"
  | "fee"
  | "submit";

export interface TaskDef {
  key: TaskKey;
  label: string;
  hint: string;
  /** Suggested lead time before the university's deadline, in days. */
  daysBefore: number;
}

/**
 * The checklist every application carries, ordered by suggested due date.
 *
 * Submit sits three days before the deadline rather than on it: portals slow
 * down on the last day, and a deadline in the university's time zone can fall
 * the evening before in Tashkent.
 */
export const TASKS: readonly TaskDef[] = [
  { key: "passport", label: "Passport valid", hint: "Valid for the whole first year of study", daysBefore: 90 },
  { key: "ielts", label: "IELTS result in hand", hint: "Official score at or above the entry band", daysBefore: 60 },
  { key: "transcript", label: "Transcript translated", hint: "Certified English translation of your grades", daysBefore: 45 },
  { key: "recs", label: "Recommendation letters", hint: "Ask teachers at least six weeks ahead", daysBefore: 42 },
  { key: "essay", label: "Motivation letter drafted", hint: "One version per university, not one for all", daysBefore: 30 },
  { key: "review", label: "Mentor review", hint: "A second reader before you submit", daysBefore: 21 },
  { key: "fee", label: "Application fee paid", hint: "Where the university charges one", daysBefore: 5 },
  { key: "submit", label: "Application submitted", hint: "Aim for three days early", daysBefore: 3 },
];

export const TASK_COUNT = TASKS.length;

/* ── State ─────────────────────────────────────────────────────────────── */

export interface Application {
  /** `UniRow.id` — a university *at a level*. */
  id: string;
  /** ISO timestamp of when it was added. */
  addedAt: string;
  tasks: Partial<Record<TaskKey, TaskStatus>>;
}

export type ChatAuthor = "me" | "mentor";

export interface ChatMessage {
  id: string;
  /** `"general"` or a `UniRow.id`. */
  thread: string;
  from: ChatAuthor;
  text: string;
  /** ISO timestamp. */
  at: string;
  /** A task the message is about, shown as a quoted chip. */
  about?: string;
}

export interface ApplicationsState {
  v: 1;
  apps: Application[];
  /** The student's own overall band, or null when they have not said. */
  band: number | null;
  messages: ChatMessage[];
  /**
   * When this copy was last written, on whichever device wrote it. The browser
   * copy and the account copy are compared on this alone — later wins — which
   * is the honest rule for a list one person edits from one device at a time.
   * Null for a list written before the account copy existed.
   */
  at: string | null;
}

export const EMPTY_STATE: ApplicationsState = { v: 1, apps: [], band: null, messages: [], at: null };

/**
 * Caps on what one list may carry, so the account copy stays one small
 * document. The oldest mentor messages go first; a single message past the
 * text cap is cut, not dropped.
 */
export const MAX_MESSAGES = 400;
export const MAX_MESSAGE_LENGTH = 4000;

/** Whether a list holds anything worth keeping — the band alone counts. */
export function hasContent(s: ApplicationsState): boolean {
  return s.apps.length > 0 || s.band !== null || s.messages.length > 0;
}

const STATUSES = new Set<string>(["todo", "doing", "done"]);
const TASK_KEYS = new Set<string>(TASKS.map((t) => t.key));

/** Coerce an untrusted blob — localStorage or a request body — into a valid state. */
export function sanitizeState(raw: unknown): ApplicationsState {
  if (!raw || typeof raw !== "object") return EMPTY_STATE;
  const v = raw as Record<string, unknown>;

  const seen = new Set<string>();
  const apps: Application[] = [];
  for (const a of Array.isArray(v.apps) ? v.apps : []) {
    if (!a || typeof a !== "object") continue;
    const o = a as Record<string, unknown>;
    if (typeof o.id !== "string" || o.id.length > 160 || seen.has(o.id)) continue;
    seen.add(o.id);
    const tasks: Application["tasks"] = {};
    if (o.tasks && typeof o.tasks === "object") {
      for (const [k, s] of Object.entries(o.tasks as Record<string, unknown>)) {
        if (TASK_KEYS.has(k) && typeof s === "string" && STATUSES.has(s)) {
          tasks[k as TaskKey] = s as TaskStatus;
        }
      }
    }
    apps.push({ id: o.id, addedAt: typeof o.addedAt === "string" ? o.addedAt : "", tasks });
    if (apps.length === MAX_APPLICATIONS) break;
  }

  const n = Number(v.band);
  const band = v.band != null && Number.isFinite(n) && n >= 4 && n <= 9 ? Math.round(n * 2) / 2 : null;

  const messages: ChatMessage[] = [];
  for (const m of Array.isArray(v.messages) ? v.messages : []) {
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    if (
      typeof o.id === "string" &&
      typeof o.thread === "string" &&
      (o.from === "me" || o.from === "mentor") &&
      typeof o.text === "string" &&
      typeof o.at === "string"
    ) {
      messages.push({
        id: o.id,
        thread: o.thread,
        from: o.from,
        text: o.text.slice(0, MAX_MESSAGE_LENGTH),
        at: o.at,
        about: typeof o.about === "string" ? o.about.slice(0, 200) : undefined,
      });
    }
  }

  return {
    v: 1,
    apps,
    band,
    messages: messages.slice(-MAX_MESSAGES),
    at: typeof v.at === "string" ? v.at : null,
  };
}

/* ── Dates ─────────────────────────────────────────────────────────────── */

/*
 * All arithmetic on `YYYY-MM-DD` strings runs in UTC. The inputs are calendar
 * days, not instants, and UTC is the one zone with no daylight-saving jump to
 * turn "30 days before" into 29.
 */

function toUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

const DAY = 86_400_000;

export function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * DAY);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY);
}

/** "today", "tomorrow", "in 12 days", "3 days ago". */
export function relativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/* ── Schedule ──────────────────────────────────────────────────────────── */

export interface ScheduledTask extends TaskDef {
  uniId: string;
  due: string;
  status: TaskStatus;
  /** Past its suggested date and not done. */
  late: boolean;
}

/** One application's checklist, each task dated back from the deadline. */
export function scheduleFor(uni: UniRow, app: Application, today: string): ScheduledTask[] {
  return TASKS.map((t) => {
    const due = addDays(uni.deadline, -t.daysBefore);
    const status = app.tasks[t.key] ?? "todo";
    return { ...t, uniId: uni.id, due, status, late: status !== "done" && due < today };
  });
}

export function progressOf(app: Application): { done: number; total: number; percent: number } {
  const done = TASKS.filter((t) => app.tasks[t.key] === "done").length;
  return { done, total: TASK_COUNT, percent: Math.round((done / TASK_COUNT) * 100) };
}

/** The next status a checklist tap moves to. */
export function nextStatus(s: TaskStatus): TaskStatus {
  return s === "todo" ? "doing" : s === "doing" ? "done" : "todo";
}

/**
 * Open tasks across every application due within `days`, late ones first.
 * Applications whose deadline has passed are excluded — their tasks are not
 * "this week", they are next cycle.
 */
export function upcomingTasks(
  pairs: readonly { uni: UniRow; app: Application }[],
  today: string,
  days: number,
): ScheduledTask[] {
  const horizon = addDays(today, days);
  return pairs
    .filter(({ uni }) => uni.deadline >= today)
    .flatMap(({ uni, app }) => scheduleFor(uni, app, today))
    .filter((t) => t.status !== "done" && t.due <= horizon)
    .sort((a, b) => a.due.localeCompare(b.due));
}

/* ── Band fit ──────────────────────────────────────────────────────────── */

export type Tier = "reach" | "match" | "safe" | "unknown";

export const TIER_LABEL: Record<Tier, string> = {
  reach: "Reach",
  match: "Match",
  safe: "Safe",
  unknown: "Add your band",
};

/**
 * Reach / Match / Safe from the student's band and the published acceptance.
 *
 * - Short of the entry band → **reach**: the application cannot succeed today.
 * - Clears it, but the university takes under 15% → still **reach**; the
 *   band is the floor, not the decision.
 * - Clears it by a full band, or by half a band where the university admits
 *   30% or more → **safe**.
 * - Everything else → **match**.
 *
 * Band margin carries most of the weight because it has to: almost no row in
 * the corpus publishes an acceptance rate, so a rule that needed one to call a
 * pick safe would never call anything safe.
 */
export function tierFor(uni: UniRow, band: number | null): Tier {
  if (band === null) return "unknown";
  /* No IELTS number published: English is not what decides this one, so it
     is neither a reach on band nor a safe margin — a match. */
  if (uni.band === null) return uni.acceptance !== null && uni.acceptance < 15 ? "reach" : "match";
  const margin = Math.round((band - uni.band) * 2) / 2;
  if (margin < 0) return "reach";
  if (uni.acceptance !== null && uni.acceptance < 15) return "reach";
  if (margin >= 1) return "safe";
  if (margin >= 0.5 && uni.acceptance !== null && uni.acceptance >= 30) return "safe";
  return "match";
}

/** Half-band gap to the entry requirement; 0 when already cleared. */
export function bandGap(uni: UniRow, band: number | null): number | null {
  if (band === null) return null;
  if (uni.band === null) return 0;
  return Math.max(0, Math.round((uni.band - band) * 2) / 2);
}

export function qualifyCount(unis: readonly UniRow[], band: number | null): number {
  if (band === null) return 0;
  return unis.filter((u) => clearsBand(u, band)).length;
}

/**
 * The smallest band above the student's that opens more of the list, and how
 * many more it opens. Null when nothing on the list is out of reach.
 */
export function nextUnlock(
  unis: readonly UniRow[],
  band: number | null,
): { band: number; more: number } | null {
  if (band === null) return null;
  const above = unis.flatMap((u) => (u.band === null ? [] : [u.band])).filter((b) => b > band);
  if (above.length === 0) return null;
  const next = Math.min(...above);
  return { band: next, more: above.filter((b) => b === next).length };
}

/**
 * One sentence about the list's shape, or null when it is balanced.
 * Only speaks once there are enough picks for a shape to exist.
 */
export function balanceWarning(tiers: readonly Tier[]): string | null {
  const known = tiers.filter((t) => t !== "unknown");
  if (known.length < 3) return null;
  const count = (t: Tier) => known.filter((k) => k === t).length;
  const reach = count("reach");
  const safe = count("safe");
  if (safe === 0 && reach >= Math.ceil(known.length / 2)) {
    return `${reach} of ${known.length} are reaches and none are safe. Add one or two you clear comfortably.`;
  }
  if (reach === 0 && known.length >= 5) {
    return "Nothing on your list is a stretch. One ambitious pick costs little and might surprise you.";
  }
  return null;
}

/* ── Money ─────────────────────────────────────────────────────────────── */

/**
 * One semester's tuition in USD — half the published annual fee, which is how
 * the corpus's two-semester universities bill it. Rounded to the dollar.
 */
export function semesterTuition(uni: UniRow): number {
  return Math.round(uni.tuition.usd / 2);
}

/** `4200` → `$4,200`. Grouped by hand — `toLocaleString` is locale-dependent. */
export function usd(n: number): string {
  return `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

/** `6` → `6.0`, `6.5` → `6.5`. */
export function formatBand(n: number): string {
  return n.toFixed(1);
}

/* ── Careers ───────────────────────────────────────────────────────────── */

/** A `/job` plate a programme leads to, with its monthly USD pay by country. */
export interface CareerJob {
  id: string;
  name: string;
  href: string;
  pay: Partial<Record<string, number>>;
}

/**
 * ISCED code → the majors that carry it and the jobs they lead to. Built on
 * the server by `buildCareerIndex` (`careers.ts`), read here.
 */
export type CareerIndex = Record<
  string,
  { majors: { id: string; name: string }[]; jobs: CareerJob[] }
>;

export interface ProgramCareer {
  /** The university's own name for the programme. */
  name: string;
  /** The `/majors` plate it maps to, when it maps to one. */
  major: { id: string; name: string } | null;
  /** Its best-paid job *in this university's country*, when there is one. */
  top: { name: string; href: string; usd: number } | null;
}

/**
 * Every programme at one university, each with its best-paid job in that
 * university's country — highest first, unmapped programmes last.
 */
export function careersFor(uni: UniRow, index: CareerIndex): ProgramCareer[] {
  return uni.programs
    .map((p): ProgramCareer => {
      const entry = p.isced ? index[p.isced] : undefined;
      let top: ProgramCareer["top"] = null;
      for (const j of entry?.jobs ?? []) {
        const pay = j.pay[uni.country];
        if (typeof pay === "number" && (!top || pay > top.usd)) {
          top = { name: j.name, href: j.href, usd: pay };
        }
      }
      return { name: p.name, major: entry?.majors[0] ?? null, top };
    })
    .sort((a, b) => (b.top?.usd ?? -1) - (a.top?.usd ?? -1));
}

/** The single best-paid outcome at a university, or null when none maps. */
export function bestCareer(
  uni: UniRow,
  index: CareerIndex,
): { program: string; job: string; href: string; usd: number } | null {
  const first = careersFor(uni, index)[0];
  return first?.top ? { program: first.name, job: first.top.name, href: first.top.href, usd: first.top.usd } : null;
}

/* ── Mentor preview ────────────────────────────────────────────────────── */

/**
 * The scripted mentor used while there is no backend.
 *
 * Replies are general advice keyed on words in the message, never a claim
 * about a specific university — a fake mentor inventing a fact about Aalto is
 * worse than no mentor. The chat marks every reply from here as a preview.
 */
export function previewReply(text: string, uniName?: string): string {
  const t = text.toLowerCase();
  const where = uniName ? ` for ${uniName}` : "";
  /* Before the essay check: "recommendation letter" contains "letter". */
  if (/recommend|reference/.test(t)) {
    return "Ask your teachers now and give them a one-page summary of what you'd like them to mention. Six weeks is comfortable; two weeks is a favour.";
  }
  if (/essay|motivation|letter|statement/.test(t)) {
    return `Send me your draft${where} when you have one. I read for three things: a clear reason for this programme, one concrete story, and a last paragraph about what you'll do after. Most first drafts are too general, and that's normal.`;
  }
  if (/scholar|money|afford|cost|fund/.test(t)) {
    return `Scholarship deadlines are often earlier than the application deadline${where}. Check the university's funding page for its own date. We can look at your cost tab together.`;
  }
  if (/ielts|band|score/.test(t)) {
    return "If you're half a band short, book one more sitting early enough that the result arrives before the deadline, with a spare week. Your practice results will tell us which skill to work on.";
  }
  if (/visa/.test(t)) {
    return "The visa comes after the offer, so don't let it slow down your applications. Once an offer arrives we'll go through that country's steps together.";
  }
  if (/deadline|late|time|when/.test(t)) {
    return "Your timeline dates are working backwards from each deadline. If one is too tight, tell me which one and we'll decide together whether to push it to next intake.";
  }
  return `Got it. I'll look at this${where} and come back to you. Meanwhile, keep ticking the checklist so I can see where you are.`;
}
