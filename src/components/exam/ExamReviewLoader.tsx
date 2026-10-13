"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { LoadingPane } from "@/components/ui/spinner";
import type { ExamReview } from "./use-exam-submission";

type State =
  | { kind: "loading" }
  | { kind: "ready"; review: ExamReview }
  | { kind: "error"; pro?: boolean };

/**
 * Reopens a finished attempt when the address carries `?review=<attempt id>`
 * — the link `/progress` hands out — and otherwise renders the live paper.
 *
 * The attempt is fetched before the exam mounts rather than patched in after:
 * the shells seed their answers, score and key from it in state initialisers,
 * so a paper that mounted live would start its clock, fire `exam_started` and
 * offer a stale draft before the review arrived. `children` gets a `key` per
 * attempt for the same reason — switching attempts is a fresh mount.
 *
 * An attempt that does not belong to this paper (a hand-edited link) is an
 * error, not a silent fall-through to a live sitting.
 */
export function ExamReviewLoader({
  module,
  bookId,
  testNumber,
  restrictTo,
  children,
}: {
  module: "reading" | "listening";
  bookId: string;
  testNumber: number;
  restrictTo?: number;
  children: (review: ExamReview | undefined) => ReactNode;
}) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const id = sp.get("review");
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!id) return;
    const ctrl = new AbortController();
    setState({ kind: "loading" });
    (async () => {
      try {
        const res = await fetch(`/api/exams/attempt?id=${encodeURIComponent(id)}`, {
          credentials: "same-origin",
          cache: "no-store",
          signal: ctrl.signal,
        });
        // 403 is its own story: the attempt exists and is the reader's own,
        // but their Pro has lapsed and the paper's content is gated — "it may
        // have been removed" would be a wrong and alarming answer.
        if (res.status === 403) {
          setState({ kind: "error", pro: true });
          return;
        }
        if (!res.ok) throw new Error(`exam attempt ${res.status}`);
        const review = (await res.json()) as ExamReview;
        if (
          review.module !== module ||
          review.bookId !== bookId ||
          review.testNumber !== testNumber ||
          (review.restrictTo ?? undefined) !== restrictTo
        ) {
          throw new Error("exam attempt: belongs to another paper");
        }
        setState({ kind: "ready", review });
      } catch (err) {
        if (ctrl.signal.aborted) return;
        console.error("[exam] attempt load failed", err);
        setState({ kind: "error" });
      }
    })();
    return () => ctrl.abort();
  }, [id, module, bookId, testNumber, restrictTo]);

  if (!id) return <Fragment key="live">{children(undefined)}</Fragment>;

  if (state.kind === "ready" && state.review.id === id) {
    return <Fragment key={id}>{children(state.review)}</Fragment>;
  }

  if (state.kind === "error") {
    const fresh = new URLSearchParams(sp.toString());
    fresh.delete("review");
    const qs = fresh.toString();
    return (
      <div className="pane-full flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <p className="text-sm font-semibold text-foreground">
          {state.pro ? "This review needs Pro." : "We couldn’t open this attempt."}
        </p>
        <p className="text-xs text-muted-foreground">
          {state.pro
            ? "Your attempt is saved — reviewing this test pack is part of Pro."
            : "It may have been removed, or the link is incomplete."}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <Link href="/progress" className="btn-solid btn-solid-sm inline-flex items-center px-3.5 text-xs font-bold">
            Back to progress
          </Link>
          <Link
            href={qs ? `${pathname}?${qs}` : pathname}
            className="inline-flex items-center rounded-lg bg-surface px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-border/60"
          >
            Practise again
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pane-full min-h-screen w-full bg-background">
      <LoadingPane className="min-h-screen" message="Opening your attempt…" />
    </div>
  );
}
