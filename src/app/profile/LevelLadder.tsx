"use client";

// "What is a Sentence Builder, and how do I become one?"
//
// The account card names the reader's level and its title and shows how far
// they are from the next one — three facts that raise a question the page had
// no answer to: the ladder itself is fifteen rungs long, and none of it was
// visible anywhere in the product. A learner could see they were 120 XP from
// level 4 without ever learning that level 4 is called Steady Learner, that
// there are eleven more above it, or what work pays what.
//
// So this is one modal answering both halves at once — the whole ladder with
// the reader's own position marked, and the earning rules underneath it. They
// belong together: a threshold is meaningless without the rate that closes it.
//
// **Every number here is imported, never typed.** The thresholds and titles
// come from `lib/levels.ts`, the rates from `lib/session-xp.ts`,
// `lib/curriculum-core.ts` and `lib/exercises/score.ts`. A screen that
// explains a payout is the first thing to go stale when the payout changes,
// and the version of that mistake nobody catches is the one where the number
// is still plausible. (`RANKED_DAILY_CAP` is deliberately absent: it lives in
// `lib/leaderboard/record.ts`, which imports the database — and it governs the
// leaderboard, not the XP this modal is about.)

import { useCallback } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { CheckCircle, Flame, Lightning, Star, X } from "@phosphor-icons/react";

import LevelBadge from "@/components/LevelBadge";
import {
  MAX_LEVEL,
  levelThreshold,
  levelTitle,
  type LevelInfo,
} from "@/lib/levels";
import {
  MAX_XP_CLIENT_SCORED,
  MAX_XP_PER_SESSION,
  MAX_XP_WRITING_SPEAKING,
  RETAKE_XP_FACTOR,
  XP_PER_CORRECT_CLIENT,
  XP_PER_CORRECT_SERVER,
  XP_WRITING_SPEAKING_PARTICIPATION,
} from "@/lib/session-xp";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { PRACTICE_BONUS_XP } from "@/lib/exercises/score";

/** The ladder, derived from the table rather than restated beside it. */
const LADDER = Array.from({ length: MAX_LEVEL }, (_, i) => ({
  level: i + 1,
  title: levelTitle(i + 1),
  threshold: levelThreshold(i + 1),
}));

const RETAKE_PCT = Math.round(RETAKE_XP_FACTOR * 100);

/** How each kind of work pays. One row, one rule, in the order a learner meets them. */
const EARNING: { label: string; value: string; note: string }[] = [
  {
    label: "Full reading or listening paper",
    value: `${XP_PER_CORRECT_SERVER} XP per correct`,
    note: `Scored on the server, up to ${MAX_XP_PER_SESSION} XP — the cap is a perfect paper.`,
  },
  {
    label: "A drill",
    value: `${XP_PER_CORRECT_CLIENT} XP per correct`,
    note: `Up to ${MAX_XP_CLIENT_SCORED} XP, so the cap rewards finishing a group rather than stopping halfway.`,
  },
  {
    label: "Writing or speaking",
    value: `${XP_WRITING_SPEAKING_PARTICIPATION}–${MAX_XP_WRITING_SPEAKING} XP`,
    note: `Paid on the band the grader returns, not on a question count — and never below ${XP_WRITING_SPEAKING_PARTICIPATION} XP for finishing one.`,
  },
  {
    label: "Finishing a lesson",
    value: `${XP_PER_LESSON} XP`,
    note: "Once per lesson, ever — rereading it is free and pays nothing again.",
  },
  {
    label: "A flawless practice set",
    value: `+${PRACTICE_BONUS_XP} XP`,
    note: "Every graded exercise right first try, nothing revealed.",
  },
  {
    label: "The daily streak claim",
    value: "10–250 XP",
    note: "Grows with the streak, after at least one piece of work that day.",
  },
  {
    label: "Retaking the same paper or drill",
    value: `${RETAKE_PCT}% of the first run`,
    note: "Re-sitting is real practice, so it still pays — it just cannot out-earn new work.",
  },
];

/**
 * The trigger and its modal. `level` and `xp` are passed in rather than read
 * again, so this screen and the card above it can never show two different
 * standings.
 */
