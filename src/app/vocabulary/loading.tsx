import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors VocabularyClient (src/app/vocabulary/vocabulary-client.tsx) exactly:
 * header → the practice board. Same `pane` chrome, same tile count, height,
 * gap and breakpoints, so the swap is seamless. Keep in sync if the board
 * changes — the old skeleton drew a deck grid that had not been on the page
 * for a release, and then a four-tile board after it had grown.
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

        {/* Focus bar — a bare row on a rule, above the board */}
        <div className="mb-3 flex items-center gap-2.5 border-b border-border/60 pb-2.5">
          <Bar className="h-4 w-4 shrink-0" />
          <Bar className="h-4 w-36" />
          <div className="flex-1">
            <Bar className="h-3 w-20" />
          </div>
          {/* The bordered pill that opens the focus picker */}
          <Bar className="h-[26px] w-24 shrink-0 rounded-full" />
        </div>

        {/* Practice board — six tiles, glyph over a four-line text block */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="pane flex min-h-[13.5rem] flex-col p-5 lg:min-h-[16rem]"
            >
              <div className="flex flex-1 items-center justify-center">
                <Bar className="h-28 w-28 rounded-2xl" />
              </div>
              <div className="space-y-1.5">
                <Bar className="mb-1.5 h-[3px] w-[22px] rounded-full" />
                <Bar className="h-5 w-28" />
                <Bar className="h-3 w-full max-w-[15rem]" />
                <Bar className="h-2.5 w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
