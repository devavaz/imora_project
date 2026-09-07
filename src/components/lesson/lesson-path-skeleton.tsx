function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * The lesson timeline while a course or admission package loads: the rail with
 * its 40px nodes, a title and a summary line each. Both surfaces draw the same
 * path (`course-lessons-client.tsx`, `package-client.tsx`), so they share the
 * skeleton — the bordered `divide-y` list it replaced stayed in three files
 * for a release after the path shipped.
 */
export function LessonPathSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute left-7 top-5 bottom-5 w-px bg-border" />
      <div>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="relative flex items-start gap-3.5 px-2 py-2.5 max-md:gap-3">
            <Bar className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5 pt-1.5">
              <Bar className="h-4 w-52 max-w-full" />
              <Bar className="h-3 w-full max-w-md max-sm:hidden" />
            </div>
            <Bar className="h-5 w-12 shrink-0 self-start rounded-md max-sm:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default LessonPathSkeleton;
