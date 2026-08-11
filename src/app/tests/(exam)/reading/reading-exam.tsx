"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import { readingRawToBand as rawToBand } from "@/lib/ielts-bands";
import { StickyNote, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { useAuth } from "@/context/AuthContext";
import { markTestDone } from "@/lib/completed-tests";
import type { MockHooks } from "@/lib/mock-exam";
import {
  CdExamNav,
  CdExamShell,
  CdMenuSegment,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  ExamResultsDialog,
  candidateIdFrom,
  type CdNotice,
} from "@/components/exam";
import { useExamClock } from "@/components/exam/exam-clock";
import type {
  CambridgeTest,
  ReadingPassage,
} from "@/data/cambridge/types";

import { isAnswerCorrect, type AnswerValue } from "./reading-questions";
import { CdQuestions } from "../cd-questions";
import { slotId } from "@/data/cambridge/asset-slots";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";

interface ReadingExamProps {
  test: CambridgeTest;
  restrictToPart?: 1 | 2 | 3;
  /** Present when running inside a full-mock; suppresses review + hub exit. */
  mock?: MockHooks;
}

interface Highlight {
  id: string;
  text: string;
  color: "yellow" | "crimson" | "teal";
  paragraphId: string;
  note?: string;
}

/**
 * Strip inline markup from passage text — `**bold**` and `_italic_` — returning
 * the display string (markers removed) plus the styled ranges in display
 * coordinates. Rendering off the display string keeps highlight text-matching
 * working (the DOM/selection never contains markers). Unmatched markers are left
 * as literal text. Italic uses `_` so it never collides with bold's `**`.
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

/**
 * Many Cambridge extracts put a section subheading on the first line of a
 * paragraph, separated by `\n` (e.g. "The Old Master\\nLao-tzu…"). The HTML
 * paragraph collapses those newlines, so we pull a short title-like first
 * line out and render it bold above the body.
 */
function splitInlineSectionHeading(text: string): {
  heading: string | null;
  body: string;
} {
  const nl = text.indexOf("\n");
  if (nl <= 0) return { heading: null, body: text };
  const first = text.slice(0, nl).trim();
  const rest = text.slice(nl + 1).replace(/^\n+/, "").trimStart();
  if (!rest || first.length < 2 || first.length > 80) {
    return { heading: null, body: text };
  }
  // Body sentences end with punctuation; bare section titles do not.
  if (/[.!?:;,]$/.test(first)) return { heading: null, body: text };
  if (first.split(/\s+/).length > 12) return { heading: null, body: text };
  // Titles start with a letter / quote — skip list markers and bare numbers.
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ“"']/.test(first)) {
    return { heading: null, body: text };
  }
  return { heading: first, body: rest };
}

/**
 * Passage body text often stores real paragraph breaks as blank lines
 * (`\n\n`) inside one paragraph object — common in OCR/admin edits.
 * HTML collapses those newlines, so split into visual blocks.
 * Single newlines (soft wraps / inline headings already peeled off) become spaces.
 */
function splitBodyIntoBlocks(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  return normalized
    .split(/\n\s*\n+/)
    .map((block) => block.replace(/\n+/g, " ").replace(/ {2,}/g, " ").trim())
    .filter(Boolean);
}

