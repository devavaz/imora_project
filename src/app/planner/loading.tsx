import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Wide calendar chrome while the planner chunk loads. */
export default function PlannerLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="flex items-center justify-between gap-4">
          <Bar className="h-7 w-36" />
          <div className="flex gap-2">
            <Bar className="h-9 w-24 rounded-lg" />
            <Bar className="h-9 w-24 rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2 max-md:grid-cols-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="pane min-h-[180px] space-y-3 p-3 max-md:min-h-24">
              <Bar className="h-3 w-16" />
              <Bar className="h-8 w-full rounded-lg" />
              <Bar className="h-8 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
