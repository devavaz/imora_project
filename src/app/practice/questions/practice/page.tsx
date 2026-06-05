"use client";

import { useState, useEffect, useRef, use, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  CaretLeft,
  CaretRight,
  Pause,
  Play,
  Flag,
  ArrowsOut,
  ArrowsIn,
  DotsThree,
  CheckCircle,
  XCircle,
  X,
  Eye,
  EyeSlash,
  Target,
  Trophy,
  Calculator,
  BookBookmark,
  Notepad,
  Sparkle,
} from "@phosphor-icons/react";
import { type Topic, type Question, type Passage, gridInMatches } from "../data";
import MathText from "@/components/math/MathText";

// Lazy-load the heavy math add-ons so non-math sessions don't pay for them.
const MathReferenceSheet = dynamic(() => import("@/components/math/MathReferenceSheet"), { ssr: false });
const MathScratchPad = dynamic(() => import("@/components/math/MathScratchPad"), { ssr: false });
const DesmosCalculator = dynamic(() => import("@/components/math/DesmosCalculator"), { ssr: false });
import { useProgressSaver } from "@/hooks/useProgressSaver";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, where, type QueryConstraint } from "firebase/firestore";

/* ─── Types ─── */
type QStatus = "unanswered" | "correct" | "incorrect";
interface QState {
  status: QStatus;
  selected: string | null;
  markedForReview: boolean;
}

const getNow = () => Date.now();

/* ─── Helpers ─── */
function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const TOPICS: { id: Topic; label: string }[] = [
  { id: "English Reading", label: "Reading" },
  { id: "Writing", label: "Writing" },
  { id: "Math", label: "Math" },
];

/* ─── Lazy-loaded effects ─── */
const ConfettiBurst = dynamic(() => import("./ConfettiBurst"), { ssr: false });
const SessionSummary = dynamic(() => import("./SessionSummary"), { ssr: false });

