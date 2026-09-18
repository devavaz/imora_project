"use client";

import { useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";

import type { ExaminerPair } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, Receipt, Stat } from "./shell";
import { TaskCard } from "./deck-drill";

/** What an examiner round proved, for the run that owns it. */
export interface ExaminerSummary {
  /** Pairs whose higher band the reader picked. */
  calledRight: number;
  pairs: number;
}

/**
 * Examiner's eye: two paragraphs on one task, pick the higher band.
 *
 * The bands are hidden until the reader commits, and so are the lengths in
 * any form the eye can compare — the two columns are the same width and the
 * text is not justified, so a longer paragraph does not *look* like more.
 * After the pick, the examiner's notes appear under each side; the notes are
 * the drill, the pick is only what earns the right to read them.
 */
export default function ExaminerDrill({
  kind,
  pairs,
  autoStart,
  onSessionComplete,
}: {
  kind: ProductiveKind;
  pairs: ExaminerPair[];
  /** Skip the brief and open straight on the first pair — arriving mid-run, not fresh. */
  autoStart?: boolean;
  /**
   * Called instead of showing this drill's own receipt — the run continues
   * straight into another activity. See `DeckDrill`'s prop of the same name.
   * What this round proved travels with it, because the run's session is
   * written at the far end and this screen is gone by then.
   */
  onSessionComplete?: (summary: ExaminerSummary) => void;
}) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">(autoStart ? "play" : "brief");
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<"a" | "b" | null>(null);
  const [score, setScore] = useState(0);
  const [seen, setSeen] = useState(0);

  const pair = pairs[index % pairs.length]!;
  const higher: "a" | "b" = pair.a.band > pair.b.band ? "a" : "b";
  const settled = picked !== null;
  const right = picked === higher;

  const pick = (side: "a" | "b") => {
    if (settled) return;
    setPicked(side);
    setSeen((s) => s + 1);
    if (side === higher) {
      playCorrect();
      setScore((s) => s + 1);
    } else playWrong();
  };

  const next = () => {
    if (seen >= pairs.length) {
      if (onSessionComplete) {
        onSessionComplete({ calledRight: score, pairs: pairs.length });
        return;
      }
      setScreen("done");
      return;
    }
    setPicked(null);
    setIndex((i) => i + 1);
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        title={score === pairs.length ? "You read like the examiner" : `${score} of ${pairs.length} called right`}
        record={{
          score: { correct: score, outOf: pairs.length, unit: "called right" },
          worked: true,
          details: { round: "examiner", calledRight: score, pairs: pairs.length },
        }}
        note="Now read your own last essay with the same three questions: one claim? one developed reason? precise words?"
        stats={
          <>
            <Stat label="Called right" value={`${score}/${pairs.length}`} tone={score === pairs.length ? "good" : "plain"} />
          </>
        }
        onAgain={() => {
          setScore(0);
          setSeen(0);
          setPicked(null);
          setIndex((i) => i + 1);
          setScreen("play");
        }}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-4xl space-y-4">
          <TaskCard eyebrow="The task" text={pair.task} />
          <p className="text-center text-sm text-muted">Which paragraph would the examiner mark higher?</p>
          <div className="grid gap-3 md:grid-cols-2">
            {(["a", "b"] as const).map((side) => {
              const p = pair[side];
              const isPick = picked === side;
              const isHigher = side === higher;
              return (
                <button
                  key={side}
                  type="button"
                  disabled={settled}
                  onClick={() => pick(side)}
                  className={cn(
                    "flex flex-col rounded-2xl border p-4 text-left transition-all",
                    !settled && "border-border bg-surface hover:border-primary/40 hover:bg-primary/[0.03] active:scale-[0.99]",
                    settled && isHigher && "border-primary/40 bg-primary/[0.05]",
                    settled && !isHigher && isPick && "border-coral/40 bg-coral/[0.05]",
                    settled && !isHigher && !isPick && "border-border bg-surface opacity-80",
                  )}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Paragraph {side.toUpperCase()}</span>
                    {settled && (
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", isHigher ? "bg-primary text-white" : "bg-secondary text-muted")}>
                        Band {p.band}
                      </span>
                    )}
                  </div>
                  <p className="text-[15px] leading-relaxed text-foreground/90">{p.text}</p>
                  {settled && (
                    <ul className="mt-4 space-y-1.5 border-t border-border/60 pt-3">
                      {p.notes.map((n) => (
                        <li key={n} className="flex gap-2 text-sm leading-snug text-foreground/80">
                          <span className={cn("mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full", isHigher ? "bg-primary" : "bg-coral")} />
                          {n}
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {settled && (
        <Band
          tone={right ? "right" : "wrong"}
          title={right ? "Correct" : "The examiner disagrees"}
          body={
            right
              ? "Read both sets of notes anyway. The reasons are what transfer to your own writing."
              : `Paragraph ${higher.toUpperCase()} is the higher band. The notes under each say why.`
          }
          action={
            <button type="button" className={ACTION} onClick={next}>
              {seen >= pairs.length ? (onSessionComplete ? "Continue" : "Finish") : "Next pair"} <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      )}
    </div>
  );
}
