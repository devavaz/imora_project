import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

export default function TestsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <div className="flex-1 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Page header */}
        <div className="space-y-1">
          <Bar className="h-7 w-44" />
          <Bar className="h-3 w-72 max-w-full" />
        </div>

        {/* Category tabs (All + sources) */}
        <div className="flex gap-1 w-fit bg-secondary/30 p-0.5 rounded-lg border border-border/30">
          {Array.from({ length: 7 }).map((_, i) => (
            <Bar key={i} className="h-7 w-20" />
          ))}
        </div>

        {/* Skill sub-tabs */}
        <div className="flex items-center gap-6 border-b border-border/40 pb-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Bar key={i} className="h-4 w-20" />
          ))}
        </div>

        {/* Search + filter row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Bar className="h-9 flex-1 max-w-md rounded-lg" />
          <div className="flex items-center gap-3">
            <Bar className="h-7 w-28 rounded-lg" />
          </div>
        </div>

        {/* Part chips */}
        <div className="flex gap-1.5 flex-wrap">
          {Array.from({ length: 5 }).map((_, i) => (
            <Bar key={i} className="h-7 w-20 rounded-full" />
          ))}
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
