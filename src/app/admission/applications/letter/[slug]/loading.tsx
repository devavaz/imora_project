import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

/** A lesson's own shape — title, then a column of blocks — so nothing jumps on arrival. */
export default function LetterLessonLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="mx-auto w-full max-w-3xl" aria-hidden>
          <div className="h-4 w-32 rounded bg-surface" />
          <div className="mt-5 h-8 w-3/4 rounded bg-surface" />
          <div className="mt-8 space-y-4">
            <div className="h-24 rounded-2xl bg-surface/60" />
            <div className="h-56 rounded-2xl border border-border bg-surface/40" />
            <div className="h-40 rounded-2xl border border-border bg-surface/40" />
          </div>
        </div>
      </div>
    </div>
  );
}
