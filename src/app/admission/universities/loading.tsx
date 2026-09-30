import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { Bar, UniversityListSkeleton } from "@/components/admission/university-list-skeleton";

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

          <UniversityListSkeleton />
        </div>
      </div>
    </div>
  );
}
