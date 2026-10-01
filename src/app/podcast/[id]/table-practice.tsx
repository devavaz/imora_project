"use client";

import { useMemo, useState } from "react";
import { ArrowsClockwise, Check, Play, X } from "@phosphor-icons/react";

import type { PodcastTableExercise } from "@/data/bbc/table-exercise";
import type { TimedTranscript } from "@/data/bbc/timings";
import { normalizeAnswer } from "@/data/bbc/transcript";
import { recordPracticeSession } from "@/lib/activity/record";
import { markDone } from "@/lib/completed-episodes";
import { locate, parseTable, type TableCell } from "@/lib/podcast-table";

const isRight = (given: string, accepted: string[]) =>
  accepted.some((a) => normalizeAnswer(a) === normalizeAnswer(given));

export function TablePractice({
  exercise,
  timings,
  onSeek,
}: {
  exercise: PodcastTableExercise;
  timings: TimedTranscript | null;
  onSeek: (seconds: number) => void;
}) {
  const { title, header, body } = useMemo(() => parseTable(exercise.context), [exercise.context]);
  const numbers = useMemo(
    () => Object.keys(exercise.answers).map(Number).sort((a, b) => a - b),
    [exercise.answers],
  );
  const replayAt = useMemo(
    () => Object.fromEntries(numbers.map((n) => [n, locate(timings, exercise.evidence[n] ?? exercise.answers[n][0])])),
    [numbers, timings, exercise],
  );

  const [given, setGiven] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const correct = numbers.filter((n) => isRight(given[n] ?? "", exercise.answers[n])).length;
  const allAnswered = numbers.every((n) => (given[n] ?? "").trim() !== "");

  function submit() {
    setSubmitted(true);
    markDone(exercise.id);
    void recordPracticeSession({
      module: "podcast",
      label: exercise.id,
      skill: "listening",
      source: exercise.id,
      activityType: "quiz",
      total: numbers.length,
      correct,
    });
  }

  function reset() {
    setGiven({});
    setSubmitted(false);
  }

  function renderCell(cell: TableCell, key: number) {
    return (
      <td key={key} className="border-t border-border px-4 py-3 align-top text-sm text-foreground sm:first:pl-5 sm:last:pr-5">
        {cell.map((part, i) => {
          if ("text" in part) return <span key={i}>{part.text}</span>;
          const n = part.blank;
          const ok = submitted && isRight(given[n] ?? "", exercise.answers[n]);
          const bad = submitted && !ok;
          return (
            <span key={i} className="inline-flex flex-wrap items-center gap-1.5 align-middle">
              <input
                value={given[n] ?? ""}
                disabled={submitted}
                placeholder={String(n)}
                aria-label={`Answer ${n}`}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(e) => setGiven((g) => ({ ...g, [n]: e.target.value }))}
                className={`w-28 rounded-md border px-2 py-1 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary ${
                  ok ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                  : bad ? "border-rose-400 bg-rose-50 text-rose-700"
                  : "border-border bg-background"
                }`}
              />
              {ok && <Check size={14} weight="bold" className="text-emerald-600" />}
              {bad && (
                <>
                  <X size={14} weight="bold" className="text-rose-500" />
                  <span className="text-xs font-semibold text-emerald-700">{exercise.answers[n][0]}</span>
                </>
              )}
            </span>
          );
        })}
      </td>
    );
  }

  const missed = numbers.filter((n) => !isRight(given[n] ?? "", exercise.answers[n]));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {exercise.section === 1 ? "Beginner · IELTS Section 1 style" : `IELTS Section ${exercise.section} style`}
        </p>
        {title && <p className="text-base font-bold text-foreground">{title}</p>}
        <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{exercise.instructions}</p>
      </div>

      {/* Full-bleed inside the practice card: the table's rules meet the card's edges. */}
      <div className="-mx-4 overflow-x-auto border-y border-border sm:-mx-5">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-secondary/50">
              {header.map((cell, i) => (
                <th key={i} className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:first:pl-5 sm:last:pr-5">
                  {cell.map((p, j) => ("text" in p ? <span key={j}>{p.text}</span> : null))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>{row.map((cell, c) => renderCell(cell, c))}</tr>
            ))}
          </tbody>
        </table>
      </div>

      {submitted && missed.length > 0 && (
        <div className="space-y-2 rounded-xl bg-secondary/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Hear what you missed</p>
          {missed.map((n) => (
            <div key={n} className="flex items-start justify-between gap-3 text-sm">
              <span className="text-foreground">
                <span className="font-bold">{n}.</span> “{exercise.evidence[n] ?? exercise.answers[n][0]}”
              </span>
              {replayAt[n] != null && (
                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, (replayAt[n] as number) - 1))}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-brand-primary hover:bg-secondary"
                >
                  <Play size={12} weight="fill" /> Play
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-4">
        {!submitted ? (
          <button
            type="button"
            disabled={!allAnswered}
            onClick={submit}
            className="btn-solid inline-flex items-center justify-center px-5 text-sm font-bold"
          >
            Check answers
          </button>
        ) : (
          <>
            <span className="text-sm font-semibold text-foreground">{correct}/{numbers.length} correct</span>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
            >
              <ArrowsClockwise size={14} weight="bold" /> Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
