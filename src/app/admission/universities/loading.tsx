import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `UniversityList`: the 26px title and its two-line description, the
 * full-width search, the six filter controls (two across on a phone, three on
 * a tablet, one wrapping row on desktop), the count, and the table.
 *
 * Without this file the route fell through to `/admission/loading.tsx` — the
 * hub's poster grid, in the hub's wider column. This page uses the default
 * `PageShell` width, so the placeholder does too.
 */
export default function UniversitiesLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <div className="space-y-5">
          <div className="space-y-2.5">
            <Bar className="h-8 w-48" />
            <Bar className="h-3.5 w-full max-w-xl" />
            <Bar className="h-3.5 w-2/3 max-w-sm" />
          </div>

          <div className="space-y-2.5">
            <Bar className="h-10 w-full rounded-full" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
              {["lg:w-[136px]", "lg:w-[200px]", "lg:w-[136px]", "lg:w-[168px]", "lg:w-[130px]", "lg:w-[104px]"].map(
                (w, i) => (
                  <Bar key={i} className={`h-10 rounded-full ${w}`} />
                ),
              )}
            </div>
          </div>

          <Bar className="h-3 w-28" />

          <div className="pane overflow-hidden rounded-2xl bg-card">
            <div className="hidden border-b border-border/60 px-5 py-3.5 md:block">
              <Bar className="h-2.5 w-full max-w-[60%]" />
            </div>
            <div className="divide-y divide-border/50">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-4 md:px-5">
                  <Bar className="h-[17px] w-[26px] flex-none rounded-[3px]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Bar className="h-3.5 w-3/5 md:w-2/5" />
                    <Bar className="h-3 w-4/5 md:w-1/3" />
                  </div>
                  <Bar className="hidden h-4 w-8 md:block" />
                  <Bar className="hidden h-4 w-16 md:block" />
                  <Bar className="hidden h-5 w-24 rounded-full md:block" />
                  <Bar className="hidden h-4 w-20 md:block" />
                  <Bar className="h-4 w-4 flex-none" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
