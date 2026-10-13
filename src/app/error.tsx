"use client";

// Route-level error boundary. Catches render/runtime errors thrown anywhere
// below the root layout and shows a recovery screen instead of a blank page.
// Next.js renders this automatically when a Server/Client Component throws.

import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/report-error";

const RELOAD_STAMP = "imora.staleBuildReload";

function isStaleBuildError(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    /Loading (CSS )?chunk [^ ]+ failed|Failed to fetch dynamically imported module/i.test(
      error.message ?? "",
    )
  );
}

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // A deploy replaces every chunk, so a tab opened before it asks for files
  // that no longer exist. `reset()` re-renders with the same stale manifest and
  // fails the same way; only a reload fetches the new one.
  const staleBuild = isStaleBuildError(error);

  useEffect(() => {
    reportClientError(error);
    if (!staleBuild) return;
    // Once per tab per minute: a chunk that is really missing must not loop.
    try {
      const last = Number(sessionStorage.getItem(RELOAD_STAMP));
      if (last > 0 && Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOAD_STAMP, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [error, staleBuild]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center px-6 rail-escape min-[901px]:w-screen">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-slate-400">
          Something went wrong
        </p>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          This page hit an unexpected error
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Your progress is safe. Try again, and if it keeps happening, message
          support on Telegram.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] text-slate-400">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={staleBuild ? () => window.location.reload() : reset}
            className="btn-solid btn-solid-sm inline-flex items-center px-4 text-sm font-bold"
          >
            Try again
          </button>
          <Link
            href="/home"
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
