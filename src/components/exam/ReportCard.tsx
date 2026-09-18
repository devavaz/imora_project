"use client";

/**
 * The report card — the one visual language every "you have submitted" screen
 * speaks.
 *
 * Four surfaces hand a result back: the writing AI Examiner Report, the
 * speaking feedback panel, the Reading/Listening score report, and the drill
 * runner's practice record. They used to be two different designs. Writing and
 * speaking drew a rounded card with a band pill and gradient meters; the other
 * three drew a ruled paper form. A reader who sat a listening paper and then a
 * writing paper got handed two documents that shared no part, and the only way
 * to tell they came from the same product was the wording.
 *
 * This file is the card, and it is now the only one. `ScoreReport.tsx` draws
 * the form's *contents* — the answer grid, the tally table — with these pieces
 * around them, so the two files are one design in two layers rather than two
 * designs.
 *
 * Why the card and not the form: the form was the better *document* and the
 * card is the better *screen*. Three of the four reports are read once, on a
 * phone, immediately after submitting, and then closed. The one thing the form
 * did better — printing — is kept: `.score-report` still carries the print
 * rules in `globals.css`.
 *
 * ## The rules this file holds
 *
 * - **App tokens only.** `foreground` / `muted` / `border` / `surface` /
 *   `primary`, which are defined at `:root`. The card look was first written
 *   in `GradePanel` against `.imora-landing`-scoped classes (`t-ink`,
 *   `bg-paper-2`, `border-line`), and every report renders in a portal at the
 *   document body where that scope does not reach — so half the paint was
 *   silently dropping on the floor. Nothing here may depend on an ancestor
 *   class.
 * - **One tone scale.** `bandTone` is the only place a score becomes a colour.
 *   A 6.5 is the same green on a writing criterion, a listening band and a
 *   drill tally.
 * - **Green is for strong, amber and red mean something.** The accent is not
 *   sprinkled: a red meter is a real weakness, which is why the thresholds sit
 *   at the IELTS bands people actually care about rather than at thirds.
 */

import type { ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Sparkle, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Tone                                                                */
/* ------------------------------------------------------------------ */

/**
 * Score → colour, for every report on the product.
 *
 * The thresholds are the two bands a candidate is actually working against:
 * 6.5 is the common university requirement and 5.0 the floor most visas ask
 * for. Below 5 is red because it is genuinely off-target, not to scold.
 *
 * The greens are the logo ramp; the amber and red are the app's own
 * `--color-*` values, dark enough to read as text at 11-12px on white.
 */
export interface Tone {
  /** Tailwind class for the figure itself. */
  text: string;
  /** Gradient for a meter's fill. */
  bar: string;
  /** Raw hex, for an inline `style` where a class will not do. */
  hex: string;
  /** Wash behind the headline figure — the tile, the pill. */
  tint: string;
  /** The small caps label on that wash, dark enough to read on it. */
  label: string;
}

export function bandTone(band: number): Tone {
  if (band >= 6.5) {
    return {
      text: "text-[#237302]",
      bar: "linear-gradient(90deg, #8fce07, #6db802)",
      hex: "#237302",
      tint: "#ecf4e1",
      label: "#237302",
    };
  }
  if (band >= 5) {
    return {
      text: "text-[#a16207]",
      bar: "linear-gradient(90deg, #f5c451, #e8a13c)",
      hex: "#a16207",
      tint: "#fdf4e3",
      label: "#a16207",
    };
  }
  return {
    text: "text-[#c0392b]",
    bar: "linear-gradient(90deg, #ff8a8a, #ff6b6b)",
    hex: "#c0392b",
    tint: "#fdeceb",
    label: "#c0392b",
  };
}

/** The wash for a headline figure with no score behind it — a missing band. */
export const TONE_NEUTRAL: Tone = {
  text: "text-muted",
  bar: "linear-gradient(90deg, #cbd5e1, #94a3b8)",
  hex: "var(--color-muted)",
  tint: "var(--color-surface)",
  label: "var(--color-muted)",
};

/** Correct / wrong, shared with the answer grid so one green means one thing. */
export const MARK_OK = "#1a7f45";
export const MARK_BAD = "#c0392b";

/** Anything with a digit in it lines up. */
export const NUMS = "tabular-nums [font-variant-numeric:tabular-nums]";

/* ------------------------------------------------------------------ */
/* The card                                                            */
/* ------------------------------------------------------------------ */

/**
 * The card itself: white, softly lifted, generously rounded.
 *
 * The 22px radius is the landing system's `.surface`, reproduced here on app
 * tokens. It is large enough that the card reads as an object rather than as a
 * bordered div, which is the whole difference between this and the panel it
 * replaced.
 */
export function ReportCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[22px] border border-border bg-white text-foreground",
        "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_50px_-32px_rgba(15,23,42,0.22)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * The card's header: what this is on the left, the one number on the right.
 *
 * The figure is a pill rather than a cell because the card has no rules to
 * hang a cell off. It is the only tinted thing in the header, so it is where
 * the eye lands.
 */
export function ReportCardHeader({
  icon,
  title,
  subtitle,
  figure,
}: {
  icon?: ReactNode;
  title: ReactNode;
  /** Small line under the title — module, test, time. */
  subtitle?: ReactNode;
  figure?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {icon}
          <span className="truncate text-sm font-bold text-foreground">{title}</span>
        </div>
        {subtitle && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
            {subtitle}
          </p>
        )}
      </div>
      {figure}
    </div>
  );
}

