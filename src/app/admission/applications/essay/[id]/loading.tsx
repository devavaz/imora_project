import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

/** The editor's own shape — a draft box and a guide column — so the page does not jump on arrival. */
export default function EssayLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]" aria-hidden>
          <div>
            <div className="h-4 w-32 rounded bg-surface" />
            <div className="mt-4 h-8 w-56 rounded bg-surface" />
            <div className="mt-6 h-[420px] rounded-2xl border border-border bg-surface/40" />
          </div>
          <div className="hidden space-y-3 lg:block">
            <div className="h-5 w-40 rounded bg-surface" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-surface/60" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
