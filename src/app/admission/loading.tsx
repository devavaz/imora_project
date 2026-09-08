import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the Admission hub: header, the three tabs (all three are links to
 * their own routes now), and the destination cards — `rounded-2xl` bundled
 * sheets on the page's own `gap-x-6 gap-y-8` grid, each with the eyebrow,
 * name, flag chip, tagline, the tinted hero-stat block and a footer line.
 */
export default function AdmissionLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-32" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>
        <div className="flex w-fit flex-wrap gap-1 rounded-xl border border-border p-1">
          <Bar className="h-9 w-36 rounded-lg" />
          <Bar className="h-9 w-32 rounded-lg" />
          <Bar className="h-9 w-32 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[248px] flex-col rounded-2xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <Bar className="h-2.5 w-20" />
                  <Bar className="h-5 w-36 max-w-full" />
                </div>
                <Bar className="mt-0.5 h-[23px] w-[35px] shrink-0 rounded-[3px]" />
              </div>
              <div className="mt-2 space-y-1.5">
                <Bar className="h-3 w-full" />
                <Bar className="h-3 w-2/3" />
              </div>
              {/* Hero stat block */}
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-surface px-3.5 py-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Bar className="h-2 w-16" />
                  <Bar className="h-6 w-24" />
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Bar className="h-3 w-14" />
                  <Bar className="h-3 w-12" />
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <Bar className="h-3 w-28" />
                <Bar className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