/* ─── Grid-in input ─── */
function GridInInput({
  value,
  onChange,
  onSubmit,
  checked,
  isCorrect,
  correct,
  acceptedAnswers,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  checked: boolean;
  isCorrect: boolean | null;
  correct: string;
  acceptedAnswers?: string[];
}) {
  const stateClass = !checked
    ? "border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"
    : isCorrect
      ? "border-primary/50 bg-primary/[0.04]"
      : "border-red-300 bg-red-50/40";

  return (
    <div className="flex flex-col gap-2">
      <label
        className={`flex items-center gap-3 rounded-xl border bg-white px-4 py-3.5 transition-colors ${stateClass}`}
      >
        <span className="select-none text-[10px] font-black uppercase tracking-[0.18em] text-muted">
          Answer
        </span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder="e.g. 12, 0.5, 3/8"
          disabled={checked}
          className="flex-1 bg-transparent text-[18px] font-bold text-foreground placeholder:text-muted/50 outline-none disabled:opacity-70"
          aria-label="Your answer"
        />
        {checked && (
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
              isCorrect ? "bg-primary/12 text-primary" : "bg-red-100 text-red-500"
            }`}
          >
            {isCorrect ? "Correct" : "Wrong"}
          </span>
        )}
      </label>

      {checked && !isCorrect && (
        <p className="px-1 text-[12px] text-muted">
          Correct answer:{" "}
          <span className="font-mono font-bold text-foreground">{correct}</span>
          {acceptedAnswers && acceptedAnswers.length > 0 && (
            <span className="text-muted/70">
              {" "}
              (also accepted: {acceptedAnswers.join(", ")})
            </span>
          )}
        </p>
      )}
      {!checked && (
        <p className="px-1 text-[11px] text-muted/70">
          Decimals, integers, and fractions like <span className="font-mono">3/8</span> are all accepted.
        </p>
      )}
    </div>
  );
}

/* ─── Page ─── */

const VALID_DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
type DifficultyFilter = (typeof VALID_DIFFICULTIES)[number];

interface PracticeAttempt {
  id: string;
  correct: boolean;
  at: string | null;
}

export default function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{
    topic?: string;
    sub?: string;
    mode?: string;
    source?: string;
    difficulty?: string;
    order?: string;
    history?: string;
    completed?: string;
    saved?: string;
    status?: string;
  }>;
}) {
  const params = use(searchParams);
  const source = params?.source;
  const topicString = params?.topic ?? "";
  const allowedTopics = useMemo(() => {
    const t = topicString.split(",").filter(Boolean);
    return t.length > 0 ? (t as Topic[]) : (["English Reading", "Writing", "Math"] as Topic[]);
  }, [topicString]);

  const allowedDifficulties = useMemo<DifficultyFilter[]>(() => {
    const raw = (params?.difficulty ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return raw.filter((d): d is DifficultyFilter =>
      (VALID_DIFFICULTIES as readonly string[]).includes(d),
    );
  }, [params?.difficulty]);
  const randomOrder = params?.order === "random";
  const includeHistory = params?.history === "1";
  const onlyCompleted = params?.completed === "1";
  const onlySaved = params?.saved === "1";
  const statusFilter = useMemo(() => {
    const raw = (params?.status ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const valid = new Set(["correct", "incorrect", "skipped"]);
    return new Set(raw.filter((s) => valid.has(s)));
  }, [params?.status]);
  const needsAttemptData =
    onlyCompleted || onlySaved || statusFilter.size > 0 || !includeHistory;

  const [activeTopic, setActiveTopic] = useState<Topic>(allowedTopics[0] ?? "English Reading");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [showBank, setShowBank] = useState(false);
  const [hidePassage, setHidePassage] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [xp, setXp] = useState(45);
  const [comboCount, setComboCount] = useState(0);
  const [showCombo, setShowCombo] = useState(false);
  const [comboMultiplier, setComboMultiplier] = useState(1);
  const [shakeId, setShakeId] = useState<string | null>(null);
  const [glowId, setGlowId] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showReference, setShowReference] = useState(false);
  const [showScratch, setShowScratch] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const { saveQuestion, saveSession } = useProgressSaver();
  const questionStartTime = useRef<number | null>(null);
  const sessionSaved = useRef(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };
  const comboTimeout = useRef<NodeJS.Timeout | null>(null);
  const sub = params?.sub;

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        let allQuestions: Question[] = [];
        let allPassages: Passage[] = [];

        if (source === "ai" && typeof window !== "undefined") {
          const raw = sessionStorage.getItem("ai-practice-set");
          if (raw) {
            try {
              const parsed = JSON.parse(raw) as { questions: Question[]; passages?: Passage[] };
              allQuestions = parsed.questions ?? [];
              allPassages = parsed.passages ?? [];
            } catch (e) {
              console.error("Failed to parse AI practice set:", e);
            }
          }
        } else {
          const qConstraints: QueryConstraint[] = [];
          if (allowedTopics.length === 1) {
            qConstraints.push(where("topic", "==", allowedTopics[0]));
          } else if (allowedTopics.length > 1 && allowedTopics.length < 3) {
            qConstraints.push(where("topic", "in", allowedTopics));
          }
          if (sub) {
            qConstraints.push(where("subTopic", "==", sub));
          }
          const canApplyDifficultyServerSide =
            allowedDifficulties.length > 0 &&
            !(allowedDifficulties.length > 1 && allowedTopics.length > 1);
          if (canApplyDifficultyServerSide) {
            if (allowedDifficulties.length === 1) {
              qConstraints.push(where("difficulty", "==", allowedDifficulties[0]));
            } else {
              qConstraints.push(where("difficulty", "in", allowedDifficulties));
            }
          }
          const qRef = qConstraints.length > 0
            ? query(collection(db, "practice_questions"), ...qConstraints)
            : collection(db, "practice_questions");
          const qSnap = await getDocs(qRef);
          allQuestions = qSnap.docs.map(doc => doc.data() as Question);

          if (allowedDifficulties.length > 0 && !canApplyDifficultyServerSide) {
            const allowed = new Set(allowedDifficulties);
            allQuestions = allQuestions.filter((q) =>
              allowed.has(q.difficulty as DifficultyFilter),
            );
          }

          if (needsAttemptData) {
            try {
              const attemptsRes = await fetch("/api/profile/practice-attempts");
              if (attemptsRes.ok) {
                const attempts = (await attemptsRes.json()) as {
                  attempted: PracticeAttempt[];
                  savedIds: string[];
                };
                const attemptMap = new Map<string, PracticeAttempt>();
                attempts.attempted.forEach((a) => attemptMap.set(a.id, a));
                const savedSet = new Set(attempts.savedIds);

                allQuestions = allQuestions.filter((q) => {
                  const idStr = String(q.id);
                  const attempt = attemptMap.get(idStr);

                  if (onlySaved && !savedSet.has(idStr)) return false;
                  if (onlyCompleted && !attempt) return false;

                  if (statusFilter.size > 0) {
                    if (!attempt) return statusFilter.has("skipped") ? false : false;
                    if (attempt.correct && !statusFilter.has("correct")) return false;
                    if (!attempt.correct && !statusFilter.has("incorrect")) return false;
                  }

                  if (!includeHistory && !onlyCompleted && statusFilter.size === 0 && !onlySaved && attempt) {
                    return false;
                  }

                  return true;
                });
              }
            } catch (err) {
              console.warn("Could not load attempt history; running without filter", err);
            }
          }

          if (randomOrder) {
            for (let i = allQuestions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allQuestions[i], allQuestions[j]] = [allQuestions[j], allQuestions[i]];
            }
          }

          const needsPassages =
            allowedTopics.includes("English Reading") || allowedTopics.includes("Writing");
          if (needsPassages) {
            const passageIds = Array.from(
              new Set(
                allQuestions
                  .map((q) => q.passageId)
                  .filter((id): id is number => typeof id === "number" && id > 0)
              )
            );
            if (passageIds.length > 0) {
              const chunks: number[][] = [];
              for (let i = 0; i < passageIds.length; i += 30) {
                chunks.push(passageIds.slice(i, i + 30));
              }
              const passageSnaps = await Promise.all(
                chunks.map((c) =>
                  getDocs(
                    query(collection(db, "practice_passages"), where("id", "in", c))
                  )
                )
              );
              allPassages = passageSnaps.flatMap((s) =>
                s.docs.map((d) => d.data() as Passage)
              );
            }
          }
        }

        setQuestions(allQuestions);
        setPassages(allPassages);

        const states: Record<number, QState> = {};
        allQuestions.forEach((q) => {
          states[q.id] = { status: "unanswered", selected: null, markedForReview: false };
        });
        setQStates(states);
      } catch (error) {
        console.error("Error fetching practice data:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [
    source,
    allowedTopics,
    sub,
    allowedDifficulties,
    randomOrder,
    includeHistory,
    onlyCompleted,
    onlySaved,
    statusFilter,
    needsAttemptData,
  ]);

  const filteredQuestions = useMemo(
    () =>
      questions.filter((q) => {
        if (q.topic !== activeTopic || !allowedTopics.includes(q.topic)) return false;
        if (sub && q.subTopic !== sub) return false;
        return true;
      }),
    [activeTopic, allowedTopics, sub, questions]
  );
  const [qStates, setQStates] = useState<Record<number, QState>>({});

  const q = filteredQuestions[currentQ] ?? filteredQuestions[0] ?? null;
  const passage = q && q.passageId > 0 ? passages.find((p) => p.id === q.passageId) ?? null : null;
  const state = q ? qStates[q.id] ?? { status: "unanswered" as QStatus, selected: null, markedForReview: false } : { status: "unanswered" as QStatus, selected: null, markedForReview: false };

  const answeredCount = Object.values(qStates).filter((s) => s.status !== "unanswered").length;
  const correctCount = Object.values(qStates).filter((s) => s.status === "correct").length;
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const answeredInTopic = filteredQuestions.filter((q) => qStates[q.id]?.status !== "unanswered").length;
  const sessionProgress = filteredQuestions.length > 0
    ? Math.round((answeredInTopic / filteredQuestions.length) * 100)
    : 0;

  useEffect(() => {
    if (allowedTopics.length > 0 && !allowedTopics.includes(activeTopic)) {
      const updateTopic = () => setActiveTopic(allowedTopics[0]);
      updateTopic();
    }
  }, [allowedTopics, activeTopic]);

  useEffect(() => {
    if (questionStartTime.current === null) {
      questionStartTime.current = getNow();
    }
  }, []);

  useEffect(() => {
    if (timerPaused) return;
    const interval = setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [timerPaused]);

  const handleCheck = () => {
    if (!selected || checked || !q) return;
    const isCorrect =
      q.type === "grid-in"
        ? gridInMatches(selected, q.correct, q.acceptedAnswers)
        : selected === q.correct;
    setChecked(true);

    const startTime = questionStartTime.current ?? getNow();
    const timeSpent = Math.round((getNow() - startTime) / 1000);
    saveQuestion({
      question_id: q.id,
      topic: q.topic,
      subTopic: q.subTopic,
      correct: isCorrect,
      time_spent_seconds: timeSpent,
      difficulty: q.difficulty,
    });

    setQStates((prev) => ({
      ...prev,
      [q.id]: { ...prev[q.id], status: isCorrect ? "correct" : "incorrect", selected },
    }));

    if (isCorrect) {
      const newCombo = comboCount + 1;
      setComboCount(newCombo);
      const multiplier = newCombo >= 5 ? 3 : newCombo >= 3 ? 2 : 1;
      setComboMultiplier(multiplier);

      if (newCombo === 3 || newCombo === 5) {
        setShowCombo(true);
        if (comboTimeout.current) clearTimeout(comboTimeout.current);
        comboTimeout.current = setTimeout(() => setShowCombo(false), 2500);
      }

      const base = q.difficulty === "Hard" ? 20 : q.difficulty === "Medium" ? 15 : 10;
      const bonus = Math.round(base * multiplier);
      setXp((x) => x + bonus);
      setGlowId(selected);

      if (q.difficulty === "Hard") {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 1200);
      }
    } else {
      setComboCount(0);
      setComboMultiplier(1);
      setShakeId(selected);
      setTimeout(() => setShakeId(null), 500);
    }
  };

  const goTo = (idx: number) => {
    if (idx < 0 || idx >= filteredQuestions.length) return;
    const targetQ = filteredQuestions[idx];
    setCurrentQ(idx);
    setSelected(qStates[targetQ.id]?.selected ?? null);
    setChecked(qStates[targetQ.id]?.status !== "unanswered");
    setShowBank(false);
    setGlowId(null);
    setShakeId(null);
    questionStartTime.current = getNow();
  };

  const handleTopicChange = (topic: Topic) => {
    if (!allowedTopics.includes(topic)) return;
    setActiveTopic(topic);
    setCurrentQ(0);
    const first = questions.find((q) => q.topic === topic);
    if (first) {
      setSelected(qStates[first.id]?.selected ?? null);
      setChecked(qStates[first.id]?.status !== "unanswered");
    }
    setShowBank(false);
  };

  const handleNext = () => {
    if (currentQ >= filteredQuestions.length - 1) {
      const allAnswered = filteredQuestions.every((fq) => qStates[fq.id]?.status !== "unanswered");
      if (allAnswered) {
        if (!sessionSaved.current) {
          sessionSaved.current = true;
          saveSession({
            mode: "practice",
            topic: activeTopic,
            total_questions: answeredCount,
            correct_count: correctCount,
          });
        }
        setShowSummary(true);
        return;
      }
    }
    goTo(currentQ + 1);
  };
  const handlePrev = () => goTo(currentQ - 1);

  const toggleReview = () => {
    if (!q) return;
    setQStates((prev) => ({
      ...prev,
      [q.id]: { ...prev[q.id], markedForReview: !prev[q.id]?.markedForReview },
    }));
  };

  const handleRestart = () => {
    const states: Record<number, QState> = {};
    questions.forEach((q) => { states[q.id] = { status: "unanswered", selected: null, markedForReview: false }; });
    setQStates(states);
    setCurrentQ(0);
    setSelected(null);
    setChecked(false);
    setShowSummary(false);
    setTimerSeconds(0);
    setXp(45);
    setComboCount(0);
    setComboMultiplier(1);
  };

  const handleReviewMistakes = () => {
    setShowSummary(false);
    const firstWrong = filteredQuestions.findIndex((fq) => qStates[fq.id]?.status === "incorrect");
    if (firstWrong >= 0) goTo(firstWrong);
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const keyHandlerStateRef = useRef({ showSummary, showBank, checked, selected, q, handleNext, handlePrev, handleCheck });

  useEffect(() => {
    keyHandlerStateRef.current = { showSummary, showBank, checked, selected, q, handleNext, handlePrev, handleCheck };
  }, [showSummary, showBank, checked, selected, q, handleNext, handlePrev, handleCheck]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const { showSummary, showBank, checked, selected, q, handleNext, handlePrev, handleCheck } = keyHandlerStateRef.current;
      if (showSummary || showBank) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (isTyping) return;
      if (e.key === "ArrowRight" && checked) handleNext();
      if (e.key === "ArrowLeft" && !checked) handlePrev();
      if (e.key === "Enter" && !checked && selected) handleCheck();
      if (!checked && ["1", "2", "3", "4"].includes(e.key) && q && q.type !== "grid-in") {
        const idx = Number(e.key) - 1;
        if (q.choices[idx]) setSelected(q.choices[idx].label);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-primary border-t-transparent" />
          <p className="text-[12px] font-bold text-muted">Loading practice questions…</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col bg-white ${isFullscreen ? "fixed inset-0 z-[9999] h-screen w-screen" : "h-screen w-screen min-[901px]:-ml-[184px]"}`}>

      {/* ── Header ── */}
      <header className="relative z-30 flex shrink-0 flex-col border-b border-border/60 bg-white">
        {/* Progress bar */}
        <div className="h-[2px] w-full bg-surface overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-700"
            style={{ width: `${sessionProgress}%` }}
          />
        </div>

        <div className="flex h-12 items-center justify-between px-5 max-md:px-3">
          {/* Left: back + skill */}
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/practice/questions"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              title="Back to bank"
            >
              <CaretLeft size={14} weight="bold" />
            </Link>
            {q && (
              <div className="hidden min-w-0 sm:flex items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-muted">
                  {q.topic === "English Reading" ? "Reading" : q.topic}
                </span>
                <span className="text-border">/</span>
                <span className="truncate text-[12px] font-bold text-foreground">{q.skill}</span>
              </div>
            )}
          </div>

          {/* Center: timer */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {passage && (
              <button
                onClick={() => setHidePassage(!hidePassage)}
                className="hidden md:flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                title={hidePassage ? "Show passage" : "Hide passage"}
              >
                {hidePassage ? <EyeSlash size={13} weight="duotone" /> : <Eye size={13} weight="duotone" />}
              </button>
            )}
            <button
              onClick={() => setTimerPaused(!timerPaused)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              title={timerPaused ? "Resume" : "Pause"}
            >
              {timerPaused ? <Play size={12} weight="fill" /> : <Pause size={12} weight="fill" />}
            </button>
            <span className={`font-mono text-[13px] font-bold tabular-nums ${timerPaused ? "text-muted" : "text-foreground"}`}>
              {formatTime(timerSeconds)}
            </span>
          </div>

          {/* Right: math tools + fullscreen + menu */}
          <div className="flex items-center gap-1.5">
            {q?.topic === "Math" && (
              <div className="flex items-center gap-0.5 rounded-lg border border-border/60 bg-surface/60 p-0.5">
                <ToolBtn
                  active={showCalc}
                  onClick={() => setShowCalc((v) => !v)}
                  icon={<Calculator size={13} weight={showCalc ? "fill" : "regular"} />}
                  title="Calculator"
                />
                <ToolBtn
                  active={showReference}
                  onClick={() => setShowReference((v) => !v)}
                  icon={<BookBookmark size={13} weight={showReference ? "fill" : "regular"} />}
                  title="Reference"
                />
                <ToolBtn
                  active={showScratch}
                  onClick={() => setShowScratch((v) => !v)}
                  icon={<Notepad size={13} weight={showScratch ? "fill" : "regular"} />}
                  title="Scratchpad"
                />
              </div>
            )}
            <button
              onClick={toggleFullscreen}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <ArrowsIn size={14} weight="bold" /> : <ArrowsOut size={14} weight="bold" />}
            </button>
            <button
              onClick={() => {
                if (!sessionSaved.current && answeredCount > 0) {
                  sessionSaved.current = true;
                  saveSession({
                    mode: "practice",
                    topic: activeTopic,
                    total_questions: answeredCount,
                    correct_count: correctCount,
                  });
                }
                setShowSummary(true);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              title="End session"
            >
              <DotsThree size={16} weight="bold" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Combo banner ── */}
      {showCombo && (
        <div className="relative z-20 pointer-events-none">
          <div className="animate-combo-drop absolute left-1/2 top-2 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 shadow-lg shadow-amber-100/60 whitespace-nowrap">
            <Sparkle size={14} weight="fill" className="text-amber-500" />
            <span className="text-[12px] font-black text-amber-700">
              {comboCount >= 5 ? "UNSTOPPABLE" : "ON FIRE"} · {comboMultiplier}× XP
            </span>
          </div>
        </div>
      )}

      {/* ── Topic tabs (only when >1 allowed) ── */}
      {allowedTopics.length > 1 && (
        <div className="flex shrink-0 items-center gap-1 border-b border-border/40 bg-surface/30 px-4 py-1.5">
          {TOPICS.filter((t) => allowedTopics.includes(t.id)).map((t) => (
            <button
              key={t.id}
              onClick={() => handleTopicChange(t.id)}
              className={`rounded-md px-3 py-1.5 text-[11.5px] font-bold transition-all ${
                activeTopic === t.id
                  ? "bg-white text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-border"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* ── Main content ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Passage panel */}
        {passage && !hidePassage && (
          <div className="flex w-1/2 flex-col border-r border-border/40 max-md:hidden">
            <div className="flex items-center gap-2 border-b border-border/30 bg-surface/30 px-7 py-2.5">
              <span className="rounded-md bg-white px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted ring-1 ring-border">
                {passage.type}
              </span>
              <span className="text-[12px] font-semibold text-foreground">{passage.title}</span>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-8 leading-[1.75] text-[18px] text-foreground/90 max-xl:px-8 max-lg:px-6">
              {passage.content.split("\n\n").map((para, i) => (
                <p key={i} className={`mb-5 ${para.startsWith("•") ? "pl-4" : ""}`}>{para}</p>
              ))}
            </div>
          </div>
        )}

        {/* Question panel */}
        <div className={`flex flex-1 flex-col ${!passage || hidePassage ? "w-full" : "w-1/2 max-md:w-full"}`}>
          {/* Q header — progress dots + difficulty + flag */}
          <div className="flex items-center gap-3 border-b border-border/30 px-5 py-2.5 max-md:px-3">
            <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
              <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                {filteredQuestions.map((_, i) => {
                  const s = qStates[filteredQuestions[i]?.id ?? -1];
                  const isCur = i === currentQ;
                  return (
                    <button
                      key={i}
                      onClick={() => goTo(i)}
                      aria-label={`Go to question ${i + 1}`}
                      className={`h-1.5 shrink-0 rounded-full transition-all duration-300 ${
                        isCur ? "bg-foreground w-5" :
                        s?.status === "correct" ? "bg-primary/60 w-1.5" :
                        s?.status === "incorrect" ? "bg-red-400 w-1.5" :
                        s?.markedForReview ? "bg-amber-400 w-1.5" :
                        "bg-border w-1.5"
                      }`}
                    />
                  );
                })}
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-muted">
                {currentQ + 1}<span className="text-border/80"> / </span>{filteredQuestions.length}
              </span>
              {q && (
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                    q.difficulty === "Easy"
                      ? "bg-primary/10 text-primary"
                      : q.difficulty === "Medium"
                        ? "bg-amber-100 text-amber-600"
                        : "bg-red-100 text-red-500"
                  }`}
                >
                  {q.difficulty}
                </span>
              )}
            </div>
            <button
              onClick={toggleReview}
              className={`shrink-0 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold transition-all ${
                state.markedForReview
                  ? "bg-amber-50 text-amber-600 ring-1 ring-amber-200"
                  : "text-muted hover:bg-surface hover:text-foreground"
              }`}
              title="Flag for review"
            >
              <Flag size={11} weight={state.markedForReview ? "fill" : "regular"} />
              <span className="max-sm:hidden">{state.markedForReview ? "Flagged" : "Flag"}</span>
            </button>
          </div>

          {/* Mobile passage controls */}
          {passage && (
            <div className="border-b border-border/30 px-5 py-2 md:hidden">
              <button
                onClick={() => setHidePassage(!hidePassage)}
                className="flex items-center gap-1.5 text-[11px] font-bold text-primary"
              >
                {hidePassage ? <Eye size={12} /> : <EyeSlash size={12} />}
                {hidePassage ? "Show passage" : "Hide passage"}
              </button>
            </div>
          )}
          {passage && !hidePassage && (
            <div className="max-h-[220px] overflow-y-auto border-b border-border/30 bg-surface/30 px-5 py-3 md:hidden">
              <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-muted">{passage.title}</p>
              {passage.content.split("\n\n").map((para, i) => (
                <p key={i} className={`mb-2 text-[16px] leading-[1.6] text-foreground/90 ${para.startsWith("•") ? "pl-3" : ""}`}>{para}</p>
              ))}
            </div>
          )}

          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto px-8 py-8 max-md:px-5 max-md:py-5">
            <div className="mx-auto w-full max-w-[640px]">
              {!q ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <p className="text-[13px] font-bold text-muted">No questions in this topic yet.</p>
                  <Link href="/practice/questions" className="mt-4 text-[13px] font-bold text-primary hover:underline">
                    Back to Question Bank
                  </Link>
                </div>
              ) : (
                <>
                  {/* Question */}
                  <p className="mb-7 text-[18px] font-medium leading-[1.7] text-foreground max-md:text-[16px] max-md:mb-6">
                    {q.topic === "Math" ? <MathText>{q.question}</MathText> : q.question}
                  </p>

                  {/* Hint */}
                  {!checked && !selected && (
                    <p className="mb-3 text-[10px] font-black uppercase tracking-wider text-muted/70">
                      {q.type === "grid-in"
                        ? "↓ Type your answer"
                        : "↓ Choose the best answer"}
                    </p>
                  )}

                  {/* Grid-in */}
                  {q.type === "grid-in" ? (
                    <GridInInput
                      value={selected ?? ""}
                      onChange={(v) => { if (!checked) setSelected(v); }}
                      onSubmit={() => { if (!checked && selected) handleCheck(); }}
                      checked={checked}
                      isCorrect={
                        checked
                          ? gridInMatches(selected ?? "", q.correct, q.acceptedAnswers)
                          : null
                      }
                      correct={q.correct}
                      acceptedAnswers={q.acceptedAnswers}
                    />
                  ) : null}

                  {/* Answer choices */}
                  <div
                    className={`gap-2 ${q.type === "grid-in" ? "hidden" : ""} ${
                      q.topic === "Math" ? "grid grid-cols-1 sm:grid-cols-2" : "flex flex-col"
                    }`}
                  >
                    {q.choices.map((choice, idx) => {
                      const isSelected = selected === choice.label;
                      const isCorrectAnswer = choice.label === q.correct;
                      const isShaking = shakeId === choice.label;
                      const isGlowing = glowId === choice.label;

                      let containerClass = "group relative flex items-center gap-4 rounded-xl border px-4 py-3.5 text-left transition-all duration-200 max-md:px-3 max-md:py-3 ";
                      let labelClass = "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[1.5px] text-[12px] font-black transition-all ";

                      if (checked) {
                        if (isCorrectAnswer) {
                          containerClass += `border-primary/50 bg-primary/[0.05] ${isGlowing ? "animate-correct-glow" : ""}`;
                          labelClass += "border-primary bg-primary text-white";
                        } else if (isSelected && !isCorrectAnswer) {
                          containerClass += `border-red-300 bg-red-50/60 ${isShaking ? "animate-shake" : ""}`;
                          labelClass += "border-red-400 bg-red-100 text-red-500";
                        } else {
                          containerClass += "border-border/30 bg-white opacity-40 cursor-default";
                          labelClass += "border-border/40 bg-surface text-muted/50";
                        }
                      } else if (isSelected) {
                        containerClass += "border-foreground/30 bg-surface/60 cursor-pointer";
                        labelClass += "border-foreground bg-foreground text-white";
                      } else {
                        containerClass += "border-border bg-white hover:border-foreground/20 hover:bg-surface/50 cursor-pointer";
                        labelClass += "border-border bg-white text-muted group-hover:border-foreground/40 group-hover:text-foreground";
                      }

                      return (
                        <div key={choice.label} className="relative">
                          {isCorrectAnswer && showConfetti && <ConfettiBurst active={showConfetti} />}
                          <button
                            onClick={() => { if (!checked) setSelected(choice.label); }}
                            disabled={checked}
                            className={containerClass}
                          >
                            <span className={labelClass}>
                              {checked && isCorrectAnswer ? <CheckCircle size={16} weight="fill" /> :
                               checked && isSelected && !isCorrectAnswer ? <XCircle size={16} weight="fill" /> :
                               choice.label}
                            </span>
                            <span className={`flex-1 text-[16px] leading-[1.6] ${
                              checked && !isCorrectAnswer && !isSelected ? "text-muted/60" :
                              checked && isCorrectAnswer ? "font-semibold text-foreground" :
                              "text-foreground"
                            }`}>
                              {q.topic === "Math" ? <MathText>{choice.text}</MathText> : choice.text}
                            </span>
                            {checked && isCorrectAnswer && (
                              <span className="shrink-0 text-[9px] font-black uppercase tracking-wider text-primary">Correct</span>
                            )}
                            {checked && isSelected && !isCorrectAnswer && (
                              <span className="shrink-0 text-[9px] font-black uppercase tracking-wider text-red-500">Wrong</span>
                            )}
                            {!checked && !isSelected && (
                              <span className="shrink-0 hidden font-mono text-[10px] font-bold text-muted/40 opacity-0 group-hover:opacity-100 transition-opacity sm:inline">
                                {idx + 1}
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Result + explanation */}
                  {checked && (
                    <div className={`mt-6 animate-slide-up-in overflow-hidden rounded-xl border ${
                      state.status === "correct"
                        ? "border-primary/25 bg-primary/[0.03]"
                        : "border-red-200 bg-red-50/40"
                    }`}>
                      <div className="flex items-center gap-2.5 px-5 py-3 border-b border-current/10 max-md:px-4">
                        <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                          state.status === "correct" ? "bg-primary/15" : "bg-red-100"
                        }`}>
                          {state.status === "correct"
                            ? <CheckCircle size={15} weight="fill" className="text-primary" />
                            : <XCircle size={15} weight="fill" className="text-red-500" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-[13px] font-black ${
                            state.status === "correct" ? "text-primary" : "text-red-600"
                          }`}>
                            {state.status === "correct"
                              ? `Correct${comboMultiplier > 1 ? ` · ${comboMultiplier}× XP` : ""}`
                              : `Incorrect — answer is ${q.correct}`}
                          </p>
                        </div>
                        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-muted">
                          Why
                        </span>
                      </div>
                      <p className="px-5 py-4 text-[15px] leading-[1.6] text-foreground/90 max-md:px-4 max-md:text-[14px]">
                        {q.topic === "Math" ? <MathText>{q.explanation}</MathText> : q.explanation}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer nav ── */}
      <footer className="relative z-30 flex h-14 shrink-0 items-center justify-between border-t border-border/60 bg-white px-5 max-md:h-14 max-md:px-3">
        {/* Left: bank button */}
        <button
          onClick={() => setShowBank(!showBank)}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-foreground transition-colors hover:bg-surface"
          title="Jump to a question"
        >
          <span className="text-muted">Q</span>
          <span className="font-mono font-black tabular-nums">{currentQ + 1}</span>
          <span className="text-border">/</span>
          <span className="font-mono text-muted tabular-nums">{filteredQuestions.length}</span>
          <CaretRight size={9} weight="bold" className={`text-muted transition-transform ${showBank ? "rotate-90" : "-rotate-90"}`} />
        </button>

        {/* Center: accuracy */}
        <div className="hidden sm:flex items-center gap-2 text-[11px]">
          <span className="flex items-center gap-1 font-bold text-foreground">
            <Target size={11} className="text-primary" />
            <span className="font-mono tabular-nums">{accuracy}%</span>
            <span className="font-medium text-muted">accuracy</span>
          </span>
          <span className="text-border">·</span>
          <span className="font-bold text-foreground">
            <span className="font-mono tabular-nums">{correctCount}</span>
            <span className="ml-1 font-medium text-muted">correct</span>
          </span>
        </div>

        {/* Right: Prev + primary */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrev}
            disabled={currentQ === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
            title="Previous"
          >
            <CaretLeft size={13} weight="bold" />
          </button>

          {checked ? (
            <button
              onClick={handleNext}
              disabled={currentQ >= filteredQuestions.length - 1 && filteredQuestions.every((fq) => qStates[fq.id]?.status !== "unanswered")}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-5 text-[12.5px] font-black text-white shadow-sm shadow-primary/20 transition-all hover:bg-primary-hover hover:shadow-md hover:shadow-primary/25 active:scale-[0.97] disabled:opacity-40"
            >
              {currentQ >= filteredQuestions.length - 1 ? (
                <><Trophy size={13} weight="fill" /> Finish</>
              ) : (
                <>Next <CaretRight size={12} weight="bold" /></>
              )}
            </button>
          ) : (
            <button
              onClick={handleCheck}
              disabled={!selected}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-5 text-[12.5px] font-black text-white shadow-sm shadow-primary/20 transition-all hover:bg-primary-hover hover:shadow-md hover:shadow-primary/25 active:scale-[0.97] disabled:opacity-35 disabled:shadow-none"
            >
              <CheckCircle size={13} weight="bold" />
              {!selected ? "Pick an answer" : "Check"}
            </button>
          )}
        </div>
      </footer>

      {/* ── Question bank drawer ── */}
      {showBank && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm" onClick={() => setShowBank(false)} />
          <div className="fixed bottom-12 left-0 z-50 w-full sm:left-4 sm:w-[380px] sm:bottom-14 animate-[slideUp_0.2s_ease-out]">
            <div className="mx-2 rounded-2xl border border-border bg-white shadow-2xl sm:mx-0">
              <div className="flex items-center justify-between border-b border-border/40 px-5 py-3">
                <h3 className="text-[12.5px] font-black uppercase tracking-wider text-foreground">
                  Navigator
                </h3>
                <button
                  onClick={() => setShowBank(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-foreground"
                >
                  <X size={12} weight="bold" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/30 px-5 py-2">
                {[
                  { color: "bg-primary", label: "Correct" },
                  { color: "bg-red-400", label: "Incorrect" },
                  { color: "bg-amber-400", label: "Flagged" },
                  { color: "bg-border", label: "Unanswered" },
                ].map((l) => (
                  <div key={l.label} className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${l.color}`} />
                    <span className="text-[10px] font-bold text-muted">{l.label}</span>
                  </div>
                ))}
              </div>
              <div className="max-h-[300px] overflow-y-auto p-4">
                <div className="grid grid-cols-6 gap-1.5">
                  {filteredQuestions.map((question, i) => {
                    const s = qStates[question.id] ?? { status: "unanswered" as QStatus, selected: null, markedForReview: false };
                    const isCurrent = i === currentQ;
                    let bg = "bg-surface text-muted";
                    let border = "border-transparent";
                    if (s.status === "correct") { bg = "bg-primary/15 text-primary"; border = "border-primary/30"; }
                    else if (s.status === "incorrect") { bg = "bg-red-100 text-red-500"; border = "border-red-200"; }
                    else if (s.markedForReview) { bg = "bg-amber-100 text-amber-600"; border = "border-amber-200"; }
                    if (isCurrent) border = "border-foreground ring-2 ring-foreground/15";
                    return (
                      <button
                        key={question.id}
                        onClick={() => goTo(i)}
                        className={`flex h-9 w-full items-center justify-center rounded-lg border ${border} ${bg} font-mono text-[11px] font-bold transition-all hover:scale-[1.04]`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border/40 px-5 py-3">
                <div className="flex items-center gap-3 text-[10px] font-bold text-muted">
                  <span><span className="text-primary">{correctCount}</span> correct</span>
                  <span><span className="text-red-500">{answeredCount - correctCount}</span> incorrect</span>
                </div>
                <span className="text-[10px] font-bold text-muted">
                  {filteredQuestions.length - answeredInTopic} remaining
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Math add-ons ── */}
      <DesmosCalculator open={showCalc} onClose={() => setShowCalc(false)} />
      <MathReferenceSheet open={showReference} onClose={() => setShowReference(false)} />
      <MathScratchPad
        open={showScratch}
        onClose={() => setShowScratch(false)}
        questionId={q?.id ?? null}
      />

      {/* ── Session Summary ── */}
      {showSummary && (
        <SessionSummary
          answeredCount={answeredCount}
          correctCount={correctCount}
          timerSeconds={timerSeconds}
          qStates={qStates}
          onRestart={handleRestart}
          onReviewMistakes={handleReviewMistakes}
          questions={questions}
        />
      )}
    </div>
  );
}

/* ─── Small bits ─── */

function ToolBtn({
  active,
  onClick,
  icon,
  title,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
        active ? "bg-primary/15 text-primary" : "text-muted hover:bg-white hover:text-foreground"
      }`}
    >
      {icon}
    </button>
  );
}
