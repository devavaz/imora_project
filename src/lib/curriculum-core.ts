/**
 * The curriculum contract — the one copy.
 *
 * Everything in this file is truth that more than one app depends on: the
 * shape of the curriculum, the shape of a quiz question, and what a lesson
 * pays. It lives under `src/lib` because that is the root the mobile app
 * aliases as `@shared` (imoramobile/metro.config.js), so the same declarations
 * are imported — never copied — by:
 *
 *   - this app's `data/courses/*` and the lesson-progress API route
 *   - imoramobile's `data/courses/types.ts` and `data/progress.ts`
 *
 * Before this file, `XP_PER_LESSON` was declared four times across three
 * repos, and one of them drifted: mobile paid 20 against the web's 25 under a
 * comment claiming they matched. Nothing could catch it — no shared import, so
 * no type error, no build failure. This file is what makes that class of bug
 * impossible rather than merely fixed.
 *
 * Rules, same as every `@shared` module:
 *   - **Zero imports.** No React, no fs, no db, no other lib file. React
 *     Native evaluates this file; anything impure breaks the other app.
 *   - Additions are fine; renames and removals need both repos typechecking
 *     in the same sitting.
 */

export type SkillKey = "start" | "mindset" | "listening" | "reading" | "writing" | "speaking";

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
}

export interface CurriculumSkill {
  key: SkillKey;
  title: string;
  blurb: string;
  courses: CurriculumCourse[];
}
