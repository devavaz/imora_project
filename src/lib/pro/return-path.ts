/**
 * Safe return paths for /pricing navigation.
 * Only same-origin relative paths — blocks open redirects.
 */

/** True for in-app paths we may send users back to. */
export function isSafeReturnPath(path: unknown): path is string {
  if (typeof path !== "string" || !path) return false;
  if (!path.startsWith("/")) return false;
  // Reject protocol-relative / absolute URLs and control chars.
  if (path.startsWith("//") || path.includes("://")) return false;
  if (path.includes("\\") || /[\u0000-\u001F]/.test(path)) return false;
  // Don't bounce back to pricing itself.
  if (path === "/pricing" || path.startsWith("/pricing?")) return false;
  return true;
}

/** Build `/pricing?from=…` so Back can restore the list the user was on. */
export function pricingHref(fromPath?: string | null): string {
  if (!isSafeReturnPath(fromPath)) return "/pricing";
  return `/pricing?from=${encodeURIComponent(fromPath)}`;
}

export function readReturnPath(
  searchParams: { get(name: string): string | null } | null | undefined,
): string | null {
  if (!searchParams) return null;
  const raw = searchParams.get("from");
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    return isSafeReturnPath(decoded) ? decoded : null;
  } catch {
    return isSafeReturnPath(raw) ? raw : null;
  }
}
