"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import {
  ArrowRight,
  CheckCircle,
  Lock,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { SKILL_META, type CurriculumCourse, type SkillKey } from "@/data/courses/ielts-curriculum";
import { cn } from "@/lib/utils";

/**
 * A course rendered as a standing hardback book. Resting state shows the
 * cover + spine; on hover the cover swings open on its hinge (origin-left,
 * rotateY) far enough to reveal the page underneath with the CTA.
 *
 * Cover hue comes from the per-skill module colours used app-wide; the paper
 * tones come from the --color-paper-* tokens.
 */

/** Per-skill cover hue — the module colours, not the card-chip tints. */
const COVER_HUE: Record<SkillKey, string> = {
  start: "var(--color-module-start)",
  mindset: "var(--color-module-mindset)",
  listening: "var(--color-module-listening)",
  reading: "var(--color-module-reading)",
  writing: "var(--color-module-writing)",
  speaking: "var(--color-module-speaking)",
};

export interface CourseBookCardProps {
  skillKey: SkillKey;
  course: CurriculumCourse;
  SkillIcon: PhIcon;
  href: string;
  /** 0-based position within the section; -1 in "all" mode (no number shown). */
  index: number;
  /** Show the skill name on the cover (used by the "all" tab). */
  showSkillLabel?: boolean;
  total: number;
  done: number;
  locked: boolean;
  isFree: boolean;
}

