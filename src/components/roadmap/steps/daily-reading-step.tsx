"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check } from "@phosphor-icons/react";

import type { AnswerValue } from "@/lib/drills-wire";
import { answerVariants } from "@/lib/listening/answer-locate";
import type { FoundSpan, SameMeaning, ShortQuestion } from "@/lib/roadmap/reading-review";
import { isAnswerCorrect } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import StepShell, { StepDone } from "../step-shell";
import type { StepResult } from "./types";

type DayReading = {
  day: number;
  typeLabel: string;
  title: string;
  image?: string;
  source?: { label: string; url?: string };
  paragraphs: { text: string }[];
  questions: ShortQuestion[];
};
type Checked = { key: Record<number, AnswerValue>; find: Record<number, FoundSpan>; pairs: SameMeaning[] };
type Round = "answer" | "find" | "same" | "done";
const ROUNDS: readonly Exclude<Round, "done">[] = ["answer", "find", "same"];

const CARD =
  "rounded-[22px] bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.18)]";

/** "Used 1 _____ and tanks" → "Used ______ and tanks": the number is the card's, not the sentence's. */
const BLANK = /(?:\b\d+\s*)?_{2,}|\[\d+\]/g;

/**
 * The daily Challenge's Reading step: a short text, three questions, one page.
 *
 * Not the passage-and-seven-questions of the drill page: a daily rep is one or
 * two paragraphs of that passage and three of its questions (`shortRead`),
 * text on top and questions under it, so it reads as something to think
 * about rather than a paper to get through. Then, as in Listening, the rounds
 * follow on their own:
 *
 * 1. Answer — type, or tap, and Check.
 * 2. Find it — one card per miss: the words in the text that give the answer.
 * 3. Same meaning — an idea in the question's words; which line of the text
 *    says it? Paraphrase is what IELTS Reading tests.
 *
 * The key, the spans and the pairs come from `/api/roadmap/daily-reading/check`,
 * asked for only at Check because they name the answers.
 */
