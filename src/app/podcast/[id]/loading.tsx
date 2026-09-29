import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the episode page (`page.tsx` + `listening-shell.tsx`): back link,
 * title / summary / source, the hook line, the one-row player bar
 * (`audio-player.tsx`), the tab switch, then the transcript in its bordered box
 * — the tab the page opens on.
 */
export default function PodcastEpisodeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />

        <div className="space-y-1.5">
          <Bar className="h-8 w-4/5 max-w-lg" />
          <Bar className="h-3 w-full max-w-xl" />
          <Bar className="h-2.5 w-32" />
        </div>

        <div className="space-y-5">
          {/* Hook */}
          <Bar className="h-3 w-full max-w-2xl" />

          {/* Player bar: skip, play, skip, time, scrubber, rate */}
          <div className="py-2">
            <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm sm:gap-3 sm:p-2.5">
              <Bar className="h-9 w-9 shrink-0 rounded-full" />
              <Bar className="h-11 w-11 shrink-0 rounded-full" />
              <Bar className="h-9 w-9 shrink-0 rounded-full" />
              <Bar className="h-3 w-8 shrink-0" />
              <Bar className="h-1.5 flex-1 rounded-full" />
              <Bar className="h-6 w-10 shrink-0 rounded-full" />
            </div>
          </div>

          {/* Transcript / Practice / Dictation / Vocabulary */}
          <div className="flex w-fit gap-1 rounded-lg border border-border bg-secondary/70 p-1">
            {[88, 72, 72, 84].map((w, i) => (
              <div key={i} className="skeleton h-[30px] rounded-lg" style={{ width: w }} />
            ))}
          </div>

          <section className="space-y-2">
            <Bar className="h-3 w-20" />
            <div className="space-y-3 rounded-lg border border-border bg-card p-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Bar key={i} className={`h-3 ${i % 3 === 0 ? "w-4/5" : "w-full"}`} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
