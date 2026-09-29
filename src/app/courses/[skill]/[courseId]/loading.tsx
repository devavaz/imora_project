import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { LessonPathSkeleton } from "@/components/lesson/lesson-path-skeleton";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Mirrors `course-lessons-client.tsx`: breadcrumb, the masthead (cover plate,
 *  title, the size line and the progress bar), the source-coverage strip, the
 *  "Darslar" heading, then the lesson path. */
export default function CourseLessonsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />

        {/* Masthead: plate, title, blurb, size line, progress */}
        <div className="flex gap-4 max-sm:gap-3">
          <Bar className="h-24 w-[72px] shrink-0 rounded-md max-sm:h-20 max-sm:w-[60px]" />
          <div className="flex-1 space-y-1.5">
            <Bar className="h-7 w-64 max-w-full" />
            <Bar className="h-3 w-full max-w-md" />
            <Bar className="mt-2.5 h-3 w-44" />
            <Bar className="mt-3 h-1.5 w-48 rounded-full max-md:w-36" />
          </div>
        </div>

        {/* Source-coverage strip (the sources modal's trigger) */}
        <Bar className="h-11 w-full rounded-xl" />

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <Bar className="h-5 w-20" />
          <Bar className="h-3 w-10" />
        </div>

        <LessonPathSkeleton rows={6} />
      </div>
    </div>
  );
}
