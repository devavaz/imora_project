"use client";

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { COUNTRIES, FlagChip } from "@/components/admission/country-flags";
import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { packageAccent, type AdmissionPackage } from "@/data/admission/packages";

/**
 * A destination card, built as a document rather than a tile.
 *
 * The outer object is unchanged — fanned sheets behind, watermark under the
 * copy, the flag stamped at the corner and repeated as the tonal mark — because
 * that stack already reads as "a folder of application papers", which is
 * exactly what a country track is.
 *
 * What the *inside* carries changed, because the card is a sales surface and it
 * was being read as a spec sheet. It used to stack a tagline, three
 * full-sentence highlights, a mentor line and a footer: roughly sixty words a
 * card, seven cards to a screen. Nothing in that block was scannable, so the
 * one number a student actually decides on — what it costs — sat at 12px in the
 * middle cell of a strip, the same weight as everything around it.
 *
 * So the interior is now one hook and one number:
 *
 * - **The hero figure.** `stats[0]` is promoted out of the strip and set large
 *   in the accent — it is the offer ("€0–4k", "Bepul"), and it should be legible
 *   from across the grid. Its `usd` sits under it in muted small type where the
 *   value is priced in something else, because twelve currencies down a column
 *   is not a comparison. The remaining two stats stay beside it as small
 *   right-aligned facts, still in the same order on every card so a column can
 *   be read down.
 * - **One line of copy.** The tagline, clamped to two lines. `highlights` is
 *   no longer rendered here — three full-sentence bullets made the argument
 *   badly and cost ~70px a card. It is still on the package, and the package
 *   page is where it belongs; nothing reads it today.
 * - **A real CTA.** A filled accent button, not a caption, with the scope
 *   ("4 dars · 10 hafta") opposite it so the commitment is visible next to the
 *   ask. Card copy is Uzbek because every value it renders is.
 *
 * `featured` gets a badge next to the endonym rather than only a ring, since a
 * ring alone does not say *why* the card is different.
 */
