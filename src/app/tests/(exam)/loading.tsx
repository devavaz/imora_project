function Bar({ className }: { className?: string }) {
  return <div className={`rounded bg-secondary/50 animate-pulse ${className ?? ""}`} />;
}

export default function ExamLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col transition-colors duration-300">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-border/40">
        <div className="flex items-center gap-3">
          <Bar className="h-5 w-56" />
        </div>
        <Bar className="h-7 w-24 rounded-md" />
        <div className="flex items-center gap-2">
          <Bar className="h-7 w-7 rounded-md" />
          <Bar className="h-7 w-7 rounded-md" />
        </div>
      </div>

      {/* Body — generic two-pane layout that loosely fits both reading and listening */}
      <div className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full">
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Left pane — passage / audio context */}
          <div className="space-y-3">
            <Bar className="h-6 w-1/2" />
            <Bar className="h-3 w-1/3" />
            <div className="space-y-2 pt-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Bar
                  key={i}
                  className={`h-3 ${i % 4 === 3 ? "w-3/4" : "w-full"}`}
                />
              ))}
            </div>
            <div className="space-y-2 pt-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Bar
                  key={i}
                  className={`h-3 ${i % 3 === 2 ? "w-2/3" : "w-full"}`}
                />
              ))}
            </div>
          </div>

          {/* Right pane — questions */}
          <div className="space-y-5">
            <Bar className="h-4 w-2/3" />
            <Bar className="h-3 w-full" />
            <div className="space-y-3 pt-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Bar className="h-3.5 w-5/6" />
                  <Bar className="h-9 w-full rounded-md" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom navigator */}
      <div className="border-t border-border/40 px-6 py-3 flex items-center gap-3">
        <div className="flex gap-1.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Bar key={i} className="h-7 w-24 rounded-md" />
          ))}
        </div>
        <div className="flex-1 flex gap-1 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <Bar key={i} className="h-6 w-6 rounded-md shrink-0" />
          ))}
        </div>
        <Bar className="h-7 w-20 rounded-md" />
      </div>
    </div>
  );
}
