import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Mirrors the BBC hub (`page.tsx`): header, show tabs, the show blurb and
 *  count, then two columns of `EpisodeCard`. */
export default function PodcastLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-48" />
          <Bar className="h-3 w-full max-w-lg" />
        </div>
        <div className="flex w-fit max-w-full gap-1 overflow-hidden rounded-xl border border-border p-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Bar key={i} className="h-9 w-20 shrink-0 rounded-lg" />
          ))}
        </div>
        <div className="space-y-1">
          <Bar className="h-3 w-full max-w-md" />
          <Bar className="h-2.5 w-24" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            // Same frame as `episode-card.tsx`: show badge + duration, title,
            // a two-line summary, the date.
            <div key={i} className="rounded-lg border border-l-2 border-black/[0.06] border-l-transparent bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <Bar className="h-4 w-16 rounded-md" />
                <Bar className="h-3 w-10" />
              </div>
              <Bar className="mt-2 h-4 w-3/4" />
              <div className="mt-1.5 space-y-1.5">
                <Bar className="h-3 w-full" />
                <Bar className="h-3 w-5/6" />
              </div>
              <Bar className="mt-2.5 h-2.5 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
