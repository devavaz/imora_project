/**
 * Client side of `GET /api/admission/universities` — the full list for
 * `UniversitiesGate`, one row's citations for `UniversityList`'s dialog. Kept
 * apart from both so neither component imports the other for it.
 */

/** The server's answer was "not Pro" — the paywall, not an error to retry. */
export class LockedError extends Error {}

/** `GET /api/admission/universities`, optionally `?id=` for one row's sources. */
export function universitiesUrl(uid: string, id?: string): string {
  const qs = new URLSearchParams();
  if (id) qs.set("id", id);
  // A cache key, not a credential: the route reads the session cookie. It keeps
  // the browser's `max-age` copy per account on a shared machine.
  if (uid) qs.set("u", uid);
  const s = qs.toString();
  return `/api/admission/universities${s ? `?${s}` : ""}`;
}

export async function fetchUniversities<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", signal });
  if (res.status === 401 || res.status === 403) throw new LockedError("Pro required");
  if (!res.ok) throw new Error(`universities ${res.status}`);
  return (await res.json()) as T;
}
