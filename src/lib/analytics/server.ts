import "server-only";

import { runAfterResponse } from "@/lib/after-response";

/**
 * Server-side capture, over `fetch`, with no SDK.
 *
 * Money and reward events are recorded here rather than in the browser: a
 * `payment_confirmed` the client sends is a `payment_confirmed` anyone can
 * send. These are also the events that happen when no browser is looking —
 * a LemonSqueezy webhook has no page open.
 *
 * No `posthog-node` because these run on serverless functions that can be
 * frozen the instant a response is returned: a batching client's queue would
 * be lost with the instance. One `fetch` per event, awaited by `trackServer`
 * only when the caller chooses to; the fire-and-forget wrapper below is the
 * normal path.
 */

import {
  POSTHOG_HOST,
  sanitizeProps,
  type AnalyticsEvent,
  type AnalyticsProps,
} from "./events";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

/** ~1s: a slow analytics host must never hold a webhook response open. */
const TIMEOUT_MS = 1500;

/**
 * Send one event as `uid`. Resolves false when unconfigured or on any
 * failure — callers treat analytics as best-effort, never as a step that can
 * fail a payment.
 */
export async function trackServer(
  event: AnalyticsEvent,
  uid: string,
  props?: AnalyticsProps,
): Promise<boolean> {
  if (!KEY || !uid) return false;
  try {
    const res = await fetch(`${POSTHOG_HOST}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: KEY,
        event,
        distinct_id: uid,
        properties: { ...sanitizeProps(props), $lib: "imora-server" },
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Fire and forget. Use this at a call site whose latency the user is waiting
 * on — a checkout, a webhook, a grade.
 *
 * Anchored with `runAfterResponse`, not a bare `void`. Dropping the SDK for a
 * raw `fetch` (above) stops a batching *queue* dying with the instance, but an
 * unanchored `fetch` dies with it just the same — the event was sent into a
 * function that may already be frozen. `after()` keeps the instance alive
 * until the post settles, which is what makes the funnel's server-side half
 * (`payment_confirmed` above all) actually arrive.
 */
export function trackServerAsync(
  event: AnalyticsEvent,
  uid: string,
  props?: AnalyticsProps,
): void {
  runAfterResponse(`analytics ${event}`, () => trackServer(event, uid, props));
}
