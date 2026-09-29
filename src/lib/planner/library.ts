/**
 * Every item the planner can schedule, and the rule for choosing between them.
 *
 * `rhythm.ts` says "this day wants 18 minutes of Reading drill". This module
 * answers with a real drill — and the answer is where most of the teaching
 * happens, because *which* drill is the difference between a plan and a queue.
 * Four things decide it, in this order of weight:
 *
 * 1. **The reader's weak question types.** Measured, per type, from their own
 *    sessions. A type they score 40% on is worth three of a type they score
 *    85% on. This was loaded, stored and never used by the old generator.
 * 2. **Interleaving.** The same question type twice in a row is blocked
 *    practice, which feels like learning and is not: the reader never has to
 *    work out *which* rule the question wants, which is the only thing the exam
 *    asks. The old generator walked the drill list in storage order, so every
 *    reading drill in a four-week plan was True/False/Not Given.
 * 3. **Expanding revisit.** A weak type comes back at roughly +2, +6 and +13
 *    days rather than once. One exposure to your worst type is not a fix.
 * 4. **A difficulty ramp**, and never scheduling something already finished.
 *
 * Deterministic throughout: same inputs, same plan. The only variation between
 * two readers with identical numbers is a seeded tie-break.
 */

import { SPEAKING_KINDS } from "@/data/drills/productive/kinds";
import { TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";
import type {
  CriterionBand,
  Difficulty,
  PlanCatalogLesson,
  PlanCatalogTest,
  PlanCompleted,
  PlanContentCatalog,
  Phase,
  Rung,
  Skill,
  TaskType,
  WeakType,
} from "./types";

/** One schedulable thing, normalised across five very different corpora. */
export interface PlanItem {
  /** Stable identity — the dedup key, and what `completed` is matched on. */
  key: string;
  title: string;
  href: string;
  type: TaskType;
  rung: Rung;
  minutes: number;
  count?: number;
  unit?: "questions" | "words" | "tasks";
  questionType?: string;
  criterion?: string;
  section?: number;
  isMock?: boolean;
  difficulty?: Difficulty | null;
  /** Grouping key for variety — the book, the deck, the course. */
  family?: string;
}

export interface PickRequest {
  rung: Rung;
  skill: TaskType;
  minutes: number;
  phase: Phase;
  /** 0-based study-day index — what spacing and interleaving are measured in. */
  dayIdx: number;
  /** Only items this returns true for are candidates — e.g. "passage 2 only". */
  accept?: (item: PlanItem) => boolean;
}

/** How many parts a paper needs before it counts as the whole thing. */
const FULL_PAPER: Record<Skill, number> = {
  reading: 3,
  listening: 4,
  writing: 2,
  speaking: 3,
};

const DIFFICULTY_FOR_PHASE: Record<Phase, Difficulty> = {
  diagnose: "easy",
  build: "medium",
  peak: "hard",
  taper: "medium",
};

/** Reading/listening drills have no authored length; difficulty stands in. */
function drillMinutes(skill: "reading" | "listening", d: Difficulty | null): number {
  const base = skill === "reading" ? 20 : 15;
  if (d === "easy") return base - 4;
  if (d === "hard") return base + 5;
  return base;
}

function testKey(skill: Skill, bookId: string, n: number, part?: number): string {
  // The same shape `aggregates/completed_tests` stores, so "already sat" is a
  // set lookup rather than a second vocabulary.
  return `${skill}:${bookId}/test-${n}:${part ? partActivity(skill, part) : "full"}`;
}

/** What the exam runner records for a restricted sitting. */
function partActivity(skill: Skill, part: number): string {
  if (skill === "reading") return `passage-${part}`;
  if (skill === "listening") return `section-${part}`;
  return `academic-task-${part}`;
}

function bookShort(title: string): string {
  return title.replace(/^Cambridge IELTS\s*/i, "Cambridge ").trim();
}

/**
 * Human label for a question type, e.g. `true_false_not_given` →
 * "True / False / Not Given". Written out because the coach line on a task is
 * the one place the reader is told *why* it is there, and "your weakest type
 * is true_false_not_given" is not a sentence anybody wrote on purpose.
 */
export function questionTypeLabel(skill: string, type: string): string {
  const table = skill === "listening" ? LISTENING_DRILL_TYPES : DRILL_TYPES;
  const hit = table.find((t) => t.type === type);
  if (hit) return hit.label;
  const writing = [...TASK1_TYPES, ...TASK2_TYPES].find((t) => t.slug === type);
  if (writing) return writing.label;
  const speaking = SPEAKING_KINDS.find((k) => k.slug === type);
  if (speaking) return speaking.label;
  return type.replace(/[_-]+/g, " ");
}

/** A tiny, stable string hash — the seeded tie-break, and nothing else. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * Criterion → the productive drill slugs that train it.
 *
 * The one place a graded band turns into a specific piece of practice. A
 * reader whose Coherence came back 5.5 should meet the cohesion rounds, not
 * another cue card; a reader marked down on Pronunciation should meet
 * shadowing and word stress. Without this the four criteria are a chart.
 */
const CRITERION_SPEAKING: Record<string, string[]> = {
  "Fluency & Coherence": ["rapid-fire", "extend-it"],
  "Lexical Resource": ["extend-it", "cue-card"],
  "Grammatical Range & Accuracy": ["extend-it", "cue-card"],
  Pronunciation: ["shadowing", "word-stress"],
};

/** Criterion → whether Task 1 or Task 2 is the better vehicle for it. */
const CRITERION_TASK: Record<string, 1 | 2> = {
  "Task Achievement": 1,
  "Task Response": 2,
  "Coherence & Cohesion": 2,
  "Lexical Resource": 2,
  "Grammatical Range & Accuracy": 2,
};

export interface LibraryInput {
  catalog?: PlanContentCatalog | null;
  weakTypes?: WeakType[];
  criteria?: CriterionBand[];
  completed?: PlanCompleted;
  seed?: string;
}

export class PlanLibrary {
  private pools = new Map<string, PlanItem[]>();
  private used = new Set<string>();
  /** questionType (or criterion / family) → last study day it appeared on. */
  private lastSeenDay = new Map<string, number>();
  private timesSeen = new Map<string, number>();
  private doneDrills: Set<string>;
  private doneTests: Set<string>;
  private doneLessons: Set<string>;
  /** 0 (worst) … 1 (fine) per `skill:type`, from the reader's own accuracy. */
  private weakness = new Map<string, number>();
  private weakCriteria: string[];
  private seed: string;
  /** Skills this library can actually answer for. */
  readonly available: Set<Skill>;

  constructor(input: LibraryInput) {
    this.seed = input.seed ?? "imora";
    this.doneDrills = new Set(input.completed?.drillIds ?? []);
    this.doneTests = new Set(input.completed?.testKeys ?? []);
    this.doneLessons = new Set(input.completed?.lessonKeys ?? []);

    for (const w of input.weakTypes ?? []) {
      if (!w || typeof w.type !== "string") continue;
      // 100% accurate → 0 need; 40% or worse → full need. Below 40 the signal
      // is the same message ("you cannot do this yet") and scaling further
      // only lets one catastrophic type eat the plan.
      const need = Math.max(0, Math.min(1, (85 - w.accuracy) / 45));
      this.weakness.set(`${w.skill}:${w.type}`, need);
    }
    this.weakCriteria = [...(input.criteria ?? [])]
      .filter((c) => c && typeof c.name === "string" && typeof c.band === "number")
      .sort((a, b) => a.band - b.band)
      .map((c) => c.name);

    this.build(input.catalog ?? null);
    this.available = new Set(
      (["reading", "listening", "writing", "speaking"] as Skill[]).filter((s) =>
        (["study", "drill", "section", "paper", "produce"] as Rung[]).some(
          (r) => (this.pools.get(`${s}:${r}`) ?? []).length > 0,
        ),
      ),
    );
  }

  private put(skill: TaskType, rung: Rung, items: PlanItem[]): void {
    if (items.length === 0) return;
    this.pools.set(`${skill}:${rung}`, items);
  }

  // ── Pools ─────────────────────────────────────────────────────────────────

  private build(catalog: PlanContentCatalog | null): void {
    const tests = catalog?.tests ?? [];
    this.buildObjective(catalog, tests);
    this.buildWriting(tests);
    this.buildSpeaking(tests);
    this.buildLessons(catalog?.lessons ?? []);
    this.buildVocab();
  }

  private buildObjective(catalog: PlanContentCatalog | null, tests: PlanCatalogTest[]): void {
    for (const skill of ["reading", "listening"] as const) {
      const drills = (skill === "reading" ? catalog?.readingDrills : catalog?.listeningDrills) ?? [];
      this.put(
        skill,
        "drill",
        drills.map((d) => ({
          key: `drill:${d.id}`,
          title:
            skill === "listening"
              ? `Listening${d.section ? ` S${d.section}` : ""}: ${d.title || d.label}`
              : `${d.label}: ${d.title || "practice set"}`,
          href:
            skill === "listening"
              ? `/drills/${d.slug}?skill=listening&id=${encodeURIComponent(d.id)}`
              : `/drills/${d.slug}?id=${encodeURIComponent(d.id)}&source=daily`,
          type: skill,
          rung: "drill" as const,
          minutes: drillMinutes(skill, d.difficulty),
          count: 5,
          unit: "questions" as const,
          questionType: d.questionType,
          difficulty: d.difficulty,
          section: d.section,
          family: d.questionType,
        })),
      );

      const withPaper = tests.filter((t) => (t.parts[skill] ?? []).length > 0);
      const partMinutes = skill === "reading" ? 20 : 12;
      const partCount = skill === "reading" ? 13 : 10;
      this.put(
        skill,
        "section",
        withPaper.flatMap((t) =>
          (t.parts[skill] ?? []).map((p) => ({
            key: testKey(skill, t.bookId, t.testNumber, p),
            title: `${bookShort(t.bookTitle)} Test ${t.testNumber} · ${
              skill === "reading" ? `Passage ${p}` : `Section ${p}`
            }`,
            href: `/tests/${skill}/${t.bookId}/${t.testNumber}?part=${p}`,
            type: skill,
            rung: "section" as const,
            minutes: partMinutes,
            count: partCount,
            unit: "questions" as const,
            section: p,
            family: t.bookId,
          })),
        ),
      );

      // A "full paper" has to be the whole paper. Three books on the shelf
      // carry a Listening section or two and nothing else; sitting those under
      // an exam clock and calling it a rehearsal teaches the wrong thing about
      // how long the paper is.
      this.put(
        skill,
        "paper",
        withPaper
          .filter((t) => (t.parts[skill] ?? []).length >= FULL_PAPER[skill])
          .map((t) => ({
          key: testKey(skill, t.bookId, t.testNumber),
          title: `${bookShort(t.bookTitle)} · Test ${t.testNumber}`,
          href: `/tests/${skill}/${t.bookId}/${t.testNumber}`,
          type: skill,
          rung: "paper" as const,
          minutes: skill === "reading" ? 60 : 40,
          count: 40,
          unit: "questions" as const,
          isMock: true,
          family: t.bookId,
        })),
      );
    }
  }

  private buildWriting(tests: PlanCatalogTest[]): void {
    // The type decks: one move of one question type, instantly checked. Twelve
    // of them, and the hub already organises the paper this way — "I'm bad at
    // process diagrams" is how a candidate thinks about Writing.
    const types = [...TASK1_TYPES, ...TASK2_TYPES];
    this.put(
      "writing",
      "drill",
      types.map((t) => ({
        key: `writing-type:${t.task}:${t.slug}`,
        title: `Task ${t.task} · ${t.label}`,
        href: `/drills/writing/task-${t.task}/${t.slug}`,
        type: "writing" as const,
        rung: "drill" as const,
        minutes: Math.max(6, t.minutes),
        count: 1,
        unit: "tasks" as const,
        criterion: t.criterion,
        questionType: t.slug,
        family: `task-${t.task}`,
      })),
    );

    const withWriting = tests.filter((t) => (t.parts.writing ?? []).length > 0);
    this.put(
      "writing",
      "produce",
      withWriting.flatMap((t) =>
        (t.parts.writing ?? [])
          .filter((p) => p === 1 || p === 2)
          .map((p) => ({
            key: testKey("writing", t.bookId, t.testNumber, p),
            title: `${bookShort(t.bookTitle)} Test ${t.testNumber} · Writing Task ${p}`,
            href: `/tests/writing/${t.bookId}/${t.testNumber}?part=${p}`,
            type: "writing" as const,
            rung: "produce" as const,
            minutes: p === 1 ? 20 : 40,
            count: 1,
            unit: "tasks" as const,
            criterion: p === 1 ? "Task Achievement" : "Task Response",
            family: `task-${p}`,
          })),
      ),
    );
  }

  private buildSpeaking(tests: PlanCatalogTest[]): void {
    this.put(
      "speaking",
      "drill",
      // Only the Speaking room is still practised; it is the daily
      // Challenge's Speaking step, and the other speaking kinds were retired
      // with /drills/speaking.
      SPEAKING_KINDS.filter((k) => k.slug === "examiner-room").map((k) => ({
        key: `speaking-kind:${k.slug}`,
        title: k.label,
        href: "/roadmap?open=speaking",
        type: "speaking" as const,
        rung: "drill" as const,
        minutes: Math.max(3, k.minutes),
        count: 1,
        unit: "tasks" as const,
        criterion: k.criterion,
        questionType: k.slug,
        family: k.part ?? "speaking",
      })),
    );

    const withSpeaking = tests.filter((t) => (t.parts.speaking ?? []).length > 0);
    this.put(
      "speaking",
      "produce",
      withSpeaking.map((t) => ({
        key: testKey("speaking", t.bookId, t.testNumber),
        title: `${bookShort(t.bookTitle)} Test ${t.testNumber} · Speaking, graded`,
        href: `/tests/speaking?book=${t.bookId}&test=${t.testNumber}`,
        type: "speaking" as const,
        rung: "produce" as const,
        minutes: 12,
        count: 1,
        unit: "tasks" as const,
        criterion: "All four criteria",
        family: t.bookId,
      })),
    );
  }

  private buildLessons(lessons: PlanCatalogLesson[]): void {
    for (const skill of ["reading", "listening", "writing", "speaking"] as Skill[]) {
      const mine = lessons
        .filter((l) => l.skill === skill)
        .sort((a, b) => (a.family === b.family ? a.order - b.order : a.family === "roadmap" ? -1 : 1));
      this.put(
        skill,
        "study",
        mine.map((l) => ({
          key: `lesson:${l.key}`,
          title: l.family === "roadmap" ? `Challenge: ${l.title}` : l.title,
          href: l.href,
          type: skill,
          rung: "study" as const,
          minutes: Math.max(5, l.minutes),
          count: 1,
          unit: "tasks" as const,
          // Naming the criterion a lesson moves is what puts it in front of the
          // reader whose band on that criterion came back low — otherwise the
          // road competes with the course shelf on nothing but recency and
          // loses most weeks.
          ...(l.criterion ? { criterion: l.criterion } : {}),
          family: l.family,
        })),
      );
    }
  }

  private buildVocab(): void {
    this.put("vocab", "vocab", [
      {
        key: "vocab:new",
        title: "Learn 20 new words",
        href: "/vocabulary",
        type: "vocab",
        rung: "vocab",
        minutes: 10,
        count: 20,
        unit: "words",
        family: "vocab-new",
      },
      {
        key: "vocab:review",
        title: "Review words due today",
        href: "/vocabulary/review",
        type: "vocab",
        rung: "vocab",
        minutes: 8,
        count: 20,
        unit: "words",
        family: "vocab-review",
      },
    ]);
  }

  // ── Selection ─────────────────────────────────────────────────────────────

  /** Has this pool anything at all? */
  has(skill: TaskType, rung: Rung): boolean {
    return (this.pools.get(`${skill}:${rung}`) ?? []).length > 0;
  }

  /** The first rung in `order` this library can answer for. */
  resolveRung(skill: TaskType, order: Rung[]): Rung | null {
    for (const r of order) if (this.has(skill, r)) return r;
    return null;
  }

  private isDone(item: PlanItem): boolean {
    if (item.key.startsWith("drill:")) return this.doneDrills.has(item.key.slice(6));
    if (item.key.startsWith("lesson:")) return this.doneLessons.has(item.key.slice(7));
    if (item.rung === "paper" || item.rung === "section" || item.rung === "produce") {
      return this.doneTests.has(item.key);
    }
    return false;
  }

  /** Weakness 0–1 for this item's question type, or 0 when it has none. */
  private needFor(item: PlanItem): number {
    if (item.questionType && (item.type === "reading" || item.type === "listening")) {
      return this.weakness.get(`${item.type}:${item.questionType}`) ?? 0;
    }
    if (item.criterion) {
      const at = this.weakCriteria.indexOf(item.criterion);
      if (at === 0) return 1;
      if (at === 1) return 0.6;
      if (at > 1) return 0.25;
    }
    return 0;
  }

  /**
   * How much a repeat of this variety costs today.
   *
   * Two same-type days in a row is the blocked practice this whole scoring
   * function exists to break up; three days apart is free. A *weak* type gets
   * the sign flipped at the expanding-revisit offsets, so it comes back on
   * purpose rather than by accident.
   */
  private spacing(varietyKey: string, dayIdx: number, need: number): number {
    const last = this.lastSeenDay.get(varietyKey);
    if (last === undefined) return need > 0 ? 8 : 4; // unseen is worth meeting
    const gap = dayIdx - last;
    const seen = this.timesSeen.get(varietyKey) ?? 1;
    if (need > 0.35) {
      const targets = [2, 6, 13, 21];
      const want = targets[Math.min(seen - 1, targets.length - 1)];
      const off = Math.abs(gap - want);
      if (off <= 1) return 20 * need;
      if (off <= 3) return 8 * need;
    }
    // Big enough that nothing outweighs it. A −22 nudge is fine while the pool
    // is deep, but Speaking has five drills and a twelve-week plan has sixty
    // days: once every item has been used once they all carry the same
    // "already used" penalty, it cancels out, and a two-point difference
    // somewhere else decides — which is how `rapid-fire` landed on two
    // consecutive days. Repeating an item later is right; repeating it
    // tomorrow is the blocked practice this whole function exists to prevent.
    if (gap <= 0) return -200;
    if (gap === 1) return -120;
    if (gap === 2) return -12;
    return 0;
  }

  /**
   * Pick the best item for this slot, or null when the pool is empty.
   *
   * Never throws and never returns a placeholder: a caller that gets null
   * simply leaves the slot unfilled, which is the honest outcome when a
   * corpus is missing.
   */
  pick(req: PickRequest): PlanItem | null {
    const pool = this.pools.get(`${req.skill}:${req.rung}`);
    if (!pool || pool.length === 0) return null;

    const wantDifficulty = DIFFICULTY_FOR_PHASE[req.phase];
    let best: PlanItem | null = null;
    let bestScore = -Infinity;

    for (const item of pool) {
      if (req.accept && !req.accept(item)) continue;
      let s = 0;
      const need = this.needFor(item);

      // 1. Weak spots first, and by a margin that actually moves the choice —
      //    but with **saturation**. A flat weakness bonus makes the worst type
      //    win every contest it enters, and over eight weeks that produced a
      //    listening plan made of twelve map-labelling drills and nothing
      //    else. The reader has one weak type and twelve types on the paper;
      //    the third helping of the weak one is worth much less than the
      //    first, and the exam still asks the other eleven.
      const variety = item.family ?? item.questionType ?? item.key;
      const servings = this.timesSeen.get(variety) ?? 0;
      s += (need * 34) / (1 + servings * 0.9);

      // 2/3. Interleaving and expanding revisit.
      s += this.spacing(variety, req.dayIdx, need);

      // A second helping of the same *book* in two days reads as a rut even
      // when the passage differs.
      if (item.family && item.family !== variety) {
        const lastBook = this.lastSeenDay.get(`fam:${item.family}`);
        if (lastBook !== undefined && req.dayIdx - lastBook <= 1) s -= 6;
      }

      // 4. Already used in this plan, or already finished before it.
      //
      // The ladder matters: finishing beats everything. Handing a reader a
      // lesson they have read, or a drill they have done, to avoid repeating a
      // *category* two days running is the wrong trade in every direction —
      // so `done` outranks even the back-to-back guard below it, while `used`
      // sits under it so fresh content still wins over a recent repeat.
      if (this.used.has(item.key)) s -= 150;
      if (this.isDone(item)) s -= 300;

      // Difficulty ramp — a nudge, not a filter: a pool with no hard drills of
      // the type the reader needs must still hand back the type they need.
      if (item.difficulty) s += item.difficulty === wantDifficulty ? 7 : -2;

      // Fit to the slot. Overrunning is worse than underrunning: a day that
      // wanted 18 minutes and got 40 has silently become a different plan.
      const over = item.minutes - req.minutes;
      s -= over > 0 ? over * 1.1 : Math.abs(over) * 0.5;

      // Deterministic tie-break.
      s += hash(`${this.seed}:${item.key}`) * 3;

      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }

    if (!best) return null;
    this.used.add(best.key);
    const variety = best.family ?? best.questionType ?? best.key;
    this.lastSeenDay.set(variety, req.dayIdx);
    this.timesSeen.set(variety, (this.timesSeen.get(variety) ?? 0) + 1);
    if (best.family) this.lastSeenDay.set(`fam:${best.family}`, req.dayIdx);
    return best;
  }

  /**
   * The day's vocabulary card.
   *
   * Not run through `pick`, because the rule is a sequence rather than a
   * contest: there is nothing to review until words have been met, so the
   * first week adds them and the rest reviews what is due, topping up every
   * fifth day. Ten minutes, every single day, is the cheapest band in the
   * product and the one thing the old generator dropped entirely from a Light
   * plan — vocab sat at a slot index a three-task day never reached.
   */
  pickVocab(dayIdx: number, minutes: number): PlanItem | null {
    const pool = this.pools.get("vocab:vocab") ?? [];
    if (pool.length === 0) return null;
    const learn = dayIdx < 4 || dayIdx % 5 === 0;
    const item = pool.find((p) => p.key === (learn ? "vocab:new" : "vocab:review")) ?? pool[0];
    return { ...item, minutes: Math.max(5, Math.min(minutes, 15)) };
  }

  /** What the reader is worst at, worst first — used for the headline. */
  weakestTypeLabel(skill: Skill): string | null {
    let worst: { type: string; need: number } | null = null;
    for (const [key, need] of this.weakness) {
      const [s, type] = key.split(":");
      if (s !== skill) continue;
      if (!worst || need > worst.need) worst = { type, need };
    }
    return worst && worst.need > 0.2 ? questionTypeLabel(skill, worst.type) : null;
  }

  /** Weakness 0–1 for one skill/type pair, for the coach line. */
  needForType(skill: string, type: string): number {
    return this.weakness.get(`${skill}:${type}`) ?? 0;
  }

  /** The reader's lowest graded criterion, when one has been graded. */
  weakestCriterion(): string | null {
    return this.weakCriteria[0] ?? null;
  }

  /** Which speaking drills train a criterion — exposed for the reason line. */
  static speakingFor(criterion: string): string[] {
    return CRITERION_SPEAKING[criterion] ?? [];
  }

  /** Which writing task a criterion is best trained through. */
  static taskFor(criterion: string): 1 | 2 {
    return CRITERION_TASK[criterion] ?? 2;
  }
}