/**
 * The headline figure, in a tint.
 *
 * `label` is set in the small caps the rest of the product uses for an
 * eyebrow, and the value carries the tone. A `null` value prints an em dash
 * in muted grey rather than relabelling the pill — a restricted sitting has no
 * band, and a pill measuring something else under the same label is a lie.
 */
export function ReportFigurePill({
  label,
  value,
  suffix,
  tone = TONE_NEUTRAL,
}: {
  label: string;
  value: ReactNode;
  /** "/ 40" — set smaller and muted, beside the value. */
  suffix?: ReactNode;
  /** From `bandTone`. The wash, the label and the figure all come off it, so a
      weak band is not announced on a green ground. */
  tone?: Tone;
}) {
  return (
    <div
      className="flex shrink-0 items-baseline gap-2 rounded-xl px-3 py-1.5"
      style={{ background: tone.tint }}
    >
      <span
        className="text-[9px] font-bold uppercase tracking-[0.2em]"
        style={{ color: tone.label }}
      >
        {label}
      </span>
      <span className={cn("text-2xl font-bold leading-none tracking-tight", NUMS, tone.text)}>
        {value}
        {suffix && <span className="text-[15px] font-semibold text-muted">{suffix}</span>}
      </span>
    </div>
  );
}

/** The card's body padding and rhythm. One value, so every report breathes alike. */
export function ReportCardBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("space-y-5 p-5", className)}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Sections inside a card                                              */
/* ------------------------------------------------------------------ */

/**
 * A titled section: small icon, bold label, optional right-hand note.
 *
 * No rule and no strip. On the form a section was a full-bleed header band;
 * inside a card that reads as a seam across an object, so grouping is carried
 * by the heading's weight and the space above it instead.
 */
