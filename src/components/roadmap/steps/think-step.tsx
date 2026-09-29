"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, Eye, Question, X, type Icon as PhIcon } from "@phosphor-icons/react";

import PracticeDeck from "@/components/lesson/practice/PracticeDeck";
import type { ChoiceExercise, Exercise, ExerciseResult } from "@/lib/exercises/types";
import type { RoadmapWord } from "@/lib/roadmap/types";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import StepShell, { StepDone } from "../step-shell";
import type { StepProps } from "./types";

/**
 * Think in English: read the talk, put it away, then judge it from memory.
 *
 * Three movements. **Read** — the talk the reader has just written down in
 * dictation, set as a page, with the unit's words marked; tapping one gives
 * its meaning in English, never a translation. **Judge** — the True / False /
 * Not Given statements, with the talk hidden. Peeking is allowed (it is on
 * the day) but counted, and a verdict answered without it is what "from
 * memory" on the end screen means. After each verdict the talk comes back
 * with the sentence that decides it marked — the skill Reading actually
 * tests is *finding* that sentence, and for Not Given it is the nearest
 * sentence, the one that almost says it and does not. **Words** — the rest of
 * the set, on the shared deck.
 *
 * True / False / Not Given is drawn here rather than on the deck because the
 * deck shuffles options, and three verdicts in a new order every time is a
 * reading test of the buttons.
 */

type Verdict = 0 | 1 | 2;

const VERDICTS: { label: string; key: string; icon: PhIcon }[] = [
  { label: "True", key: "t", icon: Check },
  { label: "False", key: "f", icon: X },
  { label: "Not given", key: "n", icon: Question },
];

/** Marker colour per verdict: agree, contradict, never says. */
const MARK: Record<Verdict, string> = {
  0: "rgba(109, 184, 2, 0.26)",
  1: "rgba(255, 107, 107, 0.24)",
  2: "rgba(245, 180, 40, 0.32)",
};

const isTfng = (e: Exercise): e is ChoiceExercise =>
  e.kind === "choice" && e.options.join("|").toLowerCase() === "true|false|not given";

const statementOf = (q: string) => q.replace(/\s*True,\s*False\s*or\s*Not Given\?\s*$/i, "").trim();

const STOP = new Set(
  "the and for are was were with that this from have has had not but its our their they them there than then into about more most much very will would could should only also just still any anywhere every".split(
    " ",
  ),
);
const stems = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );

/** The sentence of the talk that shares the most content words with the statement. */
function evidenceFor(statement: string, sentences: string[]): number {
  const want = stems(statement);
  let best = 0;
  let bestScore = -1;
  sentences.forEach((s, i) => {
    let score = 0;
    for (const w of stems(s)) if (want.has(w)) score++;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** The talk, as a page. Unit words are tappable while reading; one sentence can be marked. */
function Passage({
  sentences,
  words,
  mark,
  markColor,
  picked,
  onPick,
  compact,
}: {
  sentences: string[];
  words?: RoadmapWord[];
  mark?: number;
  markColor?: string;
  picked?: string | null;
  onPick?: (word: string) => void;
  compact?: boolean;
}) {
  const matcher = useMemo(() => {
    if (!words?.length) return null;
    const alts = words.map((w) => w.word.toLowerCase().replace(/e$/, "")).sort((a, b) => b.length - a.length);
    return new RegExp(`\\b(${alts.join("|")})[a-z]*`, "gi");
  }, [words]);

  const headword = (hit: string) =>
    words?.find((w) => hit.toLowerCase().startsWith(w.word.toLowerCase().replace(/e$/, "")))?.word ?? null;

  const renderSentence = (s: string) => {
    if (!matcher || !onPick) return s;
    const out: ReactNode[] = [];
    let last = 0;
    for (const m of s.matchAll(matcher)) {
      const at = m.index ?? 0;
      const head = headword(m[0]);
      if (!head) continue;
      out.push(s.slice(last, at));
      out.push(
        <button
          key={at}
          type="button"
          onClick={() => onPick(head)}
          className={cn(
            "rounded-[4px] underline decoration-[var(--rm-accent)] decoration-dotted decoration-2 underline-offset-[5px] transition-colors",
            picked === head ? "bg-[var(--rm-surface)] text-foreground" : "hover:bg-[var(--rm-surface)]",
          )}
        >
          {m[0]}
        </button>,
      );
      last = at + m[0].length;
    }
    out.push(s.slice(last));
    return out;
  };

  return (
    <p
      className={cn(
        "font-[Georgia,'Times_New_Roman',serif] text-foreground/90",
        compact ? "text-[15px] leading-[1.75]" : "text-[19px] leading-[1.85] max-md:text-[17px]",
      )}
    >
      {sentences.map((s, i) => (
        <span key={i}>
          <span
            className={cn(i === mark && "rm-mark text-foreground", mark !== undefined && i !== mark && "text-foreground/45")}
            style={i === mark ? ({ "--rm-mark": markColor } as CSSProperties) : undefined}
          >
            {renderSentence(s)}
          </span>
          {i < sentences.length - 1 && " "}
        </span>
      ))}
    </p>
  );
}

export default function ThinkStep({ unit, onComplete, onBack }: StepProps) {
  const all = unit.think.exercises;
  const judged = useMemo(() => all.filter(isTfng), [all]);
  const rest = useMemo(() => all.filter((e) => !isTfng(e)), [all]);
  const sentences = useMemo(() => unit.dictation.text.split(/(?<=[.!?])\s+/), [unit.dictation.text]);

  const [stage, setStage] = useState<"read" | "judge" | "words" | "done">("read");
  const [word, setWord] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Verdict | null>(null);
  const [peeked, setPeeked] = useState(false);
  const [judgeResults, setJudgeResults] = useState<ExerciseResult[]>([]);
  const [fromMemory, setFromMemory] = useState(0);
  const [settled, setSettled] = useState(0);
  const [results, setResults] = useState<ExerciseResult[]>([]);

  const item = judged[index];
  const statement = item ? statementOf(item.question) : "";
  const evidence = useMemo(() => (item ? evidenceFor(statement, sentences) : 0), [item, statement, sentences]);
  const defined = unit.words.find((w) => w.word === word);

  const finish = (r: ExerciseResult[]) => {
    const firstTry = r.filter((x) => x.firstTry && !x.revealed).length;
    setResults(r);
    setStage("done");
    onComplete({ score: r.length ? firstTry / r.length : 1, label: `${firstTry}/${r.length} first try` });
  };

  const judge = (v: Verdict) => {
    if (!item || answer !== null) return;
    const right = v === item.answer;
    setAnswer(v);
    if (right) playCorrect();
    else playWrong();
    if (right && !peeked) setFromMemory((n) => n + 1);
    setJudgeResults((r) => [...r, { id: item.id, kind: "choice", firstTry: right, attempts: 1, revealed: false }]);
  };

  const nextJudged = () => {
    if (index + 1 < judged.length) {
      setIndex(index + 1);
      setAnswer(null);
      setPeeked(false);
      return;
    }
    if (rest.length) setStage("words");
    else finish(judgeResults);
  };

  // T / F / N (or 1 / 2 / 3) to judge, Enter to move on.
  useEffect(() => {
    if (stage !== "judge") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (answer === null) {
        const v = VERDICTS.findIndex((x, i) => x.key === k || String(i + 1) === k);
        if (v >= 0) judge(v as Verdict);
      } else if (k === "enter") {
        e.preventDefault();
        nextJudged();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const progress =
    stage === "read" ? 0 : stage === "judge" ? judgeResults.length : judged.length + settled;

  if (stage === "done") {
    const firstTry = results.filter((x) => x.firstTry && !x.revealed).length;
    return (
      <StepShell slug="think" title="Think in English" current={all.length} total={all.length} onBack={onBack}>
        <StepDone
          title={firstTry === results.length ? "Every answer, first time" : "Answered in English"}
          stats={[
            { label: "First try", value: `${firstTry}/${results.length}` },
            judged.length
              ? { label: "From memory", value: `${fromMemory}/${judged.length}` }
              : { label: "Questions", value: String(results.length) },
          ]}
          onContinue={onBack}
        />
      </StepShell>
    );
  }

  if (stage === "read") {
    return (
      <StepShell slug="think" title="Think in English" current={0} total={all.length} onBack={onBack}>
        <div className="mx-auto flex w-full max-w-[36rem] flex-1 flex-col justify-center px-6 py-10 max-md:px-5">
          <div className="rm-rise" style={{ animationDelay: "60ms" }}>
            <Passage sentences={sentences} words={unit.words} picked={word} onPick={(w) => setWord(word === w ? null : w)} />
          </div>

          {/* The meaning, in English — the one place a word is explained. */}
          <div className="mt-6 min-h-[3.25rem]">
            {defined && (
              <p key={defined.word} className="rm-rise text-[14px] leading-relaxed text-foreground/80">
                <span className="font-bold text-foreground">{defined.word}</span>
                <span className="ml-1.5 text-[12px] italic text-muted">{defined.pos}</span>
                <span className="mx-2 text-border">—</span>
                {defined.definition}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setStage(judged.length ? "judge" : "words")}
            className="btn-solid mt-4 inline-flex items-center justify-center gap-2 self-center px-7 text-sm font-bold"
          >
            Hide it and answer <ArrowRight size={15} weight="bold" />
          </button>
        </div>
      </StepShell>
    );
  }

  if (stage === "judge" && item) {
    const right = answer !== null && answer === item.answer;
    const truth = item.answer as Verdict;
    const showText = answer !== null || peeked;
    return (
      <StepShell slug="think" title="Think in English" current={progress} total={all.length} onBack={onBack}>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mx-auto flex w-full max-w-[36rem] flex-1 flex-col justify-center px-6 py-8 max-md:px-5">
            {/* The statement is the question: set large, in the talk's own face. */}
            <div key={item.id} className="rm-rise relative text-center">
              {answer !== null && (
                <span
                  className={cn(
                    "rm-stamp mb-4 inline-block rounded-md border-2 px-2.5 py-0.5 text-[12px] font-black uppercase tracking-[0.22em]",
                    right ? "border-primary text-primary" : "border-coral text-coral",
                  )}
                >
                  {right ? VERDICTS[truth].label : `It's ${VERDICTS[truth].label.toLowerCase()}`}
                </span>
              )}
              <p className="font-[Georgia,'Times_New_Roman',serif] text-[26px] leading-[1.35] tracking-[-0.01em] text-foreground max-md:text-[22px]">
                {statement}
              </p>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-2.5">
              {VERDICTS.map((v, i) => {
                const Icon = v.icon;
                const chosen = answer === i;
                const isTruth = answer !== null && i === truth;
                return (
                  <button
                    key={v.label}
                    type="button"
                    disabled={answer !== null}
                    onClick={() => judge(i as Verdict)}
                    className={cn(
                      "group flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-[14px] font-bold transition-all",
                      answer === null && "bg-surface text-foreground hover:-translate-y-0.5 hover:bg-[var(--rm-surface)] hover:text-[var(--rm-accent)] active:scale-95",
                      isTruth && "bg-primary text-white",
                      chosen && !isTruth && "bg-coral/12 text-coral",
                      answer !== null && !isTruth && !chosen && "bg-surface/60 text-muted/50",
                    )}
                  >
                    <Icon size={22} weight="bold" />
                    {v.label}
                    <kbd
                      className={cn(
                        "hidden rounded border px-1.5 text-[10px] font-semibold uppercase md:inline",
                        answer === null ? "border-border text-muted" : "border-transparent text-transparent",
                      )}
                    >
                      {v.key}
                    </kbd>
                  </button>
                );
              })}
            </div>

            <div className="mt-7">
              {showText ? (
                <div className="rm-rise rounded-2xl bg-surface/70 px-5 py-4">
                  <Passage
                    sentences={sentences}
                    mark={answer !== null ? evidence : undefined}
                    markColor={MARK[truth]}
                    compact
                  />
                  {answer !== null && (
                    <p className="mt-3 border-t border-border/70 pt-3 text-[13px] leading-relaxed text-foreground/75">{item.why}</p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPeeked(true)}
                  className="mx-auto flex items-center gap-1.5 text-[12px] font-semibold text-muted transition-colors hover:text-foreground"
                >
                  <Eye size={14} weight="bold" /> Peek at the talk
                </button>
              )}
            </div>
          </div>

          {answer !== null && (
            <footer className="shrink-0 border-t border-border/70 px-5 py-4 max-md:px-4">
              <div className="mx-auto flex max-w-[36rem] justify-center">
                <button type="button" onClick={nextJudged} className="btn-solid inline-flex items-center gap-2 px-6 text-sm font-bold">
                  Next <ArrowRight size={15} weight="bold" />
                </button>
              </div>
            </footer>
          )}
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell slug="think" title="Think in English" current={progress} total={all.length} onBack={onBack}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PracticeDeck exercises={rest} onProgress={setSettled} onDone={(r) => finish([...judgeResults, ...r])} />
      </div>
    </StepShell>
  );
}
