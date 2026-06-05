import Navbar from "@/components/Navbar";

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-border/60 ${className}`} />;
}

export default function HomeLoading() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="mx-auto max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-[72px]">
        {/* Greeting */}
        <Skeleton className="h-8 w-56 mb-1" />
        <Skeleton className="h-5 w-72 mt-2 mb-8" />

        {/* Stat cards */}
        <div className="grid grid-cols-4 gap-4 mb-8 max-md:grid-cols-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-border bg-surface/30 p-5">
              <Skeleton className="h-4 w-16 mb-3" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>

        {/* Continue learning + Leaderboard */}
        <div className="grid grid-cols-3 gap-6 max-md:grid-cols-1">
          <div className="col-span-2 space-y-6 max-md:col-span-1">
            {/* Continue learning card */}
            <div className="rounded-2xl border border-border bg-surface/30 p-6">
              <Skeleton className="h-5 w-40 mb-4" />
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-3 w-full rounded-full mb-4" />
              <Skeleton className="h-10 w-32 rounded-xl" />
            </div>

            {/* Daily challenges */}
            <div className="rounded-2xl border border-border bg-surface/30 p-6">
              <Skeleton className="h-5 w-36 mb-5" />
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
                    <div className="flex-1">
                      <Skeleton className="h-4 w-40 mb-2" />
                      <Skeleton className="h-2.5 w-full rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Leaderboard */}
          <div className="rounded-2xl border border-border bg-surface/30 p-6">
            <Skeleton className="h-5 w-28 mb-5" />
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-12" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