export function ReportSection({
  icon,
  heading,
  aside,
  children,
}: {
  icon?: ReactNode;
  heading: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {icon}
          <h3 className="text-xs font-bold text-foreground">{heading}</h3>
        </div>
        {aside && <span className="shrink-0 text-[11px] text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/**
 * A tinted block of prose — the examiner's summary, a pace verdict.
 *
 * `surface` is #f7f7fb, one step off white. It is the only fill inside a card
 * body, which is what lets it mean "read this bit" without a border.
 */
export function ReportPanel({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  /** `warn` for the one case that is genuinely a problem — under word count. */
  tone?: "neutral" | "warn";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl px-3.5 py-3 text-[13px] leading-relaxed",
        tone === "warn"
          ? "border border-amber-200/70 bg-amber-50/70 text-amber-900"
          : "bg-surface text-muted",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A line of small print: a bold lead, then the sentence that qualifies it.
 * Used for the pace verdict and the note about blanks.
 */
export function ReportNote({ lead, children }: { lead?: ReactNode; children?: ReactNode }) {
  return (
    <p className="text-[12.5px] leading-snug text-muted">
      {lead && <span className="font-semibold text-foreground">{lead} </span>}
      {children}
    </p>
  );
}

/**
 * A labelled meter: name, score, and a bar filled to the score.
 *
 * This is the shape the writing criteria are drawn in, and — deliberately —
 * the shape the by-question-type breakdown is drawn in too. A reader who has
 * learnt that a short amber bar means "this is what cost you marks" on one
 * report does not have to learn it again on another.
 */
export function ReportMeter({
  name,
  value,
  max,
  display,
  comment,
  emphasis = false,
}: {
  name: ReactNode;
  value: number;
  /** 9 for a band, the question count for a tally. */
  max: number;
  /** What to print on the right. Defaults to the value at one decimal. */
  display?: ReactNode;
  comment?: ReactNode;
  /** The weakest row — set the name in full ink so it reads first. */
  emphasis?: boolean;
}) {
  // Tone is read off the proportion, not the raw value, so a 7/10 tally and a
  // band 6.3 land in the same place on the same scale.
  const tone = bandTone(max === 9 ? value : (value / Math.max(1, max)) * 9);
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span
          className={cn(
            "min-w-0 truncate text-xs",
            emphasis ? "font-bold text-foreground" : "font-semibold text-muted",
          )}
        >
          {name}
        </span>
        <span className={cn("shrink-0 text-xs font-bold", NUMS, tone.text)}>
          {display ?? value.toFixed(1)}
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-[rgba(15,23,42,0.08)]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: tone.bar }}
        />
      </div>
      {comment && <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{comment}</p>}
    </div>
  );
}

/** A bulleted list with the accent dot — "How to score higher", and its cousins. */
export function ReportBullets({ items }: { items: readonly ReactNode[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-muted">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The card's last line: what this number is and is not. */
export function ReportFootnote({ children }: { children: ReactNode }) {
  return (
    <p className="text-center text-[10.5px] leading-snug text-muted">{children}</p>
  );
}

/* ------------------------------------------------------------------ */
/* The modal                                                           */
/* ------------------------------------------------------------------ */

/**
 * The dialog an AI report is handed back in.
 *
 * Writing and Speaking both use it, which is the reason it is a component and
 * not markup in one of them: the speaking feedback used to render inline,
 * below the transcript box, so the same report was a page section on one
 * screen and a modal on the other. One submit, one document, one way it
 * arrives.
 *
 * The scroll is on the body rather than the whole dialog so the header — which
 * carries the band and the only close control — cannot scroll away from a
 * reader halfway down a long report. That is the opposite choice from
 * `ReportDesk`, and deliberately: this dialog is the full height of the
 * viewport on a phone, where a header scrolled off screen leaves no visible
 * way out but Escape.
 *
 * Reading, Listening and drills do not use it. Their report is a sheet that
 * wants the desk's own chrome and its action strip — see `ScoreReport.tsx`.
 */
export function ReportModal({
  open,
  onOpenChange,
  title,
  /** The headline figure for the whole report — usually a `ReportFigurePill`. */
  figure,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  figure?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[60] bg-[#0f172a]/60 backdrop-blur-[2px]" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[61] flex max-h-[86vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[22px] border border-border bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.45)] outline-none">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkle size={16} weight="duotone" className="shrink-0 text-primary" />
              <Dialog.Title className="truncate text-sm font-bold text-foreground">
                {title}
              </Dialog.Title>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {figure}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close report"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export type ReportTab = {
  key: string;
  label: string;
  /** Small right-hand figure on the tab — the band for that task. */
  badge?: ReactNode;
  /** Draw the badge in its score colour. */
  badgeTone?: string;
};

/**
 * The tab strip, for a report that covers more than one graded thing.
 *
 * Only the writing report has one, and only because Academic Writing is two
 * separately-marked answers with two separate band scores. Stacking them made
 * a modal the reader had to scroll a full screen through before they knew
 * Task 2 had even been graded — and Task 2 is the one weighted double.
 *
 * Reading, listening and drills deliberately do not get tabs: one paper is one
 * answer set, and splitting a single result across tabs hides half of it
 * behind a click for no gain.
 *
 * It is a real tablist — arrow keys move between tabs — because it is the only
 * way to reach half of this dialog's content.
 */
export function ReportTabs({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: readonly ReportTab[];
  active: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  if (tabs.length < 2) return null;

  const move = (dir: 1 | -1) => {
    const i = tabs.findIndex((t) => t.key === active);
    if (i === -1) return;
    onChange(tabs[(i + dir + tabs.length) % tabs.length].key);
  };

  return (
    <div
      role="tablist"
      aria-label="Report sections"
      className={cn("flex gap-1 rounded-xl bg-surface p-1", className)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`report-tab-${tab.key}`}
            aria-selected={on}
            aria-controls={`report-panel-${tab.key}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors",
              on
                ? "bg-white text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                : "text-muted hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.badge != null && (
              <span
                className={cn(
                  "text-[12px] font-bold",
                  NUMS,
                  on ? tab.badgeTone : "text-muted",
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The panel a tab controls. Kept mounted-on-demand: only the active one renders. */
export function ReportTabPanel({
  tabKey,
  children,
}: {
  tabKey: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`report-panel-${tabKey}`}
      aria-labelledby={`report-tab-${tabKey}`}
      tabIndex={0}
      className="outline-none"
    >
      {children}
    </div>
  );
}
