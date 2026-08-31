import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Lesson list for one admission package. */
export default function PackageLessonsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />
        <div className="flex items-start gap-3.5">
          <Bar className="mt-1 h-[30px] w-[45px] shrink-0 rounded" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bar className="h-7 w-48" />
            <Bar className="h-3 w-full max-w-md" />
          </div>
        </div>
        <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border bg-card">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-16 skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}