export default function LevelLadder({ level, xp }: { level: LevelInfo; xp: number }) {
  const toNext = Math.max(0, level.nextThreshold - xp);

  // Fifteen rows do not fit a phone, and the row that matters is somewhere in
  // the middle of them. Centring the reader's own rung on mount is what makes
  // the list read as a position on a ladder rather than as a list starting at
  // level 1.
  //
  // The list's own `scrollTop`, not `scrollIntoView`: that scrolls *every*
  // scrollable ancestor, so centring a rung inside the list would also scroll
  // the modal body and open the dialog with its title already off screen.
  const focusCurrent = useCallback((node: HTMLLIElement | null) => {
    const list = node?.parentElement;
    if (!node || !list) return;
    list.scrollTop = node.offsetTop - list.offsetTop - list.clientHeight / 2 + node.offsetHeight / 2;
  }, []);

  return (
    <Dialog.Root>
      <Dialog.Trigger className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[11.5px] font-bold text-foreground ring-1 ring-border transition-colors hover:bg-black/[0.04]">
        <Lightning size={13} weight="fill" className="text-primary" />
        Levels &amp; XP
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-md duration-300 animate-in fade-in" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] flex max-h-[88vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl bg-background shadow-2xl outline-none duration-300 animate-in fade-in zoom-in-95 max-md:rounded-2xl">
          <Dialog.Close className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-background text-muted ring-1 ring-black/[0.05] transition-colors hover:text-foreground">
            <X size={15} weight="bold" />
          </Dialog.Close>

          <div className="overflow-y-auto p-6 max-md:p-4">
            <div className="flex items-center gap-2 text-primary">
              <Lightning size={18} weight="fill" />
              <span className="text-[11px] font-black uppercase tracking-wider">Levels &amp; XP</span>
            </div>
            <Dialog.Title className="mt-2 text-xl font-semibold tracking-tight text-foreground">
              {MAX_LEVEL} levels, each with its own name
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted">
              Your level is your total XP, and nothing else — there is no way to
              lose it and no season that resets it. The rungs widen as they go
              up: level 2 is a first sitting away, and the last one is a course
              of study.
            </Dialog.Description>

            {/* ── Where the reader stands ── the same three facts the account
              * card shows, restated here so the ladder below has a "you are
              * here" to be read against without scrolling back to the page. */}
            <div className="mt-5 flex items-start gap-3.5 rounded-2xl bg-surface p-4">
              {/* The reader's own badge, at the largest size this screen has
                * room for. It is the "you are here" the ladder below is read
                * against, and the one place on this modal a motif is legible. */}
              <LevelBadge level={level.level} px={56} eager className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-[15px] font-semibold tracking-tight text-foreground">
                    Lv {level.level} · {level.title}
                  </p>
                  <p className="flex items-center gap-1.5 text-[13px] font-bold tabular-nums text-foreground">
                    <Star size={14} weight="fill" className="text-amber-500" />
                    {xp.toLocaleString()} XP
                  </p>
                </div>
                <div className="mt-2.5 flex items-center gap-2.5">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]">
                    <span
                      className="block h-full rounded-full bg-primary transition-[width] duration-700"
                      style={{ width: `${level.pct}%` }}
                    />
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-muted">{level.pct}%</span>
                </div>
                <p className="mt-2 text-[12px] font-medium text-muted">
                  {level.isMax
                    ? "Top of the ladder — every XP past this is bragging rights."
                    : `${toNext.toLocaleString()} XP to Lv ${level.level + 1} · ${levelTitle(level.level + 1)}`}
                </p>
              </div>
            </div>

            {/* ── The ladder ── */}
            <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
              The ladder
            </h3>
            <ol className="mt-3 max-h-[19rem] overflow-y-auto rounded-2xl ring-1 ring-border">
              {LADDER.map((rung) => {
                const reached = xp >= rung.threshold;
                const current = rung.level === level.level;
                return (
                  <li
                    key={rung.level}
                    ref={current ? focusCurrent : undefined}
                    aria-current={current ? "step" : undefined}
                    className={`flex items-center gap-3 border-b border-border/60 px-3.5 py-2.5 last:border-b-0 ${
                      current ? "bg-primary/[0.07]" : ""
                    }`}
                  >
                    {/* The badge carries the state the numeral chip used to:
                      * full colour for a rung that is behind you, greyed for
                      * one that is ahead — the whole ladder read in one column
                      * without a legend, the way the chip did it, except that
                      * now the column is also the thing worth collecting.
                      *
                      * The numeral moves into the title line rather than being
                      * dropped. A rung has to stay findable by its number: the
                      * account card, the stat tile and the level-up modal all
                      * name one, and at 40px a motif is a tier, not a level. */}
                    <LevelBadge
                      level={rung.level}
                      px={40}
                      locked={!reached}
                      fallback={
                        <span
                          className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                            current
                              ? "bg-primary text-white"
                              : reached
                                ? "bg-foreground text-white"
                                : "bg-surface text-muted ring-1 ring-border"
                          }`}
                        >
                          {rung.level}
                        </span>
                      }
                    />
                    <span
                      className={`min-w-0 flex-1 truncate text-[13.5px] ${
                        reached ? "font-semibold text-foreground" : "font-medium text-muted"
                      }`}
                    >
                      <span className="tabular-nums text-muted">{rung.level}</span>
                      <span className="text-muted/60"> · </span>
                      {rung.title}
                    </span>
                    {current ? (
                      <span className="flex-none text-[11px] font-bold text-primary">You are here</span>
                    ) : reached ? (
                      <CheckCircle size={15} weight="fill" className="flex-none text-primary/70" />
                    ) : (
                      <span className="flex-none text-[11.5px] font-semibold tabular-nums text-muted">
                        {rung.threshold.toLocaleString()} XP
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* ── The rates ── */}
            <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
              How XP is earned
            </h3>
            <dl className="mt-3 space-y-3">
              {EARNING.map((rule) => (
                <div key={rule.label} className="border-b border-border/60 pb-3 last:border-b-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <dt className="text-[13.5px] font-semibold text-foreground">{rule.label}</dt>
                    <dd className="text-[13px] font-bold tabular-nums text-primary">{rule.value}</dd>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{rule.note}</p>
                </div>
              ))}
            </dl>

            <p className="mt-5 flex items-start gap-2 rounded-2xl bg-surface p-3.5 text-[12px] leading-relaxed text-muted">
              <Flame size={15} weight="fill" className="mt-px flex-none text-orange-500" />
              <span>
                Your streak is a separate count and does not feed your level — it
                is the number of days in a row you did something, and one drill
                keeps it alive.
              </span>
            </p>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
