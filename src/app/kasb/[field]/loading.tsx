import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";

function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={`skeleton rounded ${className ?? ""}`} />;
}

/** Header, field tabs, filter row, and the board the map deals into. */
export default function FieldLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <div className="space-y-1">
          <Bar className="h-7 w-72 max-w-full" />
          <Bar className="h-3 w-full max-w-xl" />
        </div>
        <div className="flex w-fit gap-1 rounded-xl border border-border p-1">
          <Bar className="h-9 w-16 rounded-lg" />
          <Bar className="h-9 w-24 rounded-lg" />
          <Bar className="h-9 w-24 rounded-lg" />
        </div>
        <Bar className="h-10 w-full rounded-xl" />
        <div className="flex flex-wrap gap-1.5">
          {[72, 132, 108, 128].map((w) => (
            <Bar key={w} className="h-8 rounded-lg" style={{ width: w }} />
          ))}
        </div>
        {/* Same frame the board lands in — a board that opens fitted is about
            560px tall, so the page does not jump when the map deals in. */}
        <div className="overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
          <Bar className="h-[min(72vh,560px)] w-full rounded-none" />
        </div>
      </div>
    </div>
  );
}
