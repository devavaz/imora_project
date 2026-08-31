import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Header, tabs, destination-card grid. */
export default function AdmissionLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-32" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>
        <div className="flex w-fit gap-1 rounded-xl border border-border p-1">
          <Bar className="h-9 w-36 rounded-lg" />
          <Bar className="h-9 w-36 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="pane min-h-[220px] space-y-4 p-5">
              <div className="flex items-start justify-between">
                <Bar className="h-5 w-28" />
                <Bar className="h-6 w-10 rounded-full" />
              </div>
              <Bar className="h-10 w-24" />
              <Bar className="h-3 w-full" />
              <Bar className="h-3 w-2/3" />
              <Bar className="mt-auto h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
