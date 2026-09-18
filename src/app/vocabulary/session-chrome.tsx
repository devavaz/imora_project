"use client";

import Link from "next/link";
import {
  ArrowRight,
} from "@phosphor-icons/react";

import Navbar from "@/components/Navbar";
import { Spinner as UiSpinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/**
 * The chrome every vocabulary sitting wears — the review session and the games
 * alike.
 *
 * It lives here rather than in each screen because all of them are one room
 * seen from six doors: the same full-bleed frame, the same top bar, the same
 * end-of-round overlay at the app's L3 elevation. When the review modal carried
 * its own ring and shadow it read as another app's dialog, and every new game
 * is another chance to drift — which is the whole argument for keeping this
 * file the only place a sitting's frame is described.
 */

/* ───────────────────────────────── frames ──────────────────────────────── */

/**
 * A sitting fills the viewport, escaping the app's sidebar gutter (`--rail`) the
 * way the exam shells do. One card at a time: every pixel of chrome is a way
 * out of it.
 */
export function FullBleed({
  children,
  center,
}: {
  children: React.ReactNode;
  center?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-h-screen w-full bg-background text-foreground flex flex-col rail-escape min-[901px]:w-screen",
        center && "items-center justify-center px-6",
      )}
    >
      {children}
    </div>
  );
}

/**
 * The screens that are *not* a sitting: a paywall, an empty deck, a round you
 * cannot start yet, the batch already done.
 *
 * These keep the sidebar. A session earns the full bleed; a page you have
 * landed on does not, and taking the nav away from one leaves a single link
 * out of the whole app.
 */
export function SessionExit({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground transition-colors duration-300">
      <Navbar />
      <div className="flex flex-1 items-center justify-center px-6 py-14">
        {children}
      </div>
    </div>
  );
}

/**
 * `topic` names what the sitting is drilling, and it is opt-in.
 *
 * A round narrowed to Environment should say so *while it is being played* —
 * the focus bar lives on the board, which is a page the learner cannot see
 * from inside a full-bleed session, so without this the subject silently
 * disappears the moment a round starts. It is a prop rather than a read of the
 * focus store inside this component precisely because not every sitting
 * honours it: the scheduled review session is scoped by its own deck, and a
 * bar telling it what the *games* were set to would be naming a set that
 * session is not dealing.
 *
 * Nothing is drawn for the whole corpus. A label reading "All words" on every
 * round anyone ever plays tells the learner nothing they had not already
 * assumed; it earns its place exactly when they have narrowed, which is also
 * the only time a round could surprise them.
 */
export function SessionTopBar({
  children,
  closeHref = "/vocabulary",
  closeLabel = "Close session",
  topic,
}: {
  children?: React.ReactNode;
  closeHref?: string;
  closeLabel?: string;
  topic?: { title: string; tint: string } | null;
}) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-6 h-14 border-b border-border/50 shrink-0">
      <Link
        href={closeHref}
        className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors shrink-0"
        aria-label={closeLabel}
      >
        <XGlyph />
      </Link>
      {topic && (
        // Hidden on the narrowest screens: at 360px the rail and the read-out
        // beside it are already competing for the row, and a truncated deck
        // name is worse than none.
        <span className="hidden shrink-0 items-center gap-1.5 sm:inline-flex">
          <span
            aria-hidden
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: topic.tint }}
          />
          <span className="max-w-[14rem] truncate text-xs font-semibold text-muted-foreground">
            {topic.title}
          </span>
        </span>
      )}
      {children}
    </div>
  );
}

function XGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-[18px] w-[18px]"
      aria-hidden
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

/** The thin rail that shows how far through the round you are. */
export function ProgressRail({ percent }: { percent: number }) {
  return (
    <div className="flex-1 max-w-md mx-auto">
      <div className="h-1.5 rounded-full bg-secondary/60 overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
        />
      </div>
    </div>
  );
}

