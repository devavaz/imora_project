"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowCounterClockwise,
  CheckCircle,
  Crosshair,
  Info,
  Lightning,
  Sparkle,
  Warning,
  Wrench,
  X,
} from "@phosphor-icons/react";
import { Dialog } from "@base-ui/react/dialog";

import Navbar from "@/components/Navbar";
import { recordPracticeSession } from "@/lib/activity/record";
import { drillSessionInput, type DrillRecord } from "@/lib/drills/productive-session";
import { recordResult } from "@/lib/speaking/last-result";
import type { ProductiveKind, ProductiveSkill } from "@/data/drills/productive/kinds";
import { cn } from "@/lib/utils";

/**
 * The chrome every Writing and Speaking drill shares.
 *
 * Three screens, like a grammar lesson: a brief (what this trains, the trap,
 * the move), the drill itself, and a receipt. The board keeps the sidebar —
 * these are five-minute reps, not a paper — and fills the viewport on a
 * laptop so a drill can pin its verdict band to the foot of the screen the
 * way the practice deck does.
 *
 * The receipt is the one place that talks to a server: a finished set is a
 * practice session like any other, so it is logged there (see `Receipt`).
 */

export const SKILL_TONE: Record<
  ProductiveSkill,
  { text: string; bg: string; ring: string; chip: string; label: string }
> = {
  writing: {
    text: "text-module-writing",
    bg: "bg-module-writing-surface",
    ring: "ring-module-writing/20",
    chip: "bg-module-writing",
    label: "Writing",
  },
  speaking: {
    text: "text-module-speaking",
    bg: "bg-module-speaking-surface",
    ring: "ring-module-speaking/20",
    chip: "bg-module-speaking",
    label: "Speaking",
  },
};

/** The one primary pill, same as the practice deck's. */
export const ACTION =
  "btn-solid inline-flex shrink-0 items-center justify-center gap-2 px-7 text-sm font-bold";

export const GHOST =
  "btn-ghost inline-flex shrink-0 items-center justify-center gap-2 px-6 text-sm font-bold";

/**
 * The board itself, without a drill in it.
 *
 * Split out of `ProductiveBoard` because the career quiz wears the same
 * chrome and is not a Writing or Speaking drill: it has no `ProductiveKind`,
 * no criterion, no grade, and its receipt must not write a practice session.
 * Every measurement, class and token below is the drill's — that is the whole
 * point of the split. A second copy of this markup under `/job` would be one
 * board that drifts from the other the first time either is touched.
 */
/**
 * A drill played inside another surface — the daily Challenge's Writing step.
 *
 * Given, the board draws no page around itself (no app rail, no bars: the host
 * owns the screen), its back arrow `leave`s instead of linking to the drills
 * hub, a drill tells the host when its run `start`s (the Challenge goes full
 * screen then), and the receipt tells it the run `finished` and offers the
 * way back. One provider rather than a prop on every drill: a run is several
 * drills in a row (`task-player.tsx`), and whichever of them ends it draws the
 * receipt.
 */
export const EmbeddedRun = createContext<{
  leave: () => void;
  start: () => void;
  finished: () => void;
  /** The receipt's way out, e.g. "Back to today". */
  backLabel: string;
} | null>(null);

