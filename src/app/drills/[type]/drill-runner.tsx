"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  RefreshCcw,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  X,
} from "lucide-react";

import { CARD_CHIP } from "@/components/ProPaywall";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { QuestionType } from "@/data/cambridge/types";
import {
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import { CdQuestions } from "@/app/tests/(exam)/cd-questions";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotIdForDrill } from "@/data/cambridge/asset-slots";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";
import { parsePackFromPath } from "@/lib/pro/access";
import { ListeningExam } from "./listening-exam-view";

import { recordPracticeSession } from "@/lib/activity/record";

import type { Drill, DrillDifficulty } from "@/data/drills/types";
import { DRILL_SKILL_STORAGE_KEY } from "@/data/drills/constants";
import { typeImproveNudge } from "@/data/drills/type-coaching";
import { drillRemark } from "@/lib/drill-remark";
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
 * Strip inline markup (`**bold**`, `_italic_`) from passage text → display
 * string plus styled ranges in display coordinates. Mirrors the exam passage
 * renderer so reading drills show emphasis consistently; rendering off the
 * display string keeps highlight text-matching working (no markers in the DOM).
 */
function stripMarkers(raw: string): {
  display: string;
  bold: Array<[number, number]>;
  italic: Array<[number, number]>;
} {
  const bold: Array<[number, number]> = [];
  const italic: Array<[number, number]> = [];
  let display = "";
  let last = 0;
  const re = /\*\*([\s\S]+?)\*\*|_([\s\S]+?)_/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    display += raw.slice(last, m.index);
    const start = display.length;
    const content = m[1] !== undefined ? m[1] : (m[2] as string);
    display += content;
    (m[1] !== undefined ? bold : italic).push([start, display.length]);
    last = re.lastIndex;
  }
  display += raw.slice(last);
  return { display, bold, italic };
}

interface Highlight {
  id: string;
  text: string;
  color: "yellow" | "crimson" | "teal";
  paragraphId: string;
  note?: string;
}

function highlightPassageText(text: string, terms: string | string[]): React.ReactNode {
  const termList = (Array.isArray(terms) ? terms : [terms]).filter(Boolean);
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

/**
 * Difficulty is a three-step state, so it reads as coloured text on the bare
 * card — the filled-and-bordered pills this replaced stacked a third boxed
 * element next to the Pro and Free badges.
 */
const DIFFICULTY_CHIP: Record<DrillDifficulty, string> = {
  easy: "border-transparent bg-transparent text-emerald-600 uppercase",
  medium: "border-transparent bg-transparent text-amber-600 uppercase",
  hard: "border-transparent bg-transparent text-rose-600 uppercase",
};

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
  if (v == null) return false;
  return Array.isArray(v) ? v.length > 0 : String(v).trim() !== "";
}

