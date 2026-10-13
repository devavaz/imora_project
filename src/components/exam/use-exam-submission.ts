"use client";

import { useCallback, useState } from "react";

import { toast } from "@/lib/toast";
import { postJsonWithRetry, readJson } from "@/lib/net/retry-post";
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

type ExamModule = "reading" | "listening";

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
  /** A finished attempt reopened from /progress — the hook starts out submitted. */
  review?: ExamReview;
};

/**
 * A past attempt as `/api/exams/attempt` returns it: the reader's answers and
 * the same key/transcripts/evidence a fresh submit would have answered with.
 */
export type ExamReview = {
  id: string;
  module: ExamModule;
  bookId: string;
  testNumber: number;
  /** Passage or section number, or null for a whole paper. */
  restrictTo: number | null;
  answers: Record<string, AnswerValue>;
  correct: number;
  correctAnswers: Record<string, AnswerValue>;
  transcripts?: Record<string, string>;
  evidence?: Record<string, string | string[]>;
  timeUsedSeconds: number;
  sessionKey: string;
};

/** The reader's answers from a reviewed attempt, keyed the way the shells hold them. */
export function reviewAnswers(review: ExamReview | undefined): Record<number, AnswerValue> {
  return numberKeyed(review?.answers, isAnswerValue);
}

type ExamSubmission = {
  submitted: boolean;
  submitting: boolean;
  score: number | null;
  /** Filled from the response — empty for the whole of the live exam. */
  correctAnswers: Record<number, AnswerValue>;
  /** Listening only; empty otherwise. */
  transcripts: Record<number, string>;
  /**
   * The excerpt behind each answer, keyed by question number. Travels with the
   * key rather than on the page payload — `forClientExam` strips it, because
   * an excerpt that proves an answer settles it before the reader has answered.
   */
  evidence: Record<number, string | string[]>;
  /** Seconds spent, as reported by the caller at submit. */
  timeUsedSeconds: number;
  /**
   * `module:source:activityType`, exactly as the server minted it — the key a
   * share card is created from. Null until a real submit lands, which is what
   * keeps a share button off a paper the server never scored.
   */
  sessionKey: string | null;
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
const isEvidence = (v: unknown): v is string | string[] =>
  isNonEmptyString(v) || (Array.isArray(v) && v.every(isNonEmptyString));

export function useExamSubmission({
  module,
  bookId,
  testNumber,
  restrictTo,
  inRangeCount,
  mock,
  review,
}: Options): ExamSubmission {
  // A reviewed attempt seeds every field a submit would have filled, once, at
  // mount — the caller remounts (by key) to switch attempts.
  const [submitted, setSubmitted] = useState(Boolean(review));
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState<number | null>(review ? review.correct : null);
  const [timeUsedSeconds, setTimeUsedSeconds] = useState(review?.timeUsedSeconds ?? 0);
  const [correctAnswers, setCorrectAnswers] = useState<Record<number, AnswerValue>>(() =>
    numberKeyed(review?.correctAnswers, isAnswerValue),
  );
  const [transcripts, setTranscripts] = useState<Record<number, string>>(() =>
    numberKeyed(review?.transcripts, isNonEmptyString),
  );
  const [evidence, setEvidence] = useState<Record<number, string | string[]>>(() =>
    numberKeyed(review?.evidence, isEvidence),
  );
  const [sessionKey, setSessionKey] = useState<string | null>(review?.sessionKey ?? null);

  const submit = useCallback(
    async (answers: Record<number, AnswerValue>, durationSeconds: number) => {
      const used = Math.max(0, Math.round(durationSeconds));
      setTimeUsedSeconds(used);
      // Freeze the timer via `submitting` — never flip `isPaused`, or the pause
      // overlay flashes before the results dialog opens.
      setSubmitting(true);
      try {
        // The single most expensive write in the product: sixty minutes of a
        // learner's work, and nothing on the client can reconstruct the score
        // because the answer key only exists in this response. The route keys
        // its session write on a stable `submit_id` (`<module>:<source>:<type>`)
        // and dedupes inside the same transaction, so a retry that arrives
        // after a first attempt did land returns that attempt's result rather
        // than scoring the paper twice — which is what makes retrying correct
        // here and not merely hopeful.
        const res = await postJsonWithRetry(
          "/api/exams/submit",
          {
            module,
            bookId,
            testNumber,
            answers,
            ...(module === "reading"
              ? { restrictToPart: restrictTo }
              : { restrictToSection: restrictTo }),
            durationSeconds: used,
          },
          { attempts: 3 },
        );

        if (!res) {
          throw new Error(
            "Couldn't reach the server. Your answers are still here — press Submit again.",
          );
        }
        // A gateway timeout answers with an HTML page, and `res.json()` on that
        // throws `Unexpected token '<'` — which would then be the explanation
        // the learner is given for losing their paper.
        const data = (await readJson<Record<string, unknown>>(res)) ?? {};
        if (!res.ok) {
          throw new Error(
            typeof data.error === "string"
              ? data.error
              : `Submit failed (${res.status}). Your answers are still here — press Submit again.`,
          );
        }

        setCorrectAnswers(numberKeyed(data.correctAnswers, isAnswerValue));
        setTranscripts(numberKeyed(data.transcripts, isNonEmptyString));
        setEvidence(numberKeyed(data.evidence, isEvidence));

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

        // The server's own key when it sent one. The local fallback marks the
        // test done but is NOT used as a share key: a share must be minted
        // from something the server said, and if the response had no key the
        // session write is exactly what we cannot vouch for. A blank sheet
        // (`incomplete`) marks nothing done: the hub must not show a paper as
        // finished because its clock ran out on an empty sheet.
        if (typeof data.sessionKey === "string") {
          markTestDone(data.sessionKey);
          setSessionKey(data.sessionKey);
        } else if (data.incomplete !== true) {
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
    evidence,
    timeUsedSeconds,
    sessionKey,
    submit,
  };
}
