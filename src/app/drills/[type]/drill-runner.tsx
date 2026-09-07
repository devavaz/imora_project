"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { ArrowRight, Eye, EyeOff, RefreshCcw, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import type { QuestionGroup, QuestionType } from "@/data/cambridge/types";
import {
  isAnswerCorrect,
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import { CdQuestions } from "@/app/tests/(exam)/cd-questions";
import {
  CdExamNav,
  CdExamShell,
  CdMenuSegment,
  CdPartBanner,
  CdScoringVeil,
  candidateIdFrom,
  hasAnswer,
  type CdFontFamily,
  type CdFontScale,
} from "@/components/exam";
import {
  HighlightControls,
  usePassageHighlights,
} from "@/components/exam/passage-highlights";
import { contextCoveredNumbers } from "@/app/tests/(exam)/reading/blank-resolve";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotIdForDrill } from "@/data/cambridge/asset-slots";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";
import { parsePackFromPath } from "@/lib/pro/access";
import { ListeningExam } from "./listening-exam-view";

import { recordPracticeSession } from "@/lib/activity/record";

import type { Drill } from "@/data/drills/types";
import { DRILL_SKILL_STORAGE_KEY } from "@/data/drills/constants";
import { typeImproveNudge } from "@/data/drills/type-coaching";
import { drillRemark } from "@/lib/drill-remark";
import {
  MAX_COUNTED_SECONDS_PER_DRILL,
  formatDuration,
  paceVerdict,
} from "@/lib/drill-pace";
import { markDrillDone } from "@/lib/completed-drills";

// Answers that are labels, not passage text — can't be searched in the passage.
// Single letters (A/B/C) = MC; roman numerals (i/ii/iii) = matching_headings.
function isLabelAnswer(term: string): boolean {
  const t = term.trim().toUpperCase();
  if (["TRUE", "FALSE", "NOT GIVEN", "YES", "NO"].includes(t)) return true;
  if (/^[A-Z]$/.test(t)) return true;          // A B C D (MC / matching)
  if (/^[IVX]+$/.test(t)) return true;          // i ii iii iv v vi ... (headings)
  return false;
}

/**
 * Authored evidence routinely abridges a quote with an ellipsis — "Despite
 * occupying less than 0.1%… reefs support a quarter of marine species". Matching
 * is a plain indexOf, so the joined string never appears in the passage and the
 * highlight silently does nothing. Split on the ellipsis and highlight each
 * fragment; short shards are dropped so a stray "and" cannot paint the page.
 */
function expandEvidenceTerms(terms: string | string[]): string[] {
  return (Array.isArray(terms) ? terms : [terms]).filter(Boolean).flatMap((raw) => {
    const t = String(raw);
    const parts = t.split(/\s*(?:\.\.\.|…)\s*/);
    // Untouched when there was no ellipsis — this function also receives plain
    // answer text ("London"), which must survive whole.
    if (parts.length === 1) return [t.trim()].filter(Boolean);
    return parts
      .map((p) => p.trim().replace(/^[.,;:—-]+|[.,;:]+$/g, "").trim())
      .filter((p) => p.length >= 8);
  });
}

function highlightPassageText(text: string, terms: string | string[]): React.ReactNode {
  const termList = expandEvidenceTerms(terms);
  if (!termList.length) return text;
  const lower = text.toLowerCase();
  // Find the earliest match of any term
  let best: { idx: number; term: string } | null = null;
  for (const t of termList) {
    const idx = lower.indexOf(t.toLowerCase());
    if (idx !== -1 && (!best || idx < best.idx)) best = { idx, term: t };
  }
  if (!best) return text;
  return (
    <>
      {text.slice(0, best.idx)}
      <mark className="bg-amber-300/70 dark:bg-amber-500/40 text-inherit rounded-sm px-0.5 not-italic">
        {text.slice(best.idx, best.idx + best.term.length)}
      </mark>
      {highlightPassageText(text.slice(best.idx + best.term.length), termList)}
    </>
  );
}

interface DrillRunnerProps {
  drills: Drill[];
  type: QuestionType;
  label: string;
  backHref?: string;
}

// Turn a raw drill source into a clean attribution. Daily drills carry
// "ai-gen:<provider>:<url>:<date>" — show just "Adapted from <Provider>".
function formatSource(src: string | null | undefined): string {
  if (!src) return "";
  if (src.startsWith("ai-gen:")) {
    const provider = src.slice("ai-gen:".length).split(":")[0].replace(/[-_]+/g, " ").trim();
    if (!provider) return "Adapted from an open-licensed source";
    return `Adapted from ${provider.replace(/\b\w/g, (c) => c.toUpperCase())}`;
  }
  return src;
}

function isAnswered(v: AnswerValue | undefined): boolean {
  return hasAnswer(v);
}

function parseGroupRange(range: unknown): [number, number] | null {
  if (Array.isArray(range) && range.length >= 2) {
    const from = Number(range[0]);
    const to = Number(range[1]);
    if (Number.isFinite(from) && Number.isFinite(to) && to >= from) return [from, to];
  }
  if (typeof range === "string") {
    const m = range.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (m) return [Number(m[1]), Number(m[2])];
  }
  return null;
}

