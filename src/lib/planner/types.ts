/**
 * The planner's contract — every type the generator, the library, the rhythm
 * and the UI agree on. Zero imports, so a client component can hold it.
 *
 * It lives apart from `plan.ts` because the generator is now three modules
 * that each need these names: `rhythm.ts` decides what a day asks for,
 * `library.ts` decides which real item answers, and `plan.ts` joins them. A
 * type declared in any one of those and imported by the other two is a cycle.
 */

export type Skill = "listening" | "reading" | "writing" | "speaking";
export type TaskType = Skill | "vocab";
export type Phase = "diagnose" | "build" | "peak" | "taper";
export type Intensity = "light" | "standard" | "intense";
export type Difficulty = "easy" | "medium" | "hard";

/**
 * What a slot on a day asks the library for — the ladder a skill is climbed by.
 *
 * The old generator had two shapes, "full mock" and "everything else", which
 * is why a Light reader's Monday was two hours of Cambridge papers and why a
 * lesson never appeared in a plan at all. These six are the real rungs, and
 * the mix across them is what changes with the phase:
 *
 *   study    a lesson — a Roadmap step or a course lesson. Learn the thing.
 *   drill    one question type, one group, instant key. Apply it.
 *   section  one real passage / section / task, timed. Apply it under pressure.
 *   paper    the whole paper, exam conditions. The rehearsal.
 *   produce  a written or spoken answer that gets graded. The only rung that
 *            can move Writing and Speaking, which no key can score.
 *   vocab    spaced review. Small, daily, and the cheapest band there is.
 */
export type Rung = "study" | "drill" | "section" | "paper" | "produce" | "vocab";

export interface PlanTask {
  id: string;
  title: string;
  type: TaskType;
  count?: number;
  unit?: "questions" | "words" | "tasks";
  timeEstimate: string;
  href: string;
  /** Why this task is on the path (band-gap coach line). */
  reason?: string;
  phase?: Phase;
  /** Estimated minutes for packing. */
  minutes?: number;
  /** True when this is a full timed mock test (not a drill). */
  isMock?: boolean;
  /** Listening section number (1–4) or reading passage number (1–3). */
  section?: number;
  /** User has marked this task complete. */
  done?: boolean;
  /** Which rung of the ladder this task is. Absent on hand-added tasks. */
  rung?: Rung;
  /** Reading/listening question type, when the task drills exactly one. */
  questionType?: string;
  /** IELTS criterion a writing/speaking task moves. */
  criterion?: string;
  /**
   * Added by the reader rather than generated. Survives a regenerate — see
   * `mergePlans`. Hand-added tasks carry it; generated ones never do.
   */
  custom?: boolean;
  /**
   * A personal to-do ("Gym", "Get up") rather than practice: drawn with the
   * one to-do icon on the neutral card, and tapping it never opens a drill.
   * Only hand-added tasks carry it. `type` stays a real skill, so everything
   * keyed by skill keeps working without a sixth case.
   */
  todo?: boolean;
  /**
   * When on its day the task is planned to start, local `HH:mm`. Set from the
   * week's start time when the week is built, and moved by dragging it on the
   * day planner's timeline. Absent means "some time that day" — it waits in
   * the timeline's Up next list rather than being given a time nobody chose.
   */
  at?: string;
}

export interface PlanConfig {
  targetBand: number | null;
  examDate: string | null;
  includeWeekends: boolean;
  intensity: Intensity;
  startDate: string;
  /** Plan length in weeks (derived from exam date). */
  weeks: number;
  /** Daily study budget in minutes. */
  dailyMinutes?: number;
  /**
   * The weekdays this reader actually studies, Luxon-style (1 = Monday).
   *
   * `includeWeekends` was the whole availability model and it has exactly two
   * answers, neither of which is "Tuesday, Thursday and Sunday" — the shape a
   * working adult's week actually has. It stays in the config and stays
   * honoured, because thousands of stored plans carry it and the toggle is
   * still the fastest way to say "weekdays"; this is the finer control, and
   * when both are present this one wins.
   */
  studyWeekdays?: number[];
  version?: number;
  /**
   * The answers to "Plan my week", when the plan was built from them. Stored
   * so the dialog reopens holding what the reader last chose.
   */
  week?: WeekSetup;
}

/**
 * What a reader asks for when they plan a week: four answers, not a strategy.
 *
 * The week is always seven days, the first five for practice and the last two
 * for a full mock each. The reader only says how many Listening and Reading
 * drills they want, and which Listening sections and Reading passages to
 * practise on their own — "Section 4 and Passage 3" is how a student names
 * what they find hard.
 */
