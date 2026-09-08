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
  // ── Money ────────────────────────────────────────────────────────────────
  | "pricing_viewed"
  | "paywall_viewed"
  | "checkout_started"
  | "checkout_method_selected"
  | "payment_confirmed"
  // ── Invites (student → student) ──────────────────────────────────────────
  | "invite_shared"
  | "invite_claimed"
  | "invite_reward_granted";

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
