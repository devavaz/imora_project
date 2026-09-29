import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

export default function TestsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />

      <div className={PAGE_SHELL_CLASS}>
        {/* Page header */}
        <div className="space-y-1">
          <Bar className="h-7 w-44" />
          <Bar className="h-3 w-72 max-w-full" />
        </div>

        {/* Category tabs (All + sources) */}
        <div className="flex gap-1 w-fit rounded-xl border border-border p-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <Bar key={i} className="h-9 w-24 rounded-lg" />
          ))}
        </div>

        {/* Skill sub-tabs (UnderlineTabs) */}
        <div className="flex items-center gap-6 border-b border-border/50">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="pb-2.5">
              <Bar className="h-5 w-20" />
            </div>
          ))}
        </div>

        {/* Search + part chips — one group, as in tests-client.tsx. The
            filter "Reset" link only appears once a filter is set. */}
        <div className="space-y-3">
          <Bar className="h-[30px] w-full max-w-md rounded-lg" />
          {/* Reading, the default skill: Full Test + Part 1–3 */}
          <div className="flex gap-1.5 flex-wrap">
            {Array.from({ length: 4 }).map((_, i) => (
              <Bar key={i} className="h-[30px] w-20 rounded-full" />
            ))}
          </div>
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-2">
          <Bar className="h-4 w-40" />
          <Bar className="h-3 w-14" />
        </div>

        {/* Card grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="border border-border rounded-xl p-4 bg-card min-h-[150px] flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex gap-1.5">
                    <Bar className="h-4 w-14" />
                    <Bar className="h-4 w-12" />
                  </div>
                  <Bar className="h-4 w-10" />
                </div>
                <Bar className="h-4 w-3/4" />
                <div className="space-y-1.5">
                  <Bar className="h-3 w-full" />
                  <Bar className="h-3 w-5/6" />
                </div>
              </div>
              <div className="border-t border-border/30 pt-3 flex items-center justify-between">
                <Bar className="h-3 w-16" />
                <Bar className="h-3 w-12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
