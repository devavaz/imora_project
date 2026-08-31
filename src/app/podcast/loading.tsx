import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Mirrors the BBC hub: header, show tabs, two-column episode cards. */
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
          <Bar className="h-3 w-24" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="pane space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <Bar className="h-4 w-3/4" />
                <Bar className="h-4 w-10" />
              </div>
              <Bar className="h-3 w-full" />
              <Bar className="h-3 w-5/6" />
              <div className="flex items-center gap-2">
                <Bar className="h-3 w-14" />
                <Bar className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
