"use client";

import { useState, useEffect, useMemo, useRef, use } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  CaretLeft,
  CaretRight,
  Clock,
  Eye,
  EyeSlash,
  Flag,
  X,
  ListChecks,
  BookOpen,
  Calculator,
  BookBookmark,
  TextStrikethrough,
  CheckCircle,
  Warning,
  Coffee,
} from "@phosphor-icons/react";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, where } from "firebase/firestore";
import MathText from "@/components/math/MathText";
import Highlightable, { type Highlight } from "./Highlightable";
import Report from "./Report";
import { useProgressSaver } from "@/hooks/useProgressSaver";
import { gridInMatches } from "../questions/data";

const DesmosCalculator = dynamic(() => import("@/components/math/DesmosCalculator"), { ssr: false });
const MathReferenceSheet = dynamic(() => import("@/components/math/MathReferenceSheet"), { ssr: false });
import {
  type ExamQuestion,
  type ExamBank,
  type SectionKey,
  type Stage,
  MODULE_ORDER,
  SECTION_LABEL,
  SECTION_NUMBER,
  RW_TOPICS,
  splitRW,
  moduleLength,
  breakLength,
  routeDecision,
} from "./types";

/* ─── Helpers ─── */
function fmt(seconds: number) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

const emptyBank = (): ExamBank => ({
  rw: { 1: [], 2: [] },
  math: { 1: [], 2: [] },
});

