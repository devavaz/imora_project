function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * The planner while its chunk and plan load: title, the view tabs with
 * "Roadmap & setup" opposite them, the week header, then the agenda card.
 *
 * Week view is one card of day groups, not a seven-column board — the route
 * fallback drew a 7-col grid, and the component's own loading state drew a
 * bare 520px block, so the page moved twice before settling. Shared by
 * `app/planner/loading.tsx` and `CalendarPlanner`'s own loading branch.
 */
export function PlannerSkeleton() {
  return (
    <div className="flex w-full flex-col gap-5">
      <Bar className="h-8 w-64 max-w-full" />

      {/* View tabs + setup button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-fit gap-1 rounded-lg border border-border p-1">
          {[112, 128, 96].map((w) => (
            <Bar key={w} className="h-9 rounded-md" style={{ width: w }} />
          ))}
        </div>
        <Bar className="h-9 w-40 rounded-lg" />
      </div>

      {/* Week header + nav */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Bar className="h-8 w-52 max-w-full" />
        <div className="flex items-center gap-2">
          <Bar className="h-4 w-28" />
          <Bar className="h-9 w-9 rounded-full" />
          <Bar className="h-9 w-9 rounded-full" />
        </div>
      </div>

      {/* Agenda — one card, seven day groups */}
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_12px_32px_-18px_rgba(0,0,0,0.16)]">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="border-b border-border/40 px-4 py-4 last:border-0 sm:px-5">
            <Bar className="h-3 w-24" />
            <div className="mt-3.5 flex items-center gap-4">
              <Bar className="h-[22px] w-[22px] shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Bar className="h-4 w-2/3 max-w-sm" />
                <Bar className="h-3 w-40" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default PlannerSkeleton;