/** Question numbers the student can actually fill — not empty range slots. */
function expectedQuestionNumbers(group: QuestionGroup): number[] {
  const parsed = parseGroupRange(group.range);
  const lo = parsed?.[0] ?? 1;
  const hi = parsed?.[1] ?? lo;
  if (group.type === "multiple_choice_multi") {
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }
  const nums = new Set<number>();
  for (const item of group.items ?? []) {
    if (typeof item.number === "number" && Number.isFinite(item.number)) {
      nums.add(item.number);
    }
    if (item.prompt) {
      for (const n of contextCoveredNumbers(item.prompt, [lo, hi])) nums.add(n);
    }
  }
  if (group.context) {
    for (const n of contextCoveredNumbers(group.context, [lo, hi])) nums.add(n);
  }
  const inRange = [...nums].filter((n) => n >= lo && n <= hi).sort((a, b) => a - b);
  if (inRange.length) return inRange;
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/**
 * Reading drills render inside CdExamShell — same type, split, and navigator
 * as the computer-delivered paper. Listening keeps its own player.
 *
 * TODO(tier-3): when AI-generated drills land and the `drills` table is
 * populated, write per-question rows into `drill_attempts` on submit.
 * Today, tier-1 slices don't have a `drills.id` to reference and the
 * `drill_attempts.drill_id` foreign key is NOT NULL, so attempt logging
 * is intentionally skipped here. A schema migration making `drill_id`
 * nullable (plus an indexed `source` text column) would unblock attempt
 * tracking for tier-1 slices without waiting on tier 3.
 */
export function DrillRunner({ drills, type, label, backHref: backHrefProp }: DrillRunnerProps) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  // Answers scoped per drill index → question number, so switching drills never
  // leaks the previous drill's selections (daily drills reuse question numbers).
  const [answers, setAnswers] = useState<Record<number, Record<number, AnswerValue>>>({});
  // Answer keys + scores returned by POST /api/drills/submit (never in page payload).
  const [reviewKeys, setReviewKeys] = useState<Record<number, Record<number, AnswerValue>>>({});
  const [serverScores, setServerScores] = useState<
    Record<number, { correct: number; total: number }>
  >({});
  const [reviewTranscripts, setReviewTranscripts] = useState<Record<number, string>>({});
  // Per-question audio moments, when the episode has been aligned. Absent for
  // everything not yet run through `scripts/tts/align-answers.ts`.
  const [answerTimings, setAnswerTimings] = useState<
    Record<number, Record<number, { at: number; from: number; to: number }>>
  >({});
  const [submitted, setSubmitted] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  // Guards the one-time session log on completion (see effect below).
  const hasRecordedRef = useRef(false);
  // Passage term to highlight when user opens an answer explanation.
  const [passageHighlight, setPassageHighlight] = useState<string | string[] | null>(null);
  // Auto-evidence terms computed on submission (stored so user can re-show after hiding).
  const [autoEvidenceTerms, setAutoEvidenceTerms] = useState<string[] | null>(null);
  // Why the passage is not lighting up. Set when the answer is Not Given —
  // where there is deliberately nothing to point at, and the old behaviour was
  // to say so by doing nothing at all.
  const [explainNote, setExplainNote] = useState<string | null>(null);
  // Working time, measured per drill from the moment it is shown to the moment
  // it is submitted — so reading the marked answers afterwards is not counted
  // as time spent answering.
  const drillOpenedAtRef = useRef<number>(Date.now());
  const [secondsPerDrill, setSecondsPerDrill] = useState<Record<number, number>>({});
  const passagePaneRef = useRef<HTMLDivElement | null>(null);

  // User-driven highlights (multi-color, with optional notes) — offsets into
  // each `data-hl-block`, so cross-paragraph selections and overlaps work.
  const hl = usePassageHighlights(passagePaneRef, {
    boldClassName: "font-bold text-foreground",
  });

  const [fontSize, setFontSize] = useState<CdFontScale>("base");
  const [fontFamily, setFontFamily] = useState<CdFontFamily>("sans");
  const [leftPercent, setLeftPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState(
    () => drills[0]?.group.range[0] ?? 1,
  );
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>(
    {},
  );
  const { isFullscreen, toggleFullscreen } = useExamFocus();
  const panesContainerRef = useRef<HTMLDivElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);

  const current = drills[currentIndex];

  // Layout follows the source book when the drill is a Cambridge slice; AI
  // daily drills (no pack path) get the default official profile.
  const layout = useMemo(() => {
    const src = current?.source ?? drills[0]?.source ?? "";
    const pack = parsePackFromPath(src) ?? parsePackFromPath(current?.id ?? "");
    return resolveLayoutProfile(pack?.bookId);
  }, [current?.source, current?.id, drills]);

  // Paragraph letters backing the Matching Information option pool. Deduped —
  // one section can span several paragraphs that all carry the same label.
  const paragraphLabels = useMemo(() => {
    const labels = Array.from(
      new Set(
        (current?.passage?.paragraphs ?? [])
          .map((p) => p.label?.trim())
          .filter((l): l is string => !!l && l.length <= 2),
      ),
    );
    return labels.length > 0 ? labels : undefined;
  }, [current?.passage]);

  const handleExplainRequest = useCallback((qNum: number | null) => {
    if (qNum === null) { setPassageHighlight(null); setExplainNote(null); return; }
    const item = current?.group?.items?.find((i) => i.number === qNum);
    const correct = reviewKeys[currentIndex]?.[qNum];
    // A NOT GIVEN key is the one answer with nothing to prove. Evidence on such
    // an item is the *near miss* — the line the statement is closest to, which
    // still does not say it — so it is highlighted under a different label.
    const notGiven = String(Array.isArray(correct) ? correct[0] : correct ?? "")
      .toUpperCase()
      .includes("NOT GIVEN");
    // 1. Authored evidence — best for MC, TFNG, YNGN, matching types.
    if (item?.evidence) {
      setPassageHighlight(item.evidence);
      setExplainNote(
        notGiven
          ? "This is the closest the passage comes — read it and notice it never actually states the claim. That is what makes the answer Not Given."
          : null,
      );
      return;
    }
    if (!correct) { setPassageHighlight(null); setExplainNote(null); return; }
    if (notGiven) {
      // Silence used to be the whole answer here, on every Not Given item in
      // the library: the icon was clickable and clicking it did nothing.
      setPassageHighlight(null);
      setExplainNote(
        "Nothing to highlight — that is the point. The passage never states this either way, so there is no sentence that proves it true or false. Not Given is not \u201Cnot mentioned\u201D: the topic is usually there, the claim is not.",
      );
      return;
    }
    setExplainNote(null);
    const label = Array.isArray(correct) ? correct[0] : correct;
    // 2. matching_sentence_endings: the correct choice text IS verbatim from the
    //    passage, so auto-derive it from group.choices without needing authored evidence.
    if (current?.group?.type === "matching_sentence_endings") {
      const choiceText = current.group.choices?.find((c) => c.label === String(label))?.text;
      if (choiceText) { setPassageHighlight(choiceText); return; }
    }
    // 3. Verbatim-answer types (sentence_completion, short_answer, etc.) — the
    //    answer itself is the passage text to highlight.
    if (!label || isLabelAnswer(String(label))) { setPassageHighlight(null); return; }
    setPassageHighlight(String(label).trim());
  }, [currentIndex, reviewKeys, current]);
  const backHref =
    backHrefProp ??
    (current?.skill === "listening" ? "/drills/listening" : "/drills/reading");

  const isSubmitted = submitted.has(currentIndex);
  const isLast = currentIndex === drills.length - 1;
  const done = submitted.size === drills.length;

  // Open the results modal once every drill is submitted.
  useEffect(() => {
    if (done) setShowCompletionModal(true);
  }, [done]);

  // The clock restarts with each drill, including the first.
  useEffect(() => {
    drillOpenedAtRef.current = Date.now();
  }, [currentIndex]);

  // Clear passage highlight and user highlights when moving to a different drill.
  useEffect(() => {
    setPassageHighlight(null);
    setAutoEvidenceTerms(null);
    setExplainNote(null);
    hl.reset();
    setMarkedQuestions({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex]);

  // Scroll the first highlighted mark into view after highlight renders.
  useEffect(() => {
    if (!passageHighlight) return;
    const timer = setTimeout(() => {
      passagePaneRef.current?.querySelector("mark")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
    return () => clearTimeout(timer);
  }, [passageHighlight]);

  useEffect(() => {
    // Remember the skill being practised so returning to /drills reopens this
    // tab (handles deep-linked drills, not just ones reached via the tab).
    const sk = drills[0]?.skill;
    if (sk === "reading" || sk === "listening") {
      try {
        localStorage.setItem(DRILL_SKILL_STORAGE_KEY, sk);
      } catch {}
    }
  }, [drills]);

  const handleAnswer = useCallback((qNum: number, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [currentIndex]: { ...(prev[currentIndex] ?? {}), [qNum]: value } }));
  }, [currentIndex]);

  const questionRefs = useRef<Record<number, HTMLElement | null>>({});
  const registerQuestionRef = useCallback(
    (qNum: number, el: HTMLElement | null) => {
      questionRefs.current[qNum] = el;
    },
    [],
  );
  const toggleMark = useCallback((qNum: number) => {
    setMarkedQuestions((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  }, []);
  const scrollToQuestion = useCallback((qNum: number) => {
    setActiveQuestion(qNum);
    const el = questionRefs.current[qNum];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  const submitCurrent = useCallback(async () => {
    if (!current || submitting || submitted.has(currentIndex)) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/drills/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          drillId: current.id,
          answers: answers[currentIndex] ?? {},
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Submit failed");

      const keyMap: Record<number, AnswerValue> = {};
      if (data.correctAnswers && typeof data.correctAnswers === "object") {
        for (const [k, v] of Object.entries(
          data.correctAnswers as Record<string, AnswerValue>,
        )) {
          keyMap[Number(k)] = v;
        }
      }
      setReviewKeys((prev) => ({ ...prev, [currentIndex]: keyMap }));
      setServerScores((prev) => ({
        ...prev,
        [currentIndex]: {
          correct: typeof data.correct === "number" ? data.correct : 0,
          total:
            typeof data.total === "number"
              ? data.total
              : current.group.range[1] - current.group.range[0] + 1,
        },
      }));
      if (typeof data.transcript === "string" && data.transcript) {
        setReviewTranscripts((prev) => ({
          ...prev,
          [currentIndex]: data.transcript,
        }));
      }
      if (data.answerTimings && typeof data.answerTimings === "object") {
        const timings: Record<number, { at: number; from: number; to: number }> = {};
        for (const [k, v] of Object.entries(
          data.answerTimings as Record<string, { at: number; from: number; to: number }>,
        )) {
          const n = Number(k);
          if (Number.isFinite(n)) timings[n] = v;
        }
        setAnswerTimings((prev) => ({ ...prev, [currentIndex]: timings }));
      }

      setSecondsPerDrill((prev) =>
        prev[currentIndex] !== undefined
          ? prev
          : {
              ...prev,
              [currentIndex]: Math.min(
                MAX_COUNTED_SECONDS_PER_DRILL,
                Math.round((Date.now() - drillOpenedAtRef.current) / 1000),
              ),
            },
      );

      setSubmitted((prev) => {
        const next = new Set(prev);
        next.add(currentIndex);
        return next;
      });
      markDrillDone(current.id);

      // Auto-highlight evidence for wrong answers so the user sees justification
      // immediately without having to click each red icon.
      const userAnswers = answers[currentIndex] ?? {};
      const autoEvidence: string[] = [];
      for (const item of current.group.items) {
        const correctAns = keyMap[item.number];
        const userAns = userAnswers[item.number];
        const wrongAnswer =
          userAns === undefined ||
          (Array.isArray(correctAns) && Array.isArray(userAns)
            ? JSON.stringify([...correctAns].sort()) !== JSON.stringify([...userAns].sort())
            : String(userAns ?? "").trim().toUpperCase() !== String(correctAns ?? "").trim().toUpperCase());
        if (!wrongAnswer) continue;
        if (item.evidence) {
          const evArr = Array.isArray(item.evidence) ? item.evidence : [item.evidence];
          autoEvidence.push(...evArr);
        } else {
          const label = Array.isArray(correctAns) ? correctAns[0] : correctAns;
          if (current.group.type === "matching_sentence_endings") {
            const choiceText = current.group.choices?.find((c) => c.label === String(label))?.text;
            if (choiceText) autoEvidence.push(choiceText);
          } else if (label && !isLabelAnswer(String(label))) {
            autoEvidence.push(String(label).trim());
          }
        }
      }
      const evidenceToShow = autoEvidence.length > 0 ? autoEvidence : null;
      setAutoEvidenceTerms(evidenceToShow);
      setPassageHighlight(null);

      const correct = typeof data.correct === "number" ? data.correct : 0;
      const total =
        typeof data.total === "number"
          ? data.total
          : current.group.range[1] - current.group.range[0] + 1;
      toast.success(`Drill ${currentIndex + 1}: ${correct}/${total} correct`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit drill");
    } finally {
      setSubmitting(false);
    }
  }, [current, currentIndex, answers, submitting, submitted]);

  const goNext = useCallback(() => {
    if (currentIndex < drills.length - 1) {
      const next = drills[currentIndex + 1];
      setCurrentIndex((i) => i + 1);
      setActiveQuestion(next.group.range[0]);
      setMarkedQuestions({});
    }
  }, [currentIndex, drills]);

  const goPrevDrill = useCallback(() => {
    if (currentIndex > 0) {
      const prev = drills[currentIndex - 1];
      setCurrentIndex((i) => i - 1);
      setActiveQuestion(prev.group.range[1]);
      setMarkedQuestions({});
    }
  }, [currentIndex, drills]);

  const reset = useCallback(() => {
    setAnswers({});
    setReviewKeys({});
    setServerScores({});
    setReviewTranscripts({});
    setAnswerTimings({});
    setSubmitted(new Set());
    setSecondsPerDrill({});
    drillOpenedAtRef.current = Date.now();
    setCurrentIndex(0);
    hasRecordedRef.current = false;
    router.refresh();
  }, [router]);

  // Per-drill scores from the server (keys never lived on the client pre-submit).
  const perDrillScores = useMemo(() => {
    return drills.map((d, idx) => {
      const total = d.group.range[1] - d.group.range[0] + 1;
      if (!submitted.has(idx) || !serverScores[idx]) {
        return { correct: 0, total, scored: false };
      }
      return {
        correct: serverScores[idx].correct,
        total: serverScores[idx].total || total,
        scored: true,
      };
    });
  }, [drills, submitted, serverScores]);

  const totals = useMemo(() => {
    let correct = 0;
    let total = 0;
    for (const s of perDrillScores) {
      if (s.scored) {
        correct += s.correct;
        total += s.total;
      }
    }
    return { correct, total };
  }, [perDrillScores]);

  // Encouraging, accuracy-tuned remark for the completion screen.
  const remark = useMemo(() => drillRemark(totals.correct, totals.total), [totals]);

  const elapsedSec = useMemo(
    () => Object.values(secondsPerDrill).reduce((a, b) => a + b, 0),
    [secondsPerDrill],
  );
  // Reading only — a listening drill's pace is set by the recording, and it
  // already runs on its own ten-minute clock.
  const pace = useMemo(
    () =>
      drills[0]?.skill === "listening"
        ? null
        : paceVerdict(elapsedSec, totals.total, totals.total ? totals.correct / totals.total : 0),
    [elapsedSec, totals, drills],
  );
  const skillForCoach =
    drills[0]?.skill === "listening" ? "listening" : "reading";
  const improveNudge = useMemo(
    () => typeImproveNudge(type, skillForCoach, remark.accuracy),
    [type, skillForCoach, remark.accuracy],
  );

  // Persist the finished set once, when the last drill is submitted. We log at
  // session granularity (one row for the 5-drill set) into `practice_sessions`
  // rather than per-question `drill_attempts` — see the file-header TODO. A ref
  // guards against re-firing on subsequent renders (and after "Try again",
  // `reset()` clears it so the next set logs too).
  useEffect(() => {
    if (!done || hasRecordedRef.current) return;
    hasRecordedRef.current = true;
    void recordPracticeSession({
      module: "drill",
      activityType: type,
      skill: drills[0]?.skill ?? null,
      source: drills[0]?.source ?? null,
      label: `${label} drill`,
      correct: totals.correct,
      total: totals.total,
      drillIds: drills.map((d) => d.id),
      // The column the schema already had for this — `time_spent_seconds` was
      // written as 0 on every drill session until the runner started timing.
      durationSeconds: elapsedSec || undefined,
      details: {
        perDrill: perDrillScores.map((s, idx) => ({
          correct: s.correct,
          total: s.total,
          seconds: secondsPerDrill[idx],
        })),
      },
    });
  }, [done, type, label, drills, totals, perDrillScores, secondsPerDrill, elapsedSec]);

  // Latest scored progress, mirrored into a ref so the unmount handler below can
  // read it without re-subscribing (cleanup closures otherwise capture stale
  // state). Only scored drills count toward a partial attempt.
  const liveRef = useRef({ submittedCount: 0, correct: 0, total: 0, perDrill: [] as { correct: number; total: number }[], drillIds: [] as string[] });
  liveRef.current = {
    submittedCount: submitted.size,
    correct: totals.correct,
    total: totals.total,
    perDrill: perDrillScores.filter((s) => s.scored).map((s) => ({ correct: s.correct, total: s.total })),
    drillIds: [...submitted].map((i) => drills[i]?.id).filter((id): id is string => !!id),
  };

  // Save a partial attempt when the user leaves a set they started but never
  // finished — as long as at least one drill was submitted (so it carries a
  // real score). Fires on in-app navigation (unmount) and on tab close /
  // refresh (`pagehide`). `keepalive` lets the POST outlive the unload. The
  // `hasRecordedRef` guard means a completed set (logged above) is never
  // double-counted, and the two triggers never both fire.
  useEffect(() => {
    const flushPartial = () => {
      if (hasRecordedRef.current) return;
      const live = liveRef.current;
      if (live.submittedCount < 1) return;
      hasRecordedRef.current = true;
      void recordPracticeSession({
        module: "drill",
        activityType: type,
        skill: drills[0]?.skill ?? null,
        source: drills[0]?.source ?? null,
        label: `${label} drill`,
        correct: live.correct,
        total: live.total,
        incomplete: true,
        keepalive: true,
        drillIds: live.drillIds,
        details: { perDrill: live.perDrill },
      });
    };
    window.addEventListener("pagehide", flushPartial);
    return () => {
      window.removeEventListener("pagehide", flushPartial);
      flushPartial();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const container = panesContainerRef.current;
    if (!container) return;
    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect();
      const raw = ((clientX - rect.left) / rect.width) * 100;
      setLeftPercent(Math.min(75, Math.max(25, raw)));
    };
    const onMove = (e: MouseEvent) => update(e.clientX);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) update(e.touches[0].clientX);
    };
    const stop = () => setIsDragging(false);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", stop);
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", stop);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", stop);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", stop);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  // Completion screen is now handled as an overlay modal

  // Active drill (either pre-submit or in review mode).
  const parsedRange =
    parseGroupRange(current.group.range) ??
    ([1, Math.max(1, current.group.items?.length ?? 1)] as [number, number]);
  const currentScore = perDrillScores[currentIndex];
  // Per-drill remark shown on the card once this drill is submitted.
  const currentRemark =
    isSubmitted && currentScore?.scored
      ? drillRemark(currentScore.correct, currentScore.total)
      : null;

  // Submit is only enabled once every fillable question is answered.
  const curAnswers = answers[currentIndex] ?? {};
  const expectedNums = expectedQuestionNumbers(current.group);
  let answeredCount = 0;
  for (const q of expectedNums) {
    if (isAnswered(curAnswers[q])) answeredCount += 1;
  }
  const allAnswered = expectedNums.length > 0 && answeredCount >= expectedNums.length;
  const fontZoom = fontSize === "sm" ? 0.9 : fontSize === "lg" ? 1.2 : 1;
  const rightPercent = 100 - leftPercent;
  const [rangeLo, rangeHi] = parsedRange;
  const candidateId = candidateIdFrom(current.id);
  const reviewKeysForDrill = reviewKeys[currentIndex] ?? {};

  if (!current) {
    return null;
  }

  return (
    <>
      {current.skill === "listening" && current.listening ? (
        <ListeningExam
          label={label}
          drill={current}
          index={currentIndex}
          total={drills.length}
          isLast={isLast}
          answers={curAnswers}
          onAnswer={handleAnswer}
          submitted={isSubmitted}
          allAnswered={allAnswered}
          score={currentScore}
          onSubmit={() => void submitCurrent()}
          onNext={goNext}
          onPrevDrill={goPrevDrill}
          onSeeResults={() => setShowCompletionModal(true)}
          questionType={type}
          correctAnswers={reviewKeys[currentIndex] ?? {}}
          reviewTranscript={reviewTranscripts[currentIndex]}
          answerTimings={answerTimings[currentIndex]}
          submitting={submitting}
          backHref={backHref}
        />
      ) : (
      <div className="h-screen w-screen min-[901px]:-ml-[180px]">
        <CdExamShell
          candidateId={candidateId}
          status={
            drills.length > 1
              ? `Drill ${currentIndex + 1} of ${drills.length}`
              : label
          }
          backHref={backHref}
          backLabel="Exit drill"
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          fontScale={fontSize}
          onFontScale={setFontSize}
          fontFamily={fontFamily}
          onFontFamily={setFontFamily}
          notesKey={`drill:${current.id}`}
          menuExtra={
            <CdMenuSegment
              label="Pane split"
              value={String(Math.round(leftPercent))}
              options={[
                { value: "40", node: "40/60" },
                { value: "50", node: "50/50" },
                { value: "60", node: "60/40" },
              ]}
              onChange={(v) => setLeftPercent(Number(v))}
            />
          }
        >
          <CdPartBanner
            title={drills.length > 1 ? `Drill ${currentIndex + 1}` : "Part 1"}
            description={
              <>
                Read the text and answer questions {rangeLo}&ndash;{rangeHi}.
              </>
            }
          />

          <div
            ref={panesContainerRef}
            className="flex-1 flex overflow-hidden relative bg-white"
          >
            {current.passage ? (
              <div
                ref={passagePaneRef}
                style={{ width: `${leftPercent}%` }}
                onMouseUp={hl.onMouseUp}
                className={cn(
                  "flex flex-col h-full relative overflow-y-auto",
                  !isDragging && "transition-[width] duration-150",
                )}
              >
                <HighlightControls api={hl} />

                <div style={{ zoom: fontZoom }} className={cn("px-4 py-5", fontFamily === "serif" && "font-serif")}>
                  <section className="space-y-[14px]">
                    <header className="space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <h1 className="text-[19px] font-bold leading-[24px] text-black">
                          {current.passage.title}
                        </h1>
                        {autoEvidenceTerms && autoEvidenceTerms.length > 0 && (
                          <button
                            onClick={() =>
                              setPassageHighlight(passageHighlight ? null : autoEvidenceTerms)
                            }
                            className="shrink-0 mt-1 flex items-center gap-1.5 text-[13px] text-[#767676] hover:text-black"
                          >
                            {passageHighlight ? (
                              <><EyeOff className="w-3.5 h-3.5" /> Hide evidence</>
                            ) : (
                              <><Eye className="w-3.5 h-3.5" /> Show evidence</>
                            )}
                          </button>
                        )}
                      </div>
                      {current.passage.subtitle && (
                        <p className="text-[16px] italic leading-[22px] text-black whitespace-pre-line">
                          {current.passage.subtitle}
                        </p>
                      )}
                      {explainNote && (
                        <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] leading-[19px] text-amber-900">
                          {explainNote}
                        </p>
                      )}
                    </header>

                    <div className="space-y-[14px]">
                      {current.passage.paragraphs.map((para, idx) => {
                        const paraId = `drill-${currentIndex}-p-${idx}`;
                        if (para.spacer) {
                          return <div key={paraId} className="h-5" aria-hidden />;
                        }
                        const labelHeading =
                          para.label && para.label.length > 2 ? para.label : null;
                        const letterLabel =
                          para.label && para.label.length <= 2 ? para.label : null;
                        const raw = para.text ?? "";
                        const nl = raw.indexOf("\n");
                        let inlineHeading: string | null = null;
                        let bodyText = raw;
                        if (
                          layout.passage.inlineSectionHeadings &&
                          !labelHeading &&
                          nl > 0
                        ) {
                          const first = raw.slice(0, nl).trim();
                          const rest = raw.slice(nl + 1).replace(/^\n+/, "").trimStart();
                          if (
                            rest &&
                            first.length >= 2 &&
                            first.length <= 80 &&
                            !/[.!?:;,]$/.test(first) &&
                            first.split(/\s+/).length <= 12 &&
                            /^[A-Za-zÀ-ÖØ-öø-ÿ“"']/.test(first)
                          ) {
                            inlineHeading = first;
                            bodyText = rest;
                          }
                        }
                        const sectionHeading = labelHeading ?? inlineHeading;
                        if (labelHeading) bodyText = raw;
                        const bodyBlocks = (bodyText || "")
                          .replace(/\r\n/g, "\n")
                          .trim()
                          .split(/\n\s*\n+/)
                          .map((b) => b.replace(/\n+/g, " ").replace(/ {2,}/g, " ").trim())
                          .filter(Boolean);
                        const usesLetterLabels = current.passage!.paragraphs.some(
                          (p) => !!p.label && p.label.trim().length > 0 && p.label.trim().length <= 2,
                        );
                        if (bodyBlocks.length <= 1) {
                          const only = bodyBlocks[0] ?? "";
                          return (
                            <div
                              key={paraId}
                              className={
                                sectionHeading ? "flex flex-col gap-1.5" : "flex gap-3"
                              }
                            >
                              {sectionHeading ? (
                                <p className="text-[16px] font-bold leading-[23px] text-black">
                                  {sectionHeading}
                                </p>
                              ) : letterLabel ? (
                                <span className="shrink-0 w-6 flex items-start justify-start font-bold text-black text-[16px] leading-[23px]">
                                  {letterLabel}
                                </span>
                              ) : usesLetterLabels ? (
                                <span className="shrink-0 w-6 h-6" aria-hidden />
                              ) : null}
                              {only ? (
                                <p
                                  data-hl-block={paraId}
                                  className="flex-1 text-[16px] leading-[23px] text-black"
                                >
                                  {passageHighlight
                                    ? highlightPassageText(only, passageHighlight)
                                    : hl.renderBlock(only, paraId)}
                                </p>
                              ) : null}
                            </div>
                          );
                        }
                        return (
                          <div key={paraId} className="space-y-[14px]">
                            {bodyBlocks.map((block, bIdx) => {
                              const showHeading = bIdx === 0 && sectionHeading;
                              const showLetter = bIdx === 0 && letterLabel;
                              const showGutter =
                                !showHeading && usesLetterLabels && !showLetter;
                              return (
                                <div
                                  key={`${paraId}-b${bIdx}`}
                                  className={
                                    showHeading ? "flex flex-col gap-1.5" : "flex gap-3"
                                  }
                                >
                                  {showHeading ? (
                                    <p className="text-[16px] font-bold leading-[23px] text-black">
                                      {sectionHeading}
                                    </p>
                                  ) : showLetter ? (
                                    <span className="shrink-0 w-6 flex items-start justify-start font-bold text-black text-[16px] leading-[23px]">
                                      {letterLabel}
                                    </span>
                                  ) : showGutter ? (
                                    <span className="shrink-0 w-6 h-6" aria-hidden />
                                  ) : null}
                                  <p
                                    data-hl-block={`${paraId}-b${bIdx}`}
                                    className="flex-1 text-[16px] leading-[23px] text-black"
                                  >
                                    {passageHighlight
                                      ? highlightPassageText(block, passageHighlight)
                                      : hl.renderBlock(block, `${paraId}-b${bIdx}`)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>

                    {formatSource(current.source) ? (
                      <p className="pt-4 text-[13px] italic text-[#767676]">
                        {formatSource(current.source)}
                      </p>
                    ) : null}
                  </section>
                </div>
              </div>
            ) : null}

            {current.passage ? (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-valuenow={Math.round(leftPercent)}
                aria-valuemin={25}
                aria-valuemax={75}
                tabIndex={0}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDoubleClick={() => setLeftPercent(50)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") setLeftPercent((p) => Math.max(25, p - 2));
                  else if (e.key === "ArrowRight") setLeftPercent((p) => Math.min(75, p + 2));
                  else if (e.key === "Home") setLeftPercent(25);
                  else if (e.key === "End") setLeftPercent(75);
                }}
                className={cn(
                  "relative w-px bg-[#767676] group cursor-col-resize select-none shrink-0 focus:outline-none",
                  isDragging && "bg-[#568cc3]",
                )}
                title="Drag to resize · double-click to reset · arrow keys to nudge"
              >
                <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
                <span
                  className={cn(
                    "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center border bg-white text-[13px] leading-none transition-colors",
                    isDragging
                      ? "border-[#568cc3] text-[#568cc3]"
                      : "border-[#767676] text-black group-hover:bg-[#e9e9e9]",
                  )}
                  aria-hidden
                >
                  ⟷
                </span>
              </div>
            ) : null}

            <div
              ref={questionsRef}
              style={{ width: current.passage ? `${rightPercent}%` : "100%" }}
              className={cn(
                "relative h-full min-h-0 overflow-y-auto",
                !isDragging && "transition-[width] duration-150",
              )}
            >
              <div
                style={{ zoom: fontZoom }}
                className={cn(
                  "space-y-8 py-5 pl-[18px] pr-6 pb-24",
                  fontFamily === "serif" && "font-serif",
                )}
              >
                {currentRemark && currentScore && (
                  <div className="border border-[#d5d5d5] bg-[#f1f2ed] px-4 py-3">
                    <p className="text-[15px] font-bold leading-[18px] text-black">
                      {currentRemark.title} · {currentScore.correct}/{currentScore.total}
                    </p>
                    <p className="mt-1 text-[14px] leading-[20px] text-[#333333]">
                      {currentRemark.message}
                    </p>
                  </div>
                )}
                <CdQuestions
                  key={`${currentIndex}-${type}`}
                  group={current.group}
                  answers={curAnswers}
                  onAnswer={handleAnswer}
                  markedQuestions={markedQuestions}
                  onToggleMark={toggleMark}
                  activeQuestion={activeQuestion}
                  setActiveQuestion={setActiveQuestion}
                  registerQuestionRef={registerQuestionRef}
                  submitted={isSubmitted}
                  correctAnswers={reviewKeysForDrill}
                  paragraphLabels={paragraphLabels}
                  onExplainRequest={isSubmitted ? handleExplainRequest : undefined}
                  mapImageUrl={
                    current.group.imageUrl
                      ? resolveCambridgeAsset(current.group.imageUrl)
                      : undefined
                  }
                  adminSlotId={slotIdForDrill(current)}
                  layout={layout}
                  module="reading"
                />
              </div>
            </div>
          </div>

          <CdExamNav
            parts={[
              {
                number: 1,
                label: drills.length > 1 ? `Drill ${currentIndex + 1}` : "Part 1",
                range: parsedRange,
              },
            ]}
            activePart={1}
            activeQuestion={activeQuestion}
            answers={curAnswers}
            marked={markedQuestions}
            submitted={isSubmitted}
            isCorrect={(q) => isAnswerCorrect(curAnswers[q], reviewKeysForDrill[q])}
            onJumpToPart={() => scrollToQuestion(rangeLo)}
            onJumpToQuestion={scrollToQuestion}
            onPrev={() => {
              if (activeQuestion > rangeLo) scrollToQuestion(activeQuestion - 1);
              else goPrevDrill();
            }}
            onNext={() => {
              if (activeQuestion < rangeHi) scrollToQuestion(activeQuestion + 1);
              else if (isSubmitted && !isLast) goNext();
            }}
            prevDisabled={currentIndex === 0 && activeQuestion === rangeLo}
            nextDisabled={
              isSubmitted
                ? isLast && activeQuestion === rangeHi
                : activeQuestion === rangeHi
            }
            review={
              !isSubmitted
                ? {
                    label: submitting ? "Scoring…" : "Submit",
                    onClick: () => {
                      if (!allAnswered) return;
                      void submitCurrent();
                    },
                    loading: submitting,
                    disabled: !allAnswered,
                  }
                : isLast
                  ? {
                      label: "Results",
                      onClick: () => setShowCompletionModal(true),
                      done: true,
                    }
                  : {
                      label: "Next",
                      onClick: goNext,
                      icon: <ArrowRight size={16} strokeWidth={3.2} />,
                    }
            }
          />

          <CdScoringVeil open={submitting} />
        </CdExamShell>
      </div>
      )}

      {showCompletionModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[3px] animate-in fade-in duration-150"
            onClick={() => setShowCompletionModal(false)}
          />
          <div className="relative z-10 w-full max-w-xl rounded-2xl border border-border dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_24px_80px_rgba(0,0,0,0.18)] p-6 sm:p-7 space-y-6 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-brand-primary mb-1">
                <Sparkles className="h-4 w-4" />
                <span className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/90">
                  {label} · complete
                </span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                {remark.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                {remark.message}
              </p>
            </div>

            {/* Type-specific next step so practice compounds into improvement */}
            <div className="rounded-lg border border-brand-primary/15 bg-brand-surface/60 px-4 py-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-brand-primary/80">
                How to improve on {label}
              </p>
              <p className="text-xs text-foreground/90 leading-relaxed">
                {improveNudge}
              </p>
            </div>

            {/* Summary */}
            <div className="space-y-4">
              <div className="flex items-stretch gap-3">
                <div className="flex w-28 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-primary py-4 text-white shadow-lg shadow-brand-primary/25">
                  <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                    Accuracy
                  </span>
                  <span className="mt-0.5 text-3xl font-bold font-mono">
                    {totals.total === 0
                      ? "0%"
                      : `${Math.round((totals.correct / totals.total) * 100)}%`}
                  </span>
                </div>
                <div className="flex w-28 shrink-0 flex-col items-center justify-center rounded-xl border border-brand-primary/15 bg-brand-surface py-4">
                  <span className="text-[11px] font-mono uppercase text-brand-primary/70">
                    Correct
                  </span>
                  <span className="mt-0.5 text-3xl font-bold text-brand-primary font-mono">
                    {totals.correct}/{totals.total}
                  </span>
                </div>
                <div className="flex-1 space-y-1 self-center text-xs text-muted-foreground">
                  <p>
                    <strong className="text-foreground font-semibold">
                      {drills.length}
                    </strong>{" "}
                    drill{drills.length === 1 ? "" : "s"} completed.
                  </p>
                  <p>
                    One question type, focused practice — that&apos;s how the
                    6.5→7.5 gap closes.
                  </p>
                </div>
              </div>

              {pace && (
                <div
                  className={cn(
                    "rounded-lg border px-4 py-3 space-y-1",
                    pace.level === "slow"
                      ? "border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/30"
                      : "border-emerald-300 bg-emerald-50 dark:border-emerald-700/50 dark:bg-emerald-950/30",
                  )}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Pace
                  </p>
                  <p className="text-sm font-semibold text-foreground">{pace.headline}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{pace.detail}</p>
                </div>
              )}

              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-brand-primary transition-all"
                  style={{
                    width: `${totals.total === 0 ? 0 : Math.round((totals.correct / totals.total) * 100)}%`,
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xsmall uppercase font-bold tracking-widest text-muted-foreground">
                  Per-drill breakdown
                </h4>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {perDrillScores.map((s, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1 font-mono"
                    >
                      <span className="text-muted-foreground">
                        Drill {idx + 1}
                      </span>
                      <span className="text-foreground font-semibold">
                        {s.correct}/{s.total}
                      </span>
                      {secondsPerDrill[idx] !== undefined && (
                        <span className="text-muted-foreground/70">
                          {formatDuration(secondsPerDrill[idx])}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border">
              <Button
                variant="outline"
                onClick={() => setShowCompletionModal(false)}
                className="text-xs font-semibold px-4 py-2 hover:border-brand-primary/40 hover:bg-brand-surface hover:text-brand-wine"
              >
                Review answers
              </Button>
              <Link href={backHref}>
                <Button
                  variant="outline"
                  className="text-xs font-semibold px-4 py-2 hover:border-brand-primary/40 hover:bg-brand-surface hover:text-brand-wine"
                >
                  All drills
                </Button>
              </Link>
              <Button
                onClick={() => {
                  setShowCompletionModal(false);
                  reset();
                }}
                className="text-xs font-semibold px-4 py-2 bg-brand-primary text-white hover:bg-brand-wine"
              >
                <RefreshCcw className="h-3.5 w-3.5 mr-1" />
                Try again
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