export interface WeekSetup {
  /** Listening drills on each practice day. */
  listeningDrills: number;
  /** Reading drills on each practice day. */
  readingDrills: number;
  /** Listening sections (1–4) to practise one at a time, timed. */
  listeningSections: number[];
  /** Reading passages (1–3) to practise one at a time, timed. */
  readingPassages: number[];
  /** Ten minutes of vocabulary every day. */
  vocab: boolean;
  /**
   * When the reader sits down to study, local `HH:mm`. Each day's tasks are
   * laid end to end from here, so the day planner's timeline has real times
   * to draw instead of a list.
   */
  startTime: string;
}

export type TaskMap = Record<string, PlanTask[]>;

// ── Catalog ─────────────────────────────────────────────────────────────────

/** One full book test, with the papers it actually carries. */
export interface PlanCatalogTest {
  bookId: string;
  bookTitle: string;
  testNumber: number;
  /**
   * The part numbers of each paper that are actually **answerable** in this
   * test — empty when the book does not carry that paper, or carries it as a
   * stub.
   *
   * Three separate facts live in this one field, each of which produced a dead
   * end before it did:
   *
   * 1. **Not every test has every paper.** 53 of the 206 on the shelf have no
   *    Reading, and `gold-1` has 45 tests carrying Listening alone. The old
   *    generator assumed four papers per test and minted "Reading: Gold 1
   *    Test 37" links into books that never had them.
   * 2. **Not every paper that is present is finished.** Three reading-first
   *    books carry 80 listening sections with no questions in them and 40
   *    writing tasks with an empty prompt — a page that opens and cannot be
   *    answered, which is worse than a link that 404s.
   * 3. **Parts are positional.** `?part=2` means the second passage, so a
   *    count cannot express "task 2 is fine but task 1 was never typed up".
   *    The numbers themselves can.
   */
  parts: Record<Skill, number[]>;
}

/** One drill with its deep-link id and everything selection needs. */
export interface PlanCatalogDrill {
  id: string;
  slug: string;
  label: string;
  title: string;
  /** The question type — the axis weak-spot targeting runs on. */
  questionType: string;
  difficulty: Difficulty | null;
  /** Listening only: which section of the paper it imitates (1–4). */
  section?: number;
}

/** One lesson: a Roadmap step or a course lesson. */
export interface PlanCatalogLesson {
  /** `profiles.courseProgress` key — how "already read" is known. */
  key: string;
  href: string;
  title: string;
  minutes: number;
  /** The skill it serves. */
  skill: Skill;
  /** Position in its own sequence, so "the next one" is answerable. */
  order: number;
  /** `roadmap` steps are the road; `course` lessons are the shelf. */
  family: "roadmap" | "course";
  /** The IELTS criterion this lesson moves, when it moves one in particular. */
  criterion?: string;
}

/**
 * Content for the planner. Loaded from the Cambridge shelf, the drill corpus,
 * the listening manifest and the lesson curriculum.
 * When empty/missing, generatePlan falls back to a small static seed.
 */
export interface PlanContentCatalog {
  tests: PlanCatalogTest[];
  readingDrills: PlanCatalogDrill[];
  listeningDrills: PlanCatalogDrill[];
  lessons: PlanCatalogLesson[];
}

// ── Signals ─────────────────────────────────────────────────────────────────

/** A question type the reader is measurably worse at. */
export interface WeakType {
  skill: "reading" | "listening";
  type: string;
  /** 0–100. */
  accuracy: number;
  attempts: number;
}

/** A graded criterion band from a writing or speaking sitting. */
export interface CriterionBand {
  name: string;
  band: number;
}

/** What the reader has already finished — never scheduled twice. */
export interface PlanCompleted {
  /** Drill uuids. */
  drillIds?: string[];
  /** `${module}:${source}:${activity_type}` keys from `completed_tests`. */
  testKeys?: string[];
  /** `courseProgress` keys. */
  lessonKeys?: string[];
}

/** Extra signals from profile + aggregates (all optional). */
export interface PlanContext {
  skillBands?: Partial<Record<Skill, number | null>>;
  focusSkills?: Skill[];
  /** Question types the reader is measurably worse at, worst first. */
  weakTypes?: WeakType[];
  /** Graded writing/speaking criteria — the only per-criterion signal there is. */
  criteria?: CriterionBand[];
  currentBand?: number | null;
  /** Per-skill bands from a previous official sitting, when one is on file. */
  lastTest?: Partial<Record<Skill, number>> | null;
  dailyMinutes?: number;
  /** Real books + drills + lessons; prefer over hardcoded pools. */
  catalog?: PlanContentCatalog;
  /** What is already done. */
  completed?: PlanCompleted;
  /**
   * Stable per-reader seed. The generator is deterministic, so two readers
   * with identical bands would otherwise get a byte-identical plan; this is
   * what varies the tie-breaks without making a regenerate unreproducible.
   */
  seed?: string;
}
