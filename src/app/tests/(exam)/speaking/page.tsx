"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { recordPracticeSession } from "@/lib/activity/record";
import { useGrade } from "@/hooks/useGrade";
import GradePanel from "@/components/GradePanel";

// Cue card shown in the Part 2 panel below. Kept here so the recorded session
// can reference the same topic the user spoke about.
const CUE_CARD_TOPIC = "Describe a book that had a major influence on you.";
const CUE_CARD_PROMPT = `${CUE_CARD_TOPIC}\nYou should say: what book it is and who wrote it; when you read it; what it is about; and explain why it had a major influence on you.`;

// Speech Spectrogram SVG Waveform Animator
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
    let points = [];
    for (let x = 0; x <= width; x += 4) {
      // Create a smooth bell curve envelope
      const envelope = Math.sin((x / width) * Math.PI);
      const y = (height / 2) + Math.sin((x * freq) + phase + phaseShift) * amplitude * envelope;
      points.push(`${x},${y}`);
    }
    return `M 0,${height / 2} L ${points.join(" L ")} L ${width},${height / 2}`;
  };

  const path1 = getPath(16, 0.04, 0);
  const path2 = getPath(10, 0.07, Math.PI / 2);
  const path3 = getPath(6, 0.11, Math.PI);

  return (
    <div className="w-full max-w-xs h-16 flex items-center justify-center bg-brand-surface/20 dark:bg-black/25 rounded-xl px-4 border border-brand-primary/10 overflow-hidden relative">
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="overflow-visible">
        <defs>
          <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--brand-coral)" stopOpacity="0.8" />
            <stop offset="50%" stopColor="var(--brand-primary)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--brand-wine)" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="oklch(0.60 0.15 150)" stopOpacity="0.4" />
            <stop offset="50%" stopColor="var(--brand-coral)" stopOpacity="0.6" />
            <stop offset="100%" stopColor="oklch(0.55 0.18 25)" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        
        {/* Layer 2 */}
        <path d={path2} fill="none" stroke="url(#waveGrad2)" strokeWidth="2" className="transition-all duration-75" />
        
        {/* Layer 3 */}
        <path d={path3} fill="none" stroke="oklch(0.72 0.20 25)" strokeWidth="1" strokeDasharray="3,3" opacity="0.4" className="transition-all duration-75" />
        
        {/* Layer 1 (Main) */}
        <path d={path1} fill="none" stroke="url(#waveGrad1)" strokeWidth="3" className="transition-all duration-75" />
      </svg>
    </div>
  );
};

