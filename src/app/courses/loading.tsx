import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Mirrors the courses hub: header, skill tabs, book-spine grid. */
export default function CoursesLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-40" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>
        <div className="flex w-fit gap-1 rounded-xl border border-border p-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Bar key={i} className="h-9 w-24 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-[3/4.2] rounded-l-[3px] rounded-r-[6px] skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}
