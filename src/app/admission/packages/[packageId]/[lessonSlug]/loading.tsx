import Navbar from "@/components/Navbar";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Split admission lesson while the body loads. */
export default function AdmissionLessonLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className="flex h-[calc(100dvh-3.5rem)] min-h-[480px]">
        <div className="flex min-w-0 flex-[7] flex-col border-r border-border p-6 md:p-10">
          <Bar className="mb-6 h-4 w-40" />
          <Bar className="mb-3 h-8 w-3/4 max-w-lg" />
          <div className="space-y-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <Bar key={i} className={`h-3 ${i % 4 === 3 ? "w-2/3" : "w-full"}`} />
            ))}
          </div>
        </div>
        <div className="hidden w-[30%] shrink-0 flex-col gap-4 p-5 md:flex">
          <Bar className="h-4 w-24" />
          <Bar className="h-24 w-full rounded-lg" />
          <Bar className="h-24 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
