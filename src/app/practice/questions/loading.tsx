function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-border/60 ${className}`} />;
}

export default function QuestionsLoading() {
  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-4 mb-8 max-md:gap-3 max-md:mb-4">
        <Skeleton className="h-[46px] w-[46px] rounded-xl max-md:h-9 max-md:w-9" />
        <Skeleton className="h-9 w-52 max-md:h-6 max-md:w-36" />
      </div>

      <hr className="mb-6 border-border max-md:mb-3" />

      {/* Filter row */}
      <div className="flex items-center gap-3 mb-6 max-md:mb-3">
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-10 w-24 rounded-xl max-md:h-8 max-md:w-20" />
        ))}
      </div>

      {/* Topic cards */}
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="rounded-2xl border border-border bg-surface/30 p-6">
            <div className="flex items-center gap-3 mb-4">
              <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-5 w-16 ml-auto rounded-full" />
            </div>
            <div className="space-y-2.5 pl-1">
              {[...Array(4)].map((_, j) => (
                <div key={j} className="flex items-center justify-between">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-4 w-10" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
