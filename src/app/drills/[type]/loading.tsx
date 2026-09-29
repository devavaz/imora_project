import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `DrillReelView` — the view this route opens on: the drill board
 * (`BoardShell`) with the type's brief inside it (`BriefLayout`): title, the
 * Trains / Trap / Move rows, the difficulty filter, then the topic reel.
 *
 * Not the runner. The runner is mounted client-side from `?id=` and brings its
 * own spinner (`DrillRunnerLoader`). And not a card grid either — the type page
 * deals a topic instead of paginating, and this drew the old grid and pager
 * for a release after both had gone.
 */
export default function DrillTypeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />
      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <section className="flex min-h-[calc(100dvh-7rem)] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm min-[1120px]:min-h-0">
          {/* Board header: back */}
          <header className="flex shrink-0 items-center gap-3 border-b border-border/60 px-4 py-2.5">
            <Bar className="h-8 w-8 rounded-lg" />
          </header>

          {/* Brief */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-5 py-10">
              <Bar className="h-8 w-64 max-w-full" />

              <ul className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="flex gap-3">
                    <Bar className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="flex-1 space-y-1.5 pt-0.5">
                      <Bar className="h-3.5 w-full" />
                      <Bar className="h-3.5 w-2/3" />
                    </div>
                  </li>
                ))}
              </ul>

              {/* Difficulty filter */}
              <Bar className="h-9 w-64 rounded-lg" />

              {/* Topic reel: count, the one-row window, the deal button */}
              <div className="space-y-3">
                <Bar className="h-3 w-20" />
                <Bar className="h-[44px] w-full rounded-xl" />
                <div className="flex items-center gap-3">
                  <Bar className="mb-1 h-[46px] w-40 rounded-lg" />
                  <Bar className="mb-1 h-3 w-16" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