export function Spinner() {
  return <UiSpinner size={32} className="text-primary" />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="max-w-sm text-center space-y-4">
      {icon && (
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          {icon}
        </div>
      )}
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
      <div className="flex flex-col items-stretch gap-2.5 pt-1">
        {action}
        <Link
          href="/vocabulary"
          className={cn(action ? BTN_QUIET : BTN_PRIMARY, "font-bold")}
        >
          Back to Vocabulary
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

/* ───────────────────────────────── buttons ─────────────────────────────── */

const BTN_BASE =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold transition-all active:scale-[0.99]";

export const BTN_PRIMARY = cn(BTN_BASE, "bg-primary text-white hover:bg-primary-hover");
export const BTN_QUIET = cn(
  BTN_BASE,
  "border border-border bg-white text-foreground hover:border-primary/30 hover:text-primary",
);
/**
 * Amber is the vocabulary hue (see practice-board), and it marks the work you
 * asked for on top of the schedule — never the scheduled work itself, which is
 * the app's green.
 */
export const BTN_AMBER = cn(BTN_BASE, "bg-amber-500 text-white hover:bg-amber-600");

/* ───────────────────────────────── overlay ─────────────────────────────── */

export type OverlayTone = "primary" | "amber";

const TONE_BADGE: Record<OverlayTone, string> = {
  primary: "bg-primary/10 text-primary",
  amber: "bg-amber-100 text-amber-600",
};
const TONE_TEXT: Record<OverlayTone, string> = {
  primary: "text-primary",
  amber: "text-amber-600",
};

/**
 * End-of-round overlay: `pane pane-overlay` over a dimmed, blurred page, with
 * the fadeIn/slideUp pair the rest of the app's modals use.
 *
 * Callers must leave the round on screen behind it rather than unmounting it —
 * a modal with a blank page behind reads as a different app.
 */
export function Overlay({
  titleId,
  children,
}: {
  titleId: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-foreground/40 backdrop-blur-[3px] animate-[fadeIn_0.2s_ease-out]"
        aria-hidden
      />
      <div
        className="relative z-10 w-full max-w-[420px] animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="pane pane-overlay overflow-hidden p-6 text-center sm:p-7">
          {children}
        </div>
      </div>
    </div>
  );
}

export function OverlayHead({
  titleId,
  tone = "primary",
  icon,
  eyebrow,
  title,
  blurb,
}: {
  titleId: string;
  tone?: OverlayTone;
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  blurb: string;
}) {
  return (
    <>
      <div
        className={cn(
          "mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl",
          TONE_BADGE[tone],
        )}
      >
        {icon}
      </div>
      <div className={cn("mb-1 flex items-center justify-center gap-1.5", TONE_TEXT[tone])}>
        <span className="text-[10px] font-semibold uppercase tracking-widest">
          {eyebrow}
        </span>
      </div>
      <h1 id={titleId} className="text-2xl font-semibold tracking-tight">
        {title}
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">{blurb}</p>
    </>
  );
}

export function StatRow({
  stats,
}: {
  stats: ReadonlyArray<{ value: string; label: string }>;
}) {
  return (
    <div className="mt-6 grid grid-cols-3 gap-2.5">
      {stats.map((s) => (
        <div key={s.label} className="rounded-lg bg-secondary/50 py-3">
          <div className="font-mono text-lg font-bold leading-none text-foreground">
            {s.value}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground/70">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

export function OverlayActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-7 flex flex-col gap-2.5">{children}</div>;
}

/** The one upsell line these screens carry. Pro is the whole corpus. */
export function ProLine({ isPro }: { isPro: boolean }) {
  if (isPro) return null;
  return (
    <Link
      href="/pricing"
      className="text-[11px] font-semibold text-muted-foreground transition-colors hover:text-primary"
    >
      Pro: all 22 decks, 12 new words a day →
    </Link>
  );
}
