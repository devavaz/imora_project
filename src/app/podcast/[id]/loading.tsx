import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Player + transcript column while the episode (and timings) load. */
export default function PodcastEpisodeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />
        <div className="space-y-2">
          <Bar className="h-7 w-4/5 max-w-lg" />
          <Bar className="h-3 w-full max-w-md" />
        </div>
        <div className="pane space-y-4 p-5">
          <Bar className="h-12 w-full rounded-full" />
          <div className="flex items-center gap-3">
            <Bar className="h-11 w-11 rounded-full" />
            <Bar className="h-2 flex-1 rounded-full" />
            <Bar className="h-3 w-10" />
          </div>
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Bar key={i} className={`h-3 ${i % 3 === 0 ? "w-4/5" : "w-full"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
