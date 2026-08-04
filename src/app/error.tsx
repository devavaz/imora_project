"use client";

// Route-level error boundary. Catches render/runtime errors thrown anywhere
// below the root layout and shows a recovery screen instead of a blank page.
// Next.js renders this automatically when a Server/Client Component throws.

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surfaces in browser console + server logs. Hook for Sentry/PostHog later:
    // if (typeof window !== "undefined" && window.Sentry) window.Sentry.captureException(error);
    console.error("Route error boundary:", error);
  }, [error]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center px-6 min-[901px]:-ml-[180px] min-[901px]:w-screen">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-slate-400">
          Something went wrong
        </p>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          This page hit an unexpected error
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Your progress is safe. Try again, and if it keeps happening, let us
          know via the feedback button.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] text-slate-400">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={reset}
            className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900"
          >
            Try again
          </button>
          <Link
            href="/home"
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
