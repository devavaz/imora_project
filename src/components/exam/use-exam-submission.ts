"use client";

import { useCallback, useState } from "react";

import { toast } from "@/lib/toast";
import { markTestDone } from "@/lib/completed-tests";
import { listeningRawToBand, readingRawToBand } from "@/lib/ielts-bands";
import type { AnswerValue } from "@/lib/scoring";
import type { MockHooks } from "@/lib/mock-exam";

/**
 * Server-scored submission for the Reading and Listening papers.
 *
 * Both exam components carried their own copy of this: same fetch, same
 * `correctAnswers` remap, same `markTestDone` fallback key, same three-branch
 * toast. The only real differences are the request field naming the restricted
 * part, the transcripts Listening gets back, and the skill label handed to a
 * full mock — so those are arguments and the rest is shared.
 *
 * Answer keys and transcripts are deliberately absent from the page payload and
 * arrive only in this response, which is why they are held here rather than
 * threaded down from the server component.
 */

export type ExamModule = "reading" | "listening";

type Options = {
  module: ExamModule;
  bookId: string;
  testNumber: number;
  /** Passage or section number when practising a single part. */
  restrictTo?: number;
  /** Question count in play — the fallback when the server omits a total. */
  inRangeCount: number;
  /** Present inside a full mock: no results dialog, report the band upward. */
  mock?: MockHooks;
};

export type ExamSubmission = {
  submitted: boolean;
  submitting: boolean;
  score: number | null;
  /** Filled from the response — empty for the whole of the live exam. */
  correctAnswers: Record<number, AnswerValue>;
  /** Listening only; empty otherwise. */
  transcripts: Record<number, string>;
  /** Seconds spent, as reported by the caller at submit. */
  timeUsedSeconds: number;
  /**
   * `durationSeconds` is passed in rather than read off a clock here: the clock
   * is paused by `submitted`/`submitting`, so this hook has to be created
   * before it, and cannot hold it.
   */
  submit: (
    answers: Record<number, AnswerValue>,
    durationSeconds: number,
  ) => Promise<void>;
};

/** Coerce `{ "12": "answer" }` from JSON into number-keyed lookups. */
function numberKeyed<T>(raw: unknown, keep: (v: unknown) => v is T): Record<number, T> {
  const out: Record<number, T> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (keep(v)) out[Number(k)] = v;
  }
  return out;
}

const isAnswerValue = (v: unknown): v is AnswerValue =>
  typeof v === "string" || Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0;

export function useExamSubmission({
  module,
  bookId,
  testNumber,
  restrictTo,
  inRangeCount,
  mock,
}: Options): ExamSubmission {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [timeUsedSeconds, setTimeUsedSeconds] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState<Record<number, AnswerValue>>({});
  const [transcripts, setTranscripts] = useState<Record<number, string>>({});

  const submit = useCallback(
    async (answers: Record<number, AnswerValue>, durationSeconds: number) => {
      const used = Math.max(0, Math.round(durationSeconds));
      setTimeUsedSeconds(used);
      // Freeze the timer via `submitting` — never flip `isPaused`, or the pause
      // overlay flashes before the results dialog opens.
      setSubmitting(true);
      try {
        const res = await fetch("/api/exams/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            module,
            bookId,
            testNumber,
            answers,
            ...(module === "reading"
              ? { restrictToPart: restrictTo }
              : { restrictToSection: restrictTo }),
            durationSeconds: used,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Submit failed");

        setCorrectAnswers(numberKeyed(data.correctAnswers, isAnswerValue));
        setTranscripts(numberKeyed(data.transcripts, isNonEmptyString));

        const correct = typeof data.correct === "number" ? data.correct : 0;
        const total = typeof data.total === "number" ? data.total : inRangeCount;
        // Reading and Listening use different raw-to-band tables; the server
        // normally sends the band, this is only the fallback.
        const rawToBand =
          module === "reading" ? readingRawToBand : listeningRawToBand;
        const band =
          typeof data.band === "number" ? data.band : rawToBand(correct);

        setScore(correct);
        setSubmitted(true);

        // In a full mock there is no between-section review — report the band
        // up and let the runner advance. Outside one, the caller opens its own
        // results dialog off `submitted`.
        if (mock) {
          mock.onComplete({
            skill: module === "reading" ? "Reading" : "Listening",
            band,
            raw: correct,
            total,
          });
        }

        if (typeof data.sessionKey === "string") {
          markTestDone(data.sessionKey);
        } else {
          const part =
            restrictTo === undefined
              ? "full"
              : module === "reading"
                ? `passage-${restrictTo}`
                : `section-${restrictTo}`;
          markTestDone(`${module}:${bookId}/test-${testNumber}:${part}`);
        }

        // Notify home dashboards (the session is already written server-side).
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("imora:session-recorded"));
        }

        if (restrictTo !== undefined) {
          const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
          toast.success(`Submitted — ${correct}/${total} correct (${pct}% accuracy)`);
        } else {
          toast.success(
            `Submitted — ${correct}/${total} correct (Band ${band.toFixed(1)})`,
          );
        }
      } catch (e) {
        toast.error((e as Error).message || "Could not submit exam");
      } finally {
        setSubmitting(false);
      }
    },
    [module, bookId, testNumber, restrictTo, inRangeCount, mock],
  );

  return {
    submitted,
    submitting,
    score,
    correctAnswers,
    transcripts,
    timeUsedSeconds,
    submit,
  };
}
