import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the strategy page: the page header, then `StrategyPanel` — a step
 * rail (a 248px column from 1024px, a strip above the content below it) and
 * the step's heading, copy, checklist and footer.
 *
 * Without this file the route fell through to `/admission/loading.tsx` and
 * drew the hub's poster grid.
 */
export default function StrategyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-2">
          <Bar className="h-7 w-48" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>

        <div className="pt-2">
          <div className="grid overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[248px_1fr]">
            <div className="border-b border-border p-6 lg:border-b-0 lg:border-r lg:p-7">
              <div className="hidden space-y-6 lg:block">
                {["w-28", "w-24", "w-26", "w-22"].map((w, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Bar className="h-[23px] w-[23px] rounded-full" />
                    <Bar className={`h-3.5 ${w}`} />
                  </div>
                ))}
              </div>
              <div className="flex gap-2 lg:hidden">
                {[0, 1, 2, 3].map((i) => (
                  <Bar key={i} className="h-[23px] w-[23px] rounded-full" />
                ))}
              </div>
            </div>

            <div className="space-y-4 p-6 lg:p-9">
              <Bar className="h-2.5 w-24" />
              <Bar className="h-7 w-80 max-w-full" />
              <div className="space-y-2 pt-1">
                <Bar className="h-3.5 w-full max-w-lg" />
                <Bar className="h-3.5 w-full max-w-lg" />
                <Bar className="h-3.5 w-2/3 max-w-sm" />
              </div>
              <div className="space-y-3 pt-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <Bar className="h-4 w-4 rounded-full" />
                    <Bar className="h-3.5 w-56 max-w-full" />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-border pt-5 lg:mt-16">
                <Bar className="h-3 w-40" />
                <Bar className="h-11 w-32 rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
