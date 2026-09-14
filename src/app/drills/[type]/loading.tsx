import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `DrillListView` — the view this route opens on: back link, header,
 * the difficulty chips and the drill card grid.
 *
 * Not the runner. The runner is mounted client-side from `?id=` and brings its
 * own spinner (`DrillRunnerLoader`), so the split passage/questions screen this
 * used to draw was never the thing that replaced it.
 */
export default function DrillTypeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <div>
          <Bar className="mb-4 h-3 w-28" />
          <div className="space-y-1">
            <Bar className="h-7 w-56 max-w-full" />
            <Bar className="h-3 w-40" />
          </div>
        </div>

        {/* Difficulty chips */}
        <div className="flex flex-wrap gap-1.5">
          {[48, 56, 68, 56].map((w, i) => (
            <Bar key={i} className="h-[26px] rounded-full" style={{ width: w }} />
          ))}
        </div>

        {/* Drill cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-l-2 border-black/[0.06] bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <Bar className="h-4 w-11/12" />
                  <Bar className="h-3 w-24" />
                </div>
                <Bar className="mt-0.5 h-4 w-12 shrink-0 rounded-full" />
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-center gap-2">
          <Bar className="h-8 w-8 rounded-lg" />
          <Bar className="h-3 w-24" />
          <Bar className="h-8 w-8 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