export function BoardShell({
  back,
  backLabel,
  badge,
  srTitle,
  bare,
  children,
}: {
  /**
   * No app chrome: no sidebar, no top or bottom bar, the board edge to edge.
   * For a drill that is a room rather than a rep — the examiner room is a
   * video call, and a call app does not share the screen with a menu. The
   * back arrow is the way out, the way the exam shells' is.
   */
  bare?: boolean;
  /** Where the back arrow goes. */
  back: string;
  backLabel: string;
  /** Tailwind background class for the status dot beside the title. */
  dot: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  /** The page's real h1, for screen readers and nothing else. */
  srTitle: string;
  children: ReactNode;
}) {
  const embedded = useContext(EmbeddedRun);
  if (embedded) {
    return (
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card sm:rounded-2xl sm:border sm:border-border sm:shadow-sm">
        <h2 className="sr-only">{srTitle}</h2>
        <header className="flex shrink-0 items-center gap-3 border-b border-border/60 px-4 py-2.5">
          <button
            type="button"
            onClick={embedded.leave}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-secondary/60 hover:text-foreground"
            aria-label={embedded.backLabel}
          >
            <ArrowLeft size={18} weight="bold" />
          </button>
          <span className="ml-auto" />
          {badge}
        </header>
        {children}
      </section>
    );
  }
  return (
    <div
      className={cn(
        "min-h-screen bg-background text-foreground",
        bare
          ? "rail-escape flex h-dvh max-h-dvh w-screen flex-col overflow-hidden"
          : "min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden",
      )}
    >
      {!bare && <Navbar />}
      <main
        className={cn(
          "flex h-full min-h-0 w-full flex-col",
          bare
            ? "p-0 pb-[env(safe-area-inset-bottom)] sm:p-3"
            : "px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3",
        )}
      >
        <h1 className="sr-only">{srTitle}</h1>
        {/* `bg-card`, not `bg-surface`. The surface token is #f7f7fb against a
            #f7f8fa page — a one-point difference, so the board did not read as
            a card at all, just as a faint rule around the whole viewport. Every
            other card in the app (the drill hub's type cards, a lesson pane) is
            white on that grey, and the tints inside here — the verdict band,
            the stat chips, the visual strip — are all mixed against white. */}
        <section
          className={cn(
            "flex flex-1 flex-col overflow-hidden border-border bg-card",
            bare
              ? "min-h-0 sm:rounded-2xl sm:border sm:shadow-sm"
              : "min-h-[calc(100dvh-7rem)] rounded-2xl border shadow-sm min-[1120px]:min-h-0",
          )}
        >
          <header className="flex shrink-0 items-center gap-3 border-b border-border/60 px-4 py-2.5">
            <Link
              href={back}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-secondary/60 hover:text-foreground"
              aria-label={backLabel}
            >
              <ArrowLeft size={18} weight="bold" />
            </Link>
            <span className="ml-auto" />
            {badge}
          </header>
          {children}
        </section>
      </main>
    </div>
  );
}

export function ProductiveBoard({
  kind,
  bare,
  children,
}: {
  kind: ProductiveKind;
  /** See `BoardShell`. */
  bare?: boolean;
  children: ReactNode;
}) {
  const tone = SKILL_TONE[kind.skill];
  return (
    <BoardShell
      back={kind.back ?? `/drills/${kind.skill}`}
      backLabel={`Back to ${tone.label} drills`}
      dot={tone.chip}
      title={kind.label}
      subtitle={kind.criterion}
      badge={<GradeBadge grade={kind.grade} />}
      srTitle={`${tone.label} drill: ${kind.label}`}
      bare={bare}
    >
      {children}
    </BoardShell>
  );
}

export function GradeBadge({ grade }: { grade: ProductiveKind["grade"] }) {
  return grade === "instant" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
      <Lightning size={12} weight="fill" /> Instant check
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
      <Sparkle size={12} weight="fill" /> AI graded · Pro
    </span>
  );
}

/**
 * The play screen's layout: a drill's own content, centred in the board.
 *
 * The brief and the receipt have always centred themselves (`flex-1` +
 * `justify-center`); the play screens did not, so pressing Start moved the
 * drill to the top of the card and left four hundred pixels of empty white
 * beneath it. The one screen the reader spends the five minutes on was the
 * one screen that looked unfinished.
 *
 * `flex-1` on the inner column rather than a height is what makes centring
 * safe inside a scroller: content taller than the board grows the column
 * instead of being centred out of reach above the scroll origin.
 *
 * `head` is pinned above the scroll area rather than centred with the rest,
 * because it is the set's progress — it must not jump every time the body
 * below it changes height (a question becoming a stats panel, say).
 */
export function Stage({
  head,
  width = "narrow",
  children,
}: {
  head?: ReactNode;
  /** `wide` is the cue card's two-column desk and the shadowing script. */
  width?: "narrow" | "wide";
  children: ReactNode;
}) {
  return (
    <>
      {head && <div className="flex shrink-0 justify-center px-5 pt-4">{head}</div>}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col items-center justify-center gap-6 px-5 py-6",
            width === "wide" ? "max-w-3xl" : "max-w-xl",
          )}
        >
          {children}
        </div>
      </div>
    </>
  );
}

