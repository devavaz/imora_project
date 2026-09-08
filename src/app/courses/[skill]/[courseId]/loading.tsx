import Navbar from "@/components/Navbar";
import { PAGE_SHELL_CLASS } from "@/components/PageShell";
import { LessonPathSkeleton } from "@/components/lesson/lesson-path-skeleton";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Mirrors `course-lessons-client.tsx`: breadcrumb, header with the progress
 *  bar, the "Darslar" heading, then the lesson path. */
export default function CourseLessonsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_CLASS}>
        <Bar className="h-4 w-28" />

        {/* Header: eyebrow + badge, title, blurb, progress */}
        <div className="space-y-1.5">
          <Bar className="h-3 w-24" />
          <Bar className="h-7 w-64 max-w-full" />
          <Bar className="h-3 w-full max-w-md" />
          <div className="mt-3 flex items-center gap-3">
            <Bar className="h-1.5 w-48 rounded-full max-md:w-36" />
            <Bar className="h-3 w-32" />
          </div>
        </div>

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
