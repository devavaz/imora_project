/**
 * The applications board while it loads — the same shape the route's
 * `loading.tsx` and the board's own pre-hydration pass draw, so the two
 * placeholders a returning student sees in a row are one placeholder.
 *
 * It mirrors the board, not the onboarding: the board is what a student with
 * a list sees, and a first visit skips it — with nothing stored locally, the
 * onboarding renders the moment the page hydrates.
 *
 * No `"use client"`: `loading.tsx` renders it on the server.
 */
function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

export function ApplicationsSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading your applications">
      {/* PageHeader: title + one-line description, actions on the right. */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <Bar className="h-7 w-52 max-w-full" />
          <Bar className="h-3 w-72 max-w-full" />
        </div>
        <div className="flex shrink-0 gap-2">
          <Bar className="hidden h-[38px] w-[104px] rounded-[10px] sm:block" />
          <Bar className="h-[38px] w-[78px] rounded-[10px]" />
        </div>
      </div>

      {/* SummaryCard: three figures side by side, stacked on a phone. */}
      <div className="pane grid divide-y divide-border/50 rounded-2xl bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2.5 px-5 py-5">
            <Bar className="h-3 w-24" />
            <Bar className="h-7 w-20" />
            <Bar className="h-3 w-32" />
          </div>
        ))}
      </div>

      {/* Shortlist / Timeline tabs. */}
      <Bar className="h-[46px] w-full rounded-xl sm:w-64" />

      {/* The list, and the open application beside it from 1024px. */}
      <div className="pane grid items-start overflow-hidden rounded-2xl bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="divide-y divide-border/50">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-4">
              <Bar className="h-3 w-3" />
              <Bar className="h-[17px] w-[26px] rounded-[3px]" />
              <div className="flex-1 space-y-2">
                <Bar className="h-3.5 w-3/5" />
                <Bar className="h-3 w-2/5" />
              </div>
              <Bar className="h-3 w-7" />
            </div>
          ))}
        </div>
        <div className="hidden space-y-5 border-l border-border/60 p-6 lg:block">
          <div className="flex items-center gap-3">
            <Bar className="h-[17px] w-[26px] rounded-[3px]" />
            <Bar className="h-5 w-48" />
          </div>
          <Bar className="h-3 w-40" />
          <div className="space-y-4 pt-4">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Bar className="h-5 w-5 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Bar className="h-3.5 w-1/2" />
                  <Bar className="h-3 w-2/3" />
                </div>
                <Bar className="h-3 w-12" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
