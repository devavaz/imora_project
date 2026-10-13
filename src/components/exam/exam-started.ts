"use client";

import { useEffect, useRef } from "react";

import { track } from "@/lib/analytics/client";

/**
 * Fire `exam_started` once for this sitting.
 *
 * The funnel had `exam_submitted` and nothing before it, which makes the most
 * diagnostic number in a test-prep product impossible to compute: of the papers
 * a reader opens, how many do they finish? A paper opened and abandoned at
 * question six and a paper never opened at all were the same absence of data.
 *
 * Deliberately client-side, unlike its partner. `exam_submitted` is server-sent
 * because a score is a claim worth forging; starting is not, and there is no
 * request to hang this on — opening a paper is a page render. The pair is
 * therefore only ever an *upper* bound on abandonment (a start can be lost to a
 * blocked SDK, a submit cannot), which is the safe direction for this number to
 * be wrong in.
 *
 * Once per mount, by ref rather than by dependency array: Reading keeps the
 * component mounted across `?part=2 ↔ ?part=3` through React Activity, and
 * those are one sitting, not three. A remount — a fresh navigation onto the
 * paper — is a new sitting and does count again.
 *
 * The arguments are primitives rather than an options object so the effect can
 * name them as dependencies honestly. The object form needed a ref written
 * during render to stay off the dependency list, which is exactly what the
 * compiler forbids.
 */
export function useExamStarted(
  module: "reading" | "listening" | "writing",
  bookId: string,
  testNumber: number,
  /** Part / section / task when the reader opened one slice, else undefined. */
  scope: number | undefined,
  /** Part of a full three-module mock rather than a single paper. */
  mock: boolean,
  /** False when reopening a finished attempt for review — that is not a sitting. */
  enabled = true,
): void {
  const fired = useRef(false);

  useEffect(() => {
    if (!enabled || fired.current) return;
    fired.current = true;
    track("exam_started", {
      module,
      book: bookId,
      test: testNumber,
      // "full" rather than omitting the key: a missing property and a
      // whole-paper sitting are different things, and a funnel that has to
      // guess which reads them as the same.
      scope: scope ?? "full",
      mock,
    });
  }, [module, bookId, testNumber, scope, mock, enabled]);
}
