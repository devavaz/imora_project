"use client";

import { useCallback, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { usePathname, useRouter } from "next/navigation";

import PracticeDeck from "@/components/lesson/practice/PracticeDeck";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";
import { AccessBadge } from "@/components/ProPaywall";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";
import { Brief, EmbeddedRun, Receipt, Stat } from "./shell";
import TopicReel from "@/components/drills/topic-reel";
import { getServerSnapshot, getSnapshot, markTopicDone, subscribe } from "./topics-done";

/**
 * A writing drill that runs on the grammar practice deck.
 *
 * Chart-to-overview, thesis, paraphrase and error-hunt are all tile
 * exercises with a piece of context above them — the chart, the task, the
 * source sentence. The deck grades and paces; this component supplies the
 * context panel and picks which of the authored sets to run.
 *
 * **Which set** is the reel's job when the sets are named (`title`) and
 * there is more than one: a question type has four charts behind it, and
 * dealing one is better than both a list to choose from and a silent
 * `sets[0]`. Sets without titles — the older skill drills — keep the plain
 * Start button and rotate in order, so nothing had to be renamed to ship
 * the reel on the type pages first.
 *
 * **How long a run is** is `session`'s job. One set is four exercises, and
 * four is a taste; a type page hands in a builder that turns the dealt set
 * into a chain of rounds (`data/drills/productive/session.ts`), and the deck
 * plays them back to back — the context above swaps as each round opens,
 * one receipt closes the lot. Without a builder a run is one set, which is
 * what the skill drills still want.
 *
 * The context is collapsible on a phone because the deck needs the pane's
 * height to pin its verdict band, and a chart that takes half the screen
 * would push the question under it.
 */
export interface DeckSet {
  id: string;
  exercises: Exercise[];
  /** Rendered above the deck. */
  context?: ReactNode;
  /** One-line name for the context toggle, e.g. "The chart". */
  contextLabel?: string;
  /** The topic in two or three words. Present on every set of a type, or the reel stays off. */
  title?: string;
}

export default function DeckDrill({
  kind,
  sets,
  session,
  onSessionComplete,
  contextSeam = true,
  access,
}: {
  kind: ProductiveKind;
  sets: DeckSet[];
  /** The rounds a run plays, given the set it opened on. Absent: the one set. */
  session?: (openingId: string, done: readonly string[]) => DeckSet[];
  /**
   * Called with the run's results instead of showing this deck's own
   * receipt — the run continues straight into another activity rather than
   * stopping here. Task 2 uses this to fold its extra rounds into the same
   * run as the deck's own questions, instead of offering them afterwards as
   * separate, skippable extras. Absent: the deck shows its own receipt, as
   * every Task 1 type still does.
   *
   * The seconds go with the results because the run's session is written at
   * the far end, and by then this deck's clock is gone.
   */
  onSessionComplete?: (results: ExerciseResult[], seconds: number) => void;
  /**
   * Whether the context strip is set off from the deck below it — a tint and
   * a rule under it. A chart is a drawing with no edge of its own and needs
   * both to stop being read as part of the question beneath it. Task 2's
   * context is already a bordered white paper card, so the tint and the rule
   * are a second edge a few pixels outside the first. Removing only the rule
   * is not enough: the tint is a wash of the page grey over the board's
   * white, so the strip still ends on a visible seam.
   */
  contextSeam?: boolean;
  /**
   * Freemium, the drill reels' rule: sets outside `freeIds` are Pro. Absent:
   * every set is open.
   */
  access?: { isPro: boolean; freeIds: ReadonlySet<string> };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const embedded = useContext(EmbeddedRun);
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [rounds, setRounds] = useState<DeckSet[]>(() => sets.slice(0, 1));
  const [round, setRound] = useState(0);
  /** Bumped per run so replaying one topic deals the deck again rather than showing it answered. */
  const [run, setRun] = useState(0);
  /** Set when the reader arrives from the receipt: the reel spins itself. */
  const [autoDeal, setAutoDeal] = useState(false);
  /** Every round's results, flat — the receipt is for the run, not the last round. */
  const [results, setResults] = useState<ExerciseResult[]>([]);
  const [contextOpen, setContextOpen] = useState(true);
  /** When the reader pressed Start, and how long the finished run took. The
   *  clock is read where the run ends, not where the receipt draws — a render
   *  is not a moment in time and a re-render would move the number. */
  const startedAt = useRef(0);
  const [elapsed, setElapsed] = useState(0);

  const done = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const reelOn = sets.length > 1 && sets.every((s) => s.title);
  const set = rounds[round] ?? rounds[0] ?? sets[0]!;

  const isLocked = useCallback(
    (id: string) => !!access && !canAccess(access.isPro, access.freeIds.has(id)),
    [access],
  );

  const start = useCallback(
    (id: string) => {
      if (isLocked(id)) {
        router.push(pricingHref(pathname));
        return;
      }
      embedded?.start();
      const opener = sets.find((s) => s.id === id) ?? sets[0]!;
      setRounds(session ? session(opener.id, done) : [opener]);
      setRound(0);
      setRun((r) => r + 1);
      setResults([]);
      setContextOpen(true);
      startedAt.current = Date.now();
      setScreen("play");
    },
    [sets, session, done, isLocked, router, pathname, embedded],
  );

  const finish = useCallback(
    (r: ExerciseResult[]) => {
      const merged = [...results, ...r];
      setResults(merged);
      markTopicDone(set.id);
      if (round + 1 < rounds.length) {
        // Next round: the context above swaps and the deck deals again. No
        // interstitial — the new chart arriving is the announcement.
        setRound(round + 1);
        setContextOpen(true);
        return;
      }
      const seconds = startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0;
      setElapsed(seconds);
      if (onSessionComplete) {
        onSessionComplete(merged, seconds);
        return;
      }
      setScreen("done");
    },
    [set.id, round, rounds.length, results, onSessionComplete],
  );

  if (screen === "brief") {
    return (
      <Brief
        kind={kind}
        onStart={() => start(set.id)}
        compact={reelOn && autoDeal}
        action={
          reelOn ? (
            <TopicReel
              items={sets.map((s) => ({
                id: s.id,
                title: s.title!,
                meta: access ? <AccessBadge locked={isLocked(s.id)} isFree={access.freeIds.has(s.id)} /> : undefined,
                locked: isLocked(s.id),
              }))}
              done={done}
              autoDeal={autoDeal}
              onStart={start}
            />
          ) : undefined
        }
      />
    );
  }

  if (screen === "done") {
    const firstTry = results.filter((r) => r.firstTry).length;
    const revealed = results.filter((r) => r.revealed).length;
    const all = results.length;
    const left = sets.filter((s) => !done.includes(s.id)).length;
    const span = all > 0 ? `${all} question${all === 1 ? "" : "s"} on ${rounds[0]?.title ?? "this type"}. ` : "";
    const attempts = results.reduce((a, r) => a + r.attempts, 0);
    return (
      <Receipt
        kind={kind}
        title={firstTry === all ? "Clean run" : `${firstTry} of ${all} on the first try`}
        record={{
          score: { correct: firstTry, outOf: all, unit: "first try" },
          durationSeconds: elapsed || undefined,
          // Answering every question by revealing it is finishing the drill
          // without doing it, and the receipt is reached either way. The
          // session still files — it just files `incomplete` and pays nothing.
          worked: all > 0 && revealed < all,
          details: {
            topic: rounds[0]?.title ?? null,
            questions: all,
            firstTry,
            attempts,
            revealed,
          },
        }}
        note={
          span +
          (revealed > 0
            ? "You looked at an answer. Run it again tomorrow and see if it holds."
            : firstTry === all
              ? reelOn && left > 0
                ? `Every judgement right first time. ${left} ${left === 1 ? "topic" : "topics"} left in this type.`
                : "Every judgement right first time."
              : "The ones you missed are the ones to re-read the why on.")
        }
        stats={
          <>
            <Stat label="First try" value={`${firstTry}/${all}`} tone={firstTry === all ? "good" : "plain"} />
            <Stat label="Attempts" value={attempts} />
            <Stat label="Revealed" value={revealed} tone={revealed ? "warn" : "plain"} />
          </>
        }
        onAgain={() => {
          if (reelOn) {
            // Back to the brief, where the reel deals the next topic on
            // arrival — one press from here to the next drill.
            setAutoDeal(true);
            setScreen("brief");
            return;
          }
          const next = sets[(sets.findIndex((s) => s.id === rounds[0]?.id) + 1) % sets.length]!;
          start(next.id);
        }}
      />
    );
  }

  return (
    /* `drill-board` marks this as the drill's own column so the question
       text can be scaled down against the chart above it — see globals.css.
       The same deck inside a grammar lesson has no chart and is left alone. */
    <div className="drill-board flex min-h-0 flex-1 flex-col">
      {/* The strip carries the context toggle and the topic's name. */}
      {(set.context || rounds.length > 1) && (
        <div className={cn("shrink-0", contextSeam && "border-b border-border/60 bg-background/40")}>
          <button
            type="button"
            onClick={() => set.context && setContextOpen((o) => !o)}
            disabled={!set.context}
            className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted disabled:cursor-default"
            aria-expanded={set.context ? contextOpen : undefined}
          >
            {/* The dealt topic, and only ever the dealt topic. There was a
                round counter here when a run chained several charts; a run is
                one chart now, so counting rounds would be counting something
                the reader was told they would not see. */}
            <span>
              {set.contextLabel ?? "Context"}
              {set.title && (
                <span className="font-medium normal-case tracking-normal text-muted/80"> · {set.title}</span>
              )}
            </span>
            {set.context && (
              <CaretDown size={14} weight="bold" className={cn("transition-transform", contextOpen && "rotate-180")} />
            )}
          </button>
          {set.context && <div className={cn("px-4 pb-3", !contextOpen && "hidden")}>{set.context}</div>}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PracticeDeck key={`${set.id}-${run}`} exercises={set.exercises} onDone={finish} />
      </div>
    </div>
  );
}

/** A task or source sentence, printed the way the paper prints it. */
export function TaskCard({ eyebrow, text }: { eyebrow: string; text: string }) {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-border/70 bg-surface px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{eyebrow}</p>
      <p className="mt-1 text-[15px] leading-relaxed text-foreground/90">{text}</p>
    </div>
  );
}
