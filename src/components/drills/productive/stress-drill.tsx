"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, SpeakerHigh } from "@phosphor-icons/react";

import type { MinimalPair, StressWord } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { seedFrom, seededShuffle } from "@/lib/exercises/check";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, GHOST, Receipt, Stat } from "./shell";
import { speak, stopSpeaking } from "./use-speech";

type Item = { kind: "stress"; w: StressWord } | { kind: "pair"; p: MinimalPair };

/**
 * Word stress and minimal pairs, interleaved.
 *
 * Stress: the syllables are buttons, tap the loud one. The word can be
 * heard first, said by the browser's voice, and the answer says the rule
 * rather than only the word, since -ic, -ment and -graphy each carry one.
 * Pairs: the voice says one of two words and the reader picks which.
 */
export default function StressDrill({ kind, words, pairs }: { kind: ProductiveKind; words: StressWord[]; pairs: MinimalPair[] }) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [round, setRound] = useState(0);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [firstTries, setFirstTries] = useState(0);
  const [attempts, setAttempts] = useState(0);

  const items = useMemo<Item[]>(() => {
    const ws = seededShuffle(words, seedFrom(`ws-${round}`)).slice(0, 4).map((w): Item => ({ kind: "stress", w }));
    const ps = seededShuffle(pairs, seedFrom(`mp-${round}`)).slice(0, 4).map((p): Item => ({ kind: "pair", p }));
    return ws.flatMap((w, n) => (ps[n] ? [w, ps[n]!] : [w]));
  }, [words, pairs, round]);

  const item = items[i]!;
  const answer = item.kind === "stress" ? item.w.stress : item.p.play;
  const settled = picked !== null && picked === answer;

  useEffect(() => () => stopSpeaking(), []);

  const hear = () => {
    const text = item.kind === "stress" ? item.w.word : item.p.pair[item.p.play];
    void speak(text, { rate: 0.85 });
  };

  const pick = (n: number) => {
    if (settled) return;
    setPicked(n);
    if (n === answer) {
      playCorrect();
      if (attempts === 0) setFirstTries((f) => f + 1);
    } else {
      playWrong();
      setAttempts((a) => a + 1);
    }
  };

  const next = () => {
    setPicked(null);
    setAttempts(0);
    if (i + 1 >= items.length) setScreen("done");
    else setI((n) => n + 1);
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        // The only speaking drill scored by tapping rather than by talking,
        // so reaching the receipt is itself the evidence — there is no silent
        // way through it.
        record={{ score: { correct: firstTries, outOf: items.length, unit: "first try" }, worked: true }}
        title={firstTries === items.length ? "Every syllable in place" : `${firstTries} of ${items.length} first time`}
        note="Say each word you missed aloud with one syllable much louder than the rest. Overdo it — the exam version will come out right."
        stats={<Stat label="First try" value={`${firstTries}/${items.length}`} tone={firstTries === items.length ? "good" : "plain"} />}
        onAgain={() => {
          setRound((r) => r + 1);
          setI(0);
          setFirstTries(0);
          setScreen("play");
        }}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-6 pt-4">
          <div className="flex items-center gap-1" aria-label={`${i + 1} of ${items.length}`}>
            {items.map((_, n) => (
              <span key={n} className={cn("h-1.5 w-5 rounded-full", n < i ? "bg-primary" : n === i ? "bg-primary/40" : "bg-secondary")} />
            ))}
          </div>

          {item.kind === "stress" ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-wider text-module-speaking">Tap the stressed syllable</p>
              <div className="flex flex-wrap items-end justify-center gap-1.5">
                {item.w.syllables.map((s, n) => {
                  const isAnswer = n === item.w.stress;
                  const wrongPick = picked === n && !isAnswer;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={settled}
                      onClick={() => pick(n)}
                      className={cn(
                        "rounded-xl border px-4 py-3 text-2xl font-semibold lowercase tracking-tight transition-all active:scale-95",
                        !settled && !wrongPick && "border-border bg-surface hover:border-primary/40 hover:bg-primary/[0.04]",
                        wrongPick && "border-coral/40 bg-coral/[0.06] text-coral",
                        settled && isAnswer && "-translate-y-1 border-primary bg-primary text-white shadow-md",
                        settled && !isAnswer && "border-border/60 bg-surface text-foreground/40",
                      )}
                    >
                      {s.toLowerCase()}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <p className="text-[11px] font-bold uppercase tracking-wider text-module-speaking">Which word did you hear?</p>
              <p className="text-xs text-muted">{item.p.sound}</p>
              <div className="grid w-full grid-cols-2 gap-3">
                {item.p.pair.map((w, n) => {
                  const isAnswer = n === item.p.play;
                  const wrongPick = picked === n && !isAnswer;
                  return (
                    <button
                      key={w}
                      type="button"
                      disabled={settled}
                      onClick={() => pick(n)}
                      className={cn(
                        "rounded-2xl border px-4 py-6 text-2xl font-semibold tracking-tight transition-all active:scale-[0.98]",
                        !settled && !wrongPick && "border-border bg-surface hover:border-primary/40 hover:bg-primary/[0.04]",
                        wrongPick && "border-coral/40 bg-coral/[0.06] text-coral",
                        settled && isAnswer && "border-primary bg-primary/10 text-primary",
                        settled && !isAnswer && "border-border/60 text-foreground/40",
                      )}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <button type="button" className={GHOST} onClick={hear}>
            <SpeakerHigh size={16} weight="fill" /> {item.kind === "stress" ? "Hear the word" : "Play it"}
          </button>
        </div>
      </div>
      {settled ? (
        <Band
          tone="right"
          title={attempts === 0 ? "Correct" : "Got it"}
          body={item.kind === "stress" ? item.w.why : `“${item.p.pair[item.p.play]}” — the pair is ${item.p.sound}. Say both, feel where your tongue moves.`}
          action={
            <button type="button" className={ACTION} onClick={next}>
              {i + 1 >= items.length ? "Finish" : "Next"} <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      ) : picked !== null ? (
        <Band tone="wrong" title="Not that one" body={item.kind === "stress" ? "Hear it again and listen for the loudest syllable." : "Play it again. Listen to the vowel length."} />
      ) : null}
    </div>
  );
}