/** How far through the set you are: one dash per item, the current one lit half. */
export function Dots({ total, done }: { total: number; done: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`${Math.min(done + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, n) => (
        <span
          key={n}
          className={cn(
            "h-1.5 rounded-full transition-all duration-300",
            n < done ? "w-7 bg-primary" : n === done ? "w-9 bg-primary/40" : "w-7 bg-secondary",
          )}
        />
      ))}
    </div>
  );
}

/**
 * The drill's prompt: the one thing to read before speaking.
 *
 * Centred, unboxed, and the largest type on the screen. It used to sit in a
 * tinted card, which on a screen holding nothing else drew a border around
 * the only content there was.
 */
export function Prompt({
  eyebrow,
  children,
}: {
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <div className="w-full text-center">
      {eyebrow && (
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-module-speaking">{eyebrow}</p>
      )}
      <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight text-balance">{children}</p>
    </div>
  );
}

/**
 * The brief: what you are about to train, and the one move to make.
 *
 * `action` replaces the Start row for a drill that starts some other way —
 * the topic reel deals first and starts second, so it owns that row.
 *
 * `compact` folds the three rows away behind a summary. On the first visit
 * the trap and the move are the point of the screen; on the fourth they are
 * a wall between the reader and the drill they came back for.
 */
export function Brief({
  kind,
  onStart,
  extra,
  action,
  compact,
}: {
  kind: ProductiveKind;
  onStart: () => void;
  extra?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  const tone = SKILL_TONE[kind.skill];
  return (
    <BriefLayout
      title={kind.label}
      blurb={kind.blurb}
      rows={
        <>
          <BriefRow icon={<Crosshair size={16} weight="bold" />} label="Trains" text={kind.trains} />
          <BriefRow icon={<Warning size={16} weight="bold" />} label="Trap" text={kind.trap} tone="text-coral" />
          <BriefRow icon={<Wrench size={16} weight="bold" />} label="Move" text={kind.improve} />
        </>
      }
      foldRows={compact ? "Why this type — the trap and the move" : undefined}
      extra={extra}
      action={
        action ?? (
          <div className="flex items-center gap-3">
            <button type="button" className={ACTION} onClick={onStart}>
              Start <ArrowRight size={16} weight="bold" />
            </button>
            <span className="text-xs text-muted">about {kind.minutes} min</span>
          </div>
        )
      }
      tip={kind.tip}
      tipClass={cn(tone.bg, tone.text)}
    />
  );
}

/**
 * The brief's layout, with the drill's identity lifted out — see `BoardShell`
 * for why. The career quiz opens on this same screen: a kicker, a title, one
 * button, one line in a tinted strip.
 *
 * `rows` is optional because that quiz dropped its three what-this-is rows —
 * its blurb and its first card already say what the drill briefs need the rows
 * to explain. With none passed the list is not rendered at all, rather than
 * left as an empty `<ul>` taking a gap in the column.
 *
 * `scene` sets the brief on a painted card, the same recipe as the admission
 * banners: the picture at full colour, shaded on the side the white type sits. The two direction quizzes (`/job/test`, `/majors/test`) use
 * it: their brief is a start screen a student opens on purpose, and a white
 * board with three lines in the middle read as unfinished. The drills do not
 * pass it — a drill brief is a rep, not a door. It is a path without the
 * extension, to a pair `<name>.{avif,webp}` at 1536 wide and `<name>-768`.
 */
export function BriefLayout({
  eyebrow,
  eyebrowClass,
  title,
  blurb,
  rows,
  foldRows,
  extra,
  action,
  tip,
  tipClass,
  scene,
}: {
  eyebrow?: string;
  eyebrowClass?: string;
  title: string;
  blurb?: string;
  rows?: ReactNode;
  /** Summary text to fold `rows` behind, or undefined to show them open. */
  foldRows?: string;
  extra?: ReactNode;
  action: ReactNode;
  tip?: string;
  tipClass?: string;
  scene?: string;
}) {
  if (scene) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-3 py-4 sm:px-6 sm:py-8">
          <div className="relative isolate flex min-h-[380px] flex-col justify-end overflow-hidden rounded-[24px] shadow-[0_20px_50px_-24px_rgba(26,26,46,0.55)] sm:min-h-[400px]">
            <picture>
              <source
                type="image/avif"
                srcSet={`${scene}-768.avif 768w, ${scene}.avif 1536w`}
                sizes="(min-width: 768px) 768px, 100vw"
              />
              <img
                src={`${scene}.webp`}
                srcSet={`${scene}-768.webp 768w, ${scene}.webp 1536w`}
                sizes="(min-width: 768px) 768px, 100vw"
                alt=""
                fetchPriority="high"
                decoding="async"
                className="absolute inset-0 -z-20 h-full w-full object-cover object-[60%_45%] duration-[1400ms] ease-out animate-in fade-in zoom-in-105 motion-reduce:animate-none"
              />
            </picture>
            {/* The type sits in the bottom-left corner, over the terrace and
                the town, so the shade rises from the foot and leans left; the
                sky and the right-hand buildings stay at full colour. A deep
                slate rather than black, and light: the picture is the point,
                and the text shadow does the rest of the work. */}
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-900/55 via-slate-900/15 to-transparent" />
            <span aria-hidden className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-slate-900/20 via-transparent to-transparent sm:block" />

            <div className="flex max-w-lg flex-col gap-4 p-6 text-white sm:p-8 [&_.text-muted]:!text-white/85">
              <div className="space-y-2">
                <h2 className="text-[28px] font-semibold leading-[1.1] tracking-tight [text-shadow:0_2px_18px_rgba(15,23,42,0.55)] sm:text-[34px]">
                  {title}
                </h2>
                {blurb && <p className="max-w-md text-[14px] leading-snug text-white/95 [text-shadow:0_1px_10px_rgba(15,23,42,0.6)] sm:text-[15px]">{blurb}</p>}
              </div>

              {extra}

              <div className="flex flex-wrap items-center gap-3">
                {action}
                {rows && foldRows ? (
                  <Dialog.Root>
                    <Dialog.Trigger className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white ring-1 ring-white/30 backdrop-blur-md transition-colors hover:bg-white/25">
                      <Info size={15} weight="bold" />
                      {foldRows}
                    </Dialog.Trigger>
                    <Dialog.Portal>
                      <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-md duration-300 animate-in fade-in" />
                      <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] max-h-[85vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-background p-6 shadow-2xl outline-none duration-300 animate-in fade-in zoom-in-95 sm:p-7">
                        <Dialog.Close className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted ring-1 ring-black/[0.05] transition-colors hover:text-foreground">
                          <X size={15} weight="bold" />
                        </Dialog.Close>
                        <Dialog.Title className="pr-10 text-lg font-semibold tracking-tight text-foreground">
                          {foldRows}
                        </Dialog.Title>
                        <ul className="mt-4 space-y-3.5">{rows}</ul>
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                ) : null}
              </div>

            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-5 py-10">
        <div className="space-y-2">
          {eyebrow && (
            <p className={cn("text-xs font-bold uppercase tracking-wider", eyebrowClass)}>{eyebrow}</p>
          )}
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          {blurb && <p className="text-sm text-muted">{blurb}</p>}
        </div>

        {!rows ? null : foldRows ? (
          <details className="group rounded-xl border border-border/70 bg-background/40 px-4 py-3">
            <summary className="cursor-pointer list-none text-sm font-semibold text-muted transition-colors hover:text-foreground">
              {foldRows}
            </summary>
            <ul className="mt-3 space-y-3">{rows}</ul>
          </details>
        ) : (
          <ul className="space-y-3">{rows}</ul>
        )}

        {extra}
        {action}
        {tip && (
          <p className={cn("rounded-lg px-3 py-2 text-sm font-medium", tipClass)}>“{tip}”</p>
        )}
      </div>
    </div>
  );
}

export function BriefRow({
  icon,
  label,
  text,
  tone,
}: {
  icon: ReactNode;
  label: string;
  text: string;
  tone?: string;
}) {
  return (
    <li className="flex gap-3">
      <span className={cn("mt-0.5 shrink-0 text-muted", tone)}>{icon}</span>
      <p className="text-sm leading-relaxed text-foreground/85">
        <span className={cn("font-semibold", tone ?? "text-foreground")}>{label}. </span>
        {text}
      </p>
    </li>
  );
}

/** One stat on the receipt or in a verdict panel. */
export function Stat({
  label,
  value,
  hint,
  tone = "plain",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "plain" | "good" | "warn" | "bad";
}) {
  const colour =
    tone === "good" ? "text-primary" : tone === "warn" ? "text-amber-600" : tone === "bad" ? "text-coral" : "text-foreground";
  return (
    <div className="rounded-xl border border-border/70 bg-background/60 px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={cn("mt-0.5 text-xl font-semibold tabular-nums tracking-tight", colour)}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export type { DrillRecord };

/** A run's write, held by whoever decides when it happens. See `useDrillSession`. */
export interface DrillSession {
  /** True once the server has taken the write. */
  logged: boolean;
  /** File this run. The first call wins; later ones are ignored. */
  save: (record: DrillRecord, options?: { keepalive?: boolean }) => void;
  /**
   * Open a new run on the same holder. `Receipt`'s own session is per-mount
   * and needs none of this; a drill that keeps its session across "Another
   * set" — the sprint does, because the receipt unmounts but the drill does
   * not — must say when the previous run is closed, or the second set finds
   * the guard still set and is never written.
   */
  reset: () => void;
}

/**
 * The practice-session write for one finished run, once.
 *
 * `Receipt` calls this for itself on mount, which is what every drill wants:
 * the run is over, the numbers are final, file them. The sprint is the one
 * that cannot — its AI band arrives *after* the receipt is on screen, when
 * the reader asks for it — so it holds the session itself and saves at the
 * moment the grade settles, or on the way out if the reader never asks. One
 * run is one session either way, which is why the guard is a ref and not a
 * dependency list.
 */
export function useDrillSession(kind: ProductiveKind): DrillSession {
  const [logged, setLogged] = useState(false);
  const sent = useRef(false);
  const save = useCallback(
    (record: DrillRecord, options?: { keepalive?: boolean }) => {
      if (sent.current) return;
      sent.current = true;
      // Two writes, two readers, and they are not the same record. The server
      // one is the practice log — XP, the streak, the Attempts feed. This one
      // is what the Speaking hub reads to open with "your weakest so far" and
      // to print a result line on the drill you ran yesterday; it is device
      // local, needs no session, and must not wait on a network round trip to
      // be true. See `lib/speaking/last-result.ts`.
      if (record.score && kind.skill === "speaking" && record.worked) {
        recordResult(kind.slug, {
          correct: record.score.correct,
          outOf: record.score.outOf,
          unit: record.score.unit,
        });
      }
      void recordPracticeSession({
        ...drillSessionInput(kind, record, Date.now()),
        keepalive: options?.keepalive,
      }).then((r) => setLogged(r.ok));
    },
    [kind],
  );
  const reset = useCallback(() => {
    sent.current = false;
    setLogged(false);
  }, []);
  return { logged, save, reset };
}

/**
 * The receipt. `stats` is what the drill can prove; `note` is the one
 * sentence of coaching the reader takes away.
 */
export function Receipt({
  kind,
  title,
  note,
  stats,
  onAgain,
  record,
  session,
  actions,
  children,
}: {
  kind: ProductiveKind;
  title: string;
  note?: string;
  stats?: ReactNode;
  onAgain: () => void;
  /**
   * Replaces "Another set" / "Back to drills" — for a drill played inside
   * another surface (the Roadmap), where the way on is that surface's, not
   * the drill hub's.
   */
  actions?: ReactNode;
  /**
   * Log this set as a practice session, on mount. Omit it and the receipt
   * writes nothing — which is right for the career quiz and for a drill that
   * hands its write to `session` below, and wrong everywhere else.
   */
  record?: DrillRecord;
  /**
   * A write the drill is holding itself, because it knows something the
   * receipt does not yet — the sprint's AI band lands seconds after this
   * screen appears. Given both, `session` wins and `record` is ignored.
   */
  session?: DrillSession;
  children?: ReactNode;
}) {
  const tone = SKILL_TONE[kind.skill];
  // The receipt mounts once per finished set — "Another set" unmounts it and
  // brings it back, which is a second session and should be written as one.
  // `save` is idempotent per mount, which is also what stops React's
  // development double-effect from posting twice.
  const own = useDrillSession(kind);
  const active = session ?? own;
  const { save } = own;
  useEffect(() => {
    if (session || !record) return;
    save(record);
  }, [session, record, save]);
  const logged = active.logged;
  const embedded = useContext(EmbeddedRun);
  // Mount is the run's end, whichever drill of the run drew the receipt.
  const finished = embedded?.finished;
  useEffect(() => {
    finished?.();
  }, [finished]);
  return (
    <ReceiptLayout
      eyebrow="Drill complete"
      eyebrowClass={tone.text}
      title={title}
      note={note}
      stats={stats}
      actions={
        actions ??
        (embedded ? (
          <button type="button" className={ACTION} onClick={embedded.leave}>
            {embedded.backLabel}
          </button>
        ) : (
          <>
            <button type="button" className={ACTION} onClick={onAgain}>
              <ArrowCounterClockwise size={16} weight="bold" /> Another set
            </button>
            <Link href={kind.back ?? `/drills/${kind.skill}`} className={GHOST}>
              Back to drills
            </Link>
          </>
        ))
      }
    >
      {children}
      {/* Only once the write has come back, and never a number: the award
          is the server's (participation, retake reduction, the leaderboard's
          own daily cap), and a figure guessed here would disagree with the
          profile the moment any of those bit. A signed-out reader is told
          nothing rather than told a lie. */}
      {logged && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
          <CheckCircle size={14} weight="fill" /> Saved to your progress
        </p>
      )}
    </ReceiptLayout>
  );
}

/**
 * The receipt's layout, with the drill's identity and its practice-session
 * write lifted out — see `BoardShell`. The career quiz closes on this screen,
 * and must *not* log a session: a two-minute quiz is not practice, and paying
 * it XP would make the leaderboard something you can farm by tapping.
 */
export function ReceiptLayout({
  eyebrow,
  eyebrowClass,
  title,
  note,
  stats,
  actions,
  children,
  width = "narrow",
}: {
  eyebrow: string;
  eyebrowClass: string;
  title: string;
  note?: string;
  stats?: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
  /** `wide` is a quiz result that lays its plates out in a grid. */
  width?: "narrow" | "wide";
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div
        className={cn(
          "mx-auto flex w-full flex-1 flex-col justify-center gap-6 px-5 py-10",
          width === "wide" ? "max-w-6xl" : "max-w-xl",
        )}
      >
        <div className="space-y-1.5">
          <p className={cn("text-xs font-bold uppercase tracking-wider", eyebrowClass)}>{eyebrow}</p>
          <h2 className={cn("font-semibold tracking-tight", width === "wide" ? "text-3xl sm:text-4xl" : "text-2xl")}>
            {title}
          </h2>
          {note && (
            <p className={cn("text-sm leading-relaxed text-muted", width === "wide" && "max-w-2xl sm:text-base")}>
              {note}
            </p>
          )}
        </div>
        {stats && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{stats}</div>}
        {children}
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      </div>
    </div>
  );
}

/**
 * The pinned band at the foot of a custom drill — the practice deck's
 * verdict strip, reused by the drills that do not run on the deck. Same
 * rules: one place to look, one thing to press, tint is the verdict.
 */
export function Band({
  tone,
  title,
  body,
  action,
}: {
  tone: "right" | "wrong" | "shown" | "plain";
  title?: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  const shell = {
    right: "border-primary/25 bg-primary/[0.07]",
    wrong: "border-coral/25 bg-coral/[0.07]",
    shown: "border-border bg-secondary/40",
    plain: "border-border bg-surface",
  }[tone];
  const head = { right: "text-primary", wrong: "text-coral", shown: "text-muted", plain: "text-muted" }[tone];
  return (
    <div className={cn("shrink-0 border-t px-5 py-4", shell)}>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 space-y-1">
          {title && <p className={cn("text-sm font-bold", head)}>{title}</p>}
          {body && <div className="text-sm leading-relaxed text-foreground/85">{body}</div>}
        </div>
        {action}
      </div>
    </div>
  );
}
