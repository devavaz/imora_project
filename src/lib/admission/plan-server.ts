/**
 * Server half of the admission plan: what the library asks a reader to do, and
 * how far through it they are.
 *
 * **Server-only.** It reaches `data/admission/bodies`, so nothing here may be
 * imported from a client component — the browser must never receive paid text.
 * The shared, pure half is `lib/admission/plan-items`.
 *
 * Everything here is async because `bodies` loads one package at a time. That
 * is the point: `computePlanStats` walks only the packages a reader has
 * actually started, so counting one person's ticks now opens one or two
 * packages instead of all thirty.
 */

import { packageBodies } from "@/data/admission/bodies";
import {
  ADMISSION_PACKAGES,
  findAdmissionPackage,
  isLessonPublished,
  type AdmissionPackage,
} from "@/data/admission/packages";
import { lessonActionItems, planItemKey, type PlanActionItem } from "./plan-items";

/** Where one user's ticks live: `profiles/{uid}/admission/plan`. */
export const PLAN_COLLECTION = "admission";
export const PLAN_DOC = "plan";

export interface PackageProgress {
  done: number;
  total: number;
}

export interface PlanDoc {
  /** `<pkg>/<lesson>#<id>` → true. Only ticked items are stored. */
  items: Record<string, true>;
  /** Counts for packages the reader has started. Denormalised; see below. */
  packages: Record<string, PackageProgress>;
  updatedAt?: string;
}

export interface PlanLesson {
  slug: string;
  title: string;
  items: PlanActionItem[];
}

/**
 * A package's action items, grouped by lesson.
 *
 * Memoised because it is pure over the shipped content — the answer changes
 * only on deploy, and recomputing it walks every published body in the package
 * on every tick. The cache is per server instance and bounded by the 25
 * packages that exist.
 */
const lessonCache = new Map<string, PlanLesson[]>();

export async function packageLessons(pkg: AdmissionPackage): Promise<PlanLesson[]> {
  const cached = lessonCache.get(pkg.slug);
  if (cached) return cached;

  // One await for the package, not one per lesson: the bodies arrive together.
  const bodies = await packageBodies(pkg.slug);
  const lessons = pkg.lessons.filter(isLessonPublished).map((lesson) => ({
    slug: lesson.slug,
    title: lesson.title,
    items: lessonActionItems(bodies[lesson.slug] ?? []),
  }));
  lessonCache.set(pkg.slug, lessons);
  return lessons;
}

/** Every key this package can be ticked at. */
async function packageKeys(pkg: AdmissionPackage): Promise<string[]> {
  return (await packageLessons(pkg)).flatMap((lesson) =>
    lesson.items.map((item) => planItemKey(pkg.slug, lesson.slug, item.id)),
  );
}

/** True when `id` is really an item of that lesson — the write-side guard. */
export async function isRealItem(
  packageSlug: string,
  lessonSlug: string,
  id: string,
): Promise<boolean> {
  const pkg = findAdmissionPackage(packageSlug);
  if (!pkg) return false;
  const lesson = (await packageLessons(pkg)).find((l) => l.slug === lessonSlug);
  return !!lesson?.items.some((item) => item.id === id);
}

export interface PlanStats {
  packages: Record<string, PackageProgress>;
  /** Items left across started packages only. */
  open: number;
  done: number;
}

/**
 * Recount from the ticks.
 *
 * Only packages the reader has actually touched get an entry, and `open` sums
 * only those. Counting the untouched ones would put every country's checklist
 * in the total and answer "3 of 2,180 done" — a number that says nothing about
 * the one destination they are working on.
 */
export async function computePlanStats(items: Record<string, true>): Promise<PlanStats> {
  const started = new Set<string>();
  for (const key of Object.keys(items)) {
    const slash = key.indexOf("/");
    if (slash > 0) started.add(key.slice(0, slash));
  }

  const packages: Record<string, PackageProgress> = {};
  let open = 0;
  let done = 0;

  for (const pkg of ADMISSION_PACKAGES) {
    if (!started.has(pkg.slug)) continue;
    const keys = await packageKeys(pkg);
    const doneHere = keys.reduce((n, key) => n + (items[key] ? 1 : 0), 0);
    packages[pkg.slug] = { done: doneHere, total: keys.length };
    open += keys.length - doneHere;
    done += doneHere;
  }

  return { packages, open, done };
}

/** Ticks only, with anything no longer in the content dropped. */
export function readPlanItems(data: Record<string, unknown> | undefined): Record<string, true> {
  const raw = data?.items;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, true> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === true) out[key] = true;
  }
  return out;
}
