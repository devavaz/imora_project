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
  if (pathname === "/job" || pathname.startsWith("/job/")) return true;
  // The majors map and the quiz that feeds it, for the same reason. A prefix
  // rather than an exact match: `/majors/test` is the top of this funnel, and
  // an exact match would have put it behind the sign-in wall — where nobody
  // would ever have found it, and nothing would have said so.
  if (pathname === "/majors" || pathname.startsWith("/majors/")) return true;
  // Skill hub + course overview — not /courses/:skill/:course/:lesson
  if (/^\/courses\/[^/]+$/.test(pathname)) return true;
  if (/^\/courses\/[^/]+\/[^/]+$/.test(pathname)) return true;
  // Drill type catalogs (the runner is the same path with ?id=)
  if (/^\/drills\/[^/]+$/.test(pathname)) return true;
  if (/^\/podcast\/[^/]+$/.test(pathname)) return true;
  // A news post's permalink — the address an announcement is shared at, so it
  // cannot sit behind the sign-in gate.
  if (/^\/news\/[^/]+$/.test(pathname)) return true;
  // A shared result card. Every visitor here is a stranger who tapped a link
  // in someone else's chat, and they have no account by definition — gating
  // this is gating the one page whose entire job is to convert people who do
  // not have one. It is also invisible to a server-side check: the page SSRs
  // fine and the card sits in the flight payload, so `curl | grep` finds it
  // while a real browser shows the sign-in modal.
  if (/^\/s\/[^/]+$/.test(pathname)) return true;
  // Deck browse, not /vocabulary/review or /vocabulary/:id/review
  if (
    /^\/vocabulary\/[^/]+$/.test(pathname) &&
    pathname !== "/vocabulary/review"
  ) {
    return true;
  }
  return false;
}
