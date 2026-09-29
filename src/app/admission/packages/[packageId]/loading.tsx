import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { LessonPathSkeleton } from "@/components/lesson/lesson-path-skeleton";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `package-client.tsx`: back link, the banner header, the sources
 * strip, the "Curriculum" heading with its done-count pill, and the lesson
 * timeline. The timeline is a rail with 40px nodes, not the bordered list
 * this drew for a release after the path replaced it; and the page ends
 * there — the enrol card this used to draw under it is gone.
 */
export default function PackageLessonsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />

        {/* Header — the painted banner most packages now carry; the few
            without one draw a shorter flag + title row, and the skeleton
            follows the majority. */}
        <Bar className="h-[200px] w-full rounded-[24px] sm:h-[240px]" />

        {/* Sources strip */}
        <Bar className="h-11 w-full rounded-xl" />

        {/* Section heading + progress pill */}
        <div className="flex items-center justify-between pt-1">
          <Bar className="h-5 w-28" />
          <Bar className="h-4 w-20 rounded-full" />
        </div>

        <LessonPathSkeleton rows={8} />
      </div>
    </div>
  );
}
