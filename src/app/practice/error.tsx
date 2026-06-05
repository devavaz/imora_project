"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowClockwise, House, WarningOctagon } from "@phosphor-icons/react";

// Practice-only error boundary. Beats a white screen and gives testers a way
// to recover without losing the rest of their session.
export default function PracticeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surface to console in dev; in prod, hosting platforms capture this.
    console.error("[practice error boundary]", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-200 bg-red-50">
          <WarningOctagon size={28} weight="duotone" className="text-red-500" />
        </div>
        <h2 className="text-xl font-black text-foreground">
          Something broke during practice
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          The session hit an unexpected error. Your overall progress is safe —
          you can retry the screen, or head back to the question bank.
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] text-muted/70">
            ref: {error.digest}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={reset}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover"
          >
            <ArrowClockwise size={14} weight="bold" />
            Try again
          </button>
          <Link
            href="/practice/questions"
            className="flex items-center gap-1.5 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-surface"
          >
            <House size={14} weight="bold" />
            Back to bank
          </Link>
        </div>
      </div>
    </div>
  );
}
