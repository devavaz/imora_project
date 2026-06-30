import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

export default function VocabularyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="space-y-2">
          <Bar className="h-3 w-32" />
          <Bar className="h-7 w-36" />
          <Bar className="h-3 w-80 max-w-full" />
        </div>

        {/* Hero: review due */}
        <div className="rounded-2xl bg-card ring-1 ring-foreground/10 shadow-sm p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="skeleton h-[88px] w-[88px] rounded-full shrink-0" />
            <div className="flex-1 space-y-2.5">
              <Bar className="h-5 w-56 max-w-full" />
              <Bar className="h-3 w-full max-w-md" />
              <div className="space-y-1.5 max-w-xs pt-1">
                <Bar className="h-2.5 w-full" />
                <Bar className="h-1.5 w-full rounded-full" />
              </div>
            </div>
            <Bar className="h-11 w-32 rounded-xl shrink-0" />
          </div>
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl bg-card ring-1 ring-foreground/10 shadow-sm p-3.5 flex items-center gap-3"
            >
              <Bar className="h-9 w-9 rounded-lg shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Bar className="h-4 w-10" />
                <Bar className="h-2.5 w-20" />
              </div>
            </div>
          ))}
        </div>

        {/* Decks: heading + filter */}
        <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
          <Bar className="h-4 w-28" />
          <div className="flex gap-1 w-fit bg-secondary/40 p-0.5 rounded-lg border border-border/45">
            {Array.from({ length: 3 }).map((_, i) => (
              <Bar key={i} className="h-7 w-20" />
            ))}
          </div>
        </div>

        {/* Deck card grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg bg-card ring-1 ring-foreground/10 shadow-sm overflow-hidden flex flex-col"
            >
              <div className="p-2.5 flex-1 space-y-2">
                <div className="flex items-start justify-between">
                  <Bar className="h-7 w-7 rounded-md" />
                  <Bar className="h-5 w-12 rounded-full" />
                </div>
                <div className="space-y-1.5 pt-1">
                  <Bar className="h-3.5 w-4/5" />
                  <Bar className="h-2.5 w-full" />
                  <Bar className="h-2.5 w-2/3" />
                </div>
              </div>
              <div className="py-1.5 px-2.5 flex items-center justify-between bg-secondary/25 border-t border-border/30">
                <Bar className="h-2.5 w-14" />
                <Bar className="h-2.5 w-12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
