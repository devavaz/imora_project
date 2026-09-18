import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { LessonPathSkeleton } from "@/components/lesson/lesson-path-skeleton";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `package-client.tsx`: back link, flag + title header, the sources
 * strip, the "Curriculum" heading with its done-count pill, the lesson
 * timeline, and the enrol CTA under it. The timeline is a rail with 40px
 * nodes, not the bordered list this drew for a release after the path
 * replaced it.
 */
export default function PackageLessonsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />

        {/* Header — flag chip, title, tagline */}
        <div className="flex items-start gap-3.5">
          <Bar className="mt-1 h-[30px] w-[45px] shrink-0 rounded" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bar className="h-7 w-48" />
            <Bar className="h-3 w-full max-w-md" />
          </div>
        </div>

        {/* Sources strip */}
        <Bar className="h-11 w-full rounded-xl" />

        {/* Section heading + progress pill */}
        <div className="flex items-center justify-between pt-1">
          <Bar className="h-5 w-28" />
          <Bar className="h-4 w-20 rounded-full" />
        </div>

        <LessonPathSkeleton rows={8} />

        {/* Enrol CTA */}
        <Bar className="h-[86px] w-full rounded-xl" />
      </div>
    </div>
  );
}
