import Navbar from "@/components/Navbar";
import { GraduationCap } from "@phosphor-icons/react/dist/ssr";

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-surface ${className}`} />;
}

export default function CoursesLoading() {
  return (
    <div className="bg-background min-h-screen text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[980px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-[64px] max-md:pb-28">
        {/* Header */}
        <div className="mb-10 border-b border-border pb-9 max-md:mb-8 max-md:pb-6">
          <div className="mb-3 flex items-center gap-2">
            <GraduationCap size={14} weight="duotone" className="text-amber-500" />
            <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-muted">The Curriculum</span>
          </div>
          <Skeleton className="mb-3 h-12 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>

        {/* Discipline tabs */}
        <div className="mb-8 flex gap-1.5 border-b border-border/60 pb-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-9 w-24" />
          ))}
        </div>

        {/* Curriculum header */}
        <div className="mb-8 flex items-end justify-between gap-4">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-12 w-64" />
        </div>

        {/* Catalogue */}
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4 rounded-lg border border-border bg-white px-5 py-4">
              <Skeleton className="h-5 w-5 rounded-full" />
              <Skeleton className="size-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-2.5 w-40 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
