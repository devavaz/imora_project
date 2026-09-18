import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the Admission hub: header, the three tabs (all three are links to
 * their own routes now), and the destination posters — a bare 3:4 board each,
 * on the page's own five-across grid. There is no caption to mirror any more.
 *
 * Ten placeholders, not thirty: the grid is five across, so ten fills the
 * fold and the rest would be skeletons animating below it that no reader ever
 * sees before the page resolves.
 */
export default function AdmissionLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-56" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>
        <div className="flex w-fit flex-wrap gap-1 rounded-xl border border-border p-1 min-[901px]:hidden">
          <Bar className="h-9 w-36 rounded-lg" />
          <Bar className="h-9 w-32 rounded-lg" />
          <Bar className="h-9 w-32 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 pt-1 sm:gap-x-5 sm:gap-y-8 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Bar key={i} className="aspect-[3/4] w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