export function CourseBookCard({
  skillKey,
  course,
  SkillIcon,
  href,
  index,
  showSkillLabel = false,
  total,
  done,
  locked,
  isFree,
}: CourseBookCardProps) {
  const meta = SKILL_META[skillKey] ?? SKILL_META.start;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const complete = total > 0 && done === total;
  const hue = COVER_HUE[skillKey] ?? COVER_HUE.start;

  // Covers stay paper-neutral — the skill hue is carried by the spine and a
  // couple of hairlines, never as a full-bleed fill.
  const coverStyle: CSSProperties = {
    backgroundImage: [
      `linear-gradient(155deg, #ffffff 0%, color-mix(in oklab, ${hue} 4%, #ffffff) 62%, color-mix(in oklab, ${hue} 7%, #ffffff) 100%)`,
      // faint linen weave so the cover doesn't read as flat fill
      "repeating-linear-gradient(45deg, rgba(0,0,0,0.014) 0 1px, transparent 1px 3px)",
    ].join(", "),
  };

  return (
    <Link
      href={href}
      aria-label={`${course.title} — ${total} lessons${locked ? " (Pro)" : ""}`}
      className="group relative block [perspective:1400px] hover:z-10 focus-visible:z-10"
    >
      {/* Book body */}
      <div
        className={cn(
          "relative aspect-[3/4.2] [transform-style:preserve-3d]",
          "transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
          "group-hover:-translate-y-1.5 group-focus-visible:-translate-y-1.5",
          "motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
        )}
      >
        {/* Page block — the stack of pages the cover sits on. */}
        <div className="absolute inset-y-[1.5%] left-[4%] right-[-1.5%] overflow-hidden rounded-l-[2px] rounded-r-[5px] bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.08)]">
          {/* stacked page edges along the fore-edge */}
          <span
            aria-hidden
            className="absolute inset-y-0 right-0 w-[7px] opacity-70"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, var(--color-rule) 0 1px, var(--color-paper) 1px 3px)",
            }}
          />
          {/* Revealed page content: sits on the outer 40%, which is what the
              opening cover uncovers (perspective magnifies the swinging cover,
              so the hinge angle has to be generous — see the cover below). */}
          <div
            className={cn(
              "absolute inset-y-0 right-0 flex w-[40%] flex-col items-center justify-center gap-2 pr-3 text-center",
              // Hidden until the cover swings; otherwise it peeks through the
              // exposed fore-edge at rest (and on touch, where there is no hover).
              "opacity-0 transition-opacity duration-300",
              "group-hover:opacity-100 group-hover:delay-150 group-focus-visible:opacity-100",
            )}
          >
            <span className="font-mono text-xsmall font-semibold text-ink-faint">
              {complete ? "done" : `${pct}%`}
            </span>
            <span
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold tracking-tight",
                locked
                  ? "bg-amber-500/15 text-amber-700"
                  : "bg-brand-primary text-white",
              )}
            >
              {locked ? "Ochish" : done > 0 ? "Davom etish" : "Boshlash"}
              <ArrowRight size={10} weight="bold" />
            </span>
          </div>
        </div>

        {/* Cover — hinged on the spine. */}
        <div
          className={cn(
            "absolute inset-0 origin-left overflow-hidden rounded-l-[3px] rounded-r-[6px]",
            "shadow-[0_0_0_1px_rgb(0_0_0/0.07),0_8px_16px_-10px_rgb(0_0_0/0.35),0_1px_3px_-1px_rgb(0_0_0/0.15)]",
            "transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [backface-visibility:hidden]",
            "group-hover:[transform:rotateY(-58deg)] group-focus-visible:[transform:rotateY(-58deg)]",
            "motion-reduce:transition-none motion-reduce:group-hover:[transform:none]",
          )}
          style={coverStyle}
        >
          {/* watermark */}
          <SkillIcon
            size={104}
            weight="fill"
            className="pointer-events-none absolute -bottom-4 -right-4 opacity-[0.055]"
            style={{ color: hue }}
            aria-hidden
          />

          <div className="relative flex h-full flex-col py-3 pl-4 pr-3">
            {/* imprint */}
            <div className="flex items-center justify-center gap-1 text-muted-foreground/55">
              <SkillIcon size={11} weight="duotone" aria-hidden />
              <span className="text-[8px] font-black uppercase tracking-[0.22em]">Imora</span>
            </div>

            <div className="mt-auto space-y-1">
              <span
                className="block text-[8px] font-bold uppercase tracking-[0.16em]"
                style={{ color: hue }}
              >
                {showSkillLabel ? meta.label : `${index + 1}-kurs`}
              </span>
              <h3 className="line-clamp-3 text-[12px] font-bold leading-[1.25] tracking-tight text-foreground">
                {course.title}
              </h3>
              <span aria-hidden className="block h-px w-6 bg-border" />
              {/* Foot of the cover: lesson count + access/completion state. Kept
                  here rather than at the top so it can't collide with the
                  imprint on narrow (2-up mobile) cards. */}
              <div className="flex flex-wrap items-center gap-x-1.5">
                <span className="font-mono text-xsmall text-muted-foreground/70">{total} lessons</span>
                {complete ? (
                  <span className="flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-primary">
                    <CheckCircle size={10} weight="fill" />
                    Done
                  </span>
                ) : locked ? (
                  <span className="flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-600">
                    <Lock size={9} weight="bold" />
                    Pro
                  </span>
                ) : isFree ? (
                  <span className="text-[9px] font-bold uppercase tracking-wide text-emerald-600">
                    Free
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* spine — the one place the skill hue reads as a filled shape */}
          <span
            aria-hidden
            className={cn("pointer-events-none absolute inset-y-0 left-0 w-[5%]", locked && "opacity-45")}
            style={{
              backgroundImage: `linear-gradient(90deg, color-mix(in oklab, ${hue} 70%, #0b1220) 0%, color-mix(in oklab, ${hue} 88%, #0b1220) 65%, color-mix(in oklab, ${hue} 72%, #ffffff) 100%)`,
            }}
          />

          {/* progress rail along the foot of the cover */}
          {pct > 0 && !complete && (
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-black/[0.06]">
              <span className="block h-full" style={{ width: `${pct}%`, backgroundColor: hue }} />
            </span>
          )}
        </div>
      </div>

      {/* Shelf — negative insets bridge the grid gap so neighbouring shelves
          read as one continuous plank. */}
      <div aria-hidden className="relative -mx-2.5 mt-[-1px] h-2.5">
        <span className="absolute inset-x-0 top-0 h-px bg-border" />
        <span className="absolute inset-x-1 top-px h-2 rounded-b-full bg-[radial-gradient(ellipse_at_top,rgb(0_0_0/0.11),transparent_72%)]" />
      </div>

      {/* Caption */}
      <div className="mt-2 space-y-1.5 px-0.5">
        <p className="line-clamp-2 min-h-8 text-[11px] leading-4 text-muted-foreground/75">
          {course.blurb}
        </p>
        <div className="flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
            <div
              className={cn("h-full rounded-full transition-all duration-700", complete ? "bg-brand-primary" : meta.bar)}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono text-xsmall text-muted-foreground/70">
            {done}/{total}
          </span>
        </div>
      </div>
    </Link>
  );
}
