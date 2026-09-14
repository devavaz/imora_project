/**
 * The curriculum contract — the one copy.
 *
 * Everything in this file is truth that more than one part of the app depends
 * on: the shape of the curriculum, the shape of a quiz question, and what a
 * lesson pays. `data/courses/*` and the lesson-progress API route import these
 * declarations rather than restating them.
 *
 * `XP_PER_LESSON` was once declared four times and drifted — one copy paid 20
 * against another's 25, under a comment claiming they matched. Nothing could
 * catch it: no shared import, so no type error and no build failure. One
 * declaration is what makes that class of bug impossible rather than fixed.
 *
 * **Zero imports.** No React, no fs, no db, no other lib file — this is a
 * contract, and a contract that reaches for I/O stops being one.
 */

export type SkillKey =
  | "start"
  | "mindset"
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  /**
   * Non-IELTS subject section (university software-engineering class). It is
   * `internal` while it is being written, so it never reaches this union's
   * other consumers through the published curriculum — see `CurriculumSkill`.
   */
  | "software"
  /**
   * Choosing a field, a major and a job — the "Choose" step of the product,
   * which has had tools (`/kasb`, `/majors`) and no teaching since it shipped.
   * The section is declared here before it has courses on purpose: the
   * category that carries it is drawn from `CATEGORY_META`, not from what Neon
   * happens to hold, so the shelf lights up on the first seed with no code
   * change. See `src/data/courses/categories.ts`.
   */
  | "career";

/** XP granted the first time a curriculum lesson is completed. */
export const XP_PER_LESSON = 25;

/** A single quiz question embedded in a lesson. */
export interface LessonQuizQuestion {
  q: string;
  choices: string[];
  /** 0-based index of the correct choice. */
  answer: number;
  explanation?: string;
}

export interface CurriculumLesson {
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  /** Optional knowledge-check questions shown at the foot of the lesson. */
  quiz?: LessonQuizQuestion[];
}

export interface CurriculumCourse {
  slug: string;
  title: string;
  blurb: string;
  lessons: CurriculumLesson[];
  /**
   * Language the course is written in, when it is not English. Set at design
   * time by the generator pipeline and carried through to Neon, so a reader
   * gets a course's own language in the chrome around it (the provenance
   * modal), not just in its prose.
   */
  lang?: "uz";
  /**
   * The subject a course teaches, when it is not IELTS. The generator pipeline
   * swaps its whole factual contract on this field (`scripts/courses/subjects.mjs`):
   * an unset value means IELTS Academic, which is what every course was before
   * the software-engineering class existed.
   */
  subject?: string;
}

export interface CurriculumSkill {
  key: SkillKey;
  title: string;
  blurb: string;
  courses: CurriculumCourse[];
  /**
   * Not published. `scripts/courses/seed-curriculum.mjs` splits the authoring file on
   * this flag: internal sections go to the Neon doc `curriculum/internal` and
   * everything else to `curriculum/ielts`.
   *
   * That split is the isolation, not a UI check. `curriculum/ielts` is what
   * the public `/api/curriculum` reads, so a section marked internal cannot
   * leak through it by being forgotten in one more `if`. The website adds
   * the internal doc back for an admin session only
   * (`ielts-curriculum.server.ts`).
   */
  internal?: boolean;
}
