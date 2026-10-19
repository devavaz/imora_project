"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readingRawToBand as rawToBand } from "@/lib/ielts-bands";

import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { useAuth } from "@/context/AuthContext";
import type { MockHooks } from "@/lib/mock-exam";
import {
  CdExamNav,
  CdExamShell,
  CdMenuSegment,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  CdSubmitConfirm,
  CdStartGate,
  ExamResultsDialog,
  bookLabelFrom,
  candidateIdFrom,
  describeSavedAt,
  focusQuestion,
  hasAnswer,
  useExamDraft,
  useExamSubmission,
  useUnloadGuard,
  type CdNotice,
} from "@/components/exam";
import { reviewAnswers, type ExamReview } from "@/components/exam/use-exam-submission";
import { useExamClock } from "@/components/exam/exam-clock";
import { useExamStarted } from "@/components/exam/exam-started";
import {
  HighlightControls,
  usePassageHighlights,
} from "@/components/exam/passage-highlights";
import { useRangeHighlights } from "@/components/exam/range-highlights";
import type {
  CambridgeTest,
  ReadingPassage,
} from "@/data/cambridge/types";

import {
  ArrowCounterClockwise,
  Trash,
} from "@phosphor-icons/react";

import { isAnswerCorrect, type AnswerValue } from "./reading-questions";
import { CdImage, CdQuestions } from "../cd-questions";
import { slotId } from "@/data/cambridge/asset-slots";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";
import { splitBodyIntoBlocks } from "./passage-body-blocks";

interface ReadingExamProps {
  test: CambridgeTest;
  restrictToPart?: 1 | 2 | 3;
  /** Present when running inside a full-mock; suppresses review + hub exit. */
  mock?: MockHooks;
  /** Where "Exit test" leads, when the paper is not opened from the /tests hub (mini tests). */
  exitHref?: string;
  /** Results-card label, when the book id is not a printable book name (mini tests). */
  testLabel?: string;
  /** A finished attempt reopened from /progress: opens marked, with no clock or draft. */
  review?: ExamReview;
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

export function ReadingExam({ test, restrictToPart, mock, exitHref, testLabel, review }: ReadingExamProps) {
  const testsHubHref = useTestsHubHref();
  const { user } = useAuth();
  useExamStarted("reading", test.bookId, test.testNumber, restrictToPart, Boolean(mock), !review);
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

  // Declared before the clock: the clock freezes on `submitted`/`submitting`,
  // so it cannot be the thing this hook reads its elapsed time from.
  const exam = useExamSubmission({
    module: "reading",
    bookId: test.bookId,
    testNumber: test.testNumber,
    restrictTo: restrictedPassage?.number,
    inRangeCount,
    mock,
    review,
  });
  const { submitted, submitting, score, correctAnswers, timeUsedSeconds, sessionKey } = exam;

  const [isPaused, setIsPaused] = useState(false);
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeQuestion, setActiveQuestion] = useState(inRangeStart);

  /**
   * Crash recovery. A full paper is an hour of work living only in React state,
   * so answers, flags, position and the clock are mirrored to localStorage and
   * offered back on the next mount. Suppressed inside a full mock: the runner
   * owns that sitting end to end, and a half-finished section is not resumable.
   */
  const draftKey = mock || review
    ? null
    : `reading:${test.bookId}:${test.testNumber}:${restrictToPart ?? "full"}`;
  const [resumeOffer, setResumeOffer] = useState<{
    answers: Record<number, AnswerValue>;
    marked: Record<number, boolean>;
    activeQuestion: number;
    secondsLeft: number;
    savedAt: number;
  } | null>(null);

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
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>(() => reviewAnswers(review));
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>({});

  // React Activity preserves state across /reading?part=2 ↔ /reading?part=3,
  // so we snap the active question to the start of the new restricted range
  // whenever the prop changes.
  useEffect(() => {
    setActiveQuestion(inRangeStart);
  }, [inRangeStart]);

  const [resultsOpen, setResultsOpen] = useState(false);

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

