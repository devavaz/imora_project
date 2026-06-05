import Navbar from "@/components/Navbar";

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-border/60 ${className}`} />;
}

export default function ProfileLoading() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="mx-auto max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-[72px]">
        {/* Profile header */}
        <div className="flex items-center gap-5 mb-10">
          <Skeleton className="h-20 w-20 rounded-full shrink-0" />
          <div>
            <Skeleton className="h-7 w-44 mb-2" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-4 mb-8 max-md:grid-cols-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-border bg-surface/30 p-5">
              <Skeleton className="h-4 w-16 mb-3" />
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </div>

        {/* League + Progress */}
        <div className="grid grid-cols-2 gap-6 mb-8 max-md:grid-cols-1">
          <div className="rounded-2xl border border-border bg-surface/30 p-6">
            <Skeleton className="h-5 w-24 mb-4" />
            <Skeleton className="h-3 w-full rounded-full mb-3" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="rounded-2xl border border-border bg-surface/30 p-6">
            <Skeleton className="h-5 w-32 mb-4" />
            <div className="grid grid-cols-7 gap-1.5">
              {[...Array(35)].map((_, i) => (
                <Skeleton key={i} className="h-7 w-full rounded-md" />
              ))}
            </div>
          </div>
        </div>

        {/* Achievements */}
        <div className="rounded-2xl border border-border bg-surface/30 p-6">
          <Skeleton className="h-5 w-32 mb-5" />
          <div className="grid grid-cols-4 gap-4 max-md:grid-cols-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-3 rounded-xl border border-border p-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
