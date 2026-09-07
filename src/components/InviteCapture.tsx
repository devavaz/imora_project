"use client";

/**
 * Turns `imora.uz/?invite=ABC234` into a claimed invite. Renders nothing.
 *
 * The link lands on a signed-out visitor almost every time — that is the point
 * of an invite — so the code is parked in `sessionStorage` and redeemed on the
 * other side of the sign-in, the same two-step the teacher-code box on
 * /pricing uses. `sessionStorage`, not `localStorage`: an unredeemed code
 * should not follow someone around for weeks and fire on a later visit they
 * have forgotten the reason for.
 *
 * The URL is left alone. Stripping the parameter would fight the router for no
 * gain, and re-landing on the same link after the claim is a no-op.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import { INVITE_PARAM, PENDING_INVITE_KEY } from "@/lib/invites/config";
import { isValidInviteCode, normalizeInviteCode } from "@/lib/invites/codes";

function readPending(): string {
  try {
    return sessionStorage.getItem(PENDING_INVITE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writePending(code: string) {
  try {
    sessionStorage.setItem(PENDING_INVITE_KEY, code);
  } catch {}
}

function clearPending() {
  try {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {}
}

/**
 * Failures that mean "not yet", not "no".
 *
 * 401 is the one that mattered: `user` is set several awaits before the
 * `__session` cookie exists, so the canonical flow — a signed-out visitor lands
 * on the link, then signs in — used to POST the claim with no cookie, take a
 * 401, and *delete the parked code*, silently, with the toast suppressed and
 * `attempted` latched. The friend's 7 days were gone for good and nothing on
 * screen said so. 429 (the route allows 5/min, which two tabs reach on their
 * own), 408 and any 5xx are the same kind of "try again", and were destroying
 * the code just as thoroughly.
 *
 * Everything else — a used code, an account already invited by somebody else —
 * really is final for this code, and clearing it is right.
 */
function isRetryable(status: number): boolean {
  return status === 401 || status === 408 || status === 429 || status >= 500;
}

/** Enough to outlast a cookie mint or a rate-limit window's edge, then stop. */
const MAX_RETRIES = 4;
const RETRY_DELAY_MS = 1200;

export default function InviteCapture() {
  const pathname = usePathname();
  const { user, loading, sessionSyncing } = useAuth();
  // One claim attempt per mount per account — the effect re-runs on every
  // navigation, and a failed claim must not be retried on each one.
  const attempted = useRef<string | null>(null);
  // Bumped to re-run the effect after a retryable failure. `attempted` is a
  // ref, so unlatching it alone would sit there until the reader happened to
  // navigate; this is what actually retries.
  const [retry, setRetry] = useState(0);
  const retries = useRef(0);

  // Park a code the moment it appears in the URL, on any route.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get(INVITE_PARAM);
    if (!raw) return;
    const code = normalizeInviteCode(raw);
    if (isValidInviteCode(code)) writePending(code);
  }, [pathname]);

  // Redeem it once there is an account to redeem it into.
  useEffect(() => {
    // `sessionSyncing` is the cookie mint in flight. Waiting for it is what
    // keeps the common case off the retry path entirely.
    if (loading || sessionSyncing || !user) return;
    const code = readPending();
    if (!code || !isValidInviteCode(code)) return;

    const attemptKey = `${user.uid}:${code}`;
    if (attempted.current === attemptKey) return;
    attempted.current = attemptKey;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/invites/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ code }),
        });
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          if (isRetryable(res.status) && retries.current < MAX_RETRIES) {
            // Keep the code parked. See `isRetryable` — this is a "not yet",
            // and throwing the code away here is unrecoverable.
            retries.current += 1;
            attempted.current = null;
            window.setTimeout(() => {
              if (!cancelled) setRetry((n) => n + 1);
            }, RETRY_DELAY_MS);
            return;
          }
          // A refusal is final for this code — an account that already joined
          // through someone else will never be able to use this one.
          clearPending();
          if (res.status !== 401) {
            toast.error(json?.error || "That invite link could not be used");
          }
          return;
        }

        clearPending();
        if (json?.alreadyClaimed) return;

        if (json?.trialGranted) {
          toast.success(`${json.trialDays} days of Pro unlocked`, {
            description: "Your friend's invite is active — AI feedback is on.",
          });
        } else if (json?.trialSkipped === "already-pro") {
          // Nothing was granted because there was nothing to extend — this
          // account already has Pro for good. Saying the link was exhausted
          // would blame the inviter for the reader's own subscription.
          toast.info("Invite accepted", {
            description: "You already have Pro, so there was nothing to add.",
          });
        } else {
          // The inviter is out of trials. Say so plainly rather than
          // pretending nothing happened; they are still linked, so their
          // friend still earns the reward if this account buys.
          toast.info("Invite accepted", {
            description: "This link has given out all its free trials.",
          });
        }
      } catch {
        // Offline or a dropped request: unlatch so the next navigation tries
        // again with the code still parked. `pathname` is in the dependency
        // list for exactly this — without it a claim lost to a flaky
        // connection would wait for a full reload.
        if (!cancelled) attempted.current = null;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, loading, sessionSyncing, pathname, retry]);

  return null;
}
