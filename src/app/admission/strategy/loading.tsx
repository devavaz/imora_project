import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors the strategy page: the page header, then `StrategyPanel` — three
 * outcomes across, the slot pickers, and the footer with the button.
 *
 * Without this file the route fell through to `/admission/loading.tsx` and
 * drew the hub's poster grid.
 */
export default function StrategyLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-2">
          <Bar className="h-7 w-48" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card p-6 sm:p-9">
          <div className="grid gap-6 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <Bar className="mt-0.5 h-4 w-4 shrink-0 rounded-full" />
                <div className="w-full space-y-2">
                  <Bar className="h-3.5 w-36 max-w-full" />
                  <Bar className="h-3 w-full" />
                  <Bar className="h-3 w-2/3" />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 space-y-2 border-t border-border pt-7">
            <Bar className="h-[54px] w-full rounded-xl" />
            <Bar className="h-[42px] w-2/3 max-w-md rounded-xl" />
          </div>
          <div className="mt-8 flex items-center justify-between">
            <Bar className="h-3 w-56" />
            <Bar className="h-11 w-44 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
