import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors VocabularyClient (src/app/vocabulary/vocabulary-client.tsx):
 * header → hero CTA → deck grid → save-a-word hint.
 * Keep in sync if the hub layout changes.
 */
export default function VocabularyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="space-y-2">
          <Bar className="h-7 w-36" />
          <Bar className="h-3 w-80 max-w-full" />
        </div>

        {/* Hero CTA */}
        <div className="relative overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10 shadow-sm p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex-1 space-y-2.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Bar className="h-5 w-56 max-w-full" />
                <Bar className="h-5 w-36 rounded-full" />
              </div>
              <Bar className="h-3 w-full max-w-md" />
              <Bar className="h-3 w-4/5 max-w-sm" />
            </div>
            <Bar className="h-11 w-36 rounded-xl shrink-0" />
          </div>
        </div>

        {/* Decks heading */}
        <div className="flex items-center gap-2 pt-1">
          <Bar className="h-4 w-4 rounded" />
          <Bar className="h-4 w-28" />
        </div>

        {/* Deck card grid — matches DeckCard chrome */}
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
              <div className="py-1.5 px-2.5 flex items-center justify-end bg-secondary/25 border-t border-border/30">
                <Bar className="h-2.5 w-16" />
              </div>
            </div>
          ))}
        </div>

        {/* Save-a-word hint */}
        <div className="bg-brand-surface ring-1 ring-brand-primary/10 rounded-xl p-4 flex items-start gap-3">
          <Bar className="h-8 w-8 rounded-lg shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Bar className="h-4 w-48" />
            <Bar className="h-3 w-full max-w-md" />
            <Bar className="h-3 w-4/5 max-w-sm" />
          </div>
        </div>
      </div>
    </div>
  );
}
