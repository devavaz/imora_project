import Navbar from "@/components/Navbar";

function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `page.tsx` + the map's own chrome: one viewport-tall pane, full
 * width, a single toolbar row (back, title, provenance pill, filters) and the
 * board frame taking everything under it. Same `--promo-bar-h` maths and the
 * same `min-[1120px]` breakpoint as the page, or the frame lands at a
 * different height than the map deals into and the screen jumps.
 *
 * It used to draw the hub's shape — `PageShell`, field tabs, a search row —
 * none of which has been on this page since the chrome collapsed to a toolbar.
 */
export default function FieldLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:min-h-0 min-[1120px]:h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:max-h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:overflow-hidden">
      <Navbar />
      <main className="flex h-full min-h-0 w-full flex-col gap-2.5 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:px-5 min-[1120px]:py-4">
        {/* Toolbar: back, title, provenance pill, filter tabs */}
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Bar className="h-8 w-8 shrink-0 rounded-lg" />
          <Bar className="h-5 w-48 max-w-[45vw]" />
          <Bar className="h-6 w-24 rounded-full" />
          <div className="ml-auto flex gap-1 rounded-xl border border-border p-1">
            {[52, 84, 76, 80].map((w) => (
              <Bar key={w} className="h-9 rounded-lg" style={{ width: w }} />
            ))}
          </div>
        </div>

        {/* The board's frame, with the axis rail it pins to its left edge. */}
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10 max-[1119px]:h-[min(72vh,660px)] max-[1119px]:flex-none">
          <div className="absolute inset-y-0 left-0 z-10 w-[54px] border-r border-border bg-card/85" />
          <Bar className="h-full w-full rounded-none" />
        </div>
      </main>
    </div>
  );
}
