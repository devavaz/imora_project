import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors VocabularyClient (src/app/vocabulary/vocabulary-client.tsx) exactly:
 * header → 3 stat cards → hero CTA → "Word decks" heading → deck grid.
 * Uses the same `bg-white border border-border shadow-sm` card chrome as the
 * real page (and the /home skeleton) so the swap is seamless.
 * Keep in sync if the hub layout changes.
 */
export default function VocabularyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <div className="flex-1 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Header */}
        <div className="space-y-1">
          <Bar className="h-7 w-40" />
          <Bar className="h-3 w-full max-w-xl" />
          <Bar className="h-3 w-4/5 max-w-lg" />
        </div>

        {/* Stat cards — Due today · Mastered · My words */}
        <div className="grid grid-cols-3 gap-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-white p-3 shadow-sm">
              <Bar className="h-7 w-7 rounded-lg" />
              <Bar className="mt-2 h-6 w-10" />
              <Bar className="mt-1.5 h-2.5 w-16" />
            </div>
          ))}
        </div>

        {/* Hero CTA */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 p-5 sm:p-6">
            <div className="flex-1 min-w-0 space-y-2.5">
              <Bar className="h-5 w-56 max-w-full" />
              <Bar className="h-3 w-full max-w-md" />
              <Bar className="h-3 w-4/5 max-w-sm" />
            </div>
            <Bar className="h-11 w-36 rounded-xl shrink-0" />
          </div>
        </div>

        {/* Word decks heading */}
        <div className="flex items-center gap-2">
          <Bar className="h-4 w-4 rounded" />
          <Bar className="h-4 w-28" />
        </div>

        {/* Deck card grid — matches DeckCard chrome */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl bg-white border border-border shadow-sm overflow-hidden flex flex-col"
            >
              <div className="p-3 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <Bar className="h-8 w-8 rounded-lg" />
                  <Bar className="h-5 w-12 rounded-full" />
                </div>
                <div className="mt-2.5 space-y-1.5">
                  <Bar className="h-3.5 w-4/5" />
                  <Bar className="h-2.5 w-full" />
                  <Bar className="h-2.5 w-2/3" />
                </div>
                <div className="mt-3 space-y-1.5">
                  <Bar className="h-1.5 w-full rounded-full" />
                  <Bar className="h-2.5 w-16" />
                </div>
              </div>
              <div className="py-2 px-3 flex items-center justify-between bg-secondary/20 border-t border-border/40">
                <Bar className="h-2.5 w-16" />
                <Bar className="h-2.5 w-10" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
