"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, Lock, ListChecks } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { ArticleCardItem } from "./types";

/**
 * An article rendered as a folded front page.
 *
 * The course cards are hardback books — cover, spine, shelf. A periodical is a
 * different object and should read as one, so nothing here is borrowed from
 * them: square corners instead of a radius, a centred nameplate under a
 * thick/thin rule pair, a serif headline, and the crease a newspaper picks up
 * from being sold folded in half.
 *
 * The crease is load-bearing, not decoration: nameplate, folio and headline sit
 * above the fold, standfirst and the practice numbers below it — the split a
 * front page has always used. Hover is the unfold: the crease flattens, the
 * sheet lifts off the stack, a rule draws under the headline in the
 * publication's hue, and the foot swaps its numbers for the call to action.
 *
 * State a reader needs at a glance is encoded in form as well as text — a read
 * article keeps its corner turned down.
 */

export interface ArticleCardProps {
  article: ArticleCardItem;
  href?: string;
  /** Drop the section kicker on dense grids. */
  compact?: boolean;
}

export function ArticleCard({ article, compact = false, href }: ArticleCardProps) {
  const {
    source,
    section,
    title,
    standfirst,
    date,
    words,
    minutes,
    topic,
    band,
    questions,
    isFree,
    locked,
  } = article;

  const hue = source.hue;
  const ruleHue = source.rule ?? hue;

  const sheetStyle: CSSProperties = {
    backgroundImage: [
      "repeating-linear-gradient(90deg, rgb(30 27 22 / 0.02) 0 1px, transparent 1px 72px)",
      `linear-gradient(168deg, #ffffff 0%, color-mix(in oklab, ${hue} 3%, var(--color-paper)) 100%)`,
    ].join(", "),
  };

  const articleHref = href ?? `/articles/${article.id}`;

  return (
    <Link
      href={articleHref}
      aria-label={`${title} — ${source.name}, ${words} words, band ${band}`}
      className="group relative block h-full select-none"
    >
      <article
        className={cn(
          "relative flex h-full min-h-[250px] flex-col overflow-hidden rounded-[2px] px-4 pb-3.5 pt-3",
          "border border-rule/80 shadow-[0_1px_2px_rgb(30_27_22/0.05)] opacity-95",
        )}
        style={sheetStyle}
      >
        {/* halftone, densest at the shoulder */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgb(30 27 22 / 0.06) 1px, transparent 0)",
            backgroundSize: "4px 4px",
            maskImage: "radial-gradient(115% 62% at 100% 0%, #000 0%, transparent 62%)",
            WebkitMaskImage: "radial-gradient(115% 62% at 100% 0%, #000 0%, transparent 62%)",
          }}
        />

        {/* ═══ Above the fold ═══ */}

        {/* Masthead: hue rule, nameplate, thick/thin rule pair. */}
        <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: ruleHue }} />

        <header className="relative shrink-0">
          <h4
            className="truncate text-center font-display text-[10.5px] font-bold uppercase leading-none tracking-[0.14em]"
            style={{ color: hue }}
          >
            {compact ? source.short : source.name}
          </h4>
          <span aria-hidden className="mt-1.5 block h-px bg-rule-strong" />
          <span aria-hidden className="mt-[2px] block h-px bg-rule" />

          {/* Folio line: issue date left, band right — a cover price. */}
          <div className="mt-1 flex items-baseline justify-between gap-2 text-[8.5px] font-semibold uppercase tracking-[0.1em]">
            <span className="whitespace-nowrap tabular-nums text-ink-faint">{date}</span>
            <span className="whitespace-nowrap" style={{ color: hue }}>
              Band {band}
            </span>
          </div>
        </header>

        {!compact && (
          <p
            className="relative mt-2.5 truncate text-[8.5px] font-bold uppercase leading-none tracking-[0.13em]"
            style={{ color: hue }}
          >
            {section}
          </p>
        )}

        <h3 className="relative mt-1.5 line-clamp-3 font-display text-[16px] font-bold leading-[1.18] tracking-[-0.012em] text-balance text-ink">
          {title}
        </h3>

        {/* ═══ The fold ═══ */}
        <span
          aria-hidden
          className="relative -mx-4 mt-3.5 mb-2.5 block h-6 shrink-0 opacity-100"
          style={{
            backgroundImage:
              "linear-gradient(to bottom, rgb(30 27 22 / 0) 0%, rgb(30 27 22 / 0.035) 40%, rgb(30 27 22 / 0.085) 50%, rgb(255 255 255 / 0.95) 57%, rgb(30 27 22 / 0) 100%)",
          }}
        />

        {/* ═══ Below the fold ═══ */}

        <p className="relative line-clamp-3 font-reading text-[11px] leading-[1.45] text-ink-soft">
          {standfirst}
        </p>

        <div className="relative mt-auto pt-2.5">
          <span aria-hidden className="mb-1.5 block h-px bg-rule" />

          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 text-[9.5px] tabular-nums text-ink-faint">
              {words.toLocaleString()}w
              <i aria-hidden className="not-italic text-rule-strong">·</i>
              {minutes} min
            </span>

            {locked ? (
              <span className="flex shrink-0 items-center gap-0.5 rounded-[2px] bg-amber-500/12 px-1.5 py-[2px] text-[8.5px] font-bold uppercase tracking-[0.06em] text-amber-700">
                <Lock size={8} weight="bold" />
                Pro
              </span>
            ) : isFree ? (
              <span className="shrink-0 rounded-[2px] bg-brand-surface px-1.5 py-[2px] text-[8.5px] font-bold uppercase tracking-[0.06em] text-brand-wine">
                Free
              </span>
            ) : null}
          </div>

          <div className="relative mt-1.5 flex items-center justify-between gap-1 text-[9.5px] text-ink-faint">
            <span className="flex items-center gap-1 min-w-0">
              <ListChecks size={11} weight="duotone" style={{ color: hue }} />
              <span>{questions} questions</span>
              <i aria-hidden className="not-italic text-rule-strong">·</i>
              <span className="truncate">{topic}</span>
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}
