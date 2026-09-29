/**
 * Completion keys for every lesson surface that pays XP.
 *
 * All four surfaces share **one** completion map — `profiles/{uid}.courseProgress`
 * — because the map is what makes an XP award idempotent: a lesson pays once,
 * ever, and no client can farm it by clearing localStorage. Course keys keep
 * their historical `<skill>/<course>/<lesson>` shape (thousands of rows already
 * carry it); the newer surfaces are namespaced by a prefix that cannot collide
 * with a `SkillKey`.
 *
 * Pure and import-free on purpose — the API route, the client hooks and the
 * tests all read the same builders.
 */

/** Lesson surfaces that award XP. */
export type LessonKind = "course" | "package" | "roadmap";

export const LESSON_KINDS: readonly LessonKind[] = ["course", "package", "roadmap"] as const;

export function isLessonKind(value: unknown): value is LessonKind {
  return typeof value === "string" && (LESSON_KINDS as readonly string[]).includes(value);
}

/** `/courses/<skill>/<course>/<lesson>` — the original shape, unprefixed. */
export function courseLessonKey(skill: string, course: string, lesson: string): string {
  return `${skill}/${course}/${lesson}`;
}

/** `/admission/packages/<pkg>/<lesson>` */
export function packageLessonKey(packageSlug: string, lessonSlug: string): string {
  return `admission/${packageSlug}/${lessonSlug}`;
}

/**
 * One step of a Roadmap unit (`/roadmap`) — each of the five pays on its own.
 *
 * `curriculum/…` and `grammar/…` keys from the retired grammar road are still
 * in real accounts' maps. Nothing reads them any more, and they stay: the XP
 * they paid is already in the total, and removing the keys would not take it
 * back — it would only make the history lie.
 */
export function roadmapLessonKey(unitId: string, step: string): string {
  return `roadmap/${unitId}/${step}`;
}

/**
 * Keys are persisted through a *dotted path* (`courseProgress.<key>`), so a dot
 * inside one would silently split into two levels of map — and an unbounded
 * key would let a caller write anywhere in the profile document. Slugs never
 * contain either, so reject rather than mangle.
 */
export function isValidLessonKey(key: unknown): key is string {
  return typeof key === "string" && /^[A-Za-z0-9][A-Za-z0-9/_-]{2,159}$/.test(key);
}
