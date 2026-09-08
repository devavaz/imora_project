/**
 * Server-side lookup for every lesson surface that can pay XP.
 *
 * An XP award must never trust the client for *what* was completed: the route
 * resolves the ids against the real content, and a lesson that does not exist —
 * or exists but has no body yet — pays nothing. Each kind also reports the
 * study minutes it declares, which is what the home study graph credits.
 *
 * Server-only: `curriculum` reads MDX bodies off disk.
 */

import { getViewerLesson } from "@/data/courses/ielts-curriculum.server";
import { findAdmissionLesson, isLessonPublished } from "@/data/admission/packages";
import { readCurriculumBody } from "@/data/curriculum/bodies.server";
import { readCurriculumPractice } from "@/data/curriculum/practice.server";
import { NODES } from "@/app/grammar/nodes";
import { LESSONS as GRAMMAR_LESSONS } from "@/app/general/grammar/grammar-data";
import {
  courseLessonKey,
  curriculumLessonKey,
  grammarLessonKey,
  packageLessonKey,
  type LessonKind,
} from "@/lib/lessons/keys";

/** Minutes a lesson claims when its content does not declare any. */
const CURRICULUM_MINUTES = 8;
/** The Road is three drills, not an article. */
const GRAMMAR_MINUTES = 5;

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
   * The node id, for the `/grammar` access check. The free set there is by
   * node, not by position — level is device-local and the three roads start in
   * different places — so `index` cannot answer that question.
   */
  nodeId?: string;
  /**
   * `"checkpoint"` for the chapter-closing sittings, `"lesson"` otherwise.
   * The `/grammar` free check needs it — checkpoints are open to everyone —
   * and passing only `nodeId` silently answered "not free" for every one.
   */
  nodeKind?: string;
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
  nodeId?: unknown;
  lessonId?: unknown;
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

  if (kind === "curriculum") {
    const nodeId = str(ids.nodeId);
    const node = NODES.find((n) => n.id === nodeId);
    if (!node) return null;
    // A checkpoint has **no body, by design** — it deals mixed practice drawn
    // from the lessons above it, so there is no `lessons/<id>.mdx` to read and
    // there never will be. Requiring one here rejected every checkpoint the
    // reader finished: the route answered 400, the optimistic XP was rolled
    // back, and only the device's own `localStore.markDone` survived, so the
    // chapter read as unfinished on every other device. Placeholder *lessons*
    // are still nothing to be paid for.
    const isCheckpoint = node.kind === "checkpoint";
    if (!isCheckpoint && !readCurriculumBody(node.id)) return null;
    return {
      kind,
      key: curriculumLessonKey(node.id),
      title: node.title,
      minutes: CURRICULUM_MINUTES,
      index: NODES.indexOf(node),
      nodeId: node.id,
      nodeKind: node.kind ?? "lesson",
      // A checkpoint *is* practice — it is nothing but exercises — so it can
      // claim the flawless bonus the same way a lesson's own set can.
      hasPractice: isCheckpoint || readCurriculumPractice(node.id).length > 0,
    };
  }

  const lessonId = str(ids.lessonId);
  const index = GRAMMAR_LESSONS.findIndex((l) => l.id === lessonId);
  if (index < 0) return null;
  return {
    kind,
    key: grammarLessonKey(lessonId),
    title: GRAMMAR_LESSONS[index].title,
    minutes: GRAMMAR_MINUTES,
    index,
    hasPractice: false,
  };
}