/* ─── Page ─── */
export default function ExamPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string; dev?: string }>;
}) {
  const params = use(searchParams);
  const testId = params?.test ?? "practice-test-4";
  const dev = params?.dev === "1";

  const [bank, setBank] = useState<ExamBank>(emptyBank);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stage, setStage] = useState<Stage>({ kind: "intro" });
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [crossed, setCrossed] = useState<Record<number, string[]>>({});
  const [highlights, setHighlights] = useState<Record<number, Highlight[]>>({});

  const [timeLeft, setTimeLeft] = useState(0);
  const [hideClock, setHideClock] = useState(false);
  const [showNav, setShowNav] = useState(false);
  const [showDirections, setShowDirections] = useState(false);
  const [warned, setWarned] = useState(false);
  const [eliminator, setEliminator] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showRef, setShowRef] = useState(false);
  const [routes, setRoutes] = useState<{ rw?: "upper" | "lower"; math?: "upper" | "lower" }>({});

  const { saveSession } = useProgressSaver();
  const savedRef = useRef(false);

  const correctCount = (qs: ExamQuestion[]) =>
    qs.filter((qq) => {
      const a = answers[qq.id];
      if (a == null || a === "") return false;
      return qq.type === "grid-in" ? gridInMatches(a, qq.correct, qq.acceptedAnswers) : a === qq.correct;
    }).length;

  /* ── Load + group questions ── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const snap = await getDocs(
          query(collection(db, "practice_questions"), where("testId", "==", testId))
        );
        if (cancelled) return;
        const all = snap.docs.map((d) => d.data() as ExamQuestion);
        const grouped = emptyBank();
        for (const q of all) {
          const section: SectionKey = (RW_TOPICS as readonly string[]).includes(q.topic)
            ? "rw"
            : "math";
          const mod = q.module === 2 ? 2 : 1;
          grouped[section][mod].push(q);
        }
        (["rw", "math"] as SectionKey[]).forEach((sec) => {
          ([1, 2] as const).forEach((m) => grouped[sec][m].sort((a, b) => a.id - b.id));
        });
        if (
          grouped.rw[1].length === 0 &&
          grouped.rw[2].length === 0 &&
          grouped.math[1].length === 0 &&
          grouped.math[2].length === 0
        ) {
          setError(`No questions found for "${testId}".`);
        }
        setBank(grouped);
      } catch (e) {
        console.error("Failed to load exam:", e);
        if (!cancelled) setError("Could not load this test. Check your connection.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [testId]);

  /* ── Current module questions ── */
  const moduleQs: ExamQuestion[] = useMemo(() => {
    if (stage.kind !== "module" && stage.kind !== "review") return [];
    return bank[stage.section][stage.module];
  }, [bank, stage]);

  const q = stage.kind === "module" ? moduleQs[qIndex] ?? null : null;

  /* ── Timer: (re)start whenever we enter a module or break ── */
  const stageKey =
    stage.kind === "module"
      ? `m-${stage.section}-${stage.module}`
      : stage.kind === "break"
        ? "break"
        : "";

  useEffect(() => {
    if (stage.kind === "module") {
      setTimeLeft(moduleLength(stage.section, dev));
      setWarned(false);
    } else if (stage.kind === "break") {
      setTimeLeft(breakLength(dev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageKey]);

  useEffect(() => {
    if (stage.kind !== "module" && stage.kind !== "break") return;
    const id = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [stage.kind]);

  // 5-minute warning + auto-advance at zero.
  useEffect(() => {
    if (stage.kind === "module" && timeLeft === 300 && !warned) setWarned(true);
    if (timeLeft <= 0) {
      if (stage.kind === "module") advanceFromReview(stage.section, stage.module);
      else if (stage.kind === "break") advanceFromBreak();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, stage.kind]);

  // Persist a session summary once when the report is reached.
  useEffect(() => {
    if (stage.kind !== "report" || savedRef.current) return;
    savedRef.current = true;
    const all = [...bank.rw[1], ...bank.rw[2], ...bank.math[1], ...bank.math[2]];
    saveSession({
      mode: "exam",
      topic: "Full Test",
      total_questions: all.length,
      correct_count: correctCount(all),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.kind]);

  /* ── Transitions ── */
  function startExam() {
    setStage({ kind: "module", section: "rw", module: 1 });
    setQIndex(0);
  }

  function goToReview() {
    if (stage.kind !== "module") return;
    setStage({ kind: "review", section: stage.section, module: stage.module });
    setShowNav(false);
  }

  function advanceFromReview(section: SectionKey, module: 1 | 2) {
    // Record the adaptive routing decision when leaving a section's Module 1.
    if (module === 1) {
      const m1 = bank[section][1];
      setRoutes((r) => ({ ...r, [section]: routeDecision(correctCount(m1), m1.length) }));
    }
    const idx = MODULE_ORDER.findIndex((m) => m.section === section && m.module === module);
    const next = MODULE_ORDER[idx + 1];
    if (!next) {
      setStage({ kind: "report" });
      return;
    }
    if (section === "rw" && next.section === "math") {
      setStage({ kind: "break" });
      return;
    }
    setStage({ kind: "module", section: next.section, module: next.module });
    setQIndex(0);
  }

  function advanceFromBreak() {
    setStage({ kind: "module", section: "math", module: 1 });
    setQIndex(0);
  }

  /* ── Answering ── */
  function setAnswer(qid: number, value: string) {
    setAnswers((prev) => ({ ...prev, [qid]: value }));
  }
  function toggleFlag(qid: number) {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      return next;
    });
  }
  function toggleCross(qid: number, label: string) {
    setCrossed((prev) => {
      const cur = prev[qid] ?? [];
      const next = cur.includes(label) ? cur.filter((l) => l !== label) : [...cur, label];
      return { ...prev, [qid]: next };
    });
  }
  function setQHighlights(qid: number, next: Highlight[]) {
    setHighlights((prev) => ({ ...prev, [qid]: next }));
  }

  function jumpTo(i: number) {
    if (stage.kind === "review") {
      setStage({ kind: "module", section: stage.section, module: stage.module });
    }
    setQIndex(Math.max(0, Math.min(i, moduleQs.length - 1)));
    setShowNav(false);
  }

  /* ── Loading / error ── */
  if (loading) {
    return (
      <div className="exam-hall-bg flex h-screen w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-5">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-navy border-t-transparent" />
          <p className="font-display text-[15px] italic text-ink-soft">Preparing your examination…</p>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="exam-hall-bg flex h-screen w-screen items-center justify-center px-6">
        <div className="max-w-sm text-center">
          <Warning size={30} weight="duotone" className="mx-auto mb-4 text-claret" />
          <h1 className="font-display text-[24px] font-medium text-ink">This test can&apos;t be opened</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{error}</p>
          <Link
            href="/practice/tests"
            className="mt-6 inline-flex items-center gap-1.5 rounded-md bg-navy px-5 py-2.5 text-[12.5px] font-bold tracking-wide text-paper transition-colors hover:bg-navy-hover"
          >
            <CaretLeft size={13} weight="bold" /> Return to tests
          </Link>
        </div>
      </div>
    );
  }

  /* ── Stage rendering ── */
  return (
    <div className="paper-grain flex h-screen w-screen flex-col text-ink min-[901px]:-ml-[184px]">
      {stage.kind === "intro" && <IntroScreen bank={bank} dev={dev} onStart={startExam} />}

      {stage.kind === "break" && (
        <BreakScreen timeLeft={timeLeft} onResume={advanceFromBreak} />
      )}

      {stage.kind === "report" && (
        <Report
          bank={bank}
          answers={answers}
          flagged={flagged}
          routes={routes}
          onRetake={() => {
            setAnswers({});
            setFlagged(new Set());
            setCrossed({});
            setHighlights({});
            setRoutes({});
            savedRef.current = false;
            setQIndex(0);
            setStage({ kind: "intro" });
          }}
        />
      )}

      {(stage.kind === "module" || stage.kind === "review") && (
        <ModuleRunner
          stage={stage}
          moduleQs={moduleQs}
          qIndex={qIndex}
          q={q}
          answers={answers}
          flagged={flagged}
          crossed={crossed}
          highlights={highlights}
          eliminator={eliminator}
          showCalc={showCalc}
          showRef={showRef}
          timeLeft={timeLeft}
          hideClock={hideClock}
          showNav={showNav}
          showDirections={showDirections}
          warned={warned && stage.kind === "module"}
          onSetAnswer={setAnswer}
          onToggleFlag={toggleFlag}
          onToggleCross={toggleCross}
          onSetHighlights={setQHighlights}
          onToggleEliminator={() => setEliminator((v) => !v)}
          onToggleCalc={() => setShowCalc((v) => !v)}
          onToggleRef={() => setShowRef((v) => !v)}
          onSetIndex={setQIndex}
          onJump={jumpTo}
          onToggleClock={() => setHideClock((v) => !v)}
          onToggleNav={() => setShowNav((v) => !v)}
          onToggleDirections={() => setShowDirections((v) => !v)}
          onDismissWarning={() => setWarned(false)}
          onGoReview={goToReview}
          onAdvance={() => advanceFromReview(stage.section, stage.module)}
        />
      )}

      {/* Math add-ons (available across the whole Math section) */}
      <DesmosCalculator open={showCalc} onClose={() => setShowCalc(false)} />
      <MathReferenceSheet open={showRef} onClose={() => setShowRef(false)} />
    </div>
  );
}

/* ════════════════════ Module runner ════════════════════ */
function ModuleRunner({
  stage,
  moduleQs,
  qIndex,
  q,
  answers,
  flagged,
  crossed,
  highlights,
  eliminator,
  showCalc,
  showRef,
  timeLeft,
  hideClock,
  showNav,
  showDirections,
  warned,
  onSetAnswer,
  onToggleFlag,
  onToggleCross,
  onSetHighlights,
  onToggleEliminator,
  onToggleCalc,
  onToggleRef,
  onSetIndex,
  onJump,
  onToggleClock,
  onToggleNav,
  onToggleDirections,
  onDismissWarning,
  onGoReview,
  onAdvance,
}: {
  stage: Extract<Stage, { kind: "module" | "review" }>;
  moduleQs: ExamQuestion[];
  qIndex: number;
  q: ExamQuestion | null;
  answers: Record<number, string>;
  flagged: Set<number>;
  crossed: Record<number, string[]>;
  highlights: Record<number, Highlight[]>;
  eliminator: boolean;
  showCalc: boolean;
  showRef: boolean;
  timeLeft: number;
  hideClock: boolean;
  showNav: boolean;
  showDirections: boolean;
  warned: boolean;
  onSetAnswer: (qid: number, v: string) => void;
  onToggleFlag: (qid: number) => void;
  onToggleCross: (qid: number, label: string) => void;
  onSetHighlights: (qid: number, next: Highlight[]) => void;
  onToggleEliminator: () => void;
  onToggleCalc: () => void;
  onToggleRef: () => void;
  onSetIndex: (i: number) => void;
  onJump: (i: number) => void;
  onToggleClock: () => void;
  onToggleNav: () => void;
  onToggleDirections: () => void;
  onDismissWarning: () => void;
  onGoReview: () => void;
  onAdvance: () => void;
}) {
  const { section, module } = stage;
  const isMath = section === "math";
  const total = moduleQs.length;

  return (
    <>
      {/* ── Header ── */}
      <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-rule bg-paper/85 px-5 backdrop-blur-sm max-md:px-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate font-display text-[15px] text-ink max-md:text-[13px]">
            <span className="text-gold">§{SECTION_NUMBER[section]}</span>
            <span className="mx-1.5 text-rule-strong">·</span>
            {SECTION_LABEL[section]}
            <span className="ml-1.5 text-[11px] uppercase tracking-wider text-ink-faint">Module {module}</span>
          </span>
          <button
            onClick={onToggleDirections}
            className="hidden items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink sm:flex"
          >
            <BookOpen size={13} weight="duotone" /> Directions
          </button>
        </div>

        {/* Center: clock */}
        <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center">
          {!hideClock ? (
            <span
              className={`font-display text-[24px] font-light leading-none tabular-nums ${
                timeLeft <= 300 ? "text-claret" : "text-ink"
              }`}
            >
              {fmt(timeLeft)}
            </span>
          ) : (
            <span className="font-display text-[15px] italic text-ink-faint">clock hidden</span>
          )}
          <button
            onClick={onToggleClock}
            className="mt-0.5 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-ink-faint transition-colors hover:text-ink"
          >
            {hideClock ? <Eye size={11} weight="duotone" /> : <EyeSlash size={11} weight="duotone" />}
            {hideClock ? "Show" : "Hide"}
          </button>
        </div>

        {/* Right: tools */}
        <div className="flex items-center gap-1.5">
          {isMath && (
            <div className="flex items-center gap-0.5 rounded-md border border-rule bg-paper-2/60 p-0.5">
              <HeaderTool
                active={showCalc}
                onClick={onToggleCalc}
                icon={<Calculator size={15} weight={showCalc ? "fill" : "regular"} />}
                label="Calculator"
              />
              <HeaderTool
                active={showRef}
                onClick={onToggleRef}
                icon={<BookBookmark size={15} weight={showRef ? "fill" : "regular"} />}
                label="Reference"
              />
            </div>
          )}
        </div>
      </header>

      {/* 5-min warning */}
      {warned && (
        <div className="relative z-30 mx-auto mt-2 flex w-fit items-center gap-2 rounded-md border border-claret/30 bg-claret/[0.05] px-4 py-2 shadow-sm">
          <Clock size={14} weight="duotone" className="text-claret" />
          <span className="text-[12px] font-medium text-ink">Five minutes remain in this module</span>
          <button onClick={onDismissWarning} className="ml-1 text-ink-faint hover:text-ink">
            <X size={12} weight="bold" />
          </button>
        </div>
      )}

      {/* ── Body ── */}
      {stage.kind === "review" ? (
        <ReviewPage
          moduleQs={moduleQs}
          answers={answers}
          flagged={flagged}
          section={section}
          module={module}
          onJump={onJump}
          onAdvance={onAdvance}
        />
      ) : q ? (
        <QuestionView
          q={q}
          isMath={isMath}
          number={qIndex + 1}
          answer={answers[q.id] ?? ""}
          flagged={flagged.has(q.id)}
          crossed={crossed[q.id] ?? []}
          highlights={highlights[q.id] ?? []}
          eliminator={eliminator}
          onAnswer={(v) => onSetAnswer(q.id, v)}
          onToggleFlag={() => onToggleFlag(q.id)}
          onToggleCross={(label) => onToggleCross(q.id, label)}
          onSetHighlights={(next) => onSetHighlights(q.id, next)}
          onToggleEliminator={onToggleEliminator}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center font-display text-[15px] italic text-ink-faint">
          No questions in this module.
        </div>
      )}

      {/* Directions modal */}
      {showDirections && (
        <Modal title={`${SECTION_LABEL[section]} — Directions`} onClose={onToggleDirections}>
          <p className="font-reading text-[15px] leading-[1.7] text-ink-soft">
            {isMath
              ? "The questions in this section address a number of important math skills. Use of a calculator is permitted for all questions. For multiple-choice questions, solve and choose the best answer. For student-produced response questions, type your answer in the box."
              : "The questions in this section address a number of important reading and writing skills. Each question includes one or more passages. Read each passage, then choose the best answer to the question based on the passage(s)."}
          </p>
        </Modal>
      )}

      {/* ── Footer ── */}
      <footer className="relative z-30 flex h-14 shrink-0 items-center justify-between border-t border-rule bg-paper/85 px-5 backdrop-blur-sm max-md:px-3">
        <span className="hidden font-display text-[13px] italic text-ink-faint sm:block">Candidate</span>

        {/* Navigator trigger */}
        <button
          onClick={onToggleNav}
          className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-md border border-rule-strong bg-paper px-4 py-2 text-[12.5px] font-medium tracking-wide text-ink shadow-sm transition-colors hover:bg-paper-2"
        >
          {stage.kind === "module" ? (
            <>
              Question <span className="font-display tabular-nums text-ink">{qIndex + 1}</span>
              <span className="text-ink-faint">of {total}</span>
            </>
          ) : (
            "Module review"
          )}
          <CaretRight size={11} weight="bold" className={`text-ink-faint transition-transform ${showNav ? "rotate-90" : "-rotate-90"}`} />
        </button>

        {/* Back / Next */}
        <div className="flex items-center gap-2">
          {stage.kind === "module" ? (
            <>
              <button
                onClick={() => onSetIndex(Math.max(0, qIndex - 1))}
                disabled={qIndex === 0}
                className="flex h-9 items-center gap-1 rounded-md border border-rule-strong px-3 text-[12px] font-medium text-ink transition-colors hover:bg-paper-2 disabled:opacity-30"
              >
                <CaretLeft size={12} weight="bold" /> Back
              </button>
              {qIndex < total - 1 ? (
                <button
                  onClick={() => onSetIndex(qIndex + 1)}
                  className="flex h-9 items-center gap-1.5 rounded-md bg-navy px-5 text-[12.5px] font-medium tracking-wide text-paper transition-colors hover:bg-navy-hover"
                >
                  Next <CaretRight size={12} weight="bold" className="text-gold/80" />
                </button>
              ) : (
                <button
                  onClick={onGoReview}
                  className="flex h-9 items-center gap-1.5 rounded-md bg-navy px-4 text-[12.5px] font-medium tracking-wide text-paper transition-colors hover:bg-navy-hover"
                >
                  <ListChecks size={14} weight="bold" className="text-gold/80" /> Review
                </button>
              )}
            </>
          ) : null}
        </div>
      </footer>

      {/* Navigator popover */}
      {showNav && (
        <Navigator
          moduleQs={moduleQs}
          answers={answers}
          flagged={flagged}
          current={stage.kind === "module" ? qIndex : -1}
          onJump={onJump}
          onReview={onGoReview}
          onClose={onToggleNav}
        />
      )}
    </>
  );
}

/* ════════════════════ Question view ════════════════════ */
function QuestionView({
  q,
  isMath,
  number,
  answer,
  flagged,
  crossed,
  highlights,
  eliminator,
  onAnswer,
  onToggleFlag,
  onToggleCross,
  onSetHighlights,
  onToggleEliminator,
}: {
  q: ExamQuestion;
  isMath: boolean;
  number: number;
  answer: string;
  flagged: boolean;
  crossed: string[];
  highlights: Highlight[];
  eliminator: boolean;
  onAnswer: (v: string) => void;
  onToggleFlag: () => void;
  onToggleCross: (label: string) => void;
  onSetHighlights: (next: Highlight[]) => void;
  onToggleEliminator: () => void;
}) {
  const isGridIn = q.type === "grid-in";
  const { stimulus, prompt } = isMath
    ? { stimulus: "", prompt: q.question }
    : splitRW(q.question);
  const hasSplit = !isMath && stimulus.length > 0;

  const QuestionNumberBar = (
    <div className="flex items-center justify-between border-b border-rule bg-paper-2/40 px-6 py-2.5 max-md:px-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy font-display text-[13px] text-paper">
          {number}
        </span>
        <button
          onClick={onToggleFlag}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium tracking-wide transition-colors ${
            flagged ? "bg-gold/12 text-gold ring-1 ring-gold/30" : "text-ink-soft hover:bg-paper-2 hover:text-ink"
          }`}
        >
          <Flag size={12} weight={flagged ? "fill" : "regular"} />
          {flagged ? "Marked for Review" : "Mark for Review"}
        </button>
      </div>
      {!isGridIn && (
        <button
          onClick={onToggleEliminator}
          aria-pressed={eliminator}
          title="Cross out answer choices"
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium tracking-wide transition-colors ${
            eliminator ? "bg-navy text-paper" : "text-ink-soft hover:bg-paper-2 hover:text-ink"
          }`}
        >
          <TextStrikethrough size={13} weight="bold" /> Cross out
        </button>
      )}
    </div>
  );

  const choicesBlock = isGridIn ? (
    <GridIn value={answer} onChange={onAnswer} />
  ) : (
    <div className="flex flex-col gap-2.5">
      {q.choices.map((c) => {
        const selected = answer === c.label;
        const isCrossed = crossed.includes(c.label);
        return (
          <div key={c.label} className="flex items-center gap-2">
            <button
              onClick={() => {
                if (isCrossed) return;
                onAnswer(c.label);
              }}
              disabled={isCrossed}
              className={`group/choice flex flex-1 items-center gap-3.5 rounded-md border px-4 py-3.5 text-left transition-all ${
                isCrossed
                  ? "border-rule bg-paper opacity-45"
                  : selected
                    ? "border-navy bg-navy/[0.04] ring-1 ring-navy/25"
                    : "border-rule-strong bg-paper hover:border-navy/40 hover:bg-paper-2/50"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[13px] font-medium transition-colors ${
                  selected && !isCrossed
                    ? "border-navy bg-navy text-paper"
                    : "border-rule-strong text-ink-soft group-hover/choice:border-navy/50"
                }`}
              >
                {c.label}
              </span>
              <span
                className={`flex-1 text-[16.5px] leading-[1.55] text-ink ${isMath ? "" : "font-reading"} ${
                  isCrossed ? "line-through decoration-claret/60" : ""
                }`}
              >
                {isMath ? <MathText>{c.text}</MathText> : c.text}
              </span>
            </button>
            {eliminator && (
              <button
                onClick={() => onToggleCross(c.label)}
                title={isCrossed ? "Undo cross out" : "Cross out"}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium transition-colors ${
                  isCrossed
                    ? "border-claret bg-claret text-paper"
                    : "border-rule-strong text-ink-faint hover:border-claret/50 hover:text-claret"
                }`}
              >
                {isCrossed ? c.label : <TextStrikethrough size={13} weight="bold" />}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  /* R&W with a passage → split screen */
  if (hasSplit) {
    return (
      <div className="flex flex-1 overflow-hidden">
        <div className="flex w-1/2 flex-col border-r border-rule max-md:hidden">
          <div className="border-b border-rule bg-paper-2/40 px-10 py-2 max-xl:px-8 max-lg:px-6">
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-ink-faint">Passage</span>
          </div>
          <div className="flex-1 overflow-y-auto px-10 py-9 max-xl:px-8 max-lg:px-6">
            <Highlightable
              text={stimulus}
              highlights={highlights}
              onChange={onSetHighlights}
              className="font-reading text-[19px] leading-[1.8] text-ink"
            />
          </div>
        </div>
        <div className="flex flex-1 flex-col max-md:w-full">
          {QuestionNumberBar}
          <div className="flex-1 overflow-y-auto px-9 py-8 max-md:px-4">
            <div className="mx-auto w-full max-w-[620px]">
              {/* On mobile the stimulus collapses above the prompt */}
              <div className="mb-5 hidden rounded-md border border-rule bg-paper-2/40 px-4 py-3 max-md:block">
                <Highlightable
                  text={stimulus}
                  highlights={highlights}
                  onChange={onSetHighlights}
                  className="font-reading text-[16px] leading-[1.65] text-ink"
                />
              </div>
              <p className="mb-7 font-reading text-[19px] leading-[1.7] text-ink max-md:text-[16.5px]">
                {prompt}
              </p>
              {choicesBlock}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* Single column (Math, or R&W with no passage) */
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {QuestionNumberBar}
      <div className="flex-1 overflow-y-auto px-8 py-9 max-md:px-4">
        <div className="mx-auto w-full max-w-[680px]">
          <p className={`mb-8 text-[19px] leading-[1.7] text-ink max-md:text-[16.5px] ${isMath ? "font-medium" : "font-reading"}`}>
            {isMath ? <MathText>{prompt}</MathText> : prompt}
          </p>
          {choicesBlock}
        </div>
      </div>
    </div>
  );
}

/* ── Header tool button ── */
function HeaderTool({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] font-medium tracking-wide transition-colors ${
        active ? "bg-navy text-paper" : "text-ink-soft hover:bg-paper hover:text-ink"
      }`}
    >
      {icon}
      <span className="max-md:hidden">{label}</span>
    </button>
  );
}

/* ── Grid-in input ── */
function GridIn({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-3 rounded-md border border-rule-strong bg-paper px-4 py-3.5 focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/10">
      <span className="select-none text-[10px] font-bold uppercase tracking-[0.18em] text-ink-faint">Answer</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. 12, 0.5, 3/8"
        className="flex-1 bg-transparent font-display text-[20px] text-ink placeholder:font-sans placeholder:text-[15px] placeholder:font-normal placeholder:text-ink-faint/60 outline-none"
        aria-label="Your answer"
      />
    </label>
  );
}

/* ════════════════════ Navigator popover ════════════════════ */
function Navigator({
  moduleQs,
  answers,
  flagged,
  current,
  onJump,
  onReview,
  onClose,
}: {
  moduleQs: ExamQuestion[];
  answers: Record<number, string>;
  flagged: Set<number>;
  current: number;
  onJump: (i: number) => void;
  onReview: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed bottom-14 left-1/2 z-50 w-[min(440px,94vw)] -translate-x-1/2 animate-[slideUp_0.2s_ease-out]">
        <div className="overflow-hidden rounded-lg border border-rule-strong bg-paper shadow-[0_20px_60px_-15px_rgba(30,27,22,0.4)]">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3">
            <h3 className="font-display text-[15px] text-ink">Go to Question</h3>
            <button onClick={onClose} className="text-ink-faint hover:text-ink">
              <X size={13} weight="bold" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule px-5 py-2 text-[10px] font-medium text-ink-soft">
            <Legend className="border-navy bg-navy" label="Current" />
            <Legend className="border-navy/30 bg-navy/10" label="Answered" />
            <Legend className="border-rule-strong bg-paper" label="Unanswered" />
            <span className="flex items-center gap-1">
              <Flag size={10} weight="fill" className="text-gold" /> Marked
            </span>
          </div>
          <div className="max-h-[280px] overflow-y-auto p-4">
            <div className="grid grid-cols-8 gap-1.5 max-md:grid-cols-6">
              {moduleQs.map((qq, i) => {
                const answered = answers[qq.id] != null && answers[qq.id] !== "";
                const isCurrent = i === current;
                const isFlagged = flagged.has(qq.id);
                return (
                  <button
                    key={qq.id}
                    onClick={() => onJump(i)}
                    className={`relative flex h-9 items-center justify-center rounded-md border font-display text-[13px] transition-all hover:scale-[1.05] ${
                      isCurrent
                        ? "border-navy bg-navy text-paper"
                        : answered
                          ? "border-navy/30 bg-navy/10 text-ink"
                          : "border-rule-strong bg-paper text-ink-faint"
                    }`}
                  >
                    {i + 1}
                    {isFlagged && (
                      <Flag size={8} weight="fill" className="absolute -right-0.5 -top-0.5 text-gold" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="border-t border-rule px-5 py-3">
            <button
              onClick={onReview}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rule-strong py-2 text-[12px] font-medium tracking-wide text-ink transition-colors hover:bg-paper-2"
            >
              <ListChecks size={14} weight="bold" /> Go to Review Page
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`h-3 w-3 rounded-sm border ${className}`} />
      {label}
    </span>
  );
}

/* ════════════════════ Review page ════════════════════ */
function ReviewPage({
  moduleQs,
  answers,
  flagged,
  section,
  module,
  onJump,
  onAdvance,
}: {
  moduleQs: ExamQuestion[];
  answers: Record<number, string>;
  flagged: Set<number>;
  section: SectionKey;
  module: 1 | 2;
  onJump: (i: number) => void;
  onAdvance: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const unanswered = moduleQs.filter((qq) => answers[qq.id] == null || answers[qq.id] === "").length;
  const isLast = section === "math" && module === 2;
  const nextLabel = isLast
    ? "Submit Test"
    : section === "rw" && module === 2
      ? "Next: Break"
      : `Next Module`;

  return (
    <div className="exam-hall-bg flex flex-1 flex-col overflow-y-auto px-6 py-10 max-md:px-4">
      <div className="mx-auto w-full max-w-[760px]">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-ink-faint">
          §{SECTION_NUMBER[section]} · Module {module}
        </p>
        <h2 className="mt-2 font-display text-[34px] font-light text-ink max-md:text-[26px]">
          Check Your Work
        </h2>
        <p className="mt-2 font-reading text-[15px] leading-[1.6] text-ink-soft">
          {unanswered > 0 ? (
            <span className="font-medium text-claret not-italic">
              {unanswered} question{unanswered === 1 ? "" : "s"} still unanswered.{" "}
            </span>
          ) : (
            "Every question has a response. "
          )}
          You cannot return to this module once you move on.
        </p>

        <hr className="rule-double my-7" />

        <div className="grid grid-cols-8 gap-2.5 max-md:grid-cols-6">
          {moduleQs.map((qq, i) => {
            const answered = answers[qq.id] != null && answers[qq.id] !== "";
            const isFlagged = flagged.has(qq.id);
            return (
              <button
                key={qq.id}
                onClick={() => onJump(i)}
                className={`relative flex h-12 items-center justify-center rounded-md border font-display text-[14px] transition-all hover:scale-[1.04] ${
                  answered
                    ? "border-navy/30 bg-navy/10 text-ink"
                    : "border-dashed border-rule-strong bg-paper text-ink-faint"
                }`}
              >
                {i + 1}
                {isFlagged && (
                  <Flag size={9} weight="fill" className="absolute -right-1 -top-1 text-gold" />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-9 flex items-center justify-end gap-3">
          <button
            onClick={() => onJump(0)}
            className="flex h-10 items-center gap-1.5 rounded-md border border-rule-strong px-4 text-[12.5px] font-medium tracking-wide text-ink transition-colors hover:bg-paper-2"
          >
            <CaretLeft size={13} weight="bold" /> Back to questions
          </button>
          <button
            onClick={() => setConfirm(true)}
            className="group flex h-10 items-center gap-2 rounded-md bg-navy px-6 font-display text-[14px] tracking-wide text-paper transition-colors hover:bg-navy-hover"
          >
            {isLast ? <CheckCircle size={15} weight="bold" className="text-gold/80" /> : null}
            {nextLabel}
            {!isLast && <CaretRight size={13} weight="bold" className="text-gold/80 transition-transform group-hover:translate-x-0.5" />}
          </button>
        </div>
      </div>

      {confirm && (
        <Modal title={isLast ? "Submit your test?" : "Move on?"} onClose={() => setConfirm(false)}>
          <p className="font-reading text-[15px] leading-[1.7] text-ink-soft">
            {unanswered > 0 && (
              <span className="font-medium text-claret">
                {unanswered} question{unanswered === 1 ? "" : "s"} unanswered.{" "}
              </span>
            )}
            Once you continue you cannot return to this module.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={() => setConfirm(false)}
              className="h-9 rounded-md border border-rule-strong px-4 text-[12.5px] font-medium text-ink hover:bg-paper-2"
            >
              Keep working
            </button>
            <button
              onClick={onAdvance}
              className="h-9 rounded-md bg-navy px-5 font-display text-[13.5px] tracking-wide text-paper hover:bg-navy-hover"
            >
              {isLast ? "Submit" : "Continue"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ════════════════════ Intro ════════════════════ */
function IntroScreen({ bank, dev, onStart }: { bank: ExamBank; dev: boolean; onStart: () => void }) {
  const rw = bank.rw[1].length + bank.rw[2].length;
  const math = bank.math[1].length + bank.math[2].length;
  return (
    <div className="exam-hall-bg flex flex-1 items-center justify-center px-6 py-10">
      <div className="w-full max-w-[520px] text-center">
        {/* Wax-seal medallion */}
        <div className="hall-rise relative mx-auto mb-7 h-20 w-20">
          <svg viewBox="0 0 100 100" className="seal-rotate absolute inset-0 h-full w-full text-gold/70">
            <defs>
              <path id="seal-arc" d="M 50 50 m -38 0 a 38 38 0 1 1 76 0 a 38 38 0 1 1 -76 0" />
            </defs>
            <text className="fill-current font-display" style={{ fontSize: "8.5px", letterSpacing: "2.4px" }}>
              <textPath href="#seal-arc" startOffset="0">
                · IMORA · DIGITAL SAT · EXAMINATION · PRACTICE
              </textPath>
            </text>
          </svg>
          <div className="seal-in absolute inset-[18px] flex items-center justify-center rounded-full border border-gold/50 bg-gold/[0.08] text-gold">
            <BookOpen size={22} weight="duotone" />
          </div>
        </div>

        <p className="hall-rise-1 text-[10px] font-bold uppercase tracking-[0.34em] text-ink-faint">
          Full-Length · Adaptive
        </p>
        <h1 className="hall-rise-1 mt-3 font-display text-[46px] font-light leading-[1.04] tracking-[-0.01em] text-ink max-md:text-[36px]">
          The Scholastic
          <br />
          <span className="italic">Assessment</span>
        </h1>
        <div className="hall-rise-2 mx-auto mt-4 flex max-w-[200px] items-center gap-3">
          <span className="h-px flex-1 bg-rule-strong" />
          <span className="font-display text-[13px] italic text-ink-soft">Practice Test IV</span>
          <span className="h-px flex-1 bg-rule-strong" />
        </div>

        <p className="hall-rise-2 mx-auto mt-5 max-w-[400px] font-reading text-[15.5px] leading-[1.7] text-ink-soft">
          Two sections, two modules each — timed and adaptively scored exactly as on test day. No answers
          are revealed until your examination is complete.
        </p>

        <div className="hall-rise-3 mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-rule-strong text-left ring-1 ring-rule-strong">
          <IntroStat numeral="I" label="Reading & Writing" value={`${rw} questions`} sub={dev ? "1 min · 2 modules" : "32 min · 2 modules"} />
          <IntroStat numeral="II" label="Mathematics" value={`${math} questions`} sub={dev ? "1 min · 2 modules" : "35 min · 2 modules"} />
        </div>

        {dev && (
          <p className="hall-rise-3 mt-4 text-[11px] font-bold uppercase tracking-wider text-gold">
            Proctor mode — short timers enabled
          </p>
        )}

        <button
          onClick={onStart}
          className="hall-rise-4 group mt-8 inline-flex items-center justify-center gap-3 rounded-md bg-navy px-9 py-4 font-display text-[16px] tracking-wide text-paper shadow-[0_10px_30px_-12px_rgba(37,52,76,0.6)] transition-all hover:bg-navy-hover hover:shadow-[0_16px_40px_-12px_rgba(37,52,76,0.7)] active:scale-[0.98]"
        >
          <span className="text-gold/80 transition-transform group-hover:-translate-x-0.5">❮</span>
          Begin Examination
          <span className="text-gold/80 transition-transform group-hover:translate-x-0.5">❯</span>
        </button>
        <div className="hall-rise-5 mt-4">
          <Link href="/practice/tests" className="text-[12px] font-medium tracking-wide text-ink-faint underline-offset-4 hover:text-ink hover:underline">
            Return to all tests
          </Link>
        </div>
      </div>
    </div>
  );
}

function IntroStat({ numeral, label, value, sub }: { numeral: string; label: string; value: string; sub: string }) {
  return (
    <div className="bg-paper px-5 py-4">
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[15px] italic text-gold">{numeral}.</span>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-faint">{label}</p>
      </div>
      <p className="mt-1.5 font-display text-[19px] text-ink">{value}</p>
      <p className="mt-0.5 text-[11.5px] font-medium text-ink-soft">{sub}</p>
    </div>
  );
}

/* ════════════════════ Break ════════════════════ */
function BreakScreen({ timeLeft, onResume }: { timeLeft: number; onResume: () => void }) {
  return (
    <div className="exam-hall-bg flex flex-1 items-center justify-center px-6">
      <div className="w-full max-w-md text-center">
        <div className="hall-rise mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-gold/40 bg-gold/[0.08] text-gold">
          <Coffee size={26} weight="duotone" />
        </div>
        <p className="hall-rise-1 mt-6 text-[10px] font-bold uppercase tracking-[0.3em] text-ink-faint">Intermission</p>
        <h1 className="hall-rise-1 mt-2 font-display text-[38px] font-light italic text-ink max-md:text-[30px]">
          A short recess
        </h1>
        <p className="hall-rise-2 mx-auto mt-3 max-w-[380px] font-reading text-[15px] leading-[1.7] text-ink-soft">
          You&apos;ve completed Reading &amp; Writing. Rest your eyes — the Mathematics section resumes when
          the timer ends, or whenever you&apos;re ready.
        </p>

        <div className="hall-rise-3 mt-8 inline-flex flex-col items-center">
          <span className="font-display text-[64px] font-light leading-none tabular-nums text-ink max-md:text-[52px]">
            {fmt(timeLeft)}
          </span>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.24em] text-ink-faint">remaining</span>
        </div>

        <div className="hall-rise-4 mt-8">
          <button
            onClick={onResume}
            className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-navy px-8 py-3.5 font-display text-[15px] tracking-wide text-paper transition-all hover:bg-navy-hover active:scale-[0.98]"
          >
            Resume the Examination
            <CaretRight size={14} weight="bold" className="text-gold/80 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════ Modal ════════════════════ */
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <>
      <div className="fixed inset-0 z-[60] bg-ink/30 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 z-[61] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-rule-strong bg-paper p-6 shadow-[0_24px_70px_-15px_rgba(30,27,22,0.45)]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-[20px] font-medium text-ink">{title}</h3>
          <button onClick={onClose} className="text-ink-faint hover:text-ink">
            <X size={15} weight="bold" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
