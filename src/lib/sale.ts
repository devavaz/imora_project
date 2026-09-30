/**
 * Site-wide limited-time sale (no I/O — safe on client and server).
 *
 * One config drives everything: the countdown bar in the app shell, the prices
 * on /pricing, the amount in the payment modal + Telegram receipt message, and
 * the amount stamped on the payment order server-side. Never show a discount
 * the checkout doesn't honour — read the sale from here, never hard-code a %.
 *
 * To run a sale: set `enabled: true`, pick `pct`, set `endsAt` to a real
 * instant, and bump `id` (a new id re-shows the bar for people who dismissed
 * the previous one). To stop one early: `enabled: false`.
 */

export type Sale = {
  /** Stable id. Bump it for a new sale so past dismissals don't hide it. */
  id: string;
  /** Off switch that keeps the config around for the next run. */
  enabled: boolean;
  /** Short headline, e.g. "Lock in sale". */
  label: string;
  /**
   * Percent shown on the bar. When `checkoutPct` is 0 the bar only advertises
   * the price table, so this must equal LAUNCH_OFF_PCT (pinned by a test) and
   * may exceed MAX_DISCOUNT_PCT; a sale that really cuts at checkout is capped
   * at MAX_DISCOUNT_PCT.
   */
  pct: number;
  /**
   * Extra percent off catalog at checkout. Omit to use `pct` (a real cut).
   * Set to 0 when the bar only advertises a price already in PLAN_PRICES —
   * otherwise the sale would stack on the launch offer (LAUNCH_OFF_PCT).
   */
  checkoutPct?: number;
  /** ISO instant the sale ends. Inactive everywhere after this. */
  endsAt: string;
  /** Optional ISO instant the sale starts (omit to run from deploy). */
  startsAt?: string;
};

/**
 * Announced the launch price already baked into PLAN_PRICES (LAUNCH_OFF_PCT, currently 70%).
 * `checkoutPct: 0` so checkout stays at the launch amount — do not put a
 * positive checkoutPct on top of that table. Hide the bar by flipping
 * `enabled` or letting `endsAt` pass; prices stay at launch until the
 * price table itself changes.
 */
export const SALE: Sale = {
  id: "lock-in-2026-12-01",
  enabled: true,
  label: "Lock in sale",
  pct: 70, // = LAUNCH_OFF_PCT in app/pricing/config.ts (pinned by sale.test.ts)
  checkoutPct: 0,
  endsAt: "2026-11-30T19:00:00.000Z", // 2026-12-01 00:00 Tashkent (UTC+5)
};

/** Hard ceiling — mirrors the cap in applyReferralDiscount. */
export const MAX_DISCOUNT_PCT = 50;

export type DiscountSource = "sale" | "referral" | "none";

/** Clamp any percent to a payable 0…MAX_DISCOUNT_PCT integer. */
export function clampDiscountPct(pct: unknown): number {
  const n = typeof pct === "number" && Number.isFinite(pct) ? Math.round(pct) : 0;
  return Math.min(MAX_DISCOUNT_PCT, Math.max(0, n));
}

/** The given sale if it is enabled and `now` falls inside its window. */
export function resolveSale(
  sale: Sale | null | undefined,
  now: number,
): Sale | null {
  if (!sale?.enabled) return null;
  if (clampDiscountPct(sale.pct) <= 0) return null;

  const ends = Date.parse(sale.endsAt);
  if (Number.isNaN(ends) || now >= ends) return null;

  if (sale.startsAt) {
    const starts = Date.parse(sale.startsAt);
    if (Number.isNaN(starts) || now < starts) return null;
  }

  return sale;
}

/**
 * Sale and teacher referral don't stack — the bigger one wins, so a student
 * never pays more than either offer promised on its own. Ties go to the sale:
 * it needs no code and applies to everyone.
 */
export function pickDiscount(opts: {
  salePct?: number;
  referralPct?: number;
}): { pct: number; source: DiscountSource } {
  const salePct = clampDiscountPct(opts.salePct);
  const referralPct = clampDiscountPct(opts.referralPct);

  if (salePct <= 0 && referralPct <= 0) return { pct: 0, source: "none" };
  return salePct >= referralPct
    ? { pct: salePct, source: "sale" }
    : { pct: referralPct, source: "referral" };
}

/**
 * The two surfaces the bar runs on.
 *
 * It used to run everywhere and name its exceptions instead — a denylist of
 * marketing pages, auth, admin, and every immersive shell (timed papers, drill
 * players, lesson shells, the full-viewport path boards), each with its own
 * segment rule. That is the right shape for a bar that is part of the app
 * chrome. This one is not: it is an advert, and an advert that follows a
 * paying-or-not reader into a drill hub, a podcast episode and their own
 * profile is charging every screen in the product a strip of height to say a
 * thing they read on the way in.
 *
 * So it is an allowlist, and it holds the two screens a session actually
 * starts on. `/` is where visitors arrive and the only place a sale is
 * announced at all — the landing prices nothing, ends on "Start free" and
 * never mentions a plan. `/home` is where a signed-in session starts, once
 * per visit, before anyone is mid-anything.
 *
 * **If this widens again, these are the surfaces that must stay excluded** —
 * they are the reasons the old denylist existed and none of them stopped
 * being true: `/pricing` and `/pricing/*` (they print the sale in their own
 * prices, so a bar over them says it twice), `/login` + `/auth/*`, `/admin*`,
 * `/partners`, `/learn`, `/privacy`, `/terms`, `/refund-policy`,
 * `/profile/about`; every timed shell — `/tests/<skill>/…`, a drill player
 * (`/drills/<id>`, and `/drills/<skill>/<kind>`, though the four skill hubs
 * are pages), a lesson shell (`/courses/<skill>/<course>/<lesson>`,
 * `/admission/packages/<pkg>/<lesson>`); and the full-viewport path boards at
 * `/general*` and `/roadmap`, where the bar's height pushes "Start lesson"
 * off a laptop screen.
 */