/**
 * Single-pane, no-timer drill UX. Intentionally different from the exam
 * shell — this is practice, not assessment.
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
  const [submitted, setSubmitted] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  // Which listening drills have their transcript revealed (per index).
  const [openTranscripts, setOpenTranscripts] = useState<Set<number>>(new Set());
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  // Guards the one-time session log on completion (see effect below).
  const hasRecordedRef = useRef(false);
  // Passage term to highlight when user opens an answer explanation.
  const [passageHighlight, setPassageHighlight] = useState<string | string[] | null>(null);
  // Auto-evidence terms computed on submission (stored so user can re-show after hiding).
  const [autoEvidenceTerms, setAutoEvidenceTerms] = useState<string[] | null>(null);
  const passagePaneRef = useRef<HTMLElement | null>(null);

  // User-driven highlights (multi-color, with optional notes)
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [selectedText, setSelectedText] = useState("");
  const [selectedParagraphId, setSelectedParagraphId] = useState("");
  const [selectionCoordinates, setSelectionCoordinates] = useState<{ x: number; y: number } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [clickedHighlight, setClickedHighlight] = useState<{
    highlight: Highlight;
    x: number;
    y: number;
  } | null>(null);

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
    if (qNum === null) { setPassageHighlight(null); return; }
    const item = current?.group?.items?.find((i) => i.number === qNum);
    // 1. Authored evidence — best for MC, TFNG, YNGN, matching types.
    if (item?.evidence) { setPassageHighlight(item.evidence); return; }
    const correct = reviewKeys[currentIndex]?.[qNum];
    if (!correct) { setPassageHighlight(null); return; }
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
  const handleMouseUp = (e: React.MouseEvent, paragraphId: string) => {
    if (e.detail >= 2) {
      window.getSelection()?.removeAllRanges();
      setSelectionCoordinates(null);
      setSelectedText("");
      setSelectedParagraphId("");
      setClickedHighlight(null);
      return;
    }
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const text = selection.toString();
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const container = passagePaneRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        setSelectedText(text);
        setSelectedParagraphId(paragraphId);
        setNoteMode(false);
        setNoteInput("");
        setClickedHighlight(null);
        setSelectionCoordinates({
          x: Math.max(10, rect.left - containerRect.left + rect.width / 2 - 80),
          y: rect.top - containerRect.top + container.scrollTop - 48,
        });
      }
    } else {
      setSelectionCoordinates(null);
    }
  };

  const addHighlight = (color: "yellow" | "crimson" | "teal", noteText?: string) => {
    if (!selectedText.trim() || !selectedParagraphId) return;
    const newHl: Highlight = {
      id: Math.random().toString(36).substring(2, 9),
      text: selectedText,
      color,
      paragraphId: selectedParagraphId,
      note: noteText || undefined,
    };
    setHighlights((prev) => [...prev, newHl]);
    setSelectionCoordinates(null);
    setSelectedText("");
    setNoteMode(false);
    setNoteInput("");
    toast.success(noteText ? "Note saved." : "Highlighted.");
  };

  const clearHighlight = (id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  };

  const renderTextWithHighlights = (text: string, paragraphId: string) => {
    const { display, bold, italic } = stripMarkers(text);
    const inRange = (ranges: Array<[number, number]>, i: number) =>
      ranges.some(([s, e]) => i >= s && i < e);
    const renderSlice = (from: number, to: number): React.ReactNode => {
      if (to <= from) return null;
      const pts = new Set<number>([from, to]);
      for (const [s, e] of [...bold, ...italic]) {
        if (s > from && s < to) pts.add(s);
        if (e > from && e < to) pts.add(e);
      }
      const bounds = [...pts].sort((a, b) => a - b);
      const parts: React.ReactNode[] = [];
      for (let i = 0; i < bounds.length - 1; i++) {
        const a = bounds[i];
        const b = bounds[i + 1];
        let node: React.ReactNode = display.slice(a, b);
        if (inRange(italic, a)) node = <em>{node}</em>;
        if (inRange(bold, a)) {
          node = <strong className="font-bold text-foreground">{node}</strong>;
        }
        parts.push(<React.Fragment key={`slice-${a}`}>{node}</React.Fragment>);
      }
      return parts;
    };

    const pHighlights = highlights.filter((h) => h.paragraphId === paragraphId);
    if (pHighlights.length === 0) return <>{renderSlice(0, display.length)}</>;

    interface Segment { start: number; end: number; highlight: Highlight }
    const segments: Segment[] = [];
    pHighlights.forEach((hl) => {
      let index = display.indexOf(hl.text);
      while (index !== -1) {
        segments.push({ start: index, end: index + hl.text.length, highlight: hl });
        index = display.indexOf(hl.text, index + 1);
      }
    });
    segments.sort((a, b) => a.start - b.start);
    const nonOverlapping: Segment[] = [];
    let lastEnd = 0;
    for (const seg of segments) {
      if (seg.start >= lastEnd) {
        nonOverlapping.push(seg);
        lastEnd = seg.end;
      }
    }

    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let pushed = 0;
    const push = (node: React.ReactNode) => {
      nodes.push(<React.Fragment key={`hl-frag-${pushed++}`}>{node}</React.Fragment>);
    };
    nonOverlapping.forEach((seg, idx) => {
      if (seg.start > cursor) push(renderSlice(cursor, seg.start));
      let cls = "bg-amber-100 border-b-2 border-amber-400 cursor-pointer";
      if (seg.highlight.color === "crimson") cls = "bg-rose-100 border-b-2 border-rose-400 cursor-pointer";
      else if (seg.highlight.color === "teal") cls = "bg-emerald-100 border-b-2 border-emerald-400 cursor-pointer";
      push(
        <span
          key={`hl-${seg.highlight.id}-${idx}`}
          className={cls}
          onClick={(e) => {
            e.stopPropagation();
            const spanRect = e.currentTarget.getBoundingClientRect();
            const container = passagePaneRef.current;
            if (container) {
              const containerRect = container.getBoundingClientRect();
              setSelectionCoordinates(null);
              setClickedHighlight({
                highlight: seg.highlight,
                x: Math.max(10, spanRect.left - containerRect.left + spanRect.width / 2 - 100),
                y: spanRect.top - containerRect.top + container.scrollTop - 8,
              });
            }
          }}
        >
          {renderSlice(seg.start, seg.end)}
          {seg.highlight.note && (
            <span className="ml-0.5 inline-flex items-center">
              <StickyNote className="w-3 h-3 text-slate-600" />
            </span>
          )}
        </span>,
      );
      cursor = seg.end;
    });
    if (cursor < display.length) push(renderSlice(cursor, display.length));
    return <>{nodes}</>;
  };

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

  // Clear passage highlight and user highlights when moving to a different drill.
  useEffect(() => {
    setPassageHighlight(null);
    setAutoEvidenceTerms(null);
    setHighlights([]);
    setSelectionCoordinates(null);
    setClickedHighlight(null);
    setSelectedText("");
    setSelectedParagraphId("");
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

  // CdQuestions needs these but they're a no-op in the drill UX (no
  // marking-for-review, no question-strip nav, no per-question focus state).
  const noopMark = useCallback(() => {}, []);
  const noopActive = useCallback(() => {}, []);
  const noopRegister = useCallback(() => {}, []);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});
  const registerQuestionRef = useCallback(
    (qNum: number, el: HTMLElement | null) => {
      questionRefs.current[qNum] = el;
    },
    [],
  );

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
      setCurrentIndex((i) => i + 1);
    }
  }, [currentIndex, drills.length]);

  const reset = useCallback(() => {
    setAnswers({});
    setReviewKeys({});
    setServerScores({});
    setReviewTranscripts({});
    setSubmitted(new Set());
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
      details: {
        perDrill: perDrillScores.map((s) => ({
          correct: s.correct,
          total: s.total,
        })),
      },
    });
  }, [done, type, label, drills, totals, perDrillScores]);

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

  // Completion screen is now handled as an overlay modal

  // Active drill (either pre-submit or in review mode).
  const drillTotal = current.group.range[1] - current.group.range[0] + 1;
  const currentScore = perDrillScores[currentIndex];
  // Per-drill remark shown on the card once this drill is submitted.
  const currentRemark =
    isSubmitted && currentScore?.scored
      ? drillRemark(currentScore.correct, currentScore.total)
      : null;

  // Submit is only enabled once every question in the current drill is answered.
  const curAnswers = answers[currentIndex] ?? {};
  let answeredCount = 0;
  for (let q = current.group.range[0]; q <= current.group.range[1]; q++) {
    if (isAnswered(curAnswers[q])) answeredCount += 1;
  }
  const allAnswered = answeredCount >= drillTotal;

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
          onSeeResults={() => setShowCompletionModal(true)}
          transcriptOpen={openTranscripts.has(currentIndex)}
          onToggleTranscript={() =>
            setOpenTranscripts((prev) => {
              const next = new Set(prev);
              if (next.has(currentIndex)) next.delete(currentIndex);
              else next.add(currentIndex);
              return next;
            })
          }
          questionType={type}
          correctAnswers={reviewKeys[currentIndex] ?? {}}
          reviewTranscript={reviewTranscripts[currentIndex]}
          submitting={submitting}
          backHref={backHref}
        />
      ) : (
      <div className="h-screen w-screen bg-background text-foreground flex overflow-hidden min-[901px]:-ml-[180px]">
        <main className="flex-1 flex flex-col min-w-0">
          {/* ─── Compact top bar ─── */}
          <header className="border-b border-border/45 px-5 md:px-7 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0 bg-card/40">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              All drills
            </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="brandSurface" className="text-xsmall">
              <Target className="h-3 w-3" />
              {label}
            </Badge>
            {current.difficulty && (
              <Badge
                variant="outline"
                className={cn(CARD_CHIP, DIFFICULTY_CHIP[current.difficulty])}
              >
                {current.difficulty}
              </Badge>
            )}
            <span className="text-[11px] font-mono text-muted-foreground">
              {currentIndex + 1} / {drills.length}
            </span>
          </div>
        </header>

        {/* ─── Progress dots ─── */}
        <div className="border-b border-border/40 px-5 md:px-7 py-2.5 shrink-0 flex items-center gap-1.5">
          {drills.map((_, idx) => {
            const isCurrent = idx === currentIndex;
            const isDone = submitted.has(idx);
            return (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  isCurrent ? "w-8 bg-brand-primary" : "w-4",
                  !isCurrent && isDone && "bg-emerald-500/70",
                  !isCurrent && !isDone && "bg-border",
                )}
                aria-label={`Drill ${idx + 1}${isDone ? " (submitted)" : ""}`}
              />
            );
          })}
        </div>

        {/* ─── Split panes ─── */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Context (left, 60% on desktop, scrollable) */}
          {current.passage ? (
            <article ref={passagePaneRef} className="relative md:basis-3/5 md:max-w-[760px] overflow-y-auto px-5 md:px-8 py-6 md:py-8 md:border-r border-b md:border-b-0 border-border/45">
              {/* Selection menu */}
              {selectionCoordinates && (
                <div
                  className="absolute bg-white border border-slate-200 shadow-lg rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 z-40"
                  style={{ top: `${selectionCoordinates.y}px`, left: `${selectionCoordinates.x}px` }}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  {noteMode ? (
                    <>
                      <StickyNote className="w-3 h-3 text-slate-500 shrink-0" />
                      <input
                        autoFocus
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addHighlight("yellow", noteInput || undefined);
                          if (e.key === "Escape") { setNoteMode(false); setNoteInput(""); }
                        }}
                        placeholder="Type a note…"
                        className="text-[11px] w-40 border border-slate-200 rounded px-1.5 py-0.5 outline-none focus:border-slate-400 bg-white"
                      />
                      <span className="w-px h-4 bg-slate-200 shrink-0" />
                      <button onClick={() => addHighlight("yellow", noteInput || undefined)} className="w-4 h-4 rounded-full bg-amber-400 border border-amber-500 hover:scale-125 transition-transform shrink-0" title="Save as yellow" />
                      <button onClick={() => addHighlight("crimson", noteInput || undefined)} className="w-4 h-4 rounded-full bg-rose-400 border border-rose-500 hover:scale-125 transition-transform shrink-0" title="Save as red" />
                      <button onClick={() => addHighlight("teal", noteInput || undefined)} className="w-4 h-4 rounded-full bg-emerald-400 border border-emerald-500 hover:scale-125 transition-transform shrink-0" title="Save as teal" />
                      <button onClick={() => { setNoteMode(false); setNoteInput(""); }} className="ml-0.5 text-slate-400 hover:text-slate-700 transition-colors" title="Cancel">
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => addHighlight("yellow")} className="w-4 h-4 rounded-full bg-amber-400 border border-amber-500 hover:scale-125 transition-transform" title="Yellow highlight" />
                      <button onClick={() => addHighlight("crimson")} className="w-4 h-4 rounded-full bg-rose-400 border border-rose-500 hover:scale-125 transition-transform" title="Red highlight" />
                      <button onClick={() => addHighlight("teal")} className="w-4 h-4 rounded-full bg-emerald-400 border border-emerald-500 hover:scale-125 transition-transform" title="Teal highlight" />
                      <span className="w-px h-4 bg-slate-200" />
                      <button
                        onClick={() => setNoteMode(true)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 transition-colors"
                      >
                        <StickyNote className="w-3 h-3" />
                        Note
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Clicked-highlight popover */}
              {clickedHighlight && (
                <div
                  className="absolute bg-white border border-slate-200 shadow-lg rounded-lg z-40 min-w-[160px] max-w-[240px]"
                  style={{ top: `${clickedHighlight.y}px`, left: `${clickedHighlight.x}px` }}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  {clickedHighlight.highlight.note && (
                    <div className="px-3 pt-2.5 pb-2 border-b border-slate-100">
                      <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wider mb-1">Note</p>
                      <p className="text-xs text-slate-800 leading-snug">{clickedHighlight.highlight.note}</p>
                    </div>
                  )}
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <button
                      onClick={() => { clearHighlight(clickedHighlight.highlight.id); setClickedHighlight(null); }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-lg px-2 py-1 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                    <span className="w-px h-4 bg-slate-200 shrink-0" />
                    <button
                      onClick={() => setClickedHighlight(null)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                      title="Close"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              <header className="mb-6">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-serif text-2xl md:text-[26px] font-bold tracking-tight text-foreground leading-tight">
                    {current.passage.title}
                  </h2>
                  {autoEvidenceTerms && autoEvidenceTerms.length > 0 && (
                    <button
                      onClick={() =>
                        setPassageHighlight(passageHighlight ? null : autoEvidenceTerms)
                      }
                      className="shrink-0 mt-1 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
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
                  <p className="mt-1.5 text-sm italic text-muted-foreground leading-relaxed">
                    {current.passage.subtitle}
                  </p>
                )}
              </header>

              <div className="space-y-4">
                {current.passage.paragraphs.map((para, idx) => {
                  const paraId = `drill-${currentIndex}-p-${idx}`;
                  if (para.spacer) {
                    return <div key={paraId} className="h-5" aria-hidden />;
                  }
                  const labelHeading =
                    para.label && para.label.length > 2 ? para.label : null;
                  const letterLabel =
                    para.label && para.label.length <= 2 ? para.label : null;
                  // Inline first-line titles (gated by layout profile)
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
                  // Blank lines (`\n\n`) inside one stored para → separate blocks
                  // so admin/OCR open-space edits show as real paragraph breaks.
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
                        onMouseUp={(e) => handleMouseUp(e, paraId)}
                      >
                        {sectionHeading ? (
                          <p className="font-serif text-[15px] font-bold tracking-tight text-foreground leading-snug">
                            {sectionHeading}
                          </p>
                        ) : letterLabel ? (
                          <span className="shrink-0 w-6 h-6 flex items-center justify-center font-serif font-bold text-foreground text-sm">
                            {letterLabel}
                          </span>
                        ) : null}
                        {only ? (
                          <p className="flex-1 leading-[1.85] text-justify text-foreground/95 text-[15px]">
                            {passageHighlight
                              ? highlightPassageText(only, passageHighlight)
                              : renderTextWithHighlights(only, paraId)}
                          </p>
                        ) : null}
                      </div>
                    );
                  }
                  return (
                    <div key={paraId} className="space-y-4">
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
                            onMouseUp={(e) => handleMouseUp(e, paraId)}
                          >
                            {showHeading ? (
                              <p className="font-serif text-[15px] font-bold tracking-tight text-foreground leading-snug">
                                {sectionHeading}
                              </p>
                            ) : showLetter ? (
                              <span className="shrink-0 w-6 h-6 flex items-center justify-center font-serif font-bold text-foreground text-sm">
                                {letterLabel}
                              </span>
                            ) : showGutter ? (
                              <span className="shrink-0 w-6 h-6" aria-hidden />
                            ) : null}
                            <p className="flex-1 leading-[1.85] text-justify text-foreground/95 text-[15px]">
                              {passageHighlight
                                ? highlightPassageText(block, passageHighlight)
                                : renderTextWithHighlights(block, paraId)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* CC-BY attribution at the bottom of the passage */}
              <p className="mt-10 pt-4 border-t border-border/30 text-[11px] italic text-muted-foreground/55">
                {formatSource(current.source)}
              </p>
            </article>
          ) : null}

          {/* Questions (right, 40%, scrollable, sticky CTA) */}
          <section className="md:basis-2/5 flex-1 flex flex-col min-h-0 bg-secondary/15">
            <div className="flex-1 overflow-y-auto px-5 md:px-6 py-6">
              {currentRemark && currentScore && (
                <div className="mb-5 rounded-lg border border-brand-primary/20 bg-brand-primary/5 p-4 flex items-center gap-4">
                  <div className="flex flex-col items-center justify-center w-16 h-16 rounded-lg bg-card border border-border/60 shrink-0">
                    <span className="text-lg font-bold font-mono text-brand-primary leading-none">
                      {currentRemark.accuracy}%
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">
                      {currentScore.correct}/{currentScore.total}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{currentRemark.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{currentRemark.message}</p>
                  </div>
                </div>
              )}
              <CdQuestions
                key={`${currentIndex}-${type}`}
                group={current.group}
                answers={answers[currentIndex] ?? {}}
                onAnswer={handleAnswer}
                markedQuestions={{}}
                onToggleMark={noopMark}
                activeQuestion={current.group.range[0]}
                setActiveQuestion={noopActive}
                registerQuestionRef={
                  isSubmitted ? noopRegister : registerQuestionRef
                }
                submitted={isSubmitted}
                correctAnswers={reviewKeys[currentIndex] ?? {}}
                paragraphLabels={paragraphLabels}
                onExplainRequest={isSubmitted ? handleExplainRequest : undefined}
                mapImageUrl={
                  current.skill === "listening" && current.listening?.mapImageUrl
                    ? resolveCambridgeAsset(current.listening.mapImageUrl)
                    : current.group.imageUrl
                      ? resolveCambridgeAsset(current.group.imageUrl)
                      : undefined
                }
                adminSlotId={slotIdForDrill(current)}
                layout={layout}
                module={current.skill === "reading" ? "reading" : "listening"}
              />
            </div>

            {/* Sticky CTA pinned to the bottom of the question column */}
            <div className="border-t border-border/45 px-5 md:px-6 py-3 bg-card/80 backdrop-blur shrink-0 flex items-center justify-between gap-3">
              {!isSubmitted ? (
                <>
                  <p className="text-[11px] text-muted-foreground">
                    {answeredCount}/{drillTotal} answered
                  </p>
                  <Button
                    onClick={() => void submitCurrent()}
                    disabled={!allAnswered || submitting}
                    title={allAnswered ? undefined : "Answer every question to submit"}
                  >
                    {submitting ? "Scoring…" : "Submit"}
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-[11px] text-muted-foreground">
                    Drill {currentIndex + 1} reviewed
                  </p>
                  {isLast ? (
                    <Button
                      onClick={() => {
                        setShowCompletionModal(true);
                      }}
                      className="font-semibold"
                    >
                      See results
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Button onClick={goNext}>
                      Next drill
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </main>
      </div>
      )}

      {showCompletionModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[3px] animate-in fade-in duration-150"
            onClick={() => setShowCompletionModal(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_20px_60px_rgba(0,0,0,0.14)] p-6 space-y-6 animate-in zoom-in-95 duration-150">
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

            {/* Summary card */}
            <Card>
              <CardContent className="py-5 space-y-5">
                <div className="flex items-center gap-5">
                  <div className="flex flex-col items-center justify-center w-24 h-24 rounded-lg bg-brand-surface border border-brand-primary/15">
                    <span className="text-xsmall font-mono uppercase text-brand-primary/70">
                      Correct
                    </span>
                    <span className="text-2xl font-bold text-brand-primary font-mono">
                      {totals.correct}/{totals.total}
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center w-24 h-24 rounded-lg bg-brand-primary text-white">
                    <span className="text-xsmall font-mono uppercase opacity-80">
                      Accuracy
                    </span>
                    <span className="text-2xl font-bold font-mono">
                      {totals.total === 0
                        ? "0%"
                        : `${Math.round((totals.correct / totals.total) * 100)}%`}
                    </span>
                  </div>
                  <div className="flex-1 space-y-1 text-xs text-muted-foreground">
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
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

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
