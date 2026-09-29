"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageShell, PAGE_DESCRIPTION_CLASS, PAGE_TITLE_CLASS } from "@/components/PageShell";
import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import {
  AirplaneLanding,
  ArrowLeft,
  CaretRight,
  CheckCircle,
  Coins,
  Compass,
  Lock,
  PaperPlaneTilt,
  Play,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  ADMISSION_STAGES,
  findAdmissionPackage,
  isLessonPublished,
  packageAccent,
  type AdmissionStage,
} from "@/data/admission/packages";
import { PackageGlance } from "@/components/admission/PackageGlance";
import { PaintedHero } from "@/components/admission/painted-hero";
import { FlagChip } from "@/components/admission/country-flags";
import CourseSources from "@/components/lesson/CourseSources";
import { buildBibliography } from "@/lib/courses/bibliography";
import type { LessonSource } from "@/data/courses/sources";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";
import { packageLessonKey } from "@/lib/lessons/keys";
import { useLessonProgress } from "@/lib/lessons/progress-client";
import { usePro } from "@/hooks/usePro";
import { isFreeAdmissionLesson } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";

/** One picture per stage of the application year, drawn on the lesson rail. */
const STAGE_ICONS: Record<AdmissionStage, PhosphorIcon> = {
  choose: Compass,
  fund: Coins,
  apply: PaperPlaneTilt,
  arrive: AirplaneLanding,
};

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export function PackageClient({
  sources,
  banner = null,
}: {
  /** This package's citations, keyed by lesson slug. Server-supplied. */
  sources: Record<string, LessonSource[]>;
  /** Painted banner path (no extension) for `PaintedHero`, or null for the plain header. */
  banner?: string | null;
}) {
  const params = useParams();
  const pathname = usePathname();
  const packageId = pick(params.packageId);
  const pkg = findAdmissionPackage(packageId);
  // Before the not-found return: hooks can't sit behind a conditional.
  const { isDone } = useAdmissionProgress();
  // Completion now has a server copy (it is what the XP is paid against), so
  // the ticks follow the account onto a second device instead of dying with
  // one browser's localStorage.
  const { progress: remoteProgress } = useLessonProgress();
  const { hasAdmission } = usePro();

  if (!pkg) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main" className="pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">Package not found</p>
          <Link href="/admission" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">
            Back to Admission
          </Link>
        </PageShell>
      </div>
    );
  }

  const { title, tagline, icon: Icon, country, lessons } = pkg;
  const lessonDone = (slug: string) =>
    isDone(pkg.slug, slug) || remoteProgress[packageLessonKey(pkg.slug, slug)] === true;
  const accent = packageAccent(pkg);
  const published = lessons.filter(isLessonPublished);
  const doneCount = published.filter((l) => lessonDone(l.slug)).length;
  /**
   * Published lessons only, on both sides of the fraction. A coming-soon
   * lesson cites nothing because it has not been written, and counting it
   * would print a gap ("10 of 12 lessons name their sources") that is really
   * a lesson the reader cannot open yet.
   *
   * No `useMemo`: the React Compiler memoises this, and a manual one defeats
   * it for the whole component (`react-hooks/preserve-manual-memoization`).
   */
  const bibliography = buildBibliography(
    published.map((l) => l.slug),
    sources,
  );
  /** A package whose lessons carry stages reads as a year, not a syllabus. */
  const staged = lessons.some((l) => l.stage);
  const packageLocked = !hasAdmission;
  const unlockHref = pricingHref(pathname || `/admission/packages/${pkg.slug}`);
  /** First unfinished lesson the account can actually open. */
  const nextUpSlug =
    lessons.find((l, i) => {
      if (!isLessonPublished(l) || lessonDone(l.slug)) return false;
      return hasAdmission || isFreeAdmissionLesson(pkg.slug, i);
    })?.slug ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <Link
          href="/admission"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft size={13} weight="bold" /> Admission
        </Link>

        {/* Header. With a banner, the country is painted behind the title,
            the same frame as the universities page; without one, the flag and
            title sit on the page. The flag chip is kept in both — it is what
            the reader clicked on the card, so it has to still be here. */}
        {banner ? (
          <PaintedHero
            src={banner}
            /* A floor, not a height: a long Uzbek name ("Saudiya Arabistonida
               o'qish") wraps to two lines on a phone and the tagline to three,
               and a fixed 200px would clip them. As a flex row the text column
               is centred in whatever height that leaves. */
            className="flex min-h-[200px] items-center sm:min-h-[240px]"
            contentClassName="py-7 sm:max-w-xl"
            actions={
              packageLocked ? (
                <ProBadge className="bg-white/90 text-amber-700 shadow-sm backdrop-blur-sm" />
              ) : null
            }
            title={
              <>
                {country ? (
                  <FlagChip
                    code={country}
                    className="mb-2.5 block h-[24px] w-[36px] rotate-[3.5deg] sm:h-[28px] sm:w-[42px]"
                  />
                ) : null}
                {title}
              </>
            }
          >
            {/* The glance's main line — what decides this country — is the
                banner's text when there is one; the tagline is the fallback. */}
            <p className="mt-2 text-[14px] leading-snug text-white/95 [text-shadow:0_1px_8px_rgba(0,0,0,0.35)] sm:text-[15px]">
              {pkg.glance?.spine ?? tagline}
            </p>
          </PaintedHero>
        ) : (
          <div className="flex items-start gap-3.5">
            {country ? (
              <FlagChip code={country} className="mt-1 h-[30px] w-[45px] shrink-0 rotate-[3.5deg]" />
            ) : (
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent }}
              >
                <Icon size={21} strokeWidth={2.25} />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
                {packageLocked ? <ProBadge /> : null}
              </div>
              <p className={PAGE_DESCRIPTION_CLASS}>{tagline}</p>
            </div>
          </div>
        )}

        {/* Counted coverage, opening onto the registers themselves. It is the
            glance card's last row when there is a card, and a strip of its own
            when there is not. A package whose citation file is not written yet
            renders nothing here. */}
        {pkg.glance ? (
          <PackageGlance
            glance={pkg.glance}
            accent={accent}
            showSpine={!banner}
            footer={
              bibliography.entries.length > 0 ? (
                <CourseSources
                  lessons={published.map((l) => ({ slug: l.slug, title: l.title }))}
                  bibliography={bibliography}
                  coursePath={`/admission/packages/${pkg.slug}`}
                  variant="official"
                  lang="uz"
                />
              ) : null
            }
          />
        ) : (
          <CourseSources
            lessons={published.map((l) => ({ slug: l.slug, title: l.title }))}
            bibliography={bibliography}
            coursePath={`/admission/packages/${pkg.slug}`}
            variant="official"
            lang="uz"
          />
        )}

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {staged ? "Your application year" : "Curriculum"}
          </h2>
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider"
            style={{ backgroundColor: `color-mix(in oklab, ${accent} 12%, transparent)`, color: accent }}
          >
            {published.length === 0
              ? "Coming soon"
              : `${doneCount} of ${published.length} done`}
          </span>
        </div>

        {/* Lessons path — mirrors the course lesson timeline: a connecting
            line behind each node. Published lessons open the lesson shell;
            the rest stay inert until their body is written. The first
            unfinished lesson expands to preview its summary. Locked
            lessons wear the shared Pro chip — the page itself stays visible. */}
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-7 top-5 bottom-5 w-px bg-border" />

          <div>
            {lessons.map((lesson, i) => {
              const open = isLessonPublished(lesson);
              const freeSample = isFreeAdmissionLesson(pkg.slug, i);
              const lessonLocked = open && packageLocked && !freeSample;
              const done = open && lessonDone(lesson.slug);
              const expanded = lesson.slug === nextUpSlug;
              const highlight = expanded || done;
              const href = !open
                ? null
                : lessonLocked
                  ? unlockHref
                  : `/admission/packages/${pkg.slug}/${lesson.slug}`;

              const inner = (
                <>
                  <span
                    className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      highlight ? "" : "bg-background text-muted-foreground/60 border-border"
                    }`}
                    style={
                      highlight
                        ? { backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent, borderColor: "currentColor" }
                        : undefined
                    }
                  >
                    {done ? (
                      <CheckCircle size={16} weight="fill" />
                    ) : expanded ? (
                      <Play size={13} weight="fill" />
                    ) : open && !lessonLocked ? (
                      <CaretRight size={14} weight="bold" />
                    ) : (
                      <Lock size={13} weight="bold" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 pt-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold tracking-tight text-foreground">{lesson.title}</h4>
                      {expanded && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider"
                          style={{ backgroundColor: `color-mix(in oklab, ${accent} 12%, transparent)`, color: accent }}
                        >
                          Start here
                        </span>
                      )}
                      {open && lessonLocked ? <ProBadge /> : null}
                      {open && freeSample && packageLocked ? <FreeBadge /> : null}
                      {!open && (
                        <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                          Coming soon
                        </span>
                      )}
                    </div>
                    {expanded ? (
                      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground/80">{lesson.summary}</p>
                    ) : (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground/60 max-sm:hidden">{lesson.summary}</p>
                    )}
                  </div>

                </>
              );

              // A stage label opens each run of lessons that share a stage,
              // drawn on the same line the lesson nodes hang from.
              const stage = lesson.stage && lesson.stage !== lessons[i - 1]?.stage ? ADMISSION_STAGES[lesson.stage] : null;
              const StageIcon = lesson.stage ? STAGE_ICONS[lesson.stage] : null;
              const stageLabel = stage && StageIcon ? (
                <div key={`stage-${lesson.slug}`} className="relative flex items-center gap-3.5 px-2 pb-1.5 pt-6 first:pt-1">
                  <span className="flex w-10 shrink-0 justify-center">
                    {/* Mixed with the page colour, not with transparent, so the
                        rail stops at the badge instead of showing through it. */}
                    <span
                      aria-hidden
                      className="relative z-10 flex size-9 items-center justify-center rounded-full"
                      style={{ backgroundColor: `color-mix(in oklab, ${accent} 14%, var(--background))`, color: accent }}
                    >
                      <StageIcon size={17} weight="duotone" />
                    </span>
                  </span>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{stage.name}</h3>
                    <span className="text-xs text-muted-foreground">{stage.when}</span>
                  </div>
                </div>
              ) : null;

              const row = href ? (
                <Link
                  key={lesson.slug}
                  href={href}
                  className="relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface"
                >
                  {inner}
                </Link>
              ) : (
                <div key={lesson.slug} className="relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 opacity-60">
                  {inner}
                </div>
              );
              return stageLabel ? [stageLabel, row] : row;
            })}
          </div>
        </div>
      </PageShell>
    </div>
  );
}
