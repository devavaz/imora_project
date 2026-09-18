"use client";

import { useEffect } from "react";
import Link from "next/link";

import { track } from "@/lib/analytics/client";

/**
 * The two client boundaries on an otherwise server-rendered card page.
 *
 * Both events are fired from the browser rather than the server, because this
 * is the one step in the share loop whose *subject is not a user we know*. The
 * visitor is a stranger with no uid; what the funnel needs is the anonymous
 * `distinct_id` posthog-js already holds, so that when they sign up two taps
 * later PostHog stitches that anonymous session to the new account and
 * `result_shared → result_share_viewed → result_share_cta → signed_up` reads
 * as one person. A server event keyed on the card's *owner* would count the
 * sharer every time a stranger opened their link, which is the opposite of
 * what the number is for.
 *
 * The sharer's own view count is written server-side (`countShareView`) and
 * deliberately does not come from analytics: it is shown back to them, and an
 * ad blocker must not make their card look unread.
 */

export function ShareViewTracker({ module, band }: { module: string; band: number | null }) {
  useEffect(() => {
    track("result_share_viewed", { module, band });
  }, [module, band]);

  return null;
}

/**
 * The one button on the page.
 *
 * Tracked on click rather than inferred from a landing-page pageview: the
 * visitor may already have the app open in another tab, may bounce before the
 * next page paints, or may be on a connection where the navigation costs two
 * seconds. The click is the intent; the arrival is a different, later fact.
 */
export function ShareCta({
  href,
  label,
  module,
}: {
  href: string;
  label: string;
  module: string;
}) {
  return (
    <Link
      href={href}
      onClick={() => track("result_share_cta", { module })}
      className="btn-solid mt-6 inline-flex h-12 w-full items-center justify-center px-6 text-[15px] font-bold"
    >
      {label}
    </Link>
  );
}