const SALE_BAR_PATHS = new Set(["/", "/home"]);

/** True if the promo bar may render on this path. */
export function showsSaleBar(pathname: string | null | undefined): boolean {
  if (!pathname) return false;

  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return SALE_BAR_PATHS.has(path);
}

/**
 * Vocabulary games, which render inside `FullBleed` like the review session.
 *
 * Must list every game route under /vocabulary. This is a second copy of that
 * list — the first is the board in `src/app/vocabulary/practice-board.tsx` —
 * and the two drifted once already: Speed Round, True or False and Memory
 * shipped while this set still named the original three, so the promo bar hung
 * a rail's width short of the left edge on all three. Add a game, add it here.
 */
const VOCAB_GAME_PATHS = new Set([
  "match",
  "collocations",
  "speed",
  "true-false",
  "memory",
]);

/**
 * Surfaces that escape the sidebar gutter with `rail-escape w-screen` *and*
 * still show the promo bar. The bar sits in the body flow, which is padded by
 * the sidebar width (`--rail`) — on these pages it has to escape too, or it
 * hangs a rail's width short of the left edge while the page runs full-bleed.
 *
 * With the bar allowlisted to `/` and `/home`, `/` is the only path that
 * reaches this in anger — everything below it is unreachable *today*. It is
 * kept whole rather than trimmed to one comparison for two reasons: the
 * allowlist is a marketing setting and has already been both shapes, and
 * `VOCAB_GAME_PATHS` below is cited as the canonical list of game routes by
 * `lib/pro/access.ts` and by the counts on `/pricing`, so deleting its only
 * consumer would leave the list with nothing keeping it honest.
 */
export function isFullBleedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;

  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const segments = path.split("/").filter(Boolean);

  // The landing page carries `rail-escape` itself (ImoraLanding's root div), so
  // a `w-full` bar above it would start at the sidebar gutter and hang ~200px
  // short of the left edge over a page that runs to it — the exact seam the
  // vocabulary games shipped with. Escape it here too.
  if (path === "/") return true;

  // /vocabulary/<deckId>/review, plus the cross-deck /vocabulary/review —
  // both render ReviewClient, which escapes the gutter.
  if (segments[0] === "vocabulary" && segments[segments.length - 1] === "review") {
    return true;
  }
  // The vocabulary games wear the same session chrome as the review. A game
  // that is not dealing falls back to a sidebar page, but the bar can escape
  // either way: the escaped half hides under the fixed sidebar.
  if (
    segments[0] === "vocabulary" &&
    segments.length === 2 &&
    VOCAB_GAME_PATHS.has(segments[1])
  ) {
    return true;
  }

  return false;
}

export type CountdownPart = { value: string; unit: "d" | "h" | "m" | "s" };

/**
 * Countdown split into value/unit pairs so a promo bar can dim the units.
 * Under a day → 23h 46m 03s (seconds tick). A day or more → 6d 23h 46m.
 */
export function countdownParts(msRemaining: number): CountdownPart[] {
  const total = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  if (days > 0) {
    return [
      { value: String(days), unit: "d" },
      { value: pad(hours), unit: "h" },
      { value: pad(minutes), unit: "m" },
    ];
  }
  return [
    { value: pad(hours), unit: "h" },
    { value: pad(minutes), unit: "m" },
    { value: pad(seconds), unit: "s" },
  ];
}

/** Flat countdown text, e.g. "23h 46m 03s" — for labels and prose. */
export function formatCountdown(msRemaining: number): string {
  return countdownParts(msRemaining)
    .map((p) => `${p.value}${p.unit}`)
    .join(" ");
}

/* ─── Bound to the shipped SALE config ──────────────────────────────────── */

/** The live sale right now, or null when nothing is running. */
export function activeSale(now: number = Date.now()): Sale | null {
  return resolveSale(SALE, now);
}

/** Extra catalog cut a live sale actually charges (0 when it is display-only). */
export function checkoutDiscountPct(sale: Sale | null | undefined): number {
  if (!sale) return 0;
  const extra = sale.checkoutPct === undefined ? sale.pct : sale.checkoutPct;
  return clampDiscountPct(extra);
}

/** Percent off from the sale alone (0 when no sale is running). */
export function saleDiscountPct(now: number = Date.now()): number {
  return checkoutDiscountPct(activeSale(now));
}

/** Milliseconds left in the sale (0 once it has ended). */
export function saleTimeLeftMs(now: number = Date.now()): number {
  const sale = activeSale(now);
  if (!sale) return 0;
  return Math.max(0, Date.parse(sale.endsAt) - now);
}

/** Effective discount for a checkout, taking any teacher referral into account. */
export function bestDiscount(opts?: {
  referralPct?: number;
  now?: number;
}): { pct: number; source: DiscountSource; sale: Sale | null } {
  const now = opts?.now ?? Date.now();
  const sale = activeSale(now);
  const { pct, source } = pickDiscount({
    salePct: checkoutDiscountPct(sale),
    referralPct: opts?.referralPct,
  });
  return { pct, source, sale };
}
