import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`rounded bg-secondary/50 animate-pulse ${className ?? ""}`} />;
}

export default function DrillsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="space-y-2">
          <Bar className="h-3 w-32" />
          <Bar className="h-7 w-32" />
          <Bar className="h-3 w-80" />
        </div>

        {/* Category tabs (Cambridge / Daily) */}
        <div className="flex gap-1 w-fit bg-secondary/30 p-0.5 rounded-lg border border-border/30">
          {Array.from({ length: 2 }).map((_, i) => (
            <Bar key={i} className="h-7 w-24" />
          ))}
        </div>

        {/* Explainer card */}
        <div className="rounded-xl bg-brand-surface ring-1 ring-brand-primary/10 p-4 flex items-start gap-3">
          <Bar className="h-8 w-8 rounded-lg shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Bar className="h-4 w-72" />
            <Bar className="h-3 w-full max-w-md" />
          </div>
          <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
            <Bar className="h-2.5 w-14" />
            <Bar className="h-5 w-10" />
          </div>
        </div>

        {/* Level filter (Daily-only, but reserve the slot) */}
        <div className="flex items-center gap-3">
          <Bar className="h-3 w-10" />
          <Bar className="h-7 w-24 rounded-lg" />
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <Bar className="h-4 w-44" />
          <Bar className="h-3 w-12" />
        </div>

        {/* Drill type card grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className="border border-border rounded-xl bg-card min-h-[160px] flex flex-col justify-between overflow-hidden"
            >
              <div className="p-4 space-y-3 flex-1">
                <div className="flex items-start justify-between">
                  <Bar className="h-9 w-9 rounded-lg" />
                  <div className="flex gap-1.5">
                    <Bar className="h-4 w-10" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Bar className="h-4 w-3/4" />
                  <Bar className="h-3 w-full" />
                  <Bar className="h-3 w-5/6" />
                </div>
              </div>
              <div className="py-2.5 px-4 flex items-center justify-between bg-secondary/25 border-t border-border/30">
                <Bar className="h-3 w-20" />
                <Bar className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
