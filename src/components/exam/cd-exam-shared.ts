"use client";

import React from "react";
import type { AnswerValue } from "@/lib/scoring";

/** The player is Arial top to bottom. Nothing else reads the same. */
export const CD_FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

export const C = {
  rule: "#c1c1c1", // header underline
  ink: "#1a1a1a",
  inkSoft: "#333333",
  inkMuted: "#767676",
  red: "#d1343e", // IELTS wordmark
  bannerBg: "#f1f2ed",
  bannerRule: "#d5d5d5",
  dash: "#d7d7d7", // unanswered tick
  dashOn: "#333333", // answered tick
  current: "#568dc1", // current-question outline
  tickBg: "#efefef", // review block
  tickIcon: "#535353",
  prev: "#dddddd",
  prevDisabled: "#ededed",
  next: "#060606",
  criticalBg: "#f3d0d4", // "time is nearly up" header
  criticalRule: "#e0b4b9",
} as const;

/** Exam root: locked viewport, white paper, no page scroll. */
export const CD_SHELL =
  "relative flex h-screen min-h-screen flex-col overflow-hidden bg-white max-md:h-[100dvh] max-md:min-h-[100dvh]";

export function formatExamTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
}

/** The player counts down in words, and only shows seconds in the last minute. */
export function formatRemaining(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} ${s === 1 ? "second" : "seconds"} remaining`;
  const mins = Math.round(s / 60);
  return `${mins} ${mins === 1 ? "minute" : "minutes"} remaining`;
}

/**
 * What a screen reader should be told about the time, and when.
 *
 * The status line updates every second and used to carry `aria-live="polite"`
 * outright. Above a minute that is harmless — `formatRemaining` rounds — but
 * inside the last minute it turned into "forty-three seconds remaining, forty-two
 * seconds remaining…", talking over everything the test taker was trying to read.
 *
 * So: announce each whole minute while there is time, then only the landmarks.
 */
const SECOND_LANDMARKS = [60, 30, 10, 0];

export function timeAnnouncement(seconds: number | undefined): string {
  if (typeof seconds !== "number") return "";
  // Above a minute, round up to the minute: the text is then identical for
  // sixty consecutive renders, and a live region only speaks when its content
  // actually changes. Between landmarks the region is empty, which is silent.
  if (seconds > 60) return formatRemaining(Math.ceil(seconds / 60) * 60);
  const mark = SECOND_LANDMARKS.find(
    (s) => seconds <= s && seconds > (s === 0 ? -1 : s - 10),
  );
  if (mark === undefined) return "";
  return mark === 0 ? "Time is up." : formatRemaining(mark);
}

/** Stable 8-digit test-taker ID, so the header number survives a reopen. */
export function candidateIdFrom(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return String((Math.abs(h) % 90000000) + 10000000);
}

/**
 * "cambridge-19" -> "Cambridge 19", "real-exam" -> "Real Exam".
 *
 * Lifted out of `mock-runner.tsx`, which had the only copy, when the score
 * report needed the same string on its Test line. The third copy was the one
 * to stop.
 */
export function bookLabelFrom(bookId: string): string {
  return bookId.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function hasAnswer(v: AnswerValue | undefined): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  return v.some((x) => typeof x === "string" && x.trim().length > 0);
}

/**
 * Move the caret into a question after jumping to it.
 *
 * Scrolling a question into view is only half of "go to question 14": focus
 * stayed on the navigator cell, so a keyboard user had to tab back through the
 * pane to answer the question they had just asked for.
 *
 * `preventScroll` keeps the browser from fighting the smooth scroll that the
 * caller starts; the element is already on its way into view.
 */
export function focusQuestion(el: HTMLElement | null | undefined) {
  if (!el) return;
  const field = el.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [role="radio"], button:not([disabled])',
  );
  field?.focus({ preventScroll: true });
}

export type CdFontScale = "sm" | "base" | "lg";
export type CdFontFamily = "sans" | "serif";

/** The A- / A / A+ steps, as a multiplier. Shared so the panes and the shell's
 *  own body copy cannot drift apart. */
export const CD_SCALE: Record<CdFontScale, number> = {
  sm: 0.9,
  base: 1,
  lg: 1.2,
};

/**
 * Text size, published to the parts of the shell that render body copy.
 *
 * The exams applied `zoom` to their own panes and nothing else, so choosing A+
 * grew the passage while the part banner — the instructions telling you what to
 * do with it — stayed at 15px. The header and navigator deliberately do NOT
 * scale: `zoom` on the shell root would push its `h-screen` column past the
 * viewport, and the chrome is not what anyone is straining to read.
 */
export const CdScaleContext = React.createContext(1);

export function useCdScale(): number {
  return React.useContext(CdScaleContext);
}

