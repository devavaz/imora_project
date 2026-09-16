"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef } from "react";
import {
  Play,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { locateAnswers, type AnswerAnchor } from "@/lib/listening/answer-locate";
import type { AnswerValue } from "@/app/tests/(exam)/reading/reading-questions";
import type { QuestionGroup } from "@/data/cambridge/types";
import { parseTurns, speakerColor, speakerOrder } from "@/data/bbc/transcript";
import { SectionTranscript } from "./section-transcript";

/**
 * The review transcript with the answers marked in it.
 *
 * Reading review highlights the sentence that proves an answer. Listening
 * review used to hand over the whole transcript and a play button, so a missed
 * question in a six-minute recording was a hunt through a wall of text — the
 * one place the two skills were not taught the same way.
 *
 * Nothing here is authored: a completion answer is spoken verbatim, so
 * `locateAnswers` finds the words themselves (including the spelled-out
 * reference codes and phone numbers of Section 1). Letter answers — multiple
 * choice, matching, maps — have no text to search for and fall back to authored
 * `evidence`, exactly as reading does; until that evidence exists they simply
 * do not mark, and the transcript renders as it always did.
 */
export function AnswerTranscript({
  transcript,
  groups,
  correctAnswers,
  evidence: evidenceProp,
  range,
  timings,
  onReplay,
  isCorrect,
  autoFocusFirstWrong = false,
}: {
  transcript: string;
  /** Every group this transcript covers — one for a drill, several per exam section. */
  groups: QuestionGroup[];
  correctAnswers: Record<number, AnswerValue>;
  /**
   * The authored excerpt behind each answer, keyed by question number.
   *
   * A letter answer has no words to search the transcript for, so this is what
   * anchors it. It is **not** on `groups` any more: `forClientExam` and
   * `forClientDrill` strip it with the key, because an excerpt that proves an
   * answer is the answer, and both submit endpoints return it instead. Items
   * that still carry it inline (an unstripped server render) are merged in, so
   * either source works.
   */
  evidence?: Record<number, string | string[]>;
  /**
   * Question numbers this transcript is responsible for. A full paper holds one
   * key map for all forty questions, and without the bound Section 1's script
   * would be searched for Section 4's answers — usually finding nothing, and
   * occasionally finding a common word in the wrong recording.
   */
  range?: [number, number];
  /**
   * When each answer is said. Present only for episodes that have been through
   * `scripts/tts/align-answers.ts`; without it the chips still jump to the
   * words in the transcript, they just cannot play them.
   */
  timings?: Record<number, { at: number; from: number; to: number }>;
  onReplay?: (from: number, to: number) => void;
  /** Grading is the caller's — the same comparison the score used. */
  isCorrect: (qNum: number) => boolean;
  /**
   * Scroll to the first wrong answer once, on arrival.
   *
   * Off by default, because "once" is a claim only the caller can make. A full
   * paper stacks four of these in one scroll column, and with every one of them
   * scrolling itself into view on mount the reader lands on **Section 4's**
   * first wrong answer — the last one to fire wins — rather than the first
   * wrong answer in the paper. The exam therefore turns this on for exactly the
   * section that holds it.
   */
  autoFocusFirstWrong?: boolean;
}) {
  const anchors = useMemo(() => {
    if (!transcript || !Object.keys(correctAnswers).length) return [];
    const evidence: Record<number, string | string[] | undefined> = {};
    for (const g of groups) {
      for (const item of g.items ?? []) {
        if (item.evidence) evidence[item.number] = item.evidence;
      }
    }
    for (const [k, v] of Object.entries(evidenceProp ?? {})) {
      if (v) evidence[Number(k)] = v;
    }
    const scoped: Record<number, AnswerValue> = {};
    for (const [k, v] of Object.entries(correctAnswers)) {
      const n = Number(k);
      if (!Number.isFinite(n)) continue;
      if (range && (n < range[0] || n > range[1])) continue;
      scoped[n] = v;
    }
    return locateAnswers({ transcript, answers: scoped, evidence });
  }, [transcript, correctAnswers, groups, evidenceProp, range]);

  const paneRef = useRef<HTMLDivElement | null>(null);

  const jumpTo = useCallback((q: number) => {
    const el = paneRef.current?.querySelector(`[data-answer-q="${q}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("ring-2", "ring-amber-500");
    window.setTimeout(() => el?.classList.remove("ring-2", "ring-amber-500"), 1200);
  }, []);

  /**
   * A wrong answer is the reason anyone opens this pane, so the first one is
   * scrolled to rather than left for the reader to find — **once**.
   *
   * Latched on a ref rather than left to the dependency list, because
   * `anchors` is only as stable as the props it is memoised from: a caller
   * passing a freshly-allocated `groups` array (`groups={[drill.group]}`) makes
   * a new `anchors` on every render, and this effect then re-fires on every
   * one. The symptom is not a stray scroll but an actively broken navigator —
   * clicking question 7 in the review pane scrolled back to the first wrong
   * answer 120ms later and re-flashed its amber ring, and the whole
   * `locateAnswers` sweep ran again each time.
   */
  const focused = useRef(false);
  useEffect(() => {
    if (!autoFocusFirstWrong || focused.current) return;
    const firstWrong = anchors.find((a) => !isCorrect(a.question));
    if (firstWrong) {
      focused.current = true;
      const t = window.setTimeout(() => jumpTo(firstWrong.question), 120);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchors, autoFocusFirstWrong]);

  if (!anchors.length) {
    return <SectionTranscript text={transcript} />;
  }

  return (
    <div>
      {/*
        One chip per located answer: green when the student got it, red when
        they did not. It is the index into the recording that the transcript on
        its own cannot be.
      */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {anchors.map((a) => {
          const ok = isCorrect(a.question);
          const t = timings?.[a.question];
          const canPlay = !!t && !!onReplay;
          return (
            <span
              key={a.question}
              className={cn(
                "inline-flex items-stretch overflow-hidden rounded border text-[12px] font-semibold tabular-nums",
                ok
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-rose-300 bg-rose-50 text-rose-700",
              )}
            >
              <button
                type="button"
                onClick={() => jumpTo(a.question)}
                className={cn("px-2 py-0.5 transition-colors", ok ? "hover:bg-emerald-100" : "hover:bg-rose-100")}
                title={
                  ok
                    ? `Question ${a.question} — where it was said`
                    : `Question ${a.question} — you missed this`
                }
              >
                {a.question}
              </button>
              {canPlay && (
                <button
                  type="button"
                  onClick={() => onReplay!(t!.from, t!.to)}
                  className={cn(
                    "border-l px-1.5 transition-colors",
                    ok
                      ? "border-emerald-300 hover:bg-emerald-100"
                      : "border-rose-300 hover:bg-rose-100",
                  )}
                  title={`Hear question ${a.question} again`}
                  aria-label={`Hear question ${a.question} again`}
                >
                  <Play className="h-3 w-3" aria-hidden />
                </button>
              )}
            </span>
          );
        })}
      </div>
      <div ref={paneRef}>
        <MarkedTranscript transcript={transcript} anchors={anchors} isCorrect={isCorrect} />
      </div>
      <p className="mt-3 text-[11px] text-slate-400">
        Highlighted words are where each answer was said.{" "}
        {onReplay && anchors.some((a) => timings?.[a.question])
          ? "Press ▶ on a question to hear just that moment again."
          : "Play the audio above and follow along."}
      </p>
    </div>
  );
}

/**
 * Render the transcript with the anchored words wrapped.
 *
 * Turns are parsed first and the marks placed *inside* them. Cutting the raw
 * text on the anchors' offsets and rendering the gaps separately was the
 * obvious approach and the wrong one: every highlight fell on a line boundary,
 * so a marked word broke its own sentence into three stacked blocks.
 *
 * An anchor is consumed by the first turn that contains its words at or after
 * the previous anchor's turn, which is the same forward walk `locateAnswers`
 * does — a place name said twice marks where it was the answer, not where it
 * was first mentioned.
 */
function MarkedTranscript({
  transcript,
  anchors,
  isCorrect,
}: {
  transcript: string;
  anchors: AnswerAnchor[];
  isCorrect: (q: number) => boolean;
}) {
  const turns = useMemo(() => parseTurns(transcript), [transcript]);
  const order = useMemo(() => speakerOrder(turns), [turns]);
  const named = useMemo(
    () => new Set(turns.map((t) => t.speaker).filter(Boolean)).size >= 2,
    [turns],
  );

  /** turn index → the anchors that land in it, in the order they are said. */
  const perTurn = useMemo(() => {
    const sorted = [...anchors].sort((a, b) => a.start - b.start);
    const map = new Map<number, AnswerAnchor[]>();
    let ti = 0;
    for (const a of sorted) {
      for (let i = ti; i < turns.length; i++) {
        if (!turns[i].text.includes(a.term)) continue;
        const list = map.get(i) ?? [];
        list.push(a);
        map.set(i, list);
        ti = i;
        break;
      }
    }
    return map;
  }, [anchors, turns]);

  const body = (t: { text: string }, i: number) =>
    markUp(t.text, perTurn.get(i) ?? [], isCorrect);

  if (!named) {
    // A Section 4 lecture is one voice; chips would render a whole talk as a
    // column of tiny labels, so it reads as paragraphs — as SectionTranscript
    // does for the same case.
    return (
      <div className="space-y-3">
        {turns.map((t, i) => (
          <p key={i} className="text-sm leading-relaxed text-slate-800">
            {body(t, i)}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {turns.map((t, i) =>
        t.speaker === null ? (
          <p
            key={i}
            className="border-l-2 border-slate-200 pl-2 text-xs italic leading-relaxed text-slate-500"
          >
            {body(t, i)}
          </p>
        ) : (
          <div key={i} className="flex gap-3">
            <span
              className={`h-fit shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${speakerColor(
                t.speaker,
                order,
              )}`}
            >
              {t.speaker}
            </span>
            <p className="text-sm leading-relaxed text-slate-800">{body(t, i)}</p>
          </div>
        ),
      )}
    </div>
  );
}

/** Wrap each anchor's words where they occur in one turn's text. */
function markUp(
  text: string,
  anchors: AnswerAnchor[],
  isCorrect: (q: number) => boolean,
) {
  if (!anchors.length) return text;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const a of anchors) {
    const idx = text.indexOf(a.term, at);
    if (idx === -1) continue;
    if (idx > at) out.push(<Fragment key={`t${at}`}>{text.slice(at, idx)}</Fragment>);
    out.push(
      <mark
        key={`q${a.question}`}
        data-answer-q={a.question}
        className={cn(
          "scroll-mt-24 rounded-sm px-1 py-0.5 font-semibold not-italic",
          isCorrect(a.question)
            ? "bg-emerald-200/70 text-emerald-950"
            : "bg-rose-200/80 text-rose-950",
        )}
      >
        <span className="mr-1 text-[10px] font-bold opacity-70">Q{a.question}</span>
        {text.slice(idx, idx + a.term.length)}
      </mark>,
    );
    at = idx + a.term.length;
  }
  if (at < text.length) out.push(<Fragment key={`t${at}`}>{text.slice(at)}</Fragment>);
  return out;
}
