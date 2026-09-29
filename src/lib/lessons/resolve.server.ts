/**
 * Server-side lookup for every lesson surface that can pay XP.
 *
 * An XP award must never trust the client for *what* was completed: the route
 * resolves the ids against the real content, and a lesson that does not exist —
 * or exists but has no body yet — pays nothing. Each kind also reports the
 * study minutes it declares, which is what the home study graph credits.
 *
 * Server-only: `roadmap` opens the unit through its content loader.
 */

import { getViewerLesson } from "@/data/courses/ielts-curriculum.server";
import { findAdmissionLesson, isLessonPublished } from "@/data/admission/packages";
import { getRoadmapUnit } from "@/lib/content/roadmap";
import { ROADMAP_STEPS } from "@/lib/roadmap/types";
import {
  courseLessonKey,
  packageLessonKey,
  roadmapLessonKey,
  type LessonKind,
} from "@/lib/lessons/keys";

export interface ResolvedLesson {
  kind: LessonKind;
  key: string;
  title: string;
  minutes: number;
  /**
   * Position in its own container, when the surface gates by index
   * (free samples). -1 when the kind has no such rule.
   */
  index: number;
  /** Package slug, for the admission access check. */
  packageSlug?: string;
  /**
   * This lesson ends in exercises. Only such a lesson can claim the practice
   * bonus — otherwise "I answered everything perfectly" is claimable by a
   * lesson that asked nothing.
   */
  hasPractice: boolean;
}

export interface LessonIds {
  skill?: unknown;
  course?: unknown;
  lesson?: unknown;
  packageId?: unknown;
  lessonSlug?: unknown;
  unitId?: unknown;
  step?: unknown;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

/** Null when the ids name nothing openable. */
export async function resolveLesson(
  kind: LessonKind,
  ids: LessonIds,
): Promise<ResolvedLesson | null> {
  if (kind === "course") {
    const skill = str(ids.skill);
    const course = str(ids.course);
    const lesson = str(ids.lesson);
    if (!skill || !course || !lesson) return null;
    const found = await getViewerLesson(skill, course, lesson);
    if (!found) return null;
    return {
      kind,
      key: courseLessonKey(skill, course, lesson),
      title: found.lesson.title,
      minutes: Number(found.lesson.minutes) || 0,
      index: -1,
      hasPractice: false,
    };
  }

  if (kind === "package") {
    const packageSlug = str(ids.packageId);
    const lessonSlug = str(ids.lessonSlug);
    if (!packageSlug || !lessonSlug) return null;
    const found = findAdmissionLesson(packageSlug, lessonSlug);
    // An unwritten lesson is not a lesson — it renders as "coming soon".
    if (!found || !isLessonPublished(found.lesson)) return null;
    return {
      kind,
      key: packageLessonKey(packageSlug, lessonSlug),
      title: found.lesson.title,
      minutes: Number(found.lesson.minutes) || 0,
      index: found.index,
      packageSlug,
      hasPractice: false,
    };
  }

  const unitId = str(ids.unitId);
  const step = ROADMAP_STEPS.find((s) => s.slug === str(ids.step));
  if (!unitId || !step) return null;
  const unit = await getRoadmapUnit(unitId);
  if (!unit) return null;
  return {
    kind,
    key: roadmapLessonKey(unit.id, step.slug),
    title: `${unit.title} · ${step.title}`,
    minutes: step.minutes,
    index: -1,
    // Each step reports its own score on its own card; there is no
    // "flawless" claim for a roadmap step to make.
    hasPractice: false,
  };
}
