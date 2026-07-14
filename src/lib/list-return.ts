/**
 * Safe list-return helpers for hub → detail → back navigation.
 * Mirrors pricing's `from` query pattern; each surface validates its own prefix.
 */

import { isSafeReturnPath } from "@/lib/pro/return-path";

/** True when `path` is a same-origin relative URL under `prefix` (hub only). */
export function isSafeListPath(
  path: unknown,
  prefix: string,
): path is string {
  if (!isSafeReturnPath(path)) return false;
  if (path === prefix) return true;
  if (!path.startsWith(`${prefix}?`)) return false;
  return true;
}

/**
 * Read `?from=` and accept only list hubs under `prefix`
 * (e.g. `/podcast`, `/tests` — never detail routes).
 */
export function readListReturnPath(
  searchParams: { get(name: string): string | null } | Record<string, string | string[] | undefined> | null | undefined,
  prefix: string,
): string | null {
  if (!searchParams) return null;

  let raw: string | null = null;
  if (typeof (searchParams as { get?: unknown }).get === "function") {
    raw = (searchParams as { get(name: string): string | null }).get("from");
  } else {
    const v = (searchParams as Record<string, string | string[] | undefined>).from;
    raw = Array.isArray(v) ? v[0] ?? null : v ?? null;
  }
  if (!raw) return null;

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return isSafeListPath(decoded, prefix) ? decoded : null;
}

/** Append `?from=` (or `&from=`) so detail pages can restore the list. */
export function withListReturn(detailHref: string, listHref: string): string {
  if (!isSafeReturnPath(listHref)) return detailHref;
  const sep = detailHref.includes("?") ? "&" : "?";
  return `${detailHref}${sep}from=${encodeURIComponent(listHref)}`;
}

/** Build `/podcast?show=…&page=…` for the podcast hub. */
export function buildPodcastListPath(show: string, page = 1): string {
  const sp = new URLSearchParams();
  sp.set("show", show);
  if (page > 1) sp.set("page", String(page));
  return `/podcast?${sp.toString()}`;
}