export default function DailyReadingStep({
  day,
  onComplete,
  onBack,
}: {
  day: number;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [data, setData] = useState<DayReading | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/roadmap/daily-reading?day=${day}`)
      .then((r) => (r.ok ? (r.json() as Promise<DayReading>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [day]);

  if (!data) {
    return (
      <StepShell slug="think" title="Reading" current={0} total={0} onBack={onBack}>
        <div className="flex flex-1 items-center justify-center px-6 text-sm font-medium text-muted">
          {failed ? "Could not load today's reading. Try again in a moment." : "Loading…"}
        </div>
      </StepShell>
    );
  }
  return <Lesson day={day} data={data} onComplete={onComplete} onBack={onBack} />;
}

function Lesson({
  day,
  data,
  onComplete,
  onBack,
}: {
  day: number;
  data: DayReading;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [round, setRound] = useState<Round>("answer");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState<Checked | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [findAt, setFindAt] = useState(0);
  const [sameAt, setSameAt] = useState(0);
  const [sameScore, setSameScore] = useState(0);

  const questions = data.questions;
  const isRight = (q: number) => !!checked && isAnswerCorrect(answers[q], checked.key[q]);
  const correct = questions.filter((q) => isRight(q.number)).length;
  const missed = checked ? questions.map((q) => q.number).filter((q) => !isRight(q) && checked.find[q]) : [];
  const pairs = checked?.pairs ?? [];
  const ready = questions.every((q) => (answers[q.number] ?? "").trim());

  const check = async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const res = await fetch(`/api/roadmap/daily-reading/check?day=${day}`);
      if (!res.ok) throw new Error(String(res.status));
      setChecked((await res.json()) as Checked);
    } catch {
      setCheckError("Could not check your answers. Try again.");
    } finally {
      setChecking(false);
    }
  };

  const finish = (sameRight: number) => {
    setRound("done");
    onComplete({
      score: correct / questions.length,
      label: `${correct}/${questions.length}${pairs.length ? ` · ${sameRight}/${pairs.length} same meaning` : ""}`,
    });
  };
  const toSame = () => (pairs.length ? setRound("same") : finish(0));
  const next = () => {
    if (round === "answer") {
      if (missed.length) setRound("find");
      else toSame();
    } else if (round === "find") {
      if (findAt + 1 < missed.length) setFindAt(findAt + 1);
      else toSame();
    }
  };

  const roundIndex = round === "done" ? ROUNDS.length : ROUNDS.indexOf(round);

  return (
    <StepShell slug="think" title="Reading" current={roundIndex} total={ROUNDS.length} onBack={onBack}>
      {round === "done" ? (
        <StepDone
          title="Reading done"
          stats={[
            { label: "Questions", value: `${correct}/${questions.length}` },
            ...(pairs.length ? [{ label: "Same meaning", value: `${sameScore}/${pairs.length}` }] : []),
          ]}
          onContinue={onBack}
          continueLabel="Back to today"
        />
      ) : round === "answer" ? (
        <div className="mx-auto w-full max-w-3xl px-5 pb-10 pt-4 sm:px-10">
          {/* The text sits on the page, not in a card — it is the thing to
              read, not one widget among others. A picture, when the day has
              one, floats top right and the text runs round it. */}
          <article className="flow-root">
            <h2 className="text-[24px] font-bold leading-tight tracking-tight">{data.title}</h2>
            {data.image && (
              // eslint-disable-next-line @next/next/no-img-element -- one small illustration from the content store
              <img
                src={data.image}
                alt=""
                className="mb-4 mt-5 aspect-[4/3] w-full rounded-2xl object-cover sm:float-right sm:mb-3 sm:ml-7 sm:mt-1 sm:w-[44%]"
              />
            )}
            <div className="mt-4 space-y-4 text-[17px] leading-[1.8] text-foreground/85">
              {data.paragraphs.map((p, i) => (
                <p key={i}>{p.text}</p>
              ))}
            </div>
            {data.source && (
              <p className="mt-4 text-[12px] text-muted">
                {data.source.url ? (
                  <a href={data.source.url} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline">
                    {data.source.label}
                  </a>
                ) : (
                  data.source.label
                )}
              </p>
            )}
          </article>

          <ol className="mt-12 space-y-10">
            {questions.map((q, i) => (
              <QuestionCard
                key={q.number}
                n={i + 1}
                question={q}
                value={answers[q.number] ?? ""}
                onChange={(v) => !checked && setAnswers((a) => ({ ...a, [q.number]: v }))}
                result={checked ? { right: isRight(q.number), key: checked.key[q.number] } : null}
              />
            ))}
          </ol>

          <div className="mt-6 flex items-center gap-3">
            {checked ? (
              <>
                <p className="flex-1 text-[15px] font-semibold tabular-nums">
                  {correct} of {questions.length} correct
                </p>
                <button type="button" onClick={next} className="btn-solid inline-flex items-center gap-1.5 px-7 text-sm font-bold">
                  Continue <ArrowRight size={14} weight="bold" />
                </button>
              </>
            ) : (
              <>
                <p className="flex-1 text-[13px] text-coral">{checkError}</p>
                <button
                  type="button"
                  onClick={check}
                  disabled={checking || !ready}
                  className="btn-solid px-7 text-sm font-bold disabled:opacity-40"
                >
                  {checking ? "Checking…" : "Check"}
                </button>
              </>
            )}
          </div>
        </div>
      ) : round === "find" && checked && missed[findAt] !== undefined ? (
        <FindCard
          key={missed[findAt]}
          question={questions.findIndex((q) => q.number === missed[findAt]) + 1}
          prompt={(questions.find((q) => q.number === missed[findAt])?.prompt ?? "").replace(BLANK, "______")}
          yours={answers[missed[findAt]]}
          answer={checked.key[missed[findAt]]}
          span={checked.find[missed[findAt]]}
          paragraph={data.paragraphs[checked.find[missed[findAt]].paragraph]}
          last={findAt + 1 === missed.length}
          onNext={next}
        />
      ) : round === "same" && pairs[sameAt] ? (
        <SameCard
          key={sameAt}
          pair={pairs[sameAt]}
          at={sameAt}
          total={pairs.length}
          onNext={(right) => {
            const score = sameScore + (right ? 1 : 0);
            setSameScore(score);
            if (sameAt + 1 < pairs.length) setSameAt(sameAt + 1);
            else finish(score);
          }}
        />
      ) : null}
    </StepShell>
  );
}

function QuestionCard({
  n,
  question,
  value,
  onChange,
  result,
}: {
  n: number;
  question: ShortQuestion;
  value: string;
  onChange: (v: string) => void;
  result: { right: boolean; key: AnswerValue } | null;
}) {
  const prompt = question.prompt.replace(BLANK, "______");
  const verdicts = question.options?.every((o) => o.label === o.text);
  return (
    <li>
      <div className="flex gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-[13px] font-bold tabular-nums">
          {n}
        </span>
        <p className="pt-0.5 text-[16px] font-medium leading-snug">{prompt}</p>
      </div>

      <div className="mt-4 pl-10">
        {question.kind === "text" ? (
          <>
            <input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              readOnly={!!result}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={question.limit ?? "Your answer"}
              aria-label={`Answer ${n}`}
              className={cn(
                "w-full border-0 border-b-2 bg-transparent px-0 pb-2 text-[18px] font-medium outline-none transition-colors placeholder:text-foreground/25",
                !result && "border-foreground/10 focus:border-foreground/60",
                result?.right && "border-foreground",
                result && !result.right && "border-coral text-coral line-through decoration-coral/50",
              )}
            />
            {result && !result.right && (
              <p className="mt-2 text-[16px] font-semibold">{answerVariants(result.key)[0]}</p>
            )}
          </>
        ) : (
          <div className={cn(verdicts ? "flex flex-wrap gap-2" : "flex flex-col gap-2")}>
            {question.options!.map((o) => {
              const picked = value === o.label;
              const isKey = !!result && answerVariants(result.key).some((k) => k.toUpperCase() === o.label.toUpperCase());
              return (
                <button
                  key={o.label}
                  type="button"
                  disabled={!!result}
                  onClick={() => onChange(o.label)}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-[15px] ring-1 transition-all",
                    verdicts && "font-semibold",
                    !result && !picked && "bg-white ring-black/[0.08] hover:ring-foreground/30",
                    !result && picked && "bg-foreground/[0.04] ring-2 ring-foreground",
                    result && isKey && "ring-2 ring-foreground",
                    result && picked && !isKey && "ring-2 ring-coral/70 text-coral",
                    result && !isKey && !picked && "opacity-40 ring-black/[0.05]",
                  )}
                >
                  {!verdicts && <span className="w-5 shrink-0 font-bold">{o.label}</span>}
                  <span className="flex-1">{o.text}</span>
                  {result && isKey && <Check size={16} weight="bold" className="shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </li>
  );
}

function FindCard({
  question,
  prompt,
  yours,
  answer,
  span,
  paragraph,
  last,
  onNext,
}: {
  question: number;
  prompt: string;
  yours: AnswerValue | undefined;
  answer: AnswerValue;
  span: FoundSpan;
  paragraph: { text: string };
  last: boolean;
  onNext: () => void;
}) {
  const given = Array.isArray(yours) ? yours.join(", ") : (yours ?? "").trim();
  const text = paragraph.text;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-6">
      <div className="text-center">
        <p className="text-[13px] font-semibold text-muted">Question {question}</p>
        {prompt && <p className="mx-auto mt-2 max-w-md text-[15px] leading-snug text-foreground/75">{prompt}</p>}
        <p className="mt-4 flex items-baseline justify-center gap-3">
          {given && <span className="text-[15px] text-coral line-through decoration-coral/60">{given}</span>}
          <span className="text-[28px] font-bold leading-none tracking-tight">{answerVariants(answer).join(" · ")}</span>
        </p>
      </div>
      <div className={cn(CARD, "mt-8 p-6 text-[17px] leading-[1.75] text-foreground/75")}>
        {span.nearMiss && <p className="mb-2 text-[12px] font-semibold text-muted">The closest the passage comes</p>}
        {text.slice(0, span.from)}
        <span className="font-semibold text-foreground underline decoration-foreground decoration-2 underline-offset-[6px]">
          {text.slice(span.from, span.to)}
        </span>
        {text.slice(span.to)}
      </div>
      <div className="mt-8 flex justify-end">
        <button type="button" onClick={onNext} className="btn-solid inline-flex items-center gap-1.5 px-7 text-sm font-bold">
          {last ? "Same meaning" : "Next"} <ArrowRight size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}

function SameCard({
  pair,
  at,
  total,
  onNext,
}: {
  pair: SameMeaning;
  at: number;
  total: number;
  onNext: (rightFirstTime: boolean) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const done = picked !== null;
  const right = picked === pair.answer;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-6">
      <div className="mb-8 flex items-center gap-1.5" aria-label={`${at + 1} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              i < at || (i === at && done) ? "bg-foreground" : i === at ? "bg-foreground/35" : "bg-foreground/10",
            )}
          />
        ))}
      </div>

      <p className="text-center text-[22px] font-semibold leading-snug tracking-tight">{pair.statement}</p>

      <div className="mt-8 flex flex-col gap-2.5">
        {pair.options.map((line, i) => {
          const isAnswer = i === pair.answer;
          const isPicked = i === picked;
          return (
            <button
              key={i}
              type="button"
              disabled={done}
              onClick={() => setPicked(i)}
              className={cn(
                "flex items-start gap-3 rounded-2xl bg-white px-5 py-4 text-left text-[15px] leading-relaxed ring-1 transition-all",
                !done && "ring-black/[0.07] hover:-translate-y-0.5 hover:ring-foreground/30",
                done && isAnswer && "ring-2 ring-foreground",
                done && isPicked && !isAnswer && "ring-2 ring-coral/70",
                done && !isAnswer && !isPicked && "opacity-45 ring-black/[0.05]",
              )}
            >
              <span className="flex-1 text-foreground/85">{line}</span>
              {done && isAnswer && <Check size={18} weight="bold" className="mt-0.5 shrink-0 text-foreground" />}
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex min-h-11 justify-end">
        {done && (
          <button
            type="button"
            onClick={() => onNext(right)}
            className="btn-solid inline-flex items-center gap-1.5 px-7 text-sm font-bold"
          >
            {at + 1 < total ? "Next" : "Finish"} <ArrowRight size={14} weight="bold" />
          </button>
        )}
      </div>
    </div>
  );
}
