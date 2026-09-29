"use client";

import { useState } from "react";

interface StudyDay {
  date: string;
  label: string;
  minutes: number;
}

interface StudyCalendarProps {
  data: StudyDay[];
  goal: number;
  /** Fits a small stat card: short bars, day letters underneath, one total line. */
  compact?: boolean;
}

function getIntensity(minutes: number, max: number): "none" | "light" | "medium" | "strong" {
  if (minutes === 0) return "none";
  const pct = minutes / max;
  if (pct < 0.33) return "light";
  if (pct < 0.67) return "medium";
  return "strong";
}

const INTENSITY_COLORS: Record<string, { bg: string; text: string }> = {
  none: { bg: "bg-border/30", text: "text-muted/50" },
  light: { bg: "bg-primary/20", text: "text-primary/60" },
  medium: { bg: "bg-primary/50", text: "text-primary" },
  strong: { bg: "bg-primary", text: "text-white" },
};

export function StudyCalendar({ data, goal, compact = false }: StudyCalendarProps) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const max = Math.max(goal, ...data.map((d) => d.minutes), 1);
  const total = data.reduce((sum, d) => sum + d.minutes, 0);

  if (compact) {
    return (
      <div>
        <div className="flex h-[46px] items-end justify-between gap-1.5 max-md:h-[40px]">
          {data.map((d, i) => {
            const isToday = i === data.length - 1;
            const colors = INTENSITY_COLORS[getIntensity(d.minutes, max)];
            const isHovered = hoveredDate === d.date;
            return (
              <div
                key={d.date}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                onMouseEnter={() => setHoveredDate(d.date)}
                onMouseLeave={() => setHoveredDate(null)}
              >
                <div
                  className={`relative w-full rounded-[3px] transition-all duration-200 ${colors.bg}`}
                  style={{ height: `${d.minutes > 0 ? Math.max(12, (d.minutes / max) * 100) : 6}%` }}
                  title={`${d.label}: ${d.minutes} min`}
                >
                  {isHovered && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {d.minutes} min
                    </div>
                  )}
                </div>
                <span className={`text-[8px] font-bold leading-none ${isToday ? "text-foreground" : "text-muted/70"}`}>
                  {d.label.charAt(0)}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] font-medium text-muted">
          <span className="font-bold text-foreground">{total} min</span> in the last 7 days
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header with labels */}
      <div className="flex items-center justify-between gap-1">
        {data.map((d) => (
          <div key={d.date} className="flex-1 text-center text-[11px] font-semibold text-muted uppercase tracking-wider">
            {d.label.charAt(0)}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="flex items-end justify-between gap-1">
        {data.map((d, i) => {
          const intensity = getIntensity(d.minutes, max);
          const isToday = i === data.length - 1;
          const colors = INTENSITY_COLORS[intensity];
          const isHovered = hoveredDate === d.date;

          return (
            <div
              key={d.date}
              className="flex-1"
              onMouseEnter={() => setHoveredDate(d.date)}
              onMouseLeave={() => setHoveredDate(null)}
            >
              {/* Bar */}
              <div
                className={`relative rounded-t-md transition-all duration-200 ${colors.bg}`}
                style={{
                  height: d.minutes > 0 ? Math.max(16, (d.minutes / max) * 80) : 4,
                  border: isToday ? `2px solid ${isHovered ? "#6db802" : "#e8e8ef"}` : undefined,
                }}
              >
                {/* Hover tooltip */}
                {isHovered && (
                  <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1.5 text-xs font-semibold text-white pointer-events-none">
                    {d.minutes} min
                    <div className="absolute top-full left-1/2 h-1 w-1 -translate-x-1/2 border-4 border-transparent border-t-foreground" />
                  </div>
                )}
              </div>

              {/* Day label - only show for hovered or today */}
              <div className={`mt-1.5 text-center text-[11px] font-bold ${isHovered || isToday ? "text-foreground" : "text-muted/50"} transition-colors`}>
                {d.minutes > 0 ? d.minutes : "—"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend and context */}
      <div className="border-t border-border/30 pt-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-muted">Last 7 days</span>
          <span className="font-semibold text-foreground">
            {total} min total
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[10px] text-muted">Intensity:</span>
          <div className="flex gap-1.5">
            {["light", "medium", "strong"].map((level) => {
              const colors = INTENSITY_COLORS[level];
              return (
                <div
                  key={level}
                  className={`h-2 w-2 rounded-full ${colors.bg}`}
                  title={level}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
