function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Route fallback for a lesson opened in `LessonChrome variant="split"` —
 * courses and admission packages both land here.
 *
 * It mirrors the player, not the app: full viewport, the sidebar gutter
 * cancelled the same way (`-ml-[180px]` above 901px), its own 14px header, and
 * the 70/30 panes `SPLIT_DEFAULT` opens with. The old skeletons drew the site
 * `Navbar` over a `100dvh - 3.5rem` box, so the sidebar was on screen for the
 * fallback and gone a frame later, and the whole column shifted 90px.
 */
export function LessonSplitSkeleton() {
  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-background min-[901px]:-ml-[180px]">
      {/* Player chrome: close, progress track, counters */}
      <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border/60 bg-background px-4 max-sm:px-2">
        <div className="flex min-w-0 items-center">
          <Bar className="h-9 w-9 rounded-lg" />
        </div>
        <Bar className="h-2.5 w-[min(44vw,32rem)] rounded-full max-sm:w-[46vw]" />
        <div className="flex min-w-0 items-center justify-end gap-3">
          <Bar className="h-4 w-12" />
          <Bar className="h-4 w-8" />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Reading pane */}
        <section className="min-h-0 w-[70%] shrink-0 overflow-hidden px-6 py-8 max-md:w-full max-md:flex-1 max-md:px-4 max-md:py-6">
          <div className="mx-auto max-w-[42rem]">
            <Bar className="mb-2 h-3 w-48 max-w-full" />
            <Bar className="mb-6 h-8 w-3/4 max-w-lg" />
            <div className="space-y-3">
              {Array.from({ length: 12 }).map((_, i) => (
                <Bar key={i} className={`h-3 ${i % 4 === 3 ? "w-2/3" : "w-full"}`} />
              ))}
            </div>
          </div>
        </section>

        {/* The drag handle between the panes is a 1px rule. */}
        <div className="hidden w-px shrink-0 bg-foreground/20 md:block" />

        {/* Working pane — quiz on courses, notes on admission */}
        <section className="hidden w-[30%] shrink-0 flex-col md:flex">
          <div className="min-h-0 flex-1 px-6 py-8">
            <div className="mx-auto max-w-[32rem] space-y-4">
              <Bar className="h-4 w-24" />
              <Bar className="h-24 w-full rounded-lg" />
              <Bar className="h-24 w-full rounded-lg" />
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-foreground/20 px-6 py-4">
            <Bar className="h-9 w-32 rounded-lg" />
          </div>
        </section>
      </div>
    </div>
  );
}

export default LessonSplitSkeleton;
