"use client";

/**
 * Browser analytics. `track()` is safe to call from anywhere, at any time,
 * signed in or out, with or without a PostHog key configured.
 *
 * Two deliberate choices:
 *
 * **The SDK is lazy and the queue is not.** posthog-js is ~60KB gzipped and
 * nothing on a first paint needs it, so it is imported on the first idle
 * callback after mount — the same reason `GoogleAnalytics` uses `lazyOnload`.
 * Events fired before it lands are held in `pending` and flushed in order, so
 * an event on the landing page is not lost to a race with its own SDK.
 *
 * **Autocapture and pageview capture are off.** See `events.ts` for why. The
 * pageview is sent by `PostHogProvider` on App Router navigation instead —
 * posthog-js listens for `history` events, which Next's client router does not
 * always produce in the shape it expects.
 */

import type { PostHog } from "posthog-js";
import {
  navigationTimingProps,
  POSTHOG_HOST,
  sanitizeProps,
  type AnalyticsEvent,
  type AnalyticsProps,
} from "./events";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

/** Session replay is off unless asked for — it is the expensive quota. */
const RECORD = process.env.NEXT_PUBLIC_POSTHOG_RECORD === "1";

type Queued =
  | { kind: "event"; name: AnalyticsEvent; props: AnalyticsProps }
  | { kind: "pageview"; path: string; props: AnalyticsProps }
  | { kind: "identify"; id: string; props: AnalyticsProps }
  | { kind: "reset" };

let client: PostHog | null = null;
let loading = false;
const pending: Queued[] = [];
/** Bound so a tab left open on a broken network cannot grow without limit. */
const PENDING_MAX = 50;

function apply(client: PostHog, item: Queued) {
  switch (item.kind) {
    case "event":
      client.capture(item.name, item.props);
      break;
    case "pageview":
      client.capture("$pageview", { $current_url: item.path, ...item.props });
      break;
    case "identify":
      client.identify(item.id, item.props);
      break;
    case "reset":
      client.reset();
      break;
  }
}

function enqueue(item: Queued) {
  if (client) {
    apply(client, item);
    return;
  }
  if (pending.length >= PENDING_MAX) return;
  pending.push(item);
}

/** Idempotent. Called by PostHogProvider; nothing else needs to. */
export async function initAnalytics(): Promise<void> {
  if (client || loading || !KEY || typeof window === "undefined") return;
  loading = true;
  try {
    const { default: posthog } = await import("posthog-js");
    posthog.init(KEY, {
      api_host: POSTHOG_HOST,
      // A named taxonomy, not a firehose — see events.ts.
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: true,
      persistence: "localStorage+cookie",
      disable_session_recording: !RECORD,
      // If recording is ever switched on, it must not read the reader's essay
      // back to us: every input masked, every text node masked.
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "*",
      },
      // The SDK's own default already respects this; stated so that turning
      // recording on later cannot quietly change the answer.
      respect_dnt: true,
    });
    client = posthog;
    for (const item of pending) apply(posthog, item);
    pending.length = 0;
  } catch {
    // Analytics must never be able to take a page down. A blocked CDN, an ad
    // blocker, or an offline first load all land here and the app carries on.
  } finally {
    loading = false;
  }
}

/** Record one product event. No-ops when PostHog is not configured. */
export function track(name: AnalyticsEvent, props?: AnalyticsProps): void {
  if (!KEY || typeof window === "undefined") return;
  enqueue({ kind: "event", name, props: sanitizeProps(props) });
}

/**
 * Network timings ride the *first* pageview only. There is one navigation
 * entry per document, so a soft navigation would re-send the same numbers
 * under a new path — and a reader who visits eight pages would weight their
 * one measurement eight times against a reader who visits one.
 */
let timingsSent = false;

/** Same contract as `track`: never throws, never blocks, never needed. */
function readNavigationTimings(): AnalyticsProps {
  try {
    const [entry] = performance.getEntriesByType("navigation");
    return navigationTimingProps(entry as PerformanceNavigationTiming | undefined);
  } catch {
    // No Navigation Timing Level 2 (old Safari), or `performance` shimmed away.
    return {};
  }
}

/** Page view, sent by the provider on every App Router navigation. */
export function trackPageview(path: string): void {
  if (!KEY || typeof window === "undefined") return;
  let props: AnalyticsProps = {};
  if (!timingsSent) {
    timingsSent = true;
    props = readNavigationTimings();
  }
  enqueue({ kind: "pageview", path, props });
}

/**
 * Attach the session to an account so a signed-out visit and the signup that
 * followed it read as one person. `uid` is the Firebase/Telegram uid the rest
 * of the app already keys on, which is also what the server half sends as
 * `distinct_id` — without that agreement a payment would land on a different
 * person from the checkout that produced it.
 */
export function identifyUser(uid: string, props?: AnalyticsProps): void {
  if (!KEY || typeof window === "undefined" || !uid) return;
  enqueue({ kind: "identify", id: uid, props: sanitizeProps(props) });
}

/** Sign-out: forget the account, keep the anonymous session. */
export function resetAnalytics(): void {
  if (!KEY || typeof window === "undefined") return;
  enqueue({ kind: "reset" });
}
