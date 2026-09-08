/**
 * Routes guests may open without signing in.
 * Players (exams, drill runner via ?id=, lessons, review) stay gated.
 */

const PUBLIC_EXACT = new Set([
  "/",
  "/login",
  "/pricing",
  "/admission",
  "/general",
  "/general/grammar",
  "/partners",
  "/news",
  "/auth/action",
  "/profile/about",
  "/learn",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/tests",
  "/drills",
  "/drills/reading",
  "/drills/listening",
  "/drills/writing",
  "/drills/speaking",
  "/courses",
  "/grammar",
  "/vocabulary",
  "/podcast",
]);

export function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (PUBLIC_EXACT.has(pathname)) return true;
  if (pathname.startsWith("/pricing/")) return true;
  if (pathname.startsWith("/admission/")) return true;
  // The career map and every job page — the addresses search sends people to.
  if (pathname === "/kasb" || pathname.startsWith("/kasb/")) return true;
  // Skill hub + course overview — not /courses/:skill/:course/:lesson
  if (/^\/courses\/[^/]+$/.test(pathname)) return true;
  if (/^\/courses\/[^/]+\/[^/]+$/.test(pathname)) return true;
  // Drill type catalogs (the runner is the same path with ?id=)
  if (/^\/drills\/[^/]+$/.test(pathname)) return true;
  if (/^\/podcast\/[^/]+$/.test(pathname)) return true;
  // A news post's permalink — the address an announcement is shared at, so it
  // cannot sit behind the sign-in gate.
  if (/^\/news\/[^/]+$/.test(pathname)) return true;
  // Deck browse, not /vocabulary/review or /vocabulary/:id/review
  if (
    /^\/vocabulary\/[^/]+$/.test(pathname) &&
    pathname !== "/vocabulary/review"
  ) {
    return true;
  }
  return false;
}
