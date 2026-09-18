"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  Microphone,
  Square,
  Sparkle,
  PencilLine,
  ArrowCounterClockwise,
  Shuffle,
  Check,
  Timer,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { recordPracticeSession } from "@/lib/activity/record";
import { markTestDone } from "@/lib/completed-tests";
import { useGrade } from "@/hooks/useGrade";
import GradePanel from "@/components/GradePanel";
import { ExamChrome } from "@/components/exam";
import { ReportModal } from "@/components/exam/ReportCard";
import { CUE_CARDS, cuePrompt, pickCueFrom, type CueCard } from "@/lib/speaking/cues";
import { useMediaRecorder } from "@/lib/speaking/use-media-recorder";
import type { MockHooks } from "@/lib/mock-exam";
import { Spinner } from "@/components/ui/spinner";

type Step = "prompt" | "prep" | "record" | "review";

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function SpeakingExam({ mock }: { mock?: MockHooks } = {}) {
  const testsHubHref = useTestsHubHref();
  const searchParams = useSearchParams();
  const bookId = searchParams.get("book");
  const testNumber = Number(searchParams.get("test"));
  const partParam = Number(searchParams.get("part"));
  const speakingPart =
    partParam === 1 || partParam === 3 ? partParam : 2;
  const [bank, setBank] = useState<CueCard[]>(CUE_CARDS);
  const [cue, setCue] = useState<CueCard>(() => pickCueFrom(CUE_CARDS));
  const [bankSource, setBankSource] = useState<string>("fallback");
  const [bankReady, setBankReady] = useState(false);
  const [step, setStep] = useState<Step>("prompt");
  const [prepLeft, setPrepLeft] = useState(60);
  const [notes, setNotes] = useState("");
  const [transcript, setTranscript] = useState("");
  const [attempt, setAttempt] = useState(1);
  // The report opens itself the moment grading settles, and this reopens it.
  const [reportOpen, setReportOpen] = useState(false);

  const {
    status: gradeStatus,
    grade,
    error: gradeError,
    proOnly: gradeProOnly,
    mock: gradeIsMock,
    run: runGrade,
    reset: resetGrade,
  } = useGrade();
  const recorder = useMediaRecorder();
  const { isFullscreen, toggleFullscreen } = useExamFocus({
    active: step === "prep" || step === "record",
  });

  const prepRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const autoStartRecord = useRef(false);

  // Live Part 2 bank from Cambridge (Firestore)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/speaking/cues", { credentials: "same-origin" });
        if (!res.ok) throw new Error("cues fetch failed");
        const json = (await res.json()) as {
          cues?: CueCard[];
          source?: string;
        };
        if (cancelled) return;
        const cues = Array.isArray(json.cues) && json.cues.length > 0 ? json.cues : CUE_CARDS;
        setBank(cues);
        setBankSource(json.source ?? "catalog");
        setCue((prev) => {
          // Keep current if still in bank; else pick fresh from live set
          if (cues.some((c) => c.id === prev.id)) return prev;
          return pickCueFrom(cues);
        });
      } catch {
        if (!cancelled) setBankSource("fallback");
      } finally {
        if (!cancelled) setBankReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (step !== "prep") {
      if (prepRef.current) clearInterval(prepRef.current);
      return;
    }
    prepRef.current = setInterval(() => {
      setPrepLeft((t) => {
        if (t <= 1) {
          if (prepRef.current) clearInterval(prepRef.current);
          autoStartRecord.current = true;
          setStep("record");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      if (prepRef.current) clearInterval(prepRef.current);
    };
  }, [step]);

  useEffect(() => {
    if (step === "record" && autoStartRecord.current) {
      autoStartRecord.current = false;
      void beginRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const stopRecognition = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
  };

  const startRecognition = () => {
    if (typeof window === "undefined") return;
    const W = window as unknown as {
      SpeechRecognition?: new () => unknown;
      webkitSpeechRecognition?: new () => unknown;
    };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!SR) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec: any = new (SR as any)();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = "en-US";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (e: any) => {
        let chunk = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) chunk += e.results[i][0].transcript;
        }
        if (chunk) {
          setTranscript((prev) => (prev ? `${prev} ${chunk.trim()}` : chunk.trim()));
        }
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      /* optional */
    }
  };

  const beginRecording = useCallback(async () => {
    stopRecognition();
    setTranscript("");
    const ok = await recorder.start();
    if (!ok) {
      toast.error("Could not open microphone");
      return;
    }
    startRecognition();
  }, [recorder]);

  const handleNewCard = () => {
    recorder.reset();
    stopRecognition();
    resetGrade();
    setReportOpen(false);
    setCue(pickCueFrom(bank, cue.id));
    setStep("prompt");
    setPrepLeft(60);
    setNotes("");
    setTranscript("");
    setAttempt(1);
  };

  const handleStartPrep = () => {
    setPrepLeft(60);
    setStep("prep");
  };

  const handleSkipToRecord = () => {
    setStep("record");
    void beginRecording();
  };

  const handleStop = () => {
    recorder.stop();
    stopRecognition();
    setStep("review");
    toast.success("Saved. Listen, fix transcript if needed, then grade.");
  };

  const handleRespeak = () => {
    recorder.reset();
    stopRecognition();
    resetGrade();
    setReportOpen(false);
    setTranscript("");
    setAttempt((a) => a + 1);
    setStep("record");
    setTimeout(() => {
      void beginRecording();
    }, 50);
  };

  const handleSubmit = async () => {
    const text = transcript.trim();
    if (text.length < 20) {
      toast.error("Add a short transcript of what you said (type or auto).");
      return;
    }
    const outcome = await runGrade({
      module: "speaking",
      taskType: "Speaking Part 2 (long turn)",
      prompt: cuePrompt(cue),
      text,
    });
    // Open it either way: a refusal resolves null, and a Pro paywall or a
    // notice is exactly what the reader needs to read.
    setReportOpen(true);
    if (!outcome) return;
    const g = outcome.grade;

    // AI grading is switched off, so there is no measurement to file — see the
    // same guard in the writing paper. The report is shown; it does not count.
    if (outcome.mock) {
      if (mock) mock.onComplete({ skill: "Speaking", band: g.band });
      return;
    }

    // Persist so Daily Challenge (`match.module === "speaking"`) marks the cue-card
    // tile done. Omit correct/total so the progress strip shows Band (not 0/0).
    const packSource =
      bookId && Number.isFinite(testNumber) && testNumber > 0
        ? `${bookId}/test-${testNumber}`
        : null;
    const activityType = packSource ? `part-${speakingPart}` : "part-2";
    const source = packSource ?? `speaking/part-2/${cue.id}`;
    const saved = await recordPracticeSession({
      module: "speaking",
      activityType,
      source,
      label: `Speaking · Part ${speakingPart} · ${cue.topic.slice(0, 40)}`,
      bandEstimate: g.band,
      durationSeconds: recorder.durationSec,
      criteria: g.criteria?.map((c) => ({ name: c.name, band: c.band })),
      submitId: `speaking:${source}:${activityType}`,
      details: {
        topic: cue.topic,
        cueId: cue.id,
        attempt,
        // Cap transcript so large pastes never fail the session write.
        transcript: text.slice(0, 4000),
      },
    });
    if (saved.ok) {
      // The server writes this key for every speaking session (`testKey` in
      // session-write is built from source + activity_type, pack or not), so
      // marking only pack cards left a plain cue card ticked on the account and
      // blank in this tab until the next reconcile — and blank on the phone's
      // Speaking Room, which shows the same cards.
      markTestDone(`speaking:${source}:${activityType}`);
      toast.success(`Submitted — Band ${g.band.toFixed(1)} · Daily Challenge updated`);
    } else {
      toast.error(
        `Band ${g.band.toFixed(1)} graded, but progress wasn't saved. Sign in and submit again for Daily Challenge.`,
      );
    }

    // Full-mock: final stage — hand the band up so the runner shows the summary.
    if (mock) mock.onComplete({ skill: "Speaking", band: g.band });
  };

  const words = transcript.split(/\s+/).filter(Boolean).length;
  const stepOrder: Step[] = ["prompt", "prep", "record", "review"];
  const canSubmit =
    step === "review" &&
    gradeStatus !== "done" &&
    gradeStatus !== "loading" &&
    transcript.trim().length >= 20;

  const stepLabel =
    step === "prompt"
      ? "Cue card"
      : step === "prep"
        ? "Prepare"
        : step === "record"
          ? "Speak"
          : attempt > 1
            ? `Review · attempt ${attempt}`
            : "Review";

  return (
    <ExamChrome
      backHref={testsHubHref}
      onBack={mock?.onQuit}
      backLabel={mock ? "Quit mock" : "Tests"}
      moduleLabel="IELTS Speaking · Part 2"
      title={stepLabel}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      primaryAction={
        step === "review" && gradeStatus !== "done"
          ? {
              label: gradeStatus === "loading" ? "Submitting…" : "Submit",
              onClick: () => void handleSubmit(),
              disabled: gradeStatus === "loading" || transcript.trim().length < 20,
            }
          : step === "prompt"
            ? { label: "Prepare", onClick: handleStartPrep }
            : step === "prep"
              ? { label: "Start speaking", onClick: handleSkipToRecord }
              : step === "record" && recorder.isRecording
                ? { label: "Stop", onClick: handleStop, variant: "dark" }
                : undefined
      }
    >
      {/* Centered overlay while AI grades / session saves */}
      {gradeStatus === "loading" && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-md"
          role="status"
          aria-live="polite"
          aria-label="Submitting"
        >
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/95 px-8 py-7 shadow-2xl">
            <Spinner size={40} strokeWidth={3} className="text-primary" label="" />
            <p className="text-sm font-bold text-slate-900">Submitting…</p>
            <p className="text-xs text-slate-500">AI examiner is scoring your long turn</p>
          </div>
        </div>
      )}

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
          <div className="mb-6 flex items-center justify-center gap-2" aria-hidden>
            {stepOrder.map((s, i) => {
              const cur = stepOrder.indexOf(step);
              const done = i < cur;
              const active = s === step;
              return (
                <span
                  key={s}
                  className={`h-1.5 rounded-full transition-all ${
                    active ? "w-6 bg-primary" : done ? "w-1.5 bg-primary/40" : "w-1.5 bg-slate-200"
                  }`}
                />
              );
            })}
          </div>

          {/* Cue card */}
          {step === "prompt" && (
            <div className="flex flex-1 flex-col animate-[fadeIn_0.2s_ease-out]">
              <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                You will speak for 1–2 minutes
              </p>
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                {cue.source && (
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {cue.source}
                    {bankReady && bankSource !== "fallback" ? (
                      <span className="ml-1.5 font-normal normal-case text-slate-400">
                        · {bank.length} cards
                      </span>
                    ) : null}
                  </p>
                )}
                <h1 className="text-xl font-semibold leading-snug tracking-tight text-slate-900">
                  {cue.topic}
                </h1>
                <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  You should say
                </p>
                <ul className="mt-2 space-y-2.5">
                  {cue.bullets.map((b) => (
                    <li key={b} className="flex gap-2.5 text-sm leading-snug text-slate-700">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span className="first-letter:uppercase">{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-auto space-y-2 pt-8">
                <Button onClick={handleStartPrep} className="h-12 w-full gap-2 text-sm">
                  <Timer className="h-4 w-4" />
                  Prepare (1 min)
                </Button>
                <button
                  type="button"
                  onClick={handleSkipToRecord}
                  className="h-11 w-full rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Skip prep — record now
                </button>
              </div>
            </div>
          )}

          {step === "prep" && (
            <div className="flex flex-1 flex-col animate-[fadeIn_0.2s_ease-out]">
              <div className="mb-6 text-center">
                <p className="font-mono text-4xl font-bold tabular-nums text-slate-900">{prepLeft}s</p>
                <p className="mt-1 text-xs text-slate-500">Keywords only — not full sentences</p>
              </div>
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">{cue.topic}</p>
              </div>
              <div className="flex min-h-[140px] flex-1 flex-col rounded-xl border border-slate-200 bg-white p-4">
                <span className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <PencilLine className="h-3.5 w-3.5" /> Notes
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  autoFocus
                  placeholder="Bullet words… who / when / why"
                  className="min-h-[100px] flex-1 resize-none border-0 bg-transparent text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <div className="mt-6">
                <Button onClick={handleSkipToRecord} className="h-12 w-full gap-2 text-sm">
                  <Microphone className="h-4 w-4" />
                  Start speaking
                </Button>
              </div>
            </div>
          )}

          {step === "record" && (
            <div className="flex flex-1 flex-col items-center animate-[fadeIn_0.2s_ease-out]">
              <p className="mb-2 max-w-sm text-center text-sm font-semibold leading-snug text-slate-900">
                {cue.topic}
              </p>
              <p className="mb-10 text-center text-[11px] text-slate-500">Aim for 1–2 minutes</p>

              <p className="mb-8 font-mono text-5xl font-bold tabular-nums tracking-tight text-slate-900">
                {formatTime(recorder.durationSec)}
              </p>

              {recorder.isRecording ? (
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Stop recording"
                  className="relative flex h-20 w-20 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg transition active:scale-95"
                >
                  <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
                  <Square className="relative h-7 w-7 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void beginRecording()}
                  aria-label="Start recording"
                  className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-primary hover:text-primary active:scale-95"
                >
                  <Microphone className="h-8 w-8" />
                </button>
              )}

              <p className="mt-6 text-xs font-medium text-slate-500">
                {recorder.isRecording ? "Recording… tap to stop" : "Tap mic to start"}
              </p>
              {recorder.error && (
                <p className="mt-3 max-w-xs text-center text-xs text-rose-600">{recorder.error}</p>
              )}

              <ul className="mt-10 w-full space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                {cue.bullets.map((b) => (
                  <li key={b} className="text-[12px] text-slate-600 first-letter:uppercase">
                    · {b}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step === "review" && (
            <div className="flex flex-1 flex-col animate-[fadeIn_0.2s_ease-out] pb-28">
              <div className="mb-4 flex items-center justify-center gap-2 text-sm text-slate-600">
                <Check className="h-4 w-4 text-primary" />
                <span className="font-semibold text-slate-900">{formatTime(recorder.durationSec)}</span>
                <span className="text-slate-400">·</span>
                <span>attempt {attempt}</span>
              </div>

              {recorder.audioUrl ? (
                <audio controls src={recorder.audioUrl} className="mb-5 w-full" preload="metadata" />
              ) : (
                <p className="mb-5 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-center text-xs text-slate-500">
                  No audio saved — you can still paste a transcript and submit.
                </p>
              )}

              <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Transcript{" "}
                <span className="font-normal normal-case text-slate-400">
                  (scored from this text, not the recording · {words} words
                  {transcript.trim().length < 20 ? " · min ~20 characters to submit" : ""})
                </span>
              </label>
              <textarea
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                disabled={gradeStatus === "loading" || gradeStatus === "done"}
                placeholder="What you said (auto in Chrome/Edge, or type here)…"
                className="mb-5 h-28 w-full resize-none rounded-xl border border-slate-200 p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary/20 disabled:bg-slate-50 disabled:text-slate-600"
              />

              {/* The result arrives in the report dialog, the same one the
                  writing paper opens. It used to render inline here, under the
                  transcript box — so one submit handed back a page section and
                  the other handed back a modal, for the same document. This
                  strip is what reopens it once it has been closed. */}
              {(gradeStatus === "done" || gradeStatus === "error") && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                      Submitted
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-muted">
                      {grade ? (
                        <>
                          {gradeIsMock ? "Sample band" : "Estimated band"}{" "}
                          <span className="font-bold text-foreground">
                            {grade.band.toFixed(1)}
                          </span>
                        </>
                      ) : (
                        "Your answer was saved."
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="h-8 shrink-0 rounded-lg bg-brand-primary px-3 text-[12px] font-semibold text-white transition-colors hover:bg-brand-wine"
                  >
                    View AI report
                  </button>
                </div>
              )}

              <div className="mt-auto space-y-2 pt-4">
                <Button
                  onClick={handleRespeak}
                  variant="outline"
                  disabled={gradeStatus === "loading"}
                  className="h-12 w-full gap-2 border-slate-300 text-sm hover:border-brand-primary/40 hover:bg-brand-surface hover:text-brand-wine"
                >
                  <ArrowCounterClockwise className="h-4 w-4" />
                  Re-speak this card
                </Button>
                <button
                  type="button"
                  onClick={handleNewCard}
                  disabled={gradeStatus === "loading"}
                  className="flex h-11 w-full items-center justify-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  New cue card
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky submit bar — last stage only (mirrors R/L/W exam Submit) */}
        {step === "review" && gradeStatus !== "done" && (
          <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/90">
            <div className="mx-auto w-full max-w-lg space-y-1.5">
              <Button
                onClick={() => void handleSubmit()}
                disabled={gradeStatus === "loading" || transcript.trim().length < 20}
                className="h-12 w-full gap-2 text-sm font-semibold"
              >
                <Sparkle className="h-4 w-4" />
                {gradeStatus === "loading"
                  ? "Submitting…"
                  : gradeStatus === "error"
                    ? "Try submit again"
                    : "Submit for band score"}
              </Button>
              {!canSubmit && gradeStatus !== "loading" && (
                <p className="text-center text-[11px] text-slate-500">
                  Type or auto-fill a transcript (at least 20 characters) to submit.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* No figure on the header: one long turn is one card, and that card
          already carries the band. The writing report puts a pill up here
          because its overall is weighted across two tabs and belongs to
          neither of them — there is no second number to show on this one. */}
      <ReportModal open={reportOpen} onOpenChange={setReportOpen} title="AI Examiner Report">
        {/* No tabs: Part 2 is one long turn and one band. Tabs exist on the
            writing report because Academic Writing is two separately-marked
            answers — see `ReportTabs`. */}
        <GradePanel
          status={gradeStatus}
          grade={grade}
          error={gradeError}
          proOnly={gradeProOnly}
          mock={gradeIsMock}
          title="Speaking Part 2"
        />
      </ReportModal>
    </ExamChrome>
  );
}
