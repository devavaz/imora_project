"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared exam shell styles — one language for R / L / W / Speaking. */
export const EXAM_SHELL =
  "relative flex h-screen min-h-screen flex-col overflow-hidden bg-white font-sans text-slate-900";

export function formatExamTime(seconds: number): string {
  const mins = Math.floor(Math.max(0, seconds) / 60);
  const secs = Math.max(0, seconds) % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export type ExamChromeProps = {
  /** Back navigation target (tests hub). */
  backHref: string;
  /**
   * When set, the back control becomes a button that calls this instead of
   * navigating — used by the full-mock runner to confirm quitting the run.
   */
  onBack?: () => void;
  /** Overrides the "Tests" back label (e.g. "Quit mock"). */
  backLabel?: string;
  /** @deprecated No longer rendered — the header title was removed. */
  moduleLabel?: string;
  /** @deprecated No longer rendered — the header title was removed. */
  title?: string;
  /** @deprecated No longer rendered — the header title was removed. */
  titleSuffix?: React.ReactNode;
  /** Seconds remaining — omit timer when undefined (e.g. speaking). */
  timeLeft?: number;
  isPaused?: boolean;
  onTogglePause?: () => void;
  pauseDisabled?: boolean;
  /** Right-side meta, e.g. "12/40 answered". */
  meta?: React.ReactNode;
  onSettings?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  /** Primary action (Submit / Report). */
  primaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    variant?: "primary" | "dark";
  };
  /** Extra controls before settings (e.g. New card). */
  rightExtra?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

/**
 * Unified exam top bar + shell wrapper.
 * Layout: [Tests | module · title]  [pause · timer]  [meta · extras · settings · FS · CTA]
 */
export function ExamChrome({
  backHref,
  onBack,
  backLabel = "Tests",
  timeLeft,
  isPaused,
  onTogglePause,
  pauseDisabled,
  meta,
  onSettings,
  isFullscreen,
  onToggleFullscreen,
  primaryAction,
  rightExtra,
  className,
  children,
}: ExamChromeProps) {
  const showTimer = typeof timeLeft === "number";

  return (
    <div className={cn(EXAM_SHELL, className)}>
      <header className="z-30 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur">
        {/* Left */}
        <div className="flex min-w-0 items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </button>
          ) : (
            <Link
              href={backHref}
              className="flex items-center gap-1 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
          )}
        </div>

        {/* Center timer */}
        {showTimer && (
          <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 sm:flex">
            {onTogglePause && (
              <button
                type="button"
                onClick={onTogglePause}
                disabled={pauseDisabled}
                className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                title={isPaused ? "Resume" : "Pause"}
              >
                {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            )}
            <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-4 py-1.5 font-mono text-sm font-semibold tabular-nums tracking-wider text-slate-900">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              {formatExamTime(timeLeft)}
            </div>
          </div>
        )}

        {/* Right */}
        <div className="flex shrink-0 items-center gap-2">
          {showTimer && (
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 sm:hidden">
              {formatExamTime(timeLeft)}
            </span>
          )}
          {meta != null && (
            <span className="hidden text-[11px] font-mono text-slate-500 md:inline">{meta}</span>
          )}
          {rightExtra}
          {onSettings && (
            <button
              type="button"
              onClick={onSettings}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              title="Display settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
              className={cn(
                "h-8 rounded-lg px-3.5 text-xs font-bold text-white transition-colors disabled:opacity-50",
                primaryAction.variant === "dark"
                  ? "bg-slate-900 hover:bg-slate-800"
                  : "bg-primary hover:bg-primary-hover",
              )}
            >
              {primaryAction.label}
            </button>
          )}
        </div>
      </header>

      {children}
    </div>
  );
}

/** Soft instruction strip under the header (Part / Section / Task). */
export function ExamPartBanner({
  title,
  description,
}: {
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:px-6">
      <p className="text-sm font-bold text-slate-900">{title}</p>
      {description != null && (
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{description}</p>
      )}
    </div>
  );
}

/** Pause overlay — dim + blur, shared card (matches app modals). */
export function ExamPauseOverlay({
  open,
  timeLeft,
  title = "Exam paused",
  onResume,
}: {
  open: boolean;
  timeLeft?: number;
  title?: string;
  onResume: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-pause-title"
    >
      <div
        className="absolute inset-0 bg-foreground/40 backdrop-blur-[3px]"
        onClick={onResume}
      />
      <div className="relative w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700 ring-1 ring-slate-200">
          <Pause className="h-5 w-5" />
        </div>
        <h3
          id="exam-pause-title"
          className="mt-4 text-center text-base font-semibold tracking-tight text-slate-900"
        >
          {title}
        </h3>
        {typeof timeLeft === "number" && (
          <p className="mt-1 text-center font-mono text-xs text-slate-500">
            {formatExamTime(timeLeft)} remaining
          </p>
        )}
        <button
          type="button"
          onClick={onResume}
          className="mt-5 h-10 w-full rounded-xl bg-primary text-sm font-bold text-white transition-colors hover:bg-primary-hover"
        >
          Resume
        </button>
      </div>
    </div>
  );
}