export default function SpeakingExamPage() {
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
  // Web Speech API recognizer (Chrome/Edge). Falls back to manual transcript.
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

  // Prep Timer Effect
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
  }, [isPrepping, prepTimeLeft]);

  // Recording Timer Effect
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
    if (!SR) return; // browser can't transcribe — user types manually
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

  // Grade the spoken response (transcript) with Gemini, then record the session.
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

  // Mock speaking waveform bounce
  const speakingWave = [10, 40, 20, 60, 80, 40, 95, 30, 70, 50, 80, 20, 45, 90, 30, 10, 50, 70, 40, 60];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col h-screen overflow-hidden">
      {/* Speaking Header */}
      <div className="bg-card border-b border-border px-4 py-3 flex items-center justify-between shadow-xs shrink-0">
        <div className="flex items-center gap-3">
          <Link href="/tests" className="text-muted-foreground hover:text-foreground text-xs font-semibold flex items-center gap-1">
            <ChevronLeft className="h-4 w-4" /> Back to Tests
          </Link>
          <span className="h-4 w-[1px] bg-border" />
          <h2 className="text-sm font-semibold text-foreground">IELTS Speaking Simulation Room</h2>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-card text-muted-foreground">Practice Mode</Badge>
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="p-1.5 text-muted-foreground hover:text-brand-primary hover:bg-brand-surface rounded-lg transition-colors cursor-pointer border border-transparent hover:border-brand-primary/10"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Layout Grid */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Mock Examiner & Prep Cue Card & Notepad */}
        <div className="w-1/2 p-6 md:p-8 bg-secondary/10 dark:bg-secondary/5 border-r border-border overflow-y-auto space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            
            {/* Mock Interviewer Dialogue Shell */}
            <div className="bg-card border border-border rounded-xl p-5 flex gap-4 shadow-3xs">
              <div className="h-12 w-12 rounded-full bg-brand-wine text-white flex items-center justify-center text-sm shrink-0 font-serif-display shadow-sm">
                SP
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[10px] text-muted-foreground font-semibold">
                  <span>Examiner: Sarah Parker</span>
                  <span className="text-emerald-600 font-medium">Listening Live</span>
                </div>
                <p className="text-xs text-foreground/80 leading-relaxed italic">
                  &quot;Hello. Welcome to Part 2 of the IELTS Speaking exam. I will give you a card with a topic, and you will have one minute to prepare your response. Afterwards, you will speak for one to two minutes on the topic. Let&apos;s begin.&quot;
                </p>
              </div>
            </div>

            {/* Preparation Cue Card */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4 shadow-xs relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-brand-surface border-l border-b border-border/60 text-brand-primary px-3 py-1 rounded-bl-xl text-[10px] font-semibold uppercase tracking-wider">
                Part 2 Cue Card
              </div>
              
              <div className="space-y-1">
                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Prompt Topic</span>
                <h3 className="text-sm font-semibold text-foreground">Describe a book that had a major influence on you.</h3>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <span className="text-[10px] text-muted-foreground font-medium">You should say:</span>
                <ul className="text-xs text-foreground/80 space-y-1.5 list-disc pl-4">
                  <li>What book it is and who wrote it</li>
                  <li>When you read it for the first time</li>
                  <li>What it is about</li>
                  <li>And explain why it had a major influence on your life.</li>
                </ul>
              </div>
            </div>

            {/* Interactive Scratchpad Notepad Widget */}
            <div className="bg-card border border-border rounded-2xl p-4 shadow-3xs space-y-2.5">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <PenTool className="h-3.5 w-3.5 text-brand-primary animate-pulse" /> Scratchpad / Prep Notes
                </span>
                <Badge variant="outline" className="text-[10px] bg-background border-border text-muted-foreground font-mono">
                  Drafting Mode
                </Badge>
              </div>

              {/* Template Injector Chips */}
              <div className="flex gap-1.5 pt-0.5">
                <button
                  onClick={insertTemplate}
                  className="text-[10px] font-medium bg-secondary hover:bg-secondary/80 text-foreground px-2 py-0.5 rounded border border-border transition-colors cursor-pointer"
                >
                  + Outline Template
                </button>
                <button
                  onClick={insertKeywords}
                  className="text-[10px] font-medium bg-brand-surface hover:bg-brand-surface-hover text-brand-primary px-2 py-0.5 rounded border border-brand-primary/10 transition-colors cursor-pointer"
                >
                  ⚡ Lexical Boosters
                </button>
              </div>

              <textarea
                value={scratchpadText}
                onChange={(e) => setScratchpadText(e.target.value)}
                placeholder="Jot down keywords and outline your ideas here during preparation time..."
                className="w-full h-24 bg-transparent text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/45 border-0 focus:ring-0 focus:outline-none resize-none font-sans p-0"
              />
              
              <div className="flex justify-between items-center text-[10px] text-muted-foreground pt-1.5 border-t border-border/40 font-mono">
                <span>Notepad is local & confidential</span>
                <span>{scratchpadText.split(/\s+/).filter(Boolean).length} words</span>
              </div>
            </div>
          </div>

          {/* Prep Timer triggers */}
          <div className="bg-card rounded-xl p-4 border border-border flex items-center justify-between shadow-3xs">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-brand-surface rounded-lg flex items-center justify-center border border-brand-primary/10">
                <Clock className="h-5 w-5 text-brand-primary animate-pulse" />
              </div>
              <div>
                <div className="text-xs font-semibold text-foreground">Preparation Time</div>
                <div className="text-[10px] text-muted-foreground">Take notes before speaking</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xl font-mono font-bold text-brand-primary">{prepTimeLeft}s</span>
              <Button
                size="sm"
                onClick={handleStartPrep}
                disabled={isPrepping || prepTimeLeft === 0}
                className="bg-brand-primary text-white hover:bg-brand-wine h-8 cursor-pointer"
              >
                {isPrepping ? "Preparing..." : "Start Prep"}
              </Button>
            </div>
          </div>
        </div>

        {/* Right Side: Recording UI & AI Speech Diagnostics */}
        <div className="w-1/2 bg-background p-6 md:p-8 flex flex-col justify-between overflow-y-auto">
          
          {/* Top: Mic capture section */}
          <div className="bg-brand-surface/20 dark:bg-brand-surface/5 rounded-2xl p-6 border border-brand-primary/10 flex flex-col items-center justify-center gap-5 text-center shadow-3xs relative overflow-hidden">
            <div className="absolute top-0 right-0 h-16 w-16 bg-[radial-gradient(circle_at_top_right,var(--brand-glow),transparent_60%)] pointer-events-none" />
            
            {isRecording ? (
              <div className="h-16 w-16 rounded-full bg-brand-primary text-white flex items-center justify-center shadow-lg border-4 border-brand-primary/20 animate-pulse cursor-pointer" onClick={handleStopRecording}>
                <Square className="h-6 w-6 text-white" />
              </div>
            ) : (
              <div className="h-16 w-16 rounded-full bg-brand-surface text-brand-primary border border-brand-primary/20 flex items-center justify-center shadow-xs cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary transition-all" onClick={handleStartRecording}>
                <Mic className="h-6 w-6" />
              </div>
            )}

            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                {isRecording ? "Capturing Speech Response..." : hasRecorded ? "Speech captured" : "Ready to record"}
              </h3>
              <p className="text-[10px] text-muted-foreground">
                {isRecording ? "Speak clearly. Try to maintain fluent pacing." : "Click the microphone button to start recording your answer."}
              </p>
            </div>

            {/* Live recording timer or playback control */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono font-bold text-foreground">
                {isRecording ? formatSeconds(recordingSeconds) : hasRecorded ? "Recorded: 1m 24s" : "0:00"}
              </span>
              {hasRecorded && (
                <Button variant="outline" size="xs" onClick={handlePlayback} className="h-6 border-brand-primary/20 text-brand-primary cursor-pointer">
                  {isPlayingBack ? "Pause Playback" : "Listen Back"}
                </Button>
              )}
            </div>

            {/* Real-time Spectrogram Waves */}
            <SpeechSpectrogram isActive={isRecording} />
          </div>

          {/* Bottom: transcript + AI grading (visible after recording) */}
          {hasRecorded ? (
            <div className="space-y-4 pt-6 border-t border-border/80">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <PenTool className="h-3.5 w-3.5 text-brand-primary" /> Your response transcript
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {transcript.split(/\s+/).filter(Boolean).length} words
                  </span>
                </div>
                <textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Your speech is transcribed here automatically (Chrome/Edge). If nothing appears, type or paste what you said, then grade it."
                  className="h-28 w-full resize-none rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary/30"
                />
              </div>

              {gradeStatus === "idle" ? (
                <Button onClick={gradeSpeaking} className="w-full bg-brand-primary text-white hover:bg-brand-wine">
                  <Sparkles className="h-4 w-4" /> Get AI band &amp; feedback
                </Button>
              ) : (
                <GradePanel status={gradeStatus} grade={grade} error={gradeError} title="AI Speaking Report" />
              )}
              {gradeStatus === "error" && (
                <Button onClick={gradeSpeaking} variant="outline" className="w-full">
                  Try again
                </Button>
              )}
            </div>
          ) : (
            <div className="text-center py-6 text-xs text-muted-foreground">
              Record (or type) your answer, then get an AI examiner band with feedback on fluency, lexical resource, grammar, and pronunciation.
            </div>
          )}

          {/* History logging log */}
          <div className="border-t border-border pt-4 mt-4 flex items-center justify-between text-xs text-muted-foreground font-mono">
            <span className="flex items-center gap-1"><History className="h-3.5 w-3.5" /> Recent Speaking Mock:</span>
            <span className="font-semibold text-foreground">Task Completed (Band 7.0)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