  const passageRef = useRef<HTMLDivElement>(null);
  // User highlights — offsets into each `data-hl-block`, so a selection that
  // spans paragraphs, repeats elsewhere in the text, or overlaps an existing
  // highlight all behave.
  const hl = usePassageHighlights(passageRef, {
    boldClassName: "font-bold text-slate-900",
  });
  const questionsRef = useRef<HTMLDivElement>(null);
  // The questions are highlightable too — instructions, stems and options.
  const questionHl = useRangeHighlights(questionsRef);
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
    // The resume prompt covers the paper, so the clock must not run behind it.
    paused: isPaused || submitted || submitting || resumeOffer !== null,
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
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      focusQuestion(el);
    }
  }, [test.reading, activeQuestion]);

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

  const draft = useExamDraft<{
    answers: Record<number, AnswerValue>;
    marked: Record<number, boolean>;
    activeQuestion: number;
  }>(draftKey, () => {
    if (submitted || submitting || resumeOffer) return null;
    if (answeredCount === 0) return null; // nothing worth restoring yet
    return {
      answers,
      marked: markedQuestions,
      activeQuestion,
      secondsLeft: clock.get(),
    };
  });

  // A draft only becomes an offer once — `restored` is read at mount and then
  // stays put, so this cannot re-fire and stomp on live answers.
  useEffect(() => {
    if (!draft.restored) return;
    setResumeOffer({
      answers: draft.restored.answers ?? {},
      marked: draft.restored.marked ?? {},
      activeQuestion: draft.restored.activeQuestion ?? inRangeStart,
      secondsLeft: draft.restored.secondsLeft,
      savedAt: draft.restored.savedAt,
    });
  }, [draft.restored, inRangeStart]);

  // Write on every answer, flag or move. The hook throttles and re-reads the
  // clock at write time, so an idle stretch still saves an honest countdown.
  useEffect(() => {
    draft.save();
  }, [draft, answers, markedQuestions, activeQuestion]);

  // The draft survives a reload; it cannot survive the tab being closed while
  // the clock runs down, so still ask before leaving a paper in progress.
  useUnloadGuard(!mock && !submitted && !submitting && answeredCount > 0);

  const submitExam = useCallback(
    () => exam.submit(answers, totalTime - clock.get()),
    [exam, answers, totalTime, clock],
  );

  // Scored and recorded — the recovery copy has nothing left to recover, and
  // the results dialog opens off the same flag (a mock reviews at the end).
  //
  // The ref makes this fire on the transition rather than on the dependency
  // list: `submitted` stays true for the rest of the sitting, so any re-run
  // would reopen the dialog the moment the test taker closed it to review.
  const scoredRef = useRef(false);
  useEffect(() => {
    if (!submitted || scoredRef.current) return;
    scoredRef.current = true;
    draft.clear();
    if (!mock) setResultsOpen(true);
  }, [submitted, draft, mock]);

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

  // The score report's own slices of the paper. Separate from `navParts`
  // because the labels differ ("Passage 1", not "Part 1") and because the
  // report needs the question groups, which the navigator has no use for.
  const reportRuns = useMemo(
    () =>
      (restrictedPassage ? [restrictedPassage] : test.reading).map((p) => ({
        label: `Passage ${p.number}`,
        range: p.questionRange,
      })),
    [restrictedPassage, test.reading],
  );
  const reportGroups = useMemo(
    () =>
      (restrictedPassage ? [restrictedPassage] : test.reading).flatMap((p) =>
        p.groups.map((g) => ({ type: g.type, range: g.range })),
      ),
    [restrictedPassage, test.reading],
  );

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
      backHref={exitHref ?? testsHubHref}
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
        className="flex-1 flex overflow-hidden relative bg-white max-md:flex-col"
      >
        {/* PASSAGE PANE */}
        <div
          ref={passageRef}
          style={{ width: `${leftPercent}%` }}
          onMouseUp={hl.onMouseUp}
          className={cn(
            "flex flex-col h-full relative overflow-y-auto max-md:!h-[38%] max-md:!min-h-[160px] max-md:!w-full",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <HighlightControls api={hl} />

          <div style={{ zoom: fontZoom }} className={`px-4 py-5 tracking-[0.012em] ${fontFamily === "serif" ? "font-serif" : ""}`}>
            {visiblePassages.map((passage) => (
              <section
                key={passage.number}
                ref={(el) => { passageRefs.current[passage.number] = el; }}
                className="space-y-[26px]"
              >
                <header className="space-y-[6px]">
                  <h1 className="text-[22px] font-bold leading-[28px] tracking-[-0.01em] text-black">
                    {passage.title}
                  </h1>
                  {passage.subtitle && (
                    <p className="text-[16px] leading-[27px] text-black whitespace-pre-line">
                      {passage.subtitle}
                    </p>
                  )}
                </header>

                <div className="space-y-[22px]">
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
                        // A picture in the passage, in the passage's column.
                        if (para.imageUrl) {
                          return (
                            <figure key={paraId} id={paraId} className="mx-auto max-w-[560px] [&_img]:max-h-[360px] [&_img]:object-contain">
                              <CdImage url={para.imageUrl} alt={para.text || passage.title} />
                              {para.text ? (
                                <figcaption className="mt-1.5 text-[14px] leading-[20px] text-[#555]">
                                  {para.text}
                                </figcaption>
                              ) : null}
                            </figure>
                          );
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
                              className={
                                sectionHeading
                                  ? "flex flex-col gap-1.5"
                                  : "flex gap-3"
                              }
                            >
                              {sectionHeading ? (
                                <p className="text-[16px] font-bold leading-[27px] text-black">
                                  {sectionHeading}
                                </p>
                              ) : letterLabel ? (
                                <span className="shrink-0 w-6 flex items-start justify-start font-bold text-black text-[16px] leading-[27px]">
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
                                <p
                                  data-hl-block={paraId}
                                  className="flex-1 whitespace-pre-line text-[16px] leading-[27px] text-black"
                                >
                                  {hl.renderBlock(only, paraId)}
                                </p>
                              ) : null}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={paraId}
                            id={paraId}
                            className="space-y-[22px]"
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
                                  className={
                                    showHeading
                                      ? "flex flex-col gap-1.5"
                                      : "flex gap-3"
                                  }
                                >
                                  {showHeading ? (
                                    <p className="text-[16px] font-bold leading-[27px] text-black">
                                      {sectionHeading}
                                    </p>
                                  ) : showLetter ? (
                                    <span className="shrink-0 w-6 flex items-start justify-start font-bold text-black text-[16px] leading-[27px]">
                                      {letterLabel}
                                    </span>
                                  ) : showGutter ? (
                                    <span
                                      className="shrink-0 w-6 h-6"
                                      aria-hidden
                                    />
                                  ) : null}
                                  <p
                                    data-hl-block={blockId}
                                    className="flex-1 whitespace-pre-line text-[16px] leading-[27px] text-black"
                                  >
                                    {hl.renderBlock(block, blockId)}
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
            "relative w-px bg-[#767676] group cursor-col-resize select-none shrink-0 focus:outline-none max-md:h-px max-md:w-full max-md:cursor-row-resize",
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
              "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center border bg-white text-[13px] leading-none transition-colors max-md:hidden",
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
          {...questionHl.paneProps}
          className={cn(
            "relative h-full min-h-0 overflow-y-auto max-md:!h-auto max-md:!min-h-0 max-md:!w-full max-md:flex-1",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <HighlightControls api={questionHl} />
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
                    <div key={`${passage.number}-${gi}`} data-hl-block={`q-${passage.number}-${gi}`}>
                    <CdQuestions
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
                    </div>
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
        onToggleMark={toggleMark}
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

      {/* Recovery prompt. Restoring is never automatic — a day-old draft from a
          different sitting must not quietly overwrite a fresh start. */}
      <CdStartGate
        open={resumeOffer !== null}
        icon={<ArrowCounterClockwise className="h-6 w-6" />}
        title="Resume your test?"
        description={
          resumeOffer ? (
            <>
              We saved this paper {describeSavedAt(resumeOffer.savedAt)} with{" "}
              <strong>
                {Object.values(resumeOffer.answers).filter(hasAnswer).length}{" "}
                answered
              </strong>{" "}
              and {Math.floor(resumeOffer.secondsLeft / 60)} minutes left on the
              clock.
            </>
          ) : null
        }
        actionLabel="Resume test"
        onStart={() => {
          if (!resumeOffer) return;
          setAnswers(resumeOffer.answers);
          setMarkedQuestions(resumeOffer.marked);
          setActiveQuestion(resumeOffer.activeQuestion);
          clock.restore(resumeOffer.secondsLeft);
          setResumeOffer(null);
        }}
        secondaryAction={{
          label: "Start over",
          icon: <Trash className="h-3.5 w-3.5" />,
          onClick: () => {
            draft.clear();
            setResumeOffer(null);
          },
        }}
      />

      <CdScoringVeil open={submitting} />

      <CdSubmitConfirm
        open={submitConfirmOpen}
        unanswered={inRangeCount - answeredCount}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        onCancel={() => setSubmitConfirmOpen(false)}
        onConfirm={() => {
          setSubmitConfirmOpen(false);
          void submitExam();
        }}
      />

      <ExamResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        skill="reading"
        masthead="Imora · IELTS Academic practice"
        moduleLabel={
          restrictedPassage ? `Reading · Passage ${restrictedPassage.number}` : "Academic Reading"
        }
        testLabel={testLabel ?? `${bookLabelFrom(test.bookId)} · Test ${test.testNumber}`}
        candidateId={candidateId}
        noBandNote={
          restrictedPassage
            ? "A band is a conversion of the whole 40-question paper — a single passage cannot produce one."
            : undefined
        }
        score={score}
        total={restrictedPassage ? inRangeCount : 40}
        band={restrictedPassage || score === null ? null : rawToBand(score)}
        timeUsedSeconds={timeUsedSeconds}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        questionStart={inRangeStart}
        questionCount={inRangeCount}
        runs={reportRuns}
        groups={reportGroups}
        isCorrect={(qNum) => isAnswerCorrect(answers[qNum], correctAnswers[qNum])}
        hasAnswer={(qNum) => hasAnswer(answers[qNum])}
        onJumpToQuestion={scrollToQuestion}
        reviewLabel="Review answers"
        sessionKey={sessionKey}
      />
    </CdExamShell>
  );
}
