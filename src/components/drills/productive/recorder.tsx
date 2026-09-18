"use client";

import { Microphone, Stop } from "@phosphor-icons/react";

import { formatClock } from "@/lib/speaking/stats";
import { cn } from "@/lib/utils";

/**
 * The record button and the clock, shared by every speaking drill.
 *
 * One big control. Idle it says "Record"; recording it becomes a stop button
 * with a pulsing ring and the elapsed time beside a target, so the reader can
 * see "0:42 / 2:00" without a second widget. `cap` is the slot: the drill
 * stops the clip itself when it lands.
 */
export function RecordControl({
  recording,
  seconds,
  cap,
  target,
  onStart,
  onStop,
  disabled,
}: {
  recording: boolean;
  seconds: number;
  cap: number;
  /** A "good" window inside the cap, drawn on the track. */
  target?: [number, number];
  onStart: () => void;
  onStop: () => void;
  disabled?: boolean;
}) {
  const pct = Math.min(100, (seconds / cap) * 100);
  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        disabled={disabled}
        onClick={recording ? onStop : onStart}
        aria-label={recording ? "Stop recording" : "Start recording"}
        className={cn(
          "relative inline-flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-all active:scale-95 disabled:opacity-40",
          recording ? "bg-coral" : "bg-primary hover:brightness-105",
        )}
      >
        {recording && <span className="absolute inset-0 animate-ping rounded-full bg-coral/40" aria-hidden />}
        <span className="relative">
          {recording ? <Stop size={30} weight="fill" /> : <Microphone size={32} weight="fill" />}
        </span>
      </button>
      <div className="w-full max-w-xs space-y-1.5">
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          {target && (
            <span
              className="absolute inset-y-0 bg-primary/20"
              style={{ left: `${(target[0] / cap) * 100}%`, width: `${((target[1] - target[0]) / cap) * 100}%` }}
              aria-hidden
            />
          )}
          <span className={cn("absolute inset-y-0 left-0 rounded-full transition-[width]", recording ? "bg-coral" : "bg-primary")} style={{ width: `${pct}%` }} />
        </div>
        <p className="text-center font-mono text-sm tabular-nums text-muted">
          <span className={cn(recording && "text-foreground font-semibold")}>{formatClock(seconds)}</span> / {formatClock(cap)}
        </p>
      </div>
    </div>
  );
}

/**
 * What the recogniser heard, editable — the reader can fix a misheard word
 * before it is graded.
 *
 * No "Transcript" label: the placeholder says what the box is on the one
 * screen where it is ever empty, and a permanent heading over a textarea the
 * reader is already looking at is a line of chrome that earns nothing.
 */
export function TranscriptBox({
  value,
  onChange,
  supported,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  supported: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      {!supported && (
        <p className="text-[11px] text-amber-600">No speech recognition in this browser — type what you said.</p>
      )}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder={placeholder ?? (supported ? "Your words appear here as you speak." : "Type what you said.")}
        className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-[15px] leading-relaxed outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
      />
    </div>
  );
}
