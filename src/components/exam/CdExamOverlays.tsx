"use client";

import React, { useEffect, useRef } from "react";
import { Monitor, Pause, Play, Volume2 } from "lucide-react";
import type { ExamClock } from "./exam-clock";
import { C, CD_FONT, formatRemaining } from "./cd-exam-shared";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal shell for the pause / start / resume / confirm screens.
 *
 * These carried `aria-modal="true"` without any of the behaviour that claims
 * imply: focus stayed wherever it was, Tab walked straight out into the paper
 * behind the veil, and nothing restored focus on close. Behind the listening
 * start gate that meant you could type answers into a test that had not begun.
 */
function Overlay({
  label,
  width = 384,
  onDismiss,
  children,
}: {
  label: string;
  width?: number;
  /** Escape and a backdrop click. Omit for gates that must not be dismissed. */
  onDismiss?: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const previous = document.activeElement as HTMLElement | null;
    const first = panel.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onDismiss) {
        e.stopPropagation();
        onDismiss();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge || !panel.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [onDismiss]);

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-6 animate-in fade-in duration-200"
      style={{ fontFamily: CD_FONT, color: C.ink }}
    >
      <div
        className="absolute inset-0 bg-black/45"
        onClick={onDismiss}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="relative w-full rounded-lg bg-white p-7 text-center shadow-[0_24px_80px_rgba(0,0,0,0.2)] outline-none animate-in zoom-in-95 duration-200"
        style={{ maxWidth: width, border: `1px solid ${C.bannerRule}` }}
      >
        {children}
      </div>
    </div>
  );
}

export function CdPauseOverlay({
  open,
  timeLeft,
  clock,
  title = "Test paused",
  onResume,
}: {
  open: boolean;
  timeLeft?: number;
  /** Live clock — read once on open. It is frozen while the overlay is up, so
   *  there is nothing to subscribe to. */
  clock?: ExamClock;
  title?: string;
  onResume: () => void;
}) {
  if (!open) return null;
  timeLeft = clock ? clock.get() : timeLeft;
  return (
    <Overlay label={title}>
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f1f1]">
        <Pause size={20} strokeWidth={2.4} color={C.inkSoft} />
      </div>
      <h3 className="mt-4 font-bold" style={{ fontSize: 17 }}>
        {title}
      </h3>
      {typeof timeLeft === "number" && (
        <p className="mt-1" style={{ fontSize: 13, color: C.inkMuted }}>
          {formatRemaining(timeLeft)}
        </p>
      )}
      <button
        type="button"
        onClick={onResume}
        className="mt-5 h-11 w-full rounded-md font-bold text-white transition-colors hover:bg-[#333]"
        style={{ background: C.next, fontSize: 14 }}
      >
        Resume
      </button>
    </Overlay>
  );
}

export function CdStartGate({
  open,
  title,
  description,
  actionLabel,
  onStart,
  icon,
  secondaryAction,
}: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  actionLabel: string;
  onStart: () => void;
  icon?: React.ReactNode;
  /**
   * Quiet action under the primary one. The gate covers the header, so this is
   * the only reachable place for anything you might want *before* starting —
   * changing the test screen, in practice.
   */
  secondaryAction?: {
    label: string;
    onClick: () => void;
    /** Defaults to the screen glyph used by the listening start gate. */
    icon?: React.ReactNode;
  };
}) {
  if (!open) return null;
  return (
    <Overlay label={title} width={440}>
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f1f1f1]">
        {icon ?? <Volume2 size={24} strokeWidth={2.2} color={C.inkSoft} />}
      </div>
      <h3 className="mt-4 font-bold" style={{ fontSize: 18 }}>
        {title}
      </h3>
      <p
        className="mt-2"
        style={{ fontSize: 14, lineHeight: 1.6, color: C.inkSoft }}
      >
        {description}
      </p>
      <button
        type="button"
        onClick={onStart}
        className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md font-bold text-white transition-colors hover:bg-[#333]"
        style={{ background: C.next, fontSize: 15 }}
      >
        <Play size={16} strokeWidth={2.6} /> {actionLabel}
      </button>
      {secondaryAction && (
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className="mt-3 inline-flex items-center justify-center gap-1.5 underline underline-offset-2 transition-colors hover:text-black"
          style={{ fontSize: 13, color: C.inkMuted }}
        >
          {secondaryAction.icon ?? <Monitor size={14} strokeWidth={2.2} />}
          {secondaryAction.label}
        </button>
      )}
    </Overlay>
  );
}

/**
 * Submit confirmation.
 *
 * Reading and Listening each carried their own copy of this dialog, identical
 * down to the wording, and both were styled in the app's rounded/slate language
 * rather than the player's — a modal that looked like it belonged to a
 * different product sat on top of the one screen we work hardest to keep
 * convincing.
 */
export function CdSubmitConfirm({
  open,
  onCancel,
  onConfirm,
  unanswered,
  markedCount = 0,
  title = "Submit test?",
  confirmLabel = "Submit",
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  unanswered: number;
  markedCount?: number;
  title?: string;
  confirmLabel?: string;
}) {
  if (!open) return null;
  return (
    <Overlay label={title} width={420} onDismiss={onCancel}>
      <h3 className="font-bold" style={{ fontSize: 18 }}>
        {title}
      </h3>
      <p className="mt-2" style={{ fontSize: 14, lineHeight: 1.6, color: C.inkSoft }}>
        {unanswered > 0 ? (
          <>
            You have{" "}
            <strong style={{ color: "#c1121f" }}>
              {unanswered} {unanswered === 1 ? "question" : "questions"} unanswered
            </strong>
            . This cannot be undone.
          </>
        ) : (
          "All questions answered. This cannot be undone."
        )}
      </p>
      {markedCount > 0 && (
        <p
          className="mt-3 px-3 py-2 text-left"
          style={{
            fontSize: 13,
            lineHeight: 1.5,
            color: "#8a5a00",
            background: "#fdf5e6",
            border: "1px solid #f0dcb4",
          }}
        >
          {markedCount} {markedCount === 1 ? "question is" : "questions are"} still
          flagged for review.
        </p>
      )}
      <div className="mt-6 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-11 flex-1 font-bold transition-colors hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1]"
          style={{ border: `1px solid ${C.bannerRule}`, fontSize: 14, color: C.inkSoft }}
        >
          Go back
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-11 flex-1 font-bold text-white transition-colors hover:bg-[#2f2f2f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1] focus-visible:ring-offset-2"
          style={{ background: C.next, fontSize: 14 }}
        >
          {confirmLabel}
        </button>
      </div>
    </Overlay>
  );
}

/** Marking veil — deliberately not the pause modal. */
export function CdScoringVeil({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-6 animate-in fade-in duration-150"
      role="status"
      aria-live="polite"
      style={{ fontFamily: CD_FONT }}
    >
      <div className="absolute inset-0 bg-black/25" />
      <div
        className="relative flex items-center gap-3 rounded-lg bg-white px-5 py-4 shadow-[0_16px_48px_rgba(0,0,0,0.14)]"
        style={{ border: `1px solid ${C.bannerRule}` }}
      >
        <span
          className="animate-spin rounded-full border-2 border-[#111] border-t-transparent"
          style={{ width: 20, height: 20 }}
        />
        <div className="text-left">
          <p className="font-bold" style={{ fontSize: 14 }}>
            Marking your answers…
          </p>
          <p style={{ fontSize: 12, color: C.inkMuted }}>
            This only takes a moment
          </p>
        </div>
      </div>
    </div>
  );
}
