import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { Card, CardContent } from "@/components/ui/card";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the reading/listening hubs (`drills-client.tsx`), the two routes
 * under `/drills` that actually fetch — header, the level filter, the
 * "Choose a question type" heading, then the card grid. The writing and
 * speaking hubs share this fallback; they render from static data, so it is
 * barely on screen there.
 *
 * Keep in sync with the hub: this drew a Cambridge/Daily tab row, an
 * explainer card and a level filter for releases after each had been taken
 * off the page.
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

        {/* Section heading + card grid, grouped the way the hub groups them */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Bar className="h-5 w-44" />
            <Bar className="h-3 w-12" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <Card
                key={i}
                className="min-h-[172px] justify-between hover:shadow-sm hover:ring-foreground/10"
              >
                {/* The type archetype's banner (`preview-banner.tsx`). */}
                <div className="h-[88px] border-b border-border/40 bg-gradient-to-b from-surface/70 to-card" />
                <CardContent className="flex flex-1 flex-col gap-3 pb-3 pt-3">
                  <div className="space-y-1.5">
                    <Bar className="h-4 w-3/4" />
                    <Bar className="h-3 w-full" />
                    <Bar className="h-3 w-5/6" />
                  </div>
                </CardContent>
                <div className="flex items-center justify-between border-t border-border/30 bg-secondary/25 px-4 py-2.5">
                  <Bar className="h-3 w-20" />
                  <Bar className="h-3 w-16" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
