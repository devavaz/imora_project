/**
 * The event vocabulary. One file, no imports, read by the browser half
 * (`client.ts`), the server half (`server.ts`) and any test.
 *
 * Rules that keep this list useful rather than merely large:
 *
 * 1. **Every event is a step somebody could act on.** The question this
 *    taxonomy exists to answer is "of the people who sign up, how many reach
 *    the paywall, and how many pay" — before this file the app shipped GA
 *    pageviews and not one custom event, so none of it was knowable.
 * 2. **Autocapture stays off** (see `client.ts`). A named list is what makes a
 *    funnel readable, and it is also what keeps the volume inside PostHog's
 *    free 1M events/month — autocapture on a study app that fires a DOM event
 *    per answered question would burn that in a fortnight.
 * 3. **Money events are captured server-side.** A payment confirmed by the
 *    browser is a payment anyone can confirm with a devtools console.
 */

export type AnalyticsEvent =
  // ── Account ──────────────────────────────────────────────────────────────
  | "signed_up"
  | "signed_in"
  | "onboarding_completed"
  // ── Activation: did they ever do the thing the product is for? ────────────
  | "exam_started"
  | "exam_submitted"
  | "drill_completed"
  | "lesson_completed"
  // ── The AI wall — the moment Pro has to justify itself ────────────────────
  | "ai_grade_requested"
  | "ai_grade_blocked"
  // ── The promo bar ────────────────────────────────────────────────────────
  // One event for both bars, `bar` telling them apart and `rung` naming which
  // of the Pro ladder's rungs was showing. The bar had no event on it at all
  // while it spent a year advertising an exam countdown, so whether anybody
  // ever clicked the strip was not a question the product could answer.
  | "promo_bar_clicked"
  // ── Money ────────────────────────────────────────────────────────────────
  | "pricing_viewed"
  | "paywall_viewed"
  | "checkout_started"
  | "checkout_method_selected"
  | "payment_confirmed"
  // ── Invites (student → student) ──────────────────────────────────────────
  | "invite_shared"
  | "invite_claimed"
  | "invite_reward_granted"
  // ── Shared results (the loop out of the app and back) ────────────────────
  // Three steps, and the gaps between them are the question: a learner
  // publishes a card, strangers open it, some of them arrive. Without
  // `result_share_viewed` a share is indistinguishable from a link nobody
  // clicked, which is the failure the whole feature exists to avoid.
  | "result_shared"
  | "result_share_viewed"
  | "result_share_cta";

/** Free-form event properties. Values must survive `JSON.stringify`. */
export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

/**
 * PostHog ingest host. Defaults to US cloud. `NEXT_PUBLIC_POSTHOG_HOST` is
 * read on both halves so a self-hosted or EU project needs one variable, not
 * two that can disagree.
 */
export const POSTHOG_HOST =
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/**
 * Anything the browser must never send to a third party, stripped on the way
 * out. Essay text and speaking transcripts are the reader's own work and are
 * the whole product — they belong in Neon, not in an analytics warehouse.
 */
export const FORBIDDEN_PROP_KEYS = [
  "text",
  "essay",
  "answer",
  "answers",
  "transcript",
  "prompt",
  "email",
  "password",
] as const;

/** Drop banned keys and undefined values. Pure — shared by both halves. */
export function sanitizeProps(props?: AnalyticsProps): AnalyticsProps {
  if (!props) return {};
  const out: AnalyticsProps = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if ((FORBIDDEN_PROP_KEYS as readonly string[]).includes(k)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * ── Real-user latency ──────────────────────────────────────────────────────
 *
 * Where to run the serverless functions is a question about the network
 * between our readers and the region, and that cannot be answered from a
 * developer's laptop: measured from one, Frankfurt looked like 277ms and Tokyo
 * like 70ms, because the laptop was in Seoul and its Frankfurt route left via
 * Los Angeles. The readers are in Uzbekistan. So the measurement has to come
 * from them.
 *
 * `ttfb_ms` is the number that answers it — request sent to first byte back,
 * which is the round trip plus whatever the function spent. The rest are there
 * to keep it honest: a slow `ttfb_ms` with a slow `tcp_ms` beside it is
 * distance, and with a fast one it is our own server time. `response_ms` is
 * bandwidth, not distance, and is the one to ignore when comparing regions.
 *
 * PostHog attaches `$geoip_country_code` server-side, so breaking these down
 * per country needs nothing further sent from the browser.
 */

/** The slice of `PerformanceNavigationTiming` the props below are built from. */
export type NavigationTimingLike = {
  type?: string;
  requestStart?: number;
  responseStart?: number;
  responseEnd?: number;
  domainLookupStart?: number;
  domainLookupEnd?: number;
  connectStart?: number;
  connectEnd?: number;
  secureConnectionStart?: number;
};

/**
 * Anything longer than this is a backgrounded tab or a suspended laptop, not a
 * page load — averaging one in would move a whole region's median.
 */
const MAX_TIMING_MS = 120_000;

/**
 * A phase, in whole ms, or `undefined` where the browser did not measure it.
 *
 * Zero-width is kept: on a reused connection every phase mark collapses onto
 * `requestStart`, and "DNS took 0ms because nothing was looked up" is a real
 * reading, not a missing one.
 */
function span(from?: number, to?: number): number | undefined {
  if (typeof from !== "number" || typeof to !== "number") return undefined;
  if (!Number.isFinite(from) || !Number.isFinite(to)) return undefined;
  const ms = to - from;
  if (ms < 0 || ms > MAX_TIMING_MS) return undefined;
  return Math.round(ms);
}

/** Pure: navigation entry → pageview props. Browser access lives in `client.ts`. */
export function navigationTimingProps(
  entry?: NavigationTimingLike | null,
): AnalyticsProps {
  if (!entry) return {};
  return sanitizeProps({
    nav_type: typeof entry.type === "string" ? entry.type : undefined,
    dns_ms: span(entry.domainLookupStart, entry.domainLookupEnd),
    tcp_ms: span(entry.connectStart, entry.connectEnd),
    // Spec: `secureConnectionStart` is 0 on a plain-HTTP or reused connection,
    // where `connectEnd - 0` would report the whole time origin as a handshake.
    tls_ms:
      typeof entry.secureConnectionStart === "number" &&
      entry.secureConnectionStart > 0
        ? span(entry.secureConnectionStart, entry.connectEnd)
        : undefined,
    ttfb_ms: span(entry.requestStart, entry.responseStart),
    response_ms: span(entry.responseStart, entry.responseEnd),
  });
}
