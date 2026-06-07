import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`rounded bg-secondary/50 animate-pulse ${className ?? ""}`} />;
}

export default function DrillRunnerLoading() {
  return (
    <div className="h-screen bg-background text-foreground flex overflow-hidden">
      <Navbar />

      <main className="flex-1 flex flex-col min-w-0">
        {/* Compact top bar */}
        <header className="border-b border-border/45 px-5 md:px-7 py-3 flex items-center justify-between gap-3 shrink-0 bg-card/40">
          <Bar className="h-3 w-10" />
          <div className="flex items-center gap-2">
            <Bar className="h-4 w-32" />
            <Bar className="h-4 w-14" />
            <Bar className="h-3 w-12" />
          </div>
        </header>

        {/* Progress dots */}
        <div className="border-b border-border/40 px-5 md:px-7 py-2.5 shrink-0 flex items-center gap-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Bar
              key={i}
              className={i === 0 ? "h-1.5 w-8" : "h-1.5 w-4"}
            />
          ))}
        </div>

        {/* Split panes */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Passage column */}
          <article className="md:basis-3/5 md:max-w-[760px] overflow-y-auto px-5 md:px-8 py-6 md:py-8 md:border-r border-b md:border-b-0 border-border/45">
            <div className="space-y-2 mb-6">
              <Bar className="h-7 w-2/3" />
              <Bar className="h-3 w-5/6" />
            </div>

            {/* Paragraphs */}
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex gap-3">
                  <Bar className="h-6 w-6 shrink-0 rounded" />
                  <div className="flex-1 space-y-1.5">
                    <Bar className="h-3 w-full" />
                    <Bar className="h-3 w-full" />
                    <Bar className="h-3 w-11/12" />
                    <Bar className="h-3 w-5/6" />
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* Questions column */}
          <section className="md:basis-2/5 flex-1 flex flex-col min-h-0 bg-secondary/15">
            <div className="flex-1 px-5 md:px-6 py-6 space-y-4">
              {/* Instructions block */}
              <div className="space-y-1.5">
                <Bar className="h-3 w-3/4" />
                <Bar className="h-3 w-1/2" />
              </div>

              {/* Choice pool (if any) */}
              <div className="space-y-1.5 pt-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Bar key={i} className="h-3 w-full" />
                ))}
              </div>

              {/* Question items */}
              <div className="space-y-3 pt-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="rounded-lg border border-border bg-card p-3 space-y-2">
                    <Bar className="h-3 w-1/3" />
                    <Bar className="h-8 w-full rounded-md" />
                  </div>
                ))}
              </div>
            </div>

            {/* Sticky bottom CTA */}
            <div className="border-t border-border/45 px-5 md:px-6 py-3 bg-card/80 shrink-0 flex items-center justify-between gap-3">
              <Bar className="h-3 w-24" />
              <Bar className="h-8 w-20 rounded-md" />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
