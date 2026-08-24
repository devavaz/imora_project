"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdmissionPackage } from "@/data/admission/packages";

export function PackageCourseCard({ pkg }: { pkg: AdmissionPackage }) {
  const { title, tagline, icon: Icon, accent, duration, highlights, featured, mentorRole, mentorImage, lessons, slug } = pkg;

  return (
    <Link href={`/admission/packages/${slug}`} className="group relative block">
      {/* Bundled sheets behind the card — a couple of offset, accent-tinted
          leaves that fan out slightly on hover to read as a "package" of
          several things rather than one flat card. */}
      <span
        aria-hidden
        className="absolute inset-0 rounded-2xl border border-border/60 bg-card transition-transform duration-300 ease-out [transform:rotate(-3deg)_translate(2px,3px)] group-hover:[transform:rotate(-5deg)_translate(4px,6px)]"
      />
      <span
        aria-hidden
        className="absolute inset-0 rounded-2xl border transition-transform duration-300 ease-out [transform:rotate(2deg)_translate(-2px,2px)] group-hover:[transform:rotate(4deg)_translate(-4px,4px)]"
        style={{
          backgroundColor: `color-mix(in oklab, ${accent} 6%, var(--color-card))`,
          borderColor: `color-mix(in oklab, ${accent} 18%, var(--color-border))`,
        }}
      />



      {/* Front card */}
      <div
        className={cn(
          "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-6 shadow-[0_1px_2px_rgb(0_0_0/0.06)]",
          "transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_16px_28px_-16px_rgb(0_0_0/0.28)]",
          featured ? "border-transparent" : "border-border",
        )}
        style={
          featured
            ? {
                boxShadow: `0 0 0 1.5px ${accent}, 0 1px 2px rgb(0 0 0 / 0.06)`,
              }
            : undefined
        }
      >
        {/* Watermark — the skill icon sits as a large, faint tonal mark
            behind the copy, same treatment as the course book covers,
            instead of a literal icon badge. Placed before the content below
            (and un-z-indexed) so DOM order — not z-index, which the hover
            lift's transform would otherwise scope per-frame — keeps it under
            the text at all times. */}
        <Icon
          size={240}
          strokeWidth={1.1}
          className="pointer-events-none absolute -bottom-10 -right-10 opacity-[0.09]"
          style={{ color: accent }}
          aria-hidden
        />

        <div className="relative flex flex-1 flex-col gap-5">
          <div className="min-w-0">
            <h3 className="text-base font-black leading-tight tracking-tight text-foreground">
              {title}
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              {tagline}
            </p>
          </div>

          <span aria-hidden className="block h-px bg-border" />

          <ul className="space-y-2">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[13px] text-foreground/85">
                <CheckCircle2
                  size={14}
                  strokeWidth={2.5}
                  className="mt-0.5 shrink-0"
                  style={{ color: accent }}
                  aria-hidden
                />
                <span className="leading-snug">{item}</span>
              </li>
            ))}
          </ul>

          <span aria-hidden className="block h-px bg-border" />

          {/* Teacher slot — the tutor's photo when the package has one, else a
              rounded, dashed placeholder holding the same footprint. */}
          <div className="flex items-center gap-3.5">
            {mentorImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mentorImage}
                alt={mentorRole}
                className="size-14 shrink-0 rounded-full object-cover"
                style={{
                  boxShadow: `0 0 0 2px var(--color-card), 0 0 0 3.5px color-mix(in oklab, ${accent} 55%, var(--color-border))`,
                }}
              />
            ) : (
              <span
                className="flex size-14 shrink-0 items-center justify-center rounded-full border border-dashed"
                style={{
                  borderColor: `color-mix(in oklab, ${accent} 45%, var(--color-border))`,
                  backgroundColor: `color-mix(in oklab, ${accent} 8%, transparent)`,
                  color: accent,
                }}
              >
                <User size={22} strokeWidth={2} aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[13px] font-bold leading-tight text-foreground">{mentorRole}</p>
              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground/70">
                {mentorImage ? "Teaches this package" : "Assigned at enrollment"}
              </p>
            </div>
          </div>

          <div className="mt-auto flex items-center justify-between pt-1">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-muted-foreground/70">
              <Clock size={12} aria-hidden />
              {duration}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white"
              style={{ backgroundColor: accent }}
            >
              {lessons.length} lessons
              <ArrowRight size={11} strokeWidth={2.5} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
