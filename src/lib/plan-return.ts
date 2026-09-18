/**
 * "Take me back to where the plan sent me from."
 *
 * A plan task is a link into the rest of the product — a lesson, a drill, a
 * passage — and every one of those destinations already knows how to send a
 * reader *onward*: the course lesson advances to the next lesson in its course
 * and its close button goes to the course page. That is right for someone
 * working through a course and wrong for someone working through a plan, who
 * finished the one thing the plan asked for and then found themselves three
 * clicks deep in a curriculum they never opened.
 *
 * So the origin travels in the URL. `withPlanReturn` adds it at **click time**
 * rather than baking it into the stored task: the same task is shown on
 * `/planner` and on Today's Route at `/home`, and a stored `?from=/planner`
 * would bounce a reader who tapped it on the home page.
 *
 * The accepted set is a two-item allowlist rather than a general
 * same-origin check. `isSafeReturnPath` already blocks open redirects, but a
 * return path that can name *any* page is a way to make a lesson's close
 * button point anywhere, and there are only two surfaces a plan task is ever
 * launched from.
 */

import { isSafeReturnPath } from "@/lib/pro/return-path";

/** The surfaces a plan task can be started from. */
const PLAN_SURFACES = ["/planner", "/home"] as const;

/** True when `path` is one of the plan surfaces, with or without a query. */
export function isPlanSurface(path: unknown): path is string {
  if (!isSafeReturnPath(path)) return false;
  return PLAN_SURFACES.some((p) => path === p || path.startsWith(`${p}?`));
}

/**
 * Read `?from=` and accept only a plan surface. Returns null for anything
 * else, so a destination that calls this can always fall back to its own
 * default without a second check.
 */
export function readPlanReturn(
  searchParams:
    | { get(name: string): string | null }
    | Record<string, string | string[] | undefined>
    | null
    | undefined,
): string | null {
  if (!searchParams) return null;

  let raw: string | null = null;
  if (typeof (searchParams as { get?: unknown }).get === "function") {
    raw = (searchParams as { get(name: string): string | null }).get("from");
  } else {
    const v = (searchParams as Record<string, string | string[] | undefined>).from;
    raw = Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
  }
  if (!raw) return null;

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return isPlanSurface(decoded) ? decoded : null;
}

/**
 * Tag a task's href with the plan surface it is being opened from.
 *
 * A no-op for anything that is not a plan surface, and for a link that already
 * carries a `from` — so a task href that somehow arrives pre-tagged is left
 * alone rather than given two.
 */
export function withPlanReturn(href: string, fromPath: string | null | undefined): string {
  if (!isPlanSurface(fromPath)) return href;
  if (typeof href !== "string" || !href.startsWith("/")) return href;
  if (/[?&]from=/.test(href)) return href;
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}from=${encodeURIComponent(fromPath)}`;
}
