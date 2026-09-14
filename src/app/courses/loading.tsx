import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { SKILL_ORDER } from "@/data/courses/ielts-curriculum";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `/courses/[skill]` (`skill-courses-client.tsx`): header, the skill
 * pill row, and the book-spine grid.
 *
 * Every route under /courses is now a shelf — `/courses` and `/courses/all`
 * both redirect to `/courses/ielts`, and rooms are switched from the rail's
 * Lessons flyout — so the one shape this file cannot read from params is also
 * the only shape there is. The pill count is `SKILL_ORDER` + All, which is the
 * row IELTS draws; a single-shelf room (Mindset, Career) draws none and settles
 * up by that row's height.
 */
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
          {Array.from({ length: SKILL_ORDER.length + 1 }).map((_, i) => (
            <Bar key={i} className="h-9 w-24 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Bar key={i} className="aspect-[3/4] rounded-l-[3px] rounded-r-[7px]" />
          ))}
        </div>
      </div>
    </div>
  );
}
