"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  ChevronLeft,
  Mic,
  Square,
  Clock,
  Sparkles,
  History,
  PenTool,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { recordPracticeSession } from "@/lib/activity/record";
import { useGrade } from "@/hooks/useGrade";
import GradePanel from "@/components/GradePanel";

const CUE_CARD_TOPIC = "Describe a book that had a major influence on you.";
const CUE_CARD_PROMPT = `${CUE_CARD_TOPIC}\nYou should say: what book it is and who wrote it; when you read it; what it is about; and explain why it had a major influence on you.`;

const SpeechSpectrogram = ({ isActive }: { isActive: boolean }) => {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!isActive) return;
    let animationId: number;
    const update = () => {
      setPhase((prev) => (prev + 0.18) % (Math.PI * 2));
      animationId = requestAnimationFrame(update);
    };
    animationId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationId);
  }, [isActive]);

  if (!isActive) return null;

  const width = 320;
  const height = 48;

  const getPath = (amplitude: number, freq: number, phaseShift: number) => {
    const points = [];
    for (let x = 0; x <= width; x += 4) {
      const envelope = Math.sin((x / width) * Math.PI);
      const y = height / 2 + Math.sin(x * freq + phase + phaseShift) * amplitude * envelope;
      points.push(`${x},${y}`);
    }
    return `M 0,${height / 2} L ${points.join(" L ")} L ${width},${height / 2}`;
  };

  const path1 = getPath(16, 0.04, 0);
  const path2 = getPath(10, 0.07, Math.PI / 2);
  const path3 = getPath(6, 0.11, Math.PI);

  return (
    <div className="relative flex h-16 w-full max-w-xs items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white px-4">
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="overflow-visible">
        <defs>
          <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38d97f" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#2ecc71" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0a7a3a" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#78deac" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#2ecc71" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#38d97f" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <path d={path2} fill="none" stroke="url(#waveGrad2)" strokeWidth="2" className="transition-all duration-75" />
        <path d={path3} fill="none" stroke="#2ecc71" strokeWidth="1" strokeDasharray="3,3" opacity="0.35" className="transition-all duration-75" />
        <path d={path1} fill="none" stroke="url(#waveGrad1)" strokeWidth="3" className="transition-all duration-75" />
      </svg>
    </div>
  );
};