export function ReadingExam({ test, restrictToPart, mock }: ReadingExamProps) {
  const testsHubHref = useTestsHubHref();
  const { user } = useAuth();
  const layout = useMemo(
    () => resolveLayoutProfile(test.bookId),
    [test.bookId],
  );
  const restrictedPassage: ReadingPassage | null = useMemo(() => {
    if (!restrictToPart) return null;
    return test.reading[restrictToPart - 1] ?? null;
  }, [restrictToPart, test.reading]);

  const inRangeStart = restrictedPassage ? restrictedPassage.questionRange[0] : 1;
  const inRangeEnd = restrictedPassage ? restrictedPassage.questionRange[1] : 40;
  const inRangeCount = inRangeEnd - inRangeStart + 1;
  const totalTime = restrictedPassage ? 1200 : 3600;

  const [isPaused, setIsPaused] = useState(false);
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeQuestion, setActiveQuestion] = useState(inRangeStart);

  // Real CBT behavior: only ONE passage (+ its questions) is on screen at a
  // time. Switching parts is a discrete page swap via the Part tabs at the
  // bottom, not a scroll between stacked passages. `visiblePassages` always
  // returns exactly one passage — either the restricted one (when ?part=N is
  // set) or the one containing `activeQuestion`.
  const visiblePassages: ReadingPassage[] = useMemo(() => {
    if (restrictedPassage) return [restrictedPassage];
    for (const passage of test.reading) {
      const [start, end] = passage.questionRange;
      if (activeQuestion >= start && activeQuestion <= end) return [passage];
    }
    return [test.reading[0]];
  }, [restrictedPassage, test.reading, activeQuestion]);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>({});

  // React Activity preserves state across /reading?part=2 ↔ /reading?part=3,
  // so we snap the active question to the start of the new restricted range
  // whenever the prop changes.
  useEffect(() => {
    setActiveQuestion(inRangeStart);
  }, [inRangeStart]);

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);

  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("sans");
  // Left pane width as a percentage of the panes container.
  // Driven by the drag handle on the divider; presets in the Settings popover
  // snap it to 50 / 40 / 60. Bounded 25–75 so neither pane can collapse.
  const [leftPercent, setLeftPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const panesContainerRef = useRef<HTMLDivElement>(null);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [notices, setNotices] = useState<CdNotice[]>([]);

  // Highlight selection state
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

  const passageRef = useRef<HTMLDivElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});
  const passageRefs = useRef<Record<number, HTMLElement | null>>({});

  // Timer — freeze while paused, submitting, or already submitted (no pause
  // UI during submit).
  //
  // The seconds deliberately live outside React state: only the header clock
  // subscribes, so a tick no longer re-renders the passage pane and all 40
  // questions. `onTick` / `onExpire` are read from refs inside the hook, so
  // referencing the callbacks defined further down is safe — neither can fire
  // before the first tick, a full second after mount.
  const clock = useExamClock({
    total: totalTime,
    paused: isPaused || submitted || submitting,
    onTick: (secondsLeft) => {
      if (secondsLeft <= 900) {
        pushNotice({ id: "t-15", tone: "info", text: "You have 15 minutes left." });
      }
      if (secondsLeft <= 300) {
        pushNotice({
          id: "t-5",
          tone: "warn",
          text: "You have 5 minutes left. Please check your answers.",
        });
      }
      if (secondsLeft <= 120) {
        pushNotice({ id: "t-2", tone: "danger", text: "You have 2 minutes left." });
      }
    },
    // Full-mock: auto-submit when the section clock expires, then advance.
    onExpire: () => {
      if (mock && !submitted && !submitting) void submitExam();
    },
  });

  /** Seconds spent so far — captured at submit, since the clock is not state. */
  const [timeUsedSeconds, setTimeUsedSeconds] = useState(0);

  // Answer key is empty during the exam (stripped server-side) and filled from
  // POST /api/exams/submit after the server scores the paper.
  const [correctAnswers, setCorrectAnswers] = useState<Record<number, AnswerValue>>({});

  const handleAnswer = useCallback((qNum: number, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [qNum]: value }));
  }, []);

  const toggleMark = useCallback((qNum: number) => {
    setMarkedQuestions((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  }, []);

  const registerQuestionRef = useCallback((qNum: number, el: HTMLElement | null) => {
    questionRefs.current[qNum] = el;
  }, []);

  const scrollToQuestion = useCallback((qNum: number) => {
    const targetPassage = test.reading.find((p) => {
      const [start, end] = p.questionRange;
      return qNum >= start && qNum <= end;
    });
    const switchingPart =
      !!targetPassage &&
      (activeQuestion < targetPassage.questionRange[0] ||
        activeQuestion > targetPassage.questionRange[1]);

    setActiveQuestion(qNum);

    // Cross-part jump is a page swap — panes remount for the new passage, so
    // pin both scrollers to the top. Same-part jumps scroll the question into
    // view inside the already-mounted pane.
    if (switchingPart) {
      requestAnimationFrame(() => {
        if (passageRef.current) passageRef.current.scrollTop = 0;
        if (questionsRef.current) questionsRef.current.scrollTop = 0;
      });
      return;
    }

    const el = questionRefs.current[qNum];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [test.reading, activeQuestion]);

  // Highlights — selection menu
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
      const container = passageRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        setSelectedText(text);
        setSelectedParagraphId(paragraphId);
        setNoteMode(false);
        setNoteInput("");
        setClickedHighlight(null);
        setSelectionCoordinates({
          x: Math.max(10, rect.left - containerRect.left + (rect.width / 2) - 80),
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
    // Passage bold: `**text**` (authoring markup from the admin editor) is
    // stripped to display text + bold ranges. We render off the display text so
    // highlight text-matching (which sees the rendered/selected string, no `**`)
    // keeps working, and bold ranges are applied inside each rendered slice.
    const { display, bold, italic } = stripMarkers(text);
    const inRange = (ranges: Array<[number, number]>, i: number) =>
      ranges.some(([s, e]) => i >= s && i < e);
    const renderSlice = (from: number, to: number): React.ReactNode => {
      if (to <= from) return null;
      // Split the slice at every bold/italic boundary so overlapping styles nest.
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
          node = (
            <strong className="font-bold text-slate-900 dark:text-slate-100">
              {node}
            </strong>
          );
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

    // Every pushed entry is wrapped in a keyed Fragment so React 19 doesn't
    // warn about un-keyed children when the array mixes raw strings (between
    // highlights) with keyed <span> elements.
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let pushed = 0;
    const push = (node: React.ReactNode) => {
      nodes.push(
        <React.Fragment key={`hl-frag-${pushed++}`}>{node}</React.Fragment>,
      );
    };
    nonOverlapping.forEach((seg, idx) => {
      if (seg.start > cursor) push(renderSlice(cursor, seg.start));
      let cls = "bg-amber-100 dark:bg-amber-950/30 border-b-2 border-amber-400 cursor-pointer";
      if (seg.highlight.color === "crimson") cls = "bg-rose-100 dark:bg-rose-950/30 border-b-2 border-rose-400 cursor-pointer";
      else if (seg.highlight.color === "teal") cls = "bg-emerald-100 dark:bg-emerald-950/30 border-b-2 border-emerald-400 cursor-pointer";
      push(
        <span
          key={`hl-${seg.highlight.id}-${idx}`}
          className={cls}
          onClick={(e) => {
            e.stopPropagation();
            const spanRect = e.currentTarget.getBoundingClientRect();
            const container = passageRef.current;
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
            <span className="ml-0.5 inline-flex items-center"><StickyNote className="w-3 h-3 text-slate-600" /></span>
          )}
        </span>,
      );
      cursor = seg.end;
    });
    if (cursor < display.length) push(renderSlice(cursor, display.length));
    return <>{nodes}</>;
  };

  // Stats
  const answeredCount = useMemo(() => {
    let count = 0;
    for (let i = inRangeStart; i <= inRangeEnd; i += 1) {
      const v = answers[i];
      if (v === undefined) continue;
      if (typeof v === "string" && v.trim().length === 0) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      count += 1;
    }
    return count;
  }, [answers, inRangeStart, inRangeEnd]);

  const submitExam = async () => {
    // Read the clock once here — it is not React state, so the results dialog
    // needs the elapsed time captured at submit rather than derived at render.
    const used = totalTime - clock.get();
    setTimeUsedSeconds(used);
    // Freeze the timer via `submitting` — never flip `isPaused` or the pause
    // overlay flashes before the results dialog opens.
    setSubmitting(true);
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          module: "reading",
          bookId: test.bookId,
          testNumber: test.testNumber,
          answers,
          restrictToPart: restrictedPassage?.number,
          durationSeconds: used,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Submit failed");

      const keyMap: Record<number, AnswerValue> = {};
      if (data.correctAnswers && typeof data.correctAnswers === "object") {
        for (const [k, v] of Object.entries(data.correctAnswers as Record<string, AnswerValue>)) {
          keyMap[Number(k)] = v;
        }
      }
      setCorrectAnswers(keyMap);
      setScore(typeof data.correct === "number" ? data.correct : 0);
      setSubmitted(true);
      // In a full mock there is no between-section review — report the band up
      // and let the runner advance. Otherwise open the standard results dialog.
      if (mock) {
        const correct = typeof data.correct === "number" ? data.correct : 0;
        const total = typeof data.total === "number" ? data.total : inRangeCount;
        const band = typeof data.band === "number" ? data.band : rawToBand(correct);
        mock.onComplete({ skill: "Reading", band, raw: correct, total });
      } else {
        setResultsOpen(true);
      }

      if (typeof data.sessionKey === "string") {
        markTestDone(data.sessionKey);
      } else {
        markTestDone(
          `reading:${test.bookId}/test-${test.testNumber}:${restrictedPassage ? `passage-${restrictedPassage.number}` : "full"}`,
        );
      }

      // Notify home dashboards (session already written server-side).
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("get9:session-recorded"));
      }

      const correct = typeof data.correct === "number" ? data.correct : 0;
      const total = typeof data.total === "number" ? data.total : inRangeCount;
      if (restrictedPassage) {
        const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
        toast.success(`Submitted — ${correct}/${total} correct (${pct}% accuracy)`);
      } else {
        const band =
          typeof data.band === "number" ? data.band : rawToBand(correct);
        toast.success(`Submitted — ${correct}/${total} correct (Band ${band.toFixed(1)})`);
      }
    } catch (e) {
      toast.error((e as Error).message || "Could not submit exam");
    } finally {
      setSubmitting(false);
    }
  };

  // Real drag-to-resize on the divider. We attach mousemove/mouseup to the
  // document while dragging so the cursor doesn't escape the handle. Touch
  // handling is included for tablets used in actual IELTS test centres.
  useEffect(() => {
    if (!isDragging) return;
    const container = panesContainerRef.current;
    if (!container) return;

    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect();
      const raw = ((clientX - rect.left) / rect.width) * 100;
      // Clamp 25–75 so neither pane collapses below a usable width.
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
    // Lock the cursor + disable text selection globally while dragging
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

  // Time warnings land in the header bell, the way the real player delivers
  // invigilator messages — no banner stealing height from the passage.
  const pushNotice = useCallback((notice: CdNotice) => {
    setNotices((prev) =>
      prev.some((n) => n.id === notice.id) ? prev : [notice, ...prev],
    );
  }, []);

  // Time warnings and expiry auto-submit are driven by the clock's onTick /
  // onExpire above — no timeLeft-dependent effects, so no per-second render.


  // Scale the whole reading pane with `zoom` — the question/passage renderers
  // set their own explicit text-* sizes, so a container text-* class wouldn't
  // cascade. `zoom` scales those fixed sizes (and spacing) uniformly.
  const fontZoom = fontSize === "sm" ? 0.9 : fontSize === "lg" ? 1.2 : 1;

  const rightPercent = 100 - leftPercent;

  const currentPassage: ReadingPassage = useMemo(() => {
    if (restrictedPassage) return restrictedPassage;
    for (const passage of test.reading) {
      const [start, end] = passage.questionRange;
      if (activeQuestion >= start && activeQuestion <= end) return passage;
    }
    return test.reading[0];
  }, [activeQuestion, test.reading, restrictedPassage]);

  // One ID per candidate, stable across every module — as on test day.
  const candidateId = useMemo(
    () => candidateIdFrom(user?.uid ?? "guest"),
    [user?.uid],
  );

  // Deduplicate labels — multiple paragraphs can share the same label (e.g.
  // section B spans 2 paras, C spans 3). Only the unique set is shown in the
  // matching_information dropdown.
  //
  // Memoised per passage rather than rebuilt inside the render loop: CdQuestions
  // is memo'd, and handing it a new array every render would re-render all 40
  // questions on every keystroke regardless.
  const paragraphLabelsByPassage = useMemo(() => {
    const map = new Map<number, string[] | undefined>();
    for (const passage of test.reading) {
      const labels = Array.from(
        new Set(
          passage.paragraphs
            .map((p) => p.label?.trim())
            .filter((l): l is string => !!l && l.length > 0),
        ),
      );
      map.set(passage.number, labels.length > 0 ? labels : undefined);
    }
    return map;
  }, [test.reading]);

  // Navigator lists every part on the rail (inactive ones collapse to
  // "x of n"); only the active part's passage + questions render above.
  const navParts = useMemo(
    () =>
      (restrictedPassage ? [restrictedPassage] : test.reading).map((p) => ({
        number: p.number,
        label: `Part ${p.number}`,
        range: p.questionRange,
      })),
    [restrictedPassage, test.reading],
  );

  return (
    <CdExamShell
      candidateId={candidateId}
      clock={clock}
      notices={notices}
      backHref={testsHubHref}
      onBack={mock?.onQuit}
      backLabel={mock ? "Quit mock" : "Exit test"}
      isPaused={isPaused}
      onTogglePause={() => setIsPaused((p) => !p)}
      pauseDisabled={submitted}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      fontScale={fontSize}
      onFontScale={setFontSize}
      fontFamily={fontFamily}
      onFontFamily={setFontFamily}
      notesKey={`reading:${test.bookId}:${test.testNumber}`}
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
        title={`Part ${currentPassage.number}`}
        description={
          <>
            Read the text and answer questions {currentPassage.questionRange[0]}
            &ndash;{currentPassage.questionRange[1]}.
          </>
        }
      />

      {/* MAIN — two panes with a draggable divider */}
      <div
        ref={panesContainerRef}
        className="flex-1 flex overflow-hidden relative bg-white"
      >
        {/* PASSAGE PANE */}
        <div
          ref={passageRef}
          style={{ width: `${leftPercent}%` }}
          className={cn(
            "flex flex-col h-full relative overflow-y-auto",
            !isDragging && "transition-[width] duration-150",
          )}
        >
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
                  className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-md px-2 py-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
                <span className="w-px h-4 bg-slate-200 shrink-0" />
                <button
                  onClick={() => setClickedHighlight(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-md transition-colors"
                  title="Close"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          <div style={{ zoom: fontZoom }} className={`px-4 py-5 ${fontFamily === "serif" ? "font-serif" : ""}`}>
            {visiblePassages.map((passage) => (
              <section
                key={passage.number}
                ref={(el) => { passageRefs.current[passage.number] = el; }}
                className="space-y-[14px]"
              >
                <header className="space-y-1">
                  <h1 className="text-[19px] font-bold leading-[24px] text-black">
                    {passage.title}
                  </h1>
                  {passage.subtitle && (
                    <p className="text-[16px] italic leading-[22px] text-black whitespace-pre-line">
                      {passage.subtitle}
                    </p>
                  )}
                </header>

                <div className="space-y-[14px]">
                  {passage.paragraphs.length === 0 ? (
                    <p className="text-[16px] italic text-[#767676]">
                      Passage text is not available for this section.
                    </p>
                  ) : (
                    (() => {
                      const visibleParas = passage.paragraphs.filter((para) => {
                        const t = para.text?.trim() ?? "";
                        // Strip OCR artifacts that leak into passage content from the PDF:
                        // exam-time instructions ("You should spend about…") and short
                        // page-header debris ("Test4", "READING", etc.).
                        if (/^(you|yoi)\s+shou[/l]?d?\s+spend\s+about/i.test(t)) return false;
                        if (t.length <= 8 && /^(test\s*\d+|reading|r\s*e\s*[a-z])/i.test(t)) return false;
                        return true;
                      });
                      // When the passage uses A/B/C… section letters (matching info),
                      // multi-paragraph sections only put the letter on the first
                      // para. Continuations must keep the same left gutter or the
                      // body text jumps left of the lettered lines (C18 P3 A/B/F).
                      const usesLetterLabels = visibleParas.some(
                        (p) => !!p.label && p.label.trim().length > 0 && p.label.trim().length <= 2,
                      );
                      // Track which letter labels we've already shown so multi-paragraph
                      // sections (e.g. B spans 2 paras, C spans 3) only display once.
                      const shownLabels = new Set<string>();
                      return visibleParas.map((para, idx) => {
                        const paraId = `p${passage.number}-${idx}`;
                        // Spacer paragraph → deliberate vertical gap between blocks.
                        if (para.spacer) {
                          return <div key={paraId} className="h-5" aria-hidden />;
                        }
                        // Explicit long labels are section headings; single-letter
                        // labels (A/B/C…) are paragraph markers for matching tasks.
                        // Treat empty-string labels as absent (legacy seed data).
                        const rawLabel = para.label?.trim() || null;
                        const labelHeading =
                          rawLabel && rawLabel.length > 2 ? rawLabel : null;
                        // Only show the letter label on the first occurrence (deduplicate).
                        const letterLabel =
                          rawLabel && rawLabel.length <= 2 && !shownLabels.has(rawLabel) ? rawLabel : null;
                        if (rawLabel && rawLabel.length <= 2) shownLabels.add(rawLabel);
                        const inline = layout.passage.inlineSectionHeadings
                          ? splitInlineSectionHeading(para.text ?? "")
                          : { heading: null as string | null, body: para.text ?? "" };
                        const sectionHeading = labelHeading ?? inline.heading;
                        const bodyText = labelHeading ? (para.text ?? "") : inline.body;
                        const bodyBlocks = splitBodyIntoBlocks(bodyText);
                        const needsLetterGutter =
                          !sectionHeading && usesLetterLabels && !letterLabel;
                        // Blank-line splits inside one stored para: first block
                        // keeps the letter/heading; later blocks use the gutter.
                        if (bodyBlocks.length <= 1) {
                          const only = bodyBlocks[0] ?? "";
                          return (
                            <div
                              key={paraId}
                              id={paraId}
                              onMouseUp={(e) => handleMouseUp(e, paraId)}
                              className={
                                sectionHeading
                                  ? "flex flex-col gap-1.5"
                                  : "flex gap-3"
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
                              ) : needsLetterGutter ? (
                                // Invisible spacer matching the letter column so
                                // continuation paragraphs of section A–F stay aligned.
                                <span
                                  className="shrink-0 w-6 h-6"
                                  aria-hidden
                                />
                              ) : null}
                              {only ? (
                                <p className="flex-1 text-[16px] leading-[23px] text-black">
                                  {renderTextWithHighlights(only, paraId)}
                                </p>
                              ) : null}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={paraId}
                            id={paraId}
                            className="space-y-[14px]"
                          >
                            {bodyBlocks.map((block, bIdx) => {
                              const blockId = `${paraId}-b${bIdx}`;
                              const showHeading = bIdx === 0 && sectionHeading;
                              const showLetter = bIdx === 0 && letterLabel;
                              const showGutter =
                                !showHeading &&
                                usesLetterLabels &&
                                !showLetter;
                              return (
                                <div
                                  key={blockId}
                                  onMouseUp={(e) => handleMouseUp(e, paraId)}
                                  className={
                                    showHeading
                                      ? "flex flex-col gap-1.5"
                                      : "flex gap-3"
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
                                    <span
                                      className="shrink-0 w-6 h-6"
                                      aria-hidden
                                    />
                                  ) : null}
                                  <p className="flex-1 text-[16px] leading-[23px] text-black">
                                    {renderTextWithHighlights(block, paraId)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      });
                    })()
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* DIVIDER — actually draggable */}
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
          {/* Wider invisible hit area on either side of the 1px divider line */}
          <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
          {/* The player's handle: a 28px square sitting on the rule, carrying a
              left-right arrow. Not a grip — that reads as a web splitter. */}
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

        {/* QUESTIONS PANE — one scroll region (same shape as the passage pane
            and listening). A nested flex-1 + overflow-y-auto under zoom used to
            invent phantom white space after short last groups (e.g. Q37–40). */}
        <div
          ref={questionsRef}
          style={{ width: `${rightPercent}%` }}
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
            {/* Question groups for the active passage only */}
            {visiblePassages.map((passage) => {
              const paraLabels = paragraphLabelsByPassage.get(passage.number);
              return (
                <div key={passage.number} className="space-y-8">
                  {passage.groups.map((group, gi) => (
                    <CdQuestions
                      key={`${passage.number}-${gi}`}
                      group={group}
                      answers={answers}
                      onAnswer={handleAnswer}
                      markedQuestions={markedQuestions}
                      onToggleMark={toggleMark}
                      activeQuestion={activeQuestion}
                      setActiveQuestion={setActiveQuestion}
                      registerQuestionRef={registerQuestionRef}
                      submitted={submitted}
                      correctAnswers={correctAnswers}
                      paragraphLabels={paraLabels}
                      adminSlotId={slotId(test.bookId, test.testNumber, "diagram", passage.number)}
                      layout={layout}
                      module="reading"
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* BOTTOM NAV — the test-day navigator: every part on one rail, the
          active one expanded into numbered blanks. */}
      <CdExamNav
        parts={navParts}
        activePart={currentPassage.number}
        activeQuestion={activeQuestion}
        answers={answers}
        marked={markedQuestions}
        submitted={submitted}
        isCorrect={(q) => isAnswerCorrect(answers[q], correctAnswers[q])}
        onJumpToPart={(n) => {
          const target = test.reading.find((p) => p.number === n);
          if (target) scrollToQuestion(target.questionRange[0]);
        }}
        onJumpToQuestion={scrollToQuestion}
        onPrev={() => {
          const [lo] = currentPassage.questionRange;
          if (activeQuestion > lo) {
            scrollToQuestion(activeQuestion - 1);
            return;
          }
          const prev = test.reading.find(
            (p) => p.number === currentPassage.number - 1,
          );
          if (prev && !restrictedPassage) scrollToQuestion(prev.questionRange[1]);
        }}
        onNext={() => {
          const [, hi] = currentPassage.questionRange;
          if (activeQuestion < hi) {
            scrollToQuestion(activeQuestion + 1);
            return;
          }
          const next = test.reading.find(
            (p) => p.number === currentPassage.number + 1,
          );
          if (next && !restrictedPassage) scrollToQuestion(next.questionRange[0]);
        }}
        prevDisabled={
          restrictedPassage
            ? activeQuestion === currentPassage.questionRange[0]
            : currentPassage.number === 1 &&
              activeQuestion === currentPassage.questionRange[0]
        }
        nextDisabled={
          restrictedPassage
            ? activeQuestion === currentPassage.questionRange[1]
            : currentPassage.number === test.reading.length &&
              activeQuestion === currentPassage.questionRange[1]
        }
        review={
          submitted
            ? { label: "Results", onClick: () => setResultsOpen(true), done: true }
            : {
                label: submitting ? "Marking…" : "Submit",
                onClick: () => setSubmitConfirmOpen(true),
                loading: submitting,
              }
        }
      />

      <CdPauseOverlay
        open={isPaused && !submitted && !submitting}
        clock={clock}
        onResume={() => setIsPaused(false)}
      />

      <CdScoringVeil open={submitting} />

      {/* Submit confirmation dialog */}
      <Dialog.Root open={submitConfirmOpen} onOpenChange={setSubmitConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none">
            <Dialog.Title className="text-base font-semibold tracking-tight">
              Submit test?
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {inRangeCount - answeredCount > 0 ? (
                <>
                  You have{" "}
                  <span className="font-semibold text-rose-600">
                    {inRangeCount - answeredCount}{" "}
                    {inRangeCount - answeredCount === 1 ? "question" : "questions"} unanswered
                  </span>
                  . This action cannot be undone.
                </>
              ) : (
                "All questions answered. This action cannot be undone."
              )}
            </Dialog.Description>
            {Object.values(markedQuestions).filter(Boolean).length > 0 && (
              <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {Object.values(markedQuestions).filter(Boolean).length} question
                {Object.values(markedQuestions).filter(Boolean).length > 1 ? "s" : ""} still flagged for review.
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setSubmitConfirmOpen(false)}
              >
                Go back
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  setSubmitConfirmOpen(false);
                  submitExam();
                }}
              >
                Submit
              </Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <ExamResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        title="Reading results"
        description={
          restrictedPassage
            ? `Single-passage practice (Passage ${restrictedPassage.number}) — band conversion requires the full test.`
            : "Academic Reading scoring — raw correct answers converted to an IELTS band."
        }
        score={score}
        total={restrictedPassage ? inRangeCount : 40}
        band={restrictedPassage || score === null ? null : rawToBand(score)}
        timeUsedSeconds={timeUsedSeconds}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        unansweredCount={inRangeCount - answeredCount}
        questionStart={inRangeStart}
        questionCount={inRangeCount}
        isCorrect={(qNum) => isAnswerCorrect(answers[qNum], correctAnswers[qNum])}
        onJumpToQuestion={scrollToQuestion}
        reviewLabel="Close & review answers"
      />
    </CdExamShell>
  );
}