export function PackageCourseCard({
  pkg,
  locked = false,
  isFree = false,
}: {
  pkg: AdmissionPackage;
  locked?: boolean;
  isFree?: boolean;
}) {
  const { title, country, tagline, icon: Icon, duration, stats, featured, lessons, slug } = pkg;

  const accent = packageAccent(pkg);
  const meta = country ? COUNTRIES[country] : null;
  const Motif = meta?.Motif;
  const target = `/admission/packages/${slug}`;

  /** The country's own name for itself, or a kicker for the one card without a flag. */
  const eyebrow = meta ? meta.endonym : "Boshlang’ich";
  /** The package's own name states the offer — "Study in Italy", not "Italy",
   *  which reads as a label. The endonym eyebrow carries the flavour. */
  const headline = title;

  /** The figure the card is sold on, and the two facts that qualify it. */
  const [hero, ...facts] = stats;

  return (
    <Link href={target} className="group relative block">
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
          "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.06)]",
          "transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_16px_28px_-16px_rgb(0_0_0/0.28)]",
          featured ? "border-transparent" : "border-border",
        )}
        style={
          featured
            ? { boxShadow: `0 0 0 1.5px ${accent}, 0 1px 2px rgb(0 0 0 / 0.06)` }
            : undefined
        }
      >
        {/* Watermark — the flag's signature shape as a large, faint tonal mark
            behind the copy. Placed before the content below (and un-z-indexed)
            so DOM order — not z-index, which the hover lift's transform would
            otherwise scope per-frame — keeps it under the text at all times. */}
        {Motif ? (
          <Motif
            className="pointer-events-none absolute -bottom-14 -right-14 h-[180px] w-[180px] -rotate-12 opacity-[0.06]"
            style={{ color: accent }}
          />
        ) : (
          <Icon
            size={190}
            strokeWidth={1.1}
            className="pointer-events-none absolute -bottom-12 -right-12 opacity-[0.06]"
            style={{ color: accent }}
            aria-hidden
          />
        )}

        <div className="relative flex flex-1 flex-col">
          {/* Header — name at the left, flag stamped at the right. The chip
              carries the same tilt as the sheets and straightens on hover. */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p
                  className="truncate text-[9.5px] font-semibold uppercase leading-none tracking-[0.14em]"
                  style={{ color: `color-mix(in oklab, ${accent} 72%, var(--color-muted))` }}
                >
                  {eyebrow}
                </p>
                {featured ? (
                  <span
                    className="shrink-0 rounded-full px-1.5 py-[3px] text-[8.5px] font-bold uppercase leading-none tracking-[0.08em] text-white"
                    style={{ backgroundColor: accent }}
                  >
                    Eng ommabop
                  </span>
                ) : null}
                {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
              </div>
              <h3 className="mt-2 text-[19px] font-bold leading-[1.15] tracking-[-0.025em] text-foreground">
                {headline}
              </h3>
            </div>

            {meta ? (
              <FlagChip
                code={country!}
                className="mt-0.5 h-[23px] w-[35px] shrink-0 rotate-[3.5deg] transition-transform duration-300 ease-out group-hover:rotate-0 group-hover:scale-[1.06]"
              />
            ) : (
              <span
                aria-hidden
                className="mt-0.5 flex h-[23px] w-[35px] shrink-0 rotate-[3.5deg] items-center justify-center rounded-[3px] shadow-[0_2px_5px_-1px_rgb(0_0_0/0.18)] ring-1 ring-inset transition-transform duration-300 ease-out group-hover:rotate-0 group-hover:scale-[1.06]"
                style={{
                  backgroundColor: `color-mix(in oklab, ${accent} 16%, var(--color-card))`,
                  // Matches the flag chips' hairline so the odd card out still
                  // reads as the same kind of object.
                  ["--tw-ring-color" as string]: `color-mix(in oklab, ${accent} 32%, transparent)`,
                  color: accent,
                }}
              >
                <Icon size={13} strokeWidth={2.25} />
              </span>
            )}
          </div>

          <p className="mt-2 line-clamp-2 text-[12.5px] leading-[1.45] text-muted-foreground">
            {tagline}
          </p>

          {/* The offer. One figure at display size, the two qualifiers beside
              it — a student comparing destinations is comparing this block. */}
          <div
            className="mt-4 flex items-center gap-3 rounded-xl px-3.5 py-3 ring-1 ring-inset"
            style={{
              backgroundColor: `color-mix(in oklab, ${accent} 7%, transparent)`,
              ["--tw-ring-color" as string]: `color-mix(in oklab, ${accent} 16%, transparent)`,
            }}
          >
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-semibold uppercase leading-none tracking-[0.1em] text-muted-foreground/70">
                {hero.label}
              </p>
              <p
                className="mt-1.5 truncate text-[26px] font-extrabold leading-none tracking-[-0.035em] tabular-nums"
                style={{ color: `color-mix(in oklab, ${accent} 88%, var(--color-foreground))` }}
              >
                {hero.value}
              </p>
              {/* The dollar equivalent, under the figure rather than beside it:
                  the local currency is what the reader will actually be asked
                  for, so it keeps the display size, and the dollar is the line
                  that lets one card be compared with the next. Absent on the
                  cards already priced in dollars. */}
              {hero.usd ? (
                <p className="mt-1 truncate text-[10.5px] font-semibold leading-none tracking-[-0.01em] tabular-nums text-muted-foreground/70">
                  {hero.usd}
                </p>
              ) : null}
            </div>

            {facts.length ? (
              <>
                <span
                  aria-hidden
                  className="h-9 w-px shrink-0"
                  style={{ backgroundColor: `color-mix(in oklab, ${accent} 20%, transparent)` }}
                />
                <div className="flex shrink-0 flex-col gap-1.5 text-right">
                  {facts.map((fact) => (
                    <div key={fact.label}>
                      <p className="text-[8.5px] font-semibold uppercase leading-none tracking-[0.08em] text-muted-foreground/60">
                        {fact.label}
                      </p>
                      <p className="mt-[3px] text-[12px] font-bold leading-none tracking-[-0.01em] tabular-nums text-foreground">
                        {fact.value}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </div>

          {/* Footer — what it costs in time, opposite what it asks for. */}
          <div className="mt-auto flex items-center justify-between gap-3 pt-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              <BookOpen size={12} strokeWidth={2} aria-hidden />
              {lessons.length} dars
              <span aria-hidden className="text-muted-foreground/40">·</span>
              {duration}
            </span>
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11.5px] font-bold tracking-[-0.005em] text-white transition-shadow duration-300 ease-out"
              style={{
                backgroundColor: accent,
                boxShadow: `0 6px 16px -8px color-mix(in oklab, ${accent} 90%, transparent)`,
              }}
            >
              Boshlash
              <ArrowRight
                size={12}
                strokeWidth={2.75}
                className="transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
