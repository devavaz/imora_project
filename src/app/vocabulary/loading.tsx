import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors VocabularyClient (src/app/vocabulary/vocabulary-client.tsx) exactly:
 * header → today hero → stat strip → filter row → deck grid.
 * Uses the same `bg-white border border-border` card chrome as the
 * real page (and the /home skeleton) so the swap is seamless.
 * Keep in sync if the hub layout changes.
 */
export default function VocabularyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />

      <div className={PAGE_SHELL_CLASS}>
        {/* Header */}
        <div className="space-y-1">
          <Bar className="h-7 w-40" />
          <Bar className="h-3 w-full max-w-xl" />
          <Bar className="h-3 w-4/5 max-w-lg" />
        </div>

        {/* Today hero — ring · copy · CTA */}
        <div className="relative overflow-hidden pane">
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 p-5 sm:p-6">
            <Bar className="h-[72px] w-[72px] rounded-full shrink-0" />
            <div className="flex-1 min-w-0 space-y-2.5">
              <Bar className="h-5 w-56 max-w-full" />
              <Bar className="h-3 w-full max-w-md" />
              <Bar className="h-3 w-4/5 max-w-sm" />
            </div>
            <Bar className="h-11 w-36 rounded-lg shrink-0" />
          </div>
        </div>

        {/* Stat strip — Learning · Mastered · My words */}
        <div className="pane grid grid-cols-3 divide-x divide-border/50 p-0 overflow-hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5 px-4 py-3">
              <Bar className="h-3.5 w-3.5 rounded" />
              <Bar className="h-4 w-6" />
              <Bar className="h-2.5 w-14" />
            </div>
          ))}
        </div>

        {/* Filter tabs + deck search */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <Bar className="h-9 w-64 rounded-lg shrink-0" />
          <Bar className="h-9 flex-1 rounded-lg" />
        </div>

        {/* Deck card grid — matches DeckCard chrome */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="pane overflow-hidden flex flex-col"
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
