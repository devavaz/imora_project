import Link from "next/link";
import type { ReactNode } from "react";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";

/**
 * The lesson reading frame: full-bleed page, sticky header with a close button,
 * prev/next arrows and a segment bar, then a 720px article column with a
 * bordered footer.
 *
 * Extracted from the courses lesson shell so admission package lessons read
 * exactly the same. It owns layout only — completion, XP, quizzes, paywalls
 * and note-taking stay with the caller.
 */

export interface LessonSegment {
  /** `null` for a lesson that can't be opened yet. */
  href: string | null;
  label: string;
  state: "todo" | "done" | "current";
}

export function LessonChrome({
  closeHref,
  prevHref,
  nextHref,
  segments,
  barClass,
  barColor,
  headerRight,
  eyebrow,
  title,
  belowArticle,
  footer,
  children,
}: {
  closeHref: string;
  prevHref?: string | null;
  nextHref?: string | null;
  segments: LessonSegment[];
  /** Fill for done/current segments as a utility class (courses skill colour). */
  barClass?: string;
  /** Fill as a raw colour, for callers whose accent isn't a Tailwind token. */
  barColor?: string;
  /** Right end of the header — the streak pill on courses. */
  headerRight?: ReactNode;
  /** Small meta line above the title. */
  eyebrow?: ReactNode;
  title: string;
  /** Sits after the article, outside it — the quiz on courses, notes on admission. */
  belowArticle?: ReactNode;
  /** Rendered below the bottom rule: prev link, complete button, next. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const arrow = (href: string | null | undefined, dir: "prev" | "next") => (
    <Link
      href={href ?? "#"}
      aria-disabled={!href}
      aria-label={dir === "prev" ? "Previous lesson" : "Next lesson"}
      className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface ${!href ? "pointer-events-none opacity-30" : ""}`}
    >
      {dir === "prev" ? <CaretLeft size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
    </Link>
  );

  return (
    <div className="min-h-screen w-screen bg-background min-[901px]:-ml-[180px]">
      {/* ── Sticky shell header ── */}
      <header className="sticky top-0 z-50 flex h-14 items-center gap-2 border-b border-border/50 bg-background px-4">
        <Link
          href={closeHref}
          aria-label="Close lesson"
          className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface"
        >
          <X size={20} weight="bold" />
        </Link>

        <div className="mx-1 flex flex-1 items-center justify-center gap-2 max-sm:mx-0 max-sm:gap-1">
          {arrow(prevHref, "prev")}

          <div className="flex items-center gap-1.5 overflow-x-auto max-sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {segments.map((seg, i) => {
              const filled = seg.state !== "todo";
              const bar = (
                <>
                  <div
                    className={`h-2 w-7 rounded-full transition-all duration-300 max-sm:w-4 ${
                      filled ? (barClass ?? "") : "bg-border"
                    } ${seg.state === "current" ? "lesson-progress-current" : ""}`}
                    style={filled && barColor ? { backgroundColor: barColor } : undefined}
                  />
                  <span className="absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                    {seg.label}
                  </span>
                </>
              );

              return seg.href ? (
                <Link
                  key={i}
                  href={seg.href}
                  aria-current={seg.state === "current" ? "step" : undefined}
                  className="group relative shrink-0"
                >
                  {bar}
                </Link>
              ) : (
                <span key={i} className="group relative shrink-0 opacity-60">
                  {bar}
                </span>
              );
            })}
          </div>

          {arrow(nextHref, "next")}
        </div>

        {headerRight}
      </header>

      <main className="mx-auto max-w-[720px] px-6 pb-24 pt-8 max-md:px-4 max-md:pt-6">
        <article className="lesson-shell-enter">
          {eyebrow ? (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">{eyebrow}</div>
          ) : null}
          <h1 className="mb-6 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>

          {children}
        </article>

        {belowArticle}

        {footer ? (
          <div className="mt-12 flex items-center justify-between gap-3 border-t border-border/50 pt-6">
            {footer}
          </div>
        ) : null}
      </main>
    </div>
  );
}