export default function SpeakingExamPage() {
  const testsHubHref = useTestsHubHref();
  const [prepTimeLeft, setPrepTimeLeft] = useState(60);
  const [isPrepping, setIsPrepping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasRecorded, setHasRecorded] = useState(false);
  const [isPlayingBack, setIsPlayingBack] = useState(false);
  const [scratchpadText, setScratchpadText] = useState("");
  const [transcript, setTranscript] = useState("");
  const { status: gradeStatus, grade, error: gradeError, run: runGrade } = useGrade();
  const { isFullscreen, toggleFullscreen } = useExamFocus({
    active: isPrepping || isRecording,
  });

  const prepTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const insertTemplate = () => {
    setScratchpadText(
      `- Key points to cover:\n  1. What book and author:\n  2. When I first read it:\n  3. Main plot / themes:\n  4. Why it influenced me:`
    );
    toast.success("Outline template inserted!");
  };

  const insertKeywords = () => {
    setScratchpadText((prev) =>
      prev + (prev ? "\n" : "") + "Boosters: profoundly resonated, literary masterpiece, paradigm shift, thought-provoking"
    );
    toast.success("Vocabulary boosters inserted!");
  };

  useEffect(() => {
    if (isPrepping && prepTimeLeft > 0) {
      prepTimerRef.current = setInterval(() => {
        setPrepTimeLeft((prev) => {
          if (prev <= 1) {
            setIsPrepping(false);
            clearInterval(prepTimerRef.current!);
            toast.success("Preparation time over! Please start speaking now.");
            handleStartRecording();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (prepTimerRef.current) clearInterval(prepTimerRef.current);
    }
    return () => {
      if (prepTimerRef.current) clearInterval(prepTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPrepping, prepTimeLeft]);

  useEffect(() => {
    if (isRecording) {
      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    }
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, [isRecording]);

  const handleStartPrep = () => {
    setIsPrepping(true);
    toast.info("Preparation timer started. Outlining your notes.");
  };

  const startSpeechRecognition = () => {
    if (typeof window === "undefined") return;
    const SR =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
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
        if (chunk) setTranscript((prev) => (prev ? `${prev} ${chunk.trim()}` : chunk.trim()));
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      /* recognition unavailable — manual transcript */
    }
  };

  const handleStartRecording = () => {
    setIsPrepping(false);
    setRecordingSeconds(0);
    setIsRecording(true);
    setHasRecorded(false);
    startSpeechRecognition();
    toast.info("Recording started. Speak clearly into your mic.");
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    setHasRecorded(true);
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    toast.success("Response captured. Add/edit your transcript, then grade it.");
  };

  const gradeSpeaking = async () => {
    const text = transcript.trim();
    if (text.length < 20) {
      toast.error("Add a transcript of your answer (type or dictate) to grade it.");
      return;
    }
    const g = await runGrade({
      module: "speaking",
      taskType: "Speaking Part 2 (long turn)",
      prompt: CUE_CARD_PROMPT,
      text,
    });
    if (g) {
      void recordPracticeSession({
        module: "speaking",
        activityType: "part-2",
        label: "Speaking · Part 2",
        bandEstimate: g.band,
        durationSeconds: recordingSeconds,
        criteria: g.criteria?.map((c) => ({ name: c.name, band: c.band })),
        details: { topic: CUE_CARD_TOPIC, transcript: text },
      });
    }
  };

  const handlePlayback = () => {
    setIsPlayingBack(!isPlayingBack);
    toast.info(isPlayingBack ? "Playback paused" : "Playing back your speech...");
  };

  const formatSeconds = (total: number) => {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex h-screen min-h-screen flex-col overflow-hidden font-sans bg-white text-slate-900">

      {/* HEADER */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-2 flex shrink-0 items-center justify-between z-30">
        <div className="flex items-center gap-3">
          <Link
            href={testsHubHref}
            className="flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to Tests
          </Link>
          <span className="h-4 w-px bg-slate-200" />
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              IELTS Speaking
            </span>
            <h2 className="text-xs font-semibold tracking-tight text-slate-900">
              Simulation room · Part 2
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
            Practice mode
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={toggleFullscreen}
            className="h-7 w-7"
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </header>

      {/* MAIN LAYOUT */}
      <div className="flex flex-1 flex-col overflow-hidden md:flex-row">

        {/* LEFT — Examiner card, Cue card, Scratchpad, Prep timer */}
        <div className="flex w-full flex-col justify-between space-y-5 overflow-y-auto border-b border-slate-200 bg-slate-50 p-5 md:w-1/2 md:border-b-0 md:border-r md:p-8">
          <div className="space-y-5">

            {/* Examiner card */}
            <div className="rounded-xl border border-slate-200 bg-white flex gap-4 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-white">
                SP
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-[10px] font-semibold text-slate-500">
                  <span>Examiner · Sarah Parker</span>
                  <span className="flex items-center gap-1.5 text-emerald-600">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                    Listening live
                  </span>
                </div>
                <p className="font-serif text-[13px] italic leading-relaxed text-slate-600">
                  &quot;Hello. Welcome to Part 2 of the IELTS Speaking exam. I will give you a card
                  with a topic, and you will have one minute to prepare your response. Afterwards,
                  you will speak for one to two minutes on the topic. Let&apos;s begin.&quot;
                </p>
              </div>
            </div>

            {/* Cue card */}
            <div className="rounded-xl border border-slate-200 bg-white relative space-y-4 overflow-hidden p-5">
              <div className="absolute right-0 top-0 rounded-bl-xl border-b border-l border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                Part 2 cue card
              </div>

              <div className="space-y-1 pt-1">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  Prompt topic
                </span>
                <h3 className="text-[1.05rem] font-semibold leading-snug tracking-tight text-slate-900">
                  {CUE_CARD_TOPIC}
                </h3>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3">
                <span className="text-[10px] font-semibold text-slate-500">You should say:</span>
                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
                  <li>What book it is and who wrote it</li>
                  <li>When you read it for the first time</li>
                  <li>What it is about</li>
                  <li>And explain why it had a major influence on your life.</li>
                </ul>
              </div>
            </div>

            {/* Scratchpad */}
            <div className="rounded-xl border border-slate-200 bg-white space-y-2.5 p-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <PenTool className="h-3.5 w-3.5" /> Scratchpad · Prep notes
                </span>
                <span className="font-mono text-[10px] font-semibold text-slate-500">Drafting mode</span>
              </div>

              <div className="flex gap-1.5 pt-0.5">
                <button
                  onClick={insertTemplate}
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900"
                >
                  + Outline template
                </button>
                <button
                  onClick={insertKeywords}
                  className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                >
                  ⚡ Lexical boosters
                </button>
              </div>

              <textarea
                value={scratchpadText}
                onChange={(e) => setScratchpadText(e.target.value)}
                placeholder="Jot down keywords and outline your ideas here during preparation time..."
                className="h-24 w-full resize-none border-0 bg-transparent p-0 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
              />

              <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-[10px] text-slate-500">
                <span>Notepad is local &amp; confidential</span>
                <span className="font-mono">{scratchpadText.split(/\s+/).filter(Boolean).length} words</span>
              </div>
            </div>
          </div>

          {/* Prep timer */}
          <div className="rounded-xl border border-slate-200 bg-white flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
                <Clock className="h-5 w-5 text-slate-600" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">Preparation time</div>
                <div className="text-[10px] text-slate-500">Take notes before speaking</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-semibold text-slate-900">{prepTimeLeft}s</span>
              <Button
                onClick={handleStartPrep}
                disabled={isPrepping || prepTimeLeft === 0}
                className="h-8 px-4 text-xs"
              >
                {isPrepping ? "Preparing…" : "Start prep"}
              </Button>
            </div>
          </div>
        </div>

        {/* RIGHT — Recording UI & AI grading */}
        <div className="flex w-full flex-col justify-between overflow-y-auto bg-white p-5 md:w-1/2 md:p-8">

          {/* Mic capture stage */}
          <div className="rounded-xl border border-slate-200 bg-white relative flex flex-col items-center justify-center gap-5 overflow-hidden p-6 text-center">
            {isRecording ? (
              <button
                onClick={handleStopRecording}
                aria-label="Stop recording"
                className="relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_10px_26px_-10px_rgba(239,68,68,0.45)]"
              >
                <span className="absolute inset-0 animate-ping rounded-full bg-rose-500 opacity-30" />
                <Square className="relative h-6 w-6" />
              </button>
            ) : (
              <button
                onClick={handleStartRecording}
                aria-label="Start recording"
                className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm transition-all hover:border-slate-400 hover:bg-slate-50"
              >
                <Mic className="h-6 w-6" />
              </button>
            )}

            <div className="relative space-y-1">
              <h3 className="text-[1rem] font-semibold tracking-tight text-slate-900">
                {isRecording ? "Capturing your response…" : hasRecorded ? "Speech captured" : "Ready to record"}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isRecording
                  ? "Speak clearly. Try to maintain fluent pacing."
                  : "Click the microphone button to start recording your answer."}
              </p>
            </div>

            <div className="relative flex items-center gap-2.5">
              <span className="font-mono text-[15px] font-semibold text-slate-900">
                {isRecording ? formatSeconds(recordingSeconds) : hasRecorded ? formatSeconds(recordingSeconds) : "0:00"}
              </span>
              {hasRecorded && (
                <button
                  onClick={handlePlayback}
                  className="h-7 px-3 text-[11px] font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {isPlayingBack ? "Pause playback" : "Listen back"}
                </button>
              )}
            </div>

            <SpeechSpectrogram isActive={isRecording} />
          </div>

          {/* Transcript + AI grading */}
          {hasRecorded ? (
            <div className="space-y-4 border-t border-slate-200 pt-6">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <PenTool className="h-3.5 w-3.5" /> Your response transcript
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {transcript.split(/\s+/).filter(Boolean).length} words
                  </span>
                </div>
                <textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Your speech is transcribed here automatically (Chrome/Edge). If nothing appears, type or paste what you said, then grade it."
                  className="h-28 w-full resize-none rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500/40"
                />
              </div>

              {gradeStatus === "idle" ? (
                <Button onClick={gradeSpeaking} className="h-10 w-full text-[13px] gap-2">
                  <Sparkles className="h-4 w-4" /> Get AI band &amp; feedback
                </Button>
              ) : (
                <GradePanel status={gradeStatus} grade={grade} error={gradeError} title="AI Speaking Report" />
              )}
              {gradeStatus === "error" && (
                <button
                  onClick={gradeSpeaking}
                  className="h-10 w-full text-[13px] font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Try again
                </button>
              )}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-500">
              Record (or type) your answer, then get an AI examiner band with feedback on fluency,
              lexical resource, grammar, and pronunciation.
            </div>
          )}

          {/* History row */}
          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" /> Recent speaking mock
            </span>
            <span className="font-mono font-semibold text-slate-900">
              Band <span className="text-emerald-600">7.0</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
