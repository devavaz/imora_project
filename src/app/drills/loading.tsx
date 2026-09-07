import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the reading/listening hubs (`drills-client.tsx`), the two routes
 * under `/drills` that actually fetch — header, the level filter, the
 * "Choose a question type" heading, then the card grid. The writing and
 * speaking hubs share this fallback and differ only in the control row;
 * they render from static data, so it is barely on screen there.
 *
 * Keep in sync with the hub: this drew a Cambridge/Daily tab row and an
 * explainer card for a release after both had been taken off the page.
 */
export default function DrillsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />

      <div className={PAGE_SHELL_CLASS}>
        {/* Header */}
        <div className="space-y-1">
          <Bar className="h-7 w-28" />
          <Bar className="h-3 w-80 max-w-full" />
        </div>

        {/* Level filter (Reading only, but reserve the slot) */}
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
              className="border border-border rounded-lg bg-card min-h-[160px] flex flex-col justify-between overflow-hidden"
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
