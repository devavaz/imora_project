"use client";

import { useEffect, useState } from "react";

export type SkillKey = "listening" | "reading" | "writing" | "speaking";

interface SkillMeta {
  n: number;
  fullN: number;
  updatedAt: string | null;
}

interface SkillRingsProps {
  bands: Record<SkillKey, number | null>;
  meta: Record<SkillKey, SkillMeta> | null;
  target: number;
}

const SKILLS: {
  key: SkillKey;
  label: string;
  color: string;
}[] = [
  { key: "reading", label: "Reading", color: "#4a90d9" },
  { key: "listening", label: "Listening", color: "#8b5cf6" },
  { key: "writing", label: "Writing", color: "#ff6b6b" },
  { key: "speaking", label: "Speaking", color: "#10b981" },
];

function SkillRing({
  label,
  band,
  target,
  color,
  sessions,
}: {
  label: string;
  band: number | null;
  target: number;
  color: string;
  sessions: number;
}) {
  const [hovering, setHovering] = useState(false);
  // Start empty and sweep to the score on mount, so the ring reads as progress.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Open 270° gauge: starts bottom-left, sweeps clockwise over the top to
  // bottom-right. The group is rotated 135° so dash offset 0 sits at the start.
  const R = 40;
  const C = 2 * Math.PI * R;
  const SWEEP = 0.75 * C;
  const hasData = band !== null;
  const reached = hasData && band >= target;
  const len = (b: number) => (Math.min(Math.max(b, 0), 9) / 9) * SWEEP;
  const bandLen = hasData && drawn ? len(band) : 0;
  // The stretch still to cover, shown as a faint tint of the skill colour.
  const gapLen = hasData && drawn && !reached ? len(target) - len(band) : 0;

  // Goal marker: a short radial notch crossing the track at the target.
  const a = (135 + (target / 9) * 270) * (Math.PI / 180);
  const notch = (r: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  const [gx1, gy1] = notch(R - 6.5);
  const [gx2, gy2] = notch(R + 6.5);

  const sweep = "stroke-dasharray 1.1s cubic-bezier(0.16,1,0.3,1)";

  return (
    <div
      className="flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 transition-colors"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div
        className="relative aspect-square w-full max-w-[116px] transition-transform duration-300"
        style={{ transform: hovering && hasData ? "scale(1.04)" : "scale(1)" }}
      >
        <svg className="h-full w-full" viewBox="0 0 100 100">
          <g transform="rotate(135 50 50)">
            {/* Track */}
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${SWEEP} ${C}`}
              className="stroke-foreground/[0.07]"
            />

            {/* Remaining distance to the goal */}
            {hasData && !reached && (
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={color}
                strokeOpacity="0.22"
                strokeWidth="7"
                strokeDasharray={`0 ${bandLen} ${gapLen} ${C}`}
                style={{ transition: sweep }}
              />
            )}

            {/* Current band */}
            {hasData && (
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={color}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${bandLen} ${C}`}
                style={{ transition: sweep }}
              />
            )}
          </g>

          {/* Goal notch */}
          <line
            x1={gx1}
            y1={gy1}
            x2={gx2}
            y2={gy2}
            strokeWidth="2.5"
            strokeLinecap="round"
            className="stroke-foreground"
            opacity={reached ? 0.35 : 0.8}
          />
        </svg>

        {/* Centre readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          {hasData ? (
            <>
              <p className="text-[26px] font-black leading-none tabular-nums text-foreground">
                {band.toFixed(1)}
              </p>
              <p
                className="mt-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: reached ? color : undefined }}
              >
                {reached ? (
                  "Goal ✓"
                ) : (
                  <span className="text-muted">Goal {target.toFixed(1)}</span>
                )}
              </p>
            </>
          ) : (
            <p className="text-lg font-semibold text-muted">—</p>
          )}
        </div>

        {/* Scale ends, tucked into the gauge's open bottom */}
        <span className="absolute bottom-[7%] left-[22%] text-[9px] font-semibold tabular-nums text-muted/70">
          0
        </span>
        <span className="absolute bottom-[7%] right-[22%] text-[9px] font-semibold tabular-nums text-muted/70">
          9
        </span>
      </div>

      {/* Skill name and meta */}
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {hasData ? (
          <>
            <p className="mt-0.5 text-xs text-muted">
              {sessions > 0 ? `${sessions} drill${sessions === 1 ? "" : "s"}` : "No drills yet"}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-xs text-muted">No score yet</p>
        )}
      </div>
    </div>
  );
}

export function SkillRings({ bands, meta, target }: SkillRingsProps) {
  const attempted = SKILLS.filter((s) => bands[s.key] !== null).length;

  if (attempted === 0) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-center text-sm text-muted max-w-xs">
          Finish a full Listening or Reading test — skill bands update live from every session.
        </p>
      </div>
    );
  }

  // The rings grow with the card: each fills its half, capped so they stay
  // round on wide screens and never drift apart into the corners.
  return (
    <div className="grid grid-cols-2 gap-1">
      {SKILLS.map((skill) => (
        <SkillRing
          key={skill.key}
          label={skill.label}
          band={bands[skill.key] ?? null}
          target={target}
          color={skill.color}
          sessions={meta?.[skill.key]?.n ?? 0}
        />
      ))}
    </div>
  );
}
