"use client";

/**
 * Boots PostHog, reports App Router navigations, and ties the session to an
 * account. Renders nothing.
 *
 * It sits *inside* `AuthProvider` because identifying the person is half its
 * job — an anonymous visit and the signup that followed have to read as one
 * person or the signup funnel starts at 100%.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  identifyUser,
  initAnalytics,
  resetAnalytics,
  track,
  trackPageview,
} from "@/lib/analytics/client";

/**
 * Reported-signup marker. Firebase says an account is new for as long as
 * `creationTime === lastSignInTime`, which stays true across reloads for the
 * whole first session — without a stamp, one signup is reported once per page
 * load and the conversion rate reads as a fraction of the truth.
 */
const SIGNUP_STAMP = "imora.analytics.signupReported";

function reportedSignup(uid: string): boolean {
  try {
    return localStorage.getItem(SIGNUP_STAMP) === uid;
  } catch {
    // Private mode / storage disabled: report it, and accept a possible
    // duplicate over losing the event entirely.
    return false;
  }
}

function markSignupReported(uid: string) {
  try {
    localStorage.setItem(SIGNUP_STAMP, uid);
  } catch {}
}

export default function PostHogProvider() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const identified = useRef<string | null>(null);

  // Boot on the first idle slot — never in the way of first paint.
  useEffect(() => {
    const start = () => void initAnalytics();
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (h: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const handle = w.requestIdleCallback(start, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(handle);
    }
    const t = setTimeout(start, 1200);
    return () => clearTimeout(t);
  }, []);

  // One pageview per navigation. `capture_pageview` is off in the SDK because
  // it hangs off history events the App Router does not reliably emit.
  useEffect(() => {
    if (!pathname) return;
    // Read the query string imperatively: `useSearchParams()` opts every route
    // under this provider — which is every route — out of static rendering.
    const search = typeof window !== "undefined" ? window.location.search : "";
    trackPageview(`${pathname}${search}`);
  }, [pathname]);

  // Identify on sign-in, reset on sign-out.
  useEffect(() => {
    if (loading) return;

    if (!user) {
      if (identified.current) {
        resetAnalytics();
        identified.current = null;
      }
      return;
    }

    // onIdTokenChanged fires on every hourly refresh and every tab refocus;
    // the uid guard keeps that from re-identifying (and re-reporting) forever.
    if (identified.current === user.uid) return;
    identified.current = user.uid;

    const isNew =
      !!user.metadata?.creationTime &&
      user.metadata.creationTime === user.metadata.lastSignInTime;

    identifyUser(user.uid, {
      // Deliberately no email or display name — an analytics warehouse is not
      // where the user directory belongs, and the uid already joins to it.
      auth_provider: user.providerData?.[0]?.providerId ?? "unknown",
    });

    if (isNew && !reportedSignup(user.uid)) {
      markSignupReported(user.uid);
      track("signed_up", {
        auth_provider: user.providerData?.[0]?.providerId ?? "unknown",
      });
    } else {
      track("signed_in");
    }
  }, [user, loading]);

  return null;
}
