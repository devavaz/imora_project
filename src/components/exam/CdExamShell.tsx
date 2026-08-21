"use client";

/**
 * Computer-delivered IELTS test shell.
 *
 * This is a pixel reconstruction of the Inspera player used on test day, not an
 * interpretation of it. Every measurement below was taken off screenshots of the
 * real player at 2x (page 1512 x 982 CSS px), so the next person can re-check
 * the work instead of re-guessing it:
 *
 *   header        55px tall, 1px #c1c1c1 rule, IELTS mark at x15, ID block at x140
 *   part banner   #f1f2ed on #d5d5d5, square corners, 16px inset from the page
 *   navigator     53.5px tall, NO top rule, parts spread edge to edge
 *   arrows        55px squares, r6, #ddd + #000, fixed at right 32 / bottom 144
 *   type          Arial — the single biggest reason a copy reads as "not it"
 *
 * Two honest deviations:
 *
 *   - The player's own controls (menu, messages, notes) are ours, because the
 *     real ones talk to an invigilator we do not have.
 *   - The player's action block is a bare 77 x 53.5 #efefef tick. Ours is 148px
 *     and carries a label plus an answered tally: on test day an invigilator
 *     explains that square, and here nobody does — it read as decoration rather
 *     than as the one control that ends the paper.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  SquarePen,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { AnswerValue } from "@/lib/scoring";
import { useExamClockSeconds, type ExamClock } from "./exam-clock";

/* ------------------------------------------------------------------ */
/* Measured tokens                                                     */
/* ------------------------------------------------------------------ */

/** The player is Arial top to bottom. Nothing else reads the same. */
export const CD_FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

const C = {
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

/* ------------------------------------------------------------------ */
/* Small primitives                                                    */
/* ------------------------------------------------------------------ */

function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * Header control. The player's glyphs are heavy (Font Awesome solid), so stroke
 * width matters as much as size — 1.5px lucide reads as a different product.
 */
function HeaderButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-md text-[#262626] transition-colors",
        "hover:bg-black/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1]",
        active && "bg-black/[0.08]",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Non-interactive twin of `HeaderButton`. The connection indicator shipped as a
 * `<button>` with no handler: focusable, announced as a button, and doing
 * nothing when pressed.
 */
function HeaderStatus({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center text-[#262626]"
    >
      {children}
    </span>
  );
}

/**
 * IELTS wordmark — ~90 x 26px in the player. Arial Black at 35px runs ~120px
 * wide, so it is squeezed horizontally rather than scaled down, which keeps the
 * cap height correct.
 */
function BrandMark() {
  return (
    <span
      aria-label="IELTS"
      role="img"
      className="relative inline-block shrink-0 select-none"
      style={{ width: 98, height: 26 }}
    >
      <span
        aria-hidden
        className="absolute left-0 top-1/2"
        style={{
          fontFamily: '"Arial Black", Arial, sans-serif',
          fontSize: 35,
          fontWeight: 900,
          letterSpacing: "-0.03em",
          color: C.red,
          lineHeight: "26px",
          transform: "translateY(-50%) scaleX(0.8)",
          transformOrigin: "left center",
          whiteSpace: "nowrap",
        }}
      >
        IELTS
      </span>
      <span
        aria-hidden
        className="absolute"
        style={{ right: 0, top: 1, fontSize: 8, fontWeight: 700, color: C.red }}
      >
        ™
      </span>
    </span>
  );
}

/** Three heavy bars — the player's hamburger is far chunkier than lucide's. */
function MenuGlyph() {
  return (
    <span
      className="flex flex-col justify-between"
      style={{ width: 21, height: 17 }}
      aria-hidden
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{ height: 3.4, borderRadius: 1.5, background: "currentColor" }}
        />
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Popovers + menu                                                     */
/* ------------------------------------------------------------------ */

function Popover({
  children,
  width = 320,
  pad,
}: {
  children: React.ReactNode;
  width?: number;
  pad?: boolean;
}) {
  return (
    <div
      className="absolute right-0 top-[48px] z-50 origin-top-right overflow-hidden rounded-lg bg-white shadow-[0_16px_48px_rgba(0,0,0,0.18)] animate-in fade-in zoom-in-95 duration-150"
      style={{ width, border: `1px solid ${C.bannerRule}`, padding: pad ? 6 : 0 }}
    >
      {children}
    </div>
  );
}

function MenuRule() {
  return <div className="my-1.5 h-px" style={{ background: "#e6e6e6" }} />;
}

function MenuRow({
  icon,
  label,
  onClick,
  disabled,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 font-medium transition-colors disabled:opacity-40",
        tone === "danger"
          ? "text-[#c1121f] hover:bg-[#fdeaec]"
          : "hover:bg-black/[0.05]",
      )}
      style={{ fontSize: 13, color: tone === "danger" ? undefined : C.inkSoft }}
    >
      {icon}
      {label}
    </button>
  );
}

/** Segmented control used by the menu — exported for module extras. */
export function CdMenuSegment({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; node: React.ReactNode }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="px-2.5 py-2">
      <p
        className="mb-1.5 font-bold uppercase tracking-wider"
        style={{ fontSize: 11, color: C.inkMuted }}
      >
        {label}
      </p>
      <div
        className="flex gap-0.5 rounded-md bg-[#f1f1f1] p-0.5"
        role="group"
        aria-label={label}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "flex-1 rounded py-1.5 font-bold leading-none transition-all",
              value === o.value
                ? "bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                : "text-[#616161] hover:text-[#111]",
            )}
            style={{ fontSize: 13 }}
          >
            {o.node}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

export type CdNotice = {
  id: string;
  text: string;
  tone?: "info" | "warn" | "danger";
};

const DEFAULT_SHORTCUTS = [
  { keys: "Alt + \u2190 / \u2192", what: "Previous / next question" },
  { keys: "Alt + F", what: "Flag for review" },
];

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
const CdScaleContext = React.createContext(1);

export function useCdScale(): number {
  return React.useContext(CdScaleContext);
}

export type CdExamShellProps = {
  /** Bold first header line, as on test day. */
  candidateId?: string;
  /** Second header line. Falls back to the countdown. */
  status?: React.ReactNode;
  /** Static remaining seconds. Prefer `clock` — a number here means the caller
   *  re-renders (and so re-renders `children`) once a second. */
  timeLeft?: number;
  /** Live countdown source (see exam-clock.ts). Takes precedence over
   *  `timeLeft`: the shell subscribes, so only the header re-renders per tick
   *  while `children` keeps its element identity and is skipped by React. */
  clock?: ExamClock;
  /** Header turns pink at or below this many seconds. Default 120. */
  criticalAt?: number;

  notices?: CdNotice[];

  backHref?: string;
  onBack?: () => void;
  backLabel?: string;

  isPaused?: boolean;
  onTogglePause?: () => void;
  pauseDisabled?: boolean;

  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;

  fontScale?: CdFontScale;
  onFontScale?: (v: CdFontScale) => void;
  fontFamily?: CdFontFamily;
  onFontFamily?: (v: CdFontFamily) => void;

  /** Scratch-pad key. Omit to hide the notes tool (the player hides it too). */
  notesKey?: string;
  /** Module-specific menu rows (e.g. the reading pane split). */
  menuExtra?: React.ReactNode;
  /** Shortcut list shown in the menu. Trim it where a shortcut does not apply
   *  — Writing has no per-question flags, so advertising Alt+F there lies. */
  shortcuts?: { keys: string; what: string }[] | null;

  className?: string;
  children: React.ReactNode;
};

export function CdExamShell({
  candidateId,
  status,
  timeLeft: timeLeftProp,
  clock,
  criticalAt = 120,
  notices = [],
  backHref,
  onBack,
  backLabel = "Exit test",
  isPaused,
  onTogglePause,
  pauseDisabled,
  isFullscreen,
  onToggleFullscreen,
  fontScale,
  onFontScale,
  fontFamily,
  onFontFamily,
  notesKey,
  menuExtra,
  shortcuts = DEFAULT_SHORTCUTS,
  className,
  children,
}: CdExamShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const online = useOnline();

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeBell = useCallback(() => setBellOpen(false), []);
  const menuRef = useDismiss(menuOpen, closeMenu);
  const bellRef = useDismiss(bellOpen, closeBell);

  // Subscribing here re-renders the shell each second, but `children` arrives
  // as the same element reference (the exam body no longer re-renders), so
  // React skips the passage + question subtree entirely.
  const liveSeconds = useExamClockSeconds(clock);
  const timeLeft = clock ? liveSeconds : timeLeftProp;

  const timed = typeof timeLeft === "number";
  const critical = timed && timeLeft <= criticalAt;

  // Inside the last two minutes the countdown takes over the status line — the
  // player stops telling you what is playing and starts telling you the time.
  const statusLine =
    timed && (critical || status == null) ? formatRemaining(timeLeft) : status;

  const announcement = timeAnnouncement(timed ? timeLeft : undefined);

  return (
    <CdScaleContext.Provider value={CD_SCALE[fontScale ?? "base"]}>
    <div
      className={cn(CD_SHELL, className)}
      style={{ fontFamily: CD_FONT, color: C.ink }}
    >
      <header
        className="relative z-30 flex shrink-0 items-center transition-colors duration-700 max-md:h-[calc(56px+env(safe-area-inset-top))] max-md:pt-[env(safe-area-inset-top)]"
        style={{
          height: 56,
          paddingLeft: 15,
          paddingRight: 20,
          background: critical ? C.criticalBg : "#fff",
          borderBottom: `1px solid ${critical ? C.criticalRule : C.rule}`,
        }}
      >
        <BrandMark />

        <div className="min-w-0" style={{ marginLeft: 27 }}>
          <p
            className="truncate font-bold"
            style={{ fontSize: 15, lineHeight: "18px", color: C.ink }}
          >
            {candidateId ?? "Test taker ID"}
          </p>
          {statusLine != null && (
            <p
              className="flex items-center truncate"
              style={{
                fontSize: 14,
                lineHeight: "18px",
                gap: 6,
                color: critical ? "#8e1b24" : C.inkSoft,
                fontWeight: critical ? 700 : 400,
              }}
              title={timed ? formatExamTime(timeLeft) : undefined}
            >
              {statusLine}
            </p>
          )}
        </div>

        {/* The spoken clock. Coarser than the visible one on purpose — see
            `useTimeAnnouncement`. */}
        <span className="sr-only" aria-live="polite" role="status">
          {announcement}
        </span>

        <div className="ml-auto flex shrink-0 items-center" style={{ gap: 12 }}>
          <HeaderStatus label={online ? "Connected" : "No connection"}>
            {online ? (
              <Wifi size={28} strokeWidth={2.6} aria-hidden />
            ) : (
              <WifiOff size={28} strokeWidth={2.6} color="#c1121f" aria-hidden />
            )}
          </HeaderStatus>

          <div className="relative" ref={bellRef}>
            <HeaderButton
              label="Messages"
              active={bellOpen}
              onClick={() => {
                setBellOpen((o) => !o);
                setMenuOpen(false);
              }}
            >
              <Bell size={26} strokeWidth={2.4} />
            </HeaderButton>
            {bellOpen && (
              <Popover>
                <p
                  className="px-3.5 py-2.5 font-bold uppercase tracking-wider"
                  style={{
                    fontSize: 11,
                    color: C.inkMuted,
                    borderBottom: "1px solid #e6e6e6",
                  }}
                >
                  Messages
                </p>
                {notices.length === 0 ? (
                  <p
                    className="px-4 py-6 text-center"
                    style={{ fontSize: 13, color: C.inkMuted }}
                  >
                    No messages. Time warnings appear here.
                  </p>
                ) : (
                  <ul className="max-h-72 overflow-y-auto py-1">
                    {notices.map((n) => (
                      <li
                        key={n.id}
                        className="flex gap-2.5 px-3.5 py-2.5"
                        style={{ fontSize: 13, lineHeight: 1.4 }}
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            background:
                              n.tone === "danger"
                                ? "#c1121f"
                                : n.tone === "warn"
                                  ? "#d98207"
                                  : C.current,
                          }}
                        />
                        <span style={{ color: C.inkSoft }}>{n.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Popover>
            )}
          </div>

          <div className="relative" ref={menuRef}>
            <HeaderButton
              label="Menu"
              active={menuOpen}
              onClick={() => {
                setMenuOpen((o) => !o);
                setBellOpen(false);
              }}
            >
              <MenuGlyph />
            </HeaderButton>
            {menuOpen && (
              <Popover width={272} pad>
                {onFontScale && (
                  <CdMenuSegment
                    label="Text size"
                    value={fontScale ?? "base"}
                    options={[
                      { value: "sm", node: <span style={{ fontSize: 11 }}>A</span> },
                      { value: "base", node: <span style={{ fontSize: 13 }}>A</span> },
                      { value: "lg", node: <span style={{ fontSize: 16 }}>A</span> },
                    ]}
                    onChange={(v) => onFontScale(v as CdFontScale)}
                  />
                )}
                {onFontFamily && (
                  <CdMenuSegment
                    label="Typeface"
                    value={fontFamily ?? "sans"}
                    options={[
                      { value: "sans", node: "Arial" },
                      {
                        value: "serif",
                        node: <span className="font-serif">Serif</span>,
                      },
                    ]}
                    onChange={(v) => onFontFamily(v as CdFontFamily)}
                  />
                )}
                {menuExtra}

                {(onFontScale || onFontFamily || menuExtra) && <MenuRule />}

                {shortcuts && shortcuts.length > 0 && (
                  <>
                    <div className="px-2.5 pb-1.5 pt-1">
                      <p
                        className="mb-1.5 font-bold uppercase tracking-wider"
                        style={{ fontSize: 11, color: C.inkMuted }}
                      >
                        Shortcuts
                      </p>
                      <dl style={{ fontSize: 12, color: C.inkSoft }}>
                        {shortcuts.map((sc) => (
                          <div
                            key={sc.keys}
                            className="flex items-baseline gap-2 py-0.5"
                          >
                            <dt
                              className="shrink-0 rounded px-1.5 py-0.5 font-bold"
                              style={{ background: "#f1f1f1", fontSize: 11 }}
                            >
                              {sc.keys}
                            </dt>
                            <dd className="truncate">{sc.what}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <MenuRule />
                  </>
                )}

                {onToggleFullscreen && (
                  <MenuRow
                    icon={
                      isFullscreen ? (
                        <Minimize2 size={16} strokeWidth={2.2} />
                      ) : (
                        <Maximize2 size={16} strokeWidth={2.2} />
                      )
                    }
                    label={isFullscreen ? "Exit full screen" : "Full screen"}
                    onClick={() => {
                      onToggleFullscreen();
                      closeMenu();
                    }}
                  />
                )}
                {onTogglePause && (
                  <MenuRow
                    icon={
                      isPaused ? (
                        <Play size={16} strokeWidth={2.2} />
                      ) : (
                        <Pause size={16} strokeWidth={2.2} />
                      )
                    }
                    label={isPaused ? "Resume test" : "Pause test"}
                    disabled={pauseDisabled}
                    onClick={() => {
                      onTogglePause();
                      closeMenu();
                    }}
                  />
                )}

                {(onBack || backHref) && (
                  <>
                    <MenuRule />
                    {onBack ? (
                      <MenuRow
                        icon={<LogOut size={16} strokeWidth={2.2} />}
                        label={backLabel}
                        tone="danger"
                        onClick={() => {
                          onBack();
                          closeMenu();
                        }}
                      />
                    ) : (
                      <Link
                        href={backHref!}
                        onClick={closeMenu}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 font-medium text-[#c1121f] transition-colors hover:bg-[#fdeaec]"
                        style={{ fontSize: 13 }}
                      >
                        <LogOut size={16} strokeWidth={2.2} />
                        {backLabel}
                      </Link>
                    )}
                  </>
                )}
              </Popover>
            )}
          </div>

          {notesKey && (
            <HeaderButton
              label="Notes"
              active={notesOpen}
              onClick={() => setNotesOpen((o) => !o)}
            >
              <SquarePen size={21} strokeWidth={2.2} />
            </HeaderButton>
          )}
        </div>
      </header>

      {children}

      {notesKey && (
        <ExamNotesPad
          storageKey={notesKey}
          open={notesOpen}
          onClose={() => setNotesOpen(false)}
        />
      )}
    </div>
    </CdScaleContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Notes pad                                                           */
/* ------------------------------------------------------------------ */

export function ExamNotesPad({
  storageKey,
  open,
  onClose,
}: {
  storageKey: string;
  open: boolean;
  onClose: () => void;
}) {
  const id = `imora:exam-notes:${storageKey}`;
  // Read once at mount. The pad is closed on first paint, so the lazy
  // initialiser can touch storage without a hydration mismatch.
  const [text, setText] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem(id) ?? "";
    } catch {
      return "";
    }
  });

  const write = useCallback(
    (next: string) => {
      setText(next);
      try {
        if (next) window.localStorage.setItem(id, next);
        else window.localStorage.removeItem(id);
      } catch {
        // private mode — notes stay in memory only
      }
    },
    [id],
  );

  if (!open) return null;

  return (
    <div
      className="absolute z-40 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg bg-white shadow-[0_20px_60px_rgba(0,0,0,0.18)] animate-in fade-in slide-in-from-top-2 duration-200"
      style={{ right: 16, top: 68, border: `1px solid ${C.bannerRule}` }}
      role="dialog"
      aria-label="Notes"
    >
      <div
        className="flex items-center gap-2 px-3 py-2"
        style={{ borderBottom: "1px solid #e6e6e6" }}
      >
        <SquarePen size={16} strokeWidth={2.2} color={C.inkSoft} />
        <p className="font-bold" style={{ fontSize: 13 }}>
          Notes
        </p>
        <button
          type="button"
          onClick={() => write("")}
          disabled={!text}
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded text-[#767676] transition-colors hover:bg-black/[0.06] hover:text-[#111] disabled:opacity-30"
          title="Clear notes"
        >
          <Trash2 size={14} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#767676] transition-colors hover:bg-black/[0.06] hover:text-[#111]"
          title="Close notes"
        >
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
      <textarea
        value={text}
        onChange={(e) => write(e.target.value)}
        placeholder="Jot down names, numbers, spellings…"
        spellCheck={false}
        className="h-56 w-full resize-none px-3 py-2.5 outline-none placeholder:text-[#a3a3a3]"
        style={{ fontSize: 13, lineHeight: 1.6 }}
      />
      <p
        className="px-3 py-1.5"
        style={{ fontSize: 11, color: C.inkMuted, borderTop: "1px solid #e6e6e6" }}
      >
        Saved on this device · not marked
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scroll area + part banner                                           */
/* ------------------------------------------------------------------ */

/**
 * The player is one scroll region below the header with a 16px inset and a
 * native scrollbar. Exams with their own panes (Reading, Writing) skip this.
 */
export function CdScrollArea({
  children,
  className,
  scrollRef,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  scrollRef?: React.Ref<HTMLDivElement>;
  style?: React.CSSProperties;
}) {
  return (
    <div
      ref={scrollRef}
      className={cn("min-h-0 flex-1 overflow-y-auto", className)}
      style={{ padding: 16, ...style }}
    >
      {children}
    </div>
  );
}

/** The grey instruction strip that opens every part. Square corners. */
export function CdPartBanner({
  title,
  description,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  className?: string;
}) {
  // Instructions are body copy, so they follow the text-size control with the
  // passage rather than staying pinned at 15px beside a 19px extract.
  const scale = useCdScale();
  return (
    <div
      className={className}
      style={{
        background: C.bannerBg,
        border: `1px solid ${C.bannerRule}`,
        padding: "14px 18px 14px",
      }}
    >
      <p
        className="font-bold"
        style={{ fontSize: 15 * scale, lineHeight: `${18 * scale}px` }}
      >
        {title}
      </p>
      {description != null && (
        <p
          style={{
            fontSize: 15 * scale,
            lineHeight: `${20 * scale}px`,
            marginTop: 4,
            color: C.inkSoft,
          }}
        >
          {description}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom navigator                                                    */
/* ------------------------------------------------------------------ */

export type CdPart = {
  number: number;
  /** Defaults to "Part {number}". */
  label?: string;
  range: [number, number];
  /** Replaces the "x of n" tally (Writing counts words, not blanks). */
  meta?: React.ReactNode;
};

export type CdExamNavProps = {
  parts: CdPart[];
  activePart: number;
  activeQuestion: number;
  answers: Record<number, AnswerValue>;
  marked?: Record<number, boolean>;
  submitted?: boolean;
  isCorrect?: (qNum: number) => boolean;
  onJumpToPart: (partNumber: number) => void;
  onJumpToQuestion: (qNum: number) => void;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  /** Collapse parts to labelled chips (Writing's two long-form tasks). */
  hideNumbers?: boolean;
  /** Enables the Alt+F flag shortcut. Omit where there is nothing to flag. */
  onToggleMark?: (qNum: number) => void;
  /**
   * Far-right action block — submit before marking, results after.
   *
   * The player puts a bare tick here, and a bare tick is what we shipped: a
   * black square that read as decoration, not as the one control that ends the
   * paper. It carries its label and a live answered tally now, because guessing
   * wrong about this button costs a test taker their attempt.
   */
  review: {
    label: string;
    onClick: () => void;
    loading?: boolean;
    done?: boolean;
    /** When true the block stays inert (drills: wait until every question is answered). */
    disabled?: boolean;
    /** Second line under the label. Defaults to the answered tally; pass
     *  `null` to drop it (parts that are not question ranges). */
    hint?: React.ReactNode;
    /** Glyph in the badge. Defaults to a tick. */
    icon?: React.ReactNode;
  };
};

/* Measured column metrics. */
const CELL = 21; // per-question column (single-digit)
const CELL_WIDE = 26; // two-digit numbers widen the column to 26
const DASH_H = 3;
const LABEL_W = 101; // "Part N" cell inside an expanded part
const LABEL_PAD = 22;
const NUM_H = 27;

/**
 * The navigator. Parts spread edge to edge; only the active one expands into
 * numbered cells, with the answered-tick row above them.
 */
export function CdExamNav({
  parts,
  activePart,
  activeQuestion,
  answers,
  marked = {},
  submitted = false,
  isCorrect,
  onJumpToPart,
  onJumpToQuestion,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  hideNumbers = false,
  onToggleMark,
  review,
}: CdExamNavProps) {
  /**
   * Keyboard navigation.
   *
   * An hour of moving between forty questions with nothing but the mouse is a
   * poor deal for anyone practising daily. Alt is the modifier because the exam
   * body is full of text inputs and the reading divider already answers to bare
   * arrow keys.
   *
   * Held back while a gate or confirmation is up: those overlays cover the
   * paper, and moving underneath one is never what was meant.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key === "ArrowLeft") {
        if (prevDisabled) return;
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight") {
        if (nextDisabled) return;
        e.preventDefault();
        onNext();
      } else if (e.key === "f" || e.key === "F") {
        if (!onToggleMark) return;
        e.preventDefault();
        onToggleMark(activeQuestion);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext, prevDisabled, nextDisabled, onToggleMark, activeQuestion]);

  const answeredIn = useCallback(
    ([lo, hi]: [number, number]) => {
      let n = 0;
      for (let q = lo; q <= hi; q += 1) if (hasAnswer(answers[q])) n += 1;
      return n;
    },
    [answers],
  );

  // Progress phrase for the action block's tooltip and accessible name. A
  // paper-wide tally is meaningless when the parts are not question ranges
  // (Writing counts words), so those callers pass their own hint — or `null`.
  const hint = useMemo(() => {
    if (review.hint !== undefined) return review.hint;
    if (hideNumbers) return null;
    if (review.done) return "View your score";
    let answered = 0;
    let total = 0;
    for (const part of parts) {
      answered += answeredIn(part.range);
      total += part.range[1] - part.range[0] + 1;
    }
    return `${answered} of ${total} answered`;
  }, [review.hint, review.done, hideNumbers, parts, answeredIn]);

  return (
    <footer
      className="relative z-20 flex h-[53.5px] shrink-0 bg-white max-md:h-auto max-md:flex-col max-md:pb-[env(safe-area-inset-bottom)]"
      style={{ fontFamily: CD_FONT }}
    >
      {/* Prev / next — parked above the rail on desktop; sit in the footer on phones. */}
      <div
        className="absolute flex max-md:static max-md:order-2 max-md:justify-end max-md:px-3 max-md:py-2"
        style={{ right: 32, bottom: 91, gap: 4 }}
      >
        <NavArrow
          label="Previous question"
          onClick={onPrev}
          disabled={prevDisabled}
          tone="secondary"
        >
          <ArrowLeft size={26} strokeWidth={3} />
        </NavArrow>
        <NavArrow
          label="Next question"
          onClick={onNext}
          disabled={nextDisabled}
          tone="primary"
        >
          <ArrowRight size={26} strokeWidth={3} />
        </NavArrow>
      </div>

      <div
        className="flex min-w-0 flex-1 items-end justify-between overflow-x-auto"
        style={{ paddingRight: 16 }}
      >
        {parts.map((part) => {
          const isActive = part.number === activePart;
          const label = part.label ?? `Part ${part.number}`;
          const [lo, hi] = part.range;
          const total = hi - lo + 1;

          if (!isActive || hideNumbers) {
            return (
              <button
                key={part.number}
                type="button"
                onClick={() => onJumpToPart(part.number)}
                aria-current={isActive ? "true" : undefined}
                className="flex shrink-0 items-center rounded px-1.5 transition-colors hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1]"
                style={{ height: NUM_H, marginBottom: 12, gap: 10 }}
                title={`${label} — questions ${lo}–${hi}`}
              >
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: isActive ? 700 : 400,
                    color: C.ink,
                  }}
                >
                  {label}
                </span>
                <span style={{ fontSize: 15, color: C.inkMuted }}>
                  {part.meta ?? `${answeredIn(part.range)} of ${total}`}
                </span>
              </button>
            );
          }

          const nums = Array.from({ length: total }, (_, i) => lo + i);
          const cell = hi >= 10 ? CELL_WIDE : CELL;

          return (
            <div key={part.number} className="flex shrink-0 flex-col">
              {/* Tick row: one long segment over the label, one per question. */}
              <div className="flex" aria-hidden style={{ paddingTop: 1 }}>
                <span style={{ width: LABEL_W, padding: "0 2px" }}>
                  <span
                    className="block"
                    style={{ height: DASH_H, background: C.dash }}
                  />
                </span>
                {nums.map((q) => (
                  <span key={q} style={{ width: cell, padding: "0 1.75px" }}>
                    <span
                      className="block transition-colors"
                      style={{
                        height: DASH_H,
                        background: hasAnswer(answers[q]) ? C.dashOn : C.dash,
                      }}
                    />
                  </span>
                ))}
              </div>

              <div className="flex" style={{ marginTop: 11, marginBottom: 12 }}>
                <span
                  className="flex items-center font-bold"
                  style={{
                    width: LABEL_W,
                    height: NUM_H,
                    paddingLeft: LABEL_PAD,
                    fontSize: 15,
                  }}
                >
                  {label}
                </span>
                {nums.map((q) => {
                  const current = q === activeQuestion;
                  const wrong = submitted && isCorrect && !isCorrect(q);
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onJumpToQuestion(q)}
                      aria-current={current ? "true" : undefined}
                      className="relative inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1] max-md:!h-10 max-md:!min-w-9 max-md:!w-9"
                      style={{
                        width: cell,
                        height: NUM_H,
                        fontSize: 15,
                        fontWeight: current ? 700 : 400,
                        borderRadius: 2,
                        border: current
                          ? `2px solid ${C.current}`
                          : "2px solid transparent",
                        color: submitted
                          ? wrong
                            ? "#c1121f"
                            : "#177245"
                          : C.ink,
                      }}
                      title={`Question ${q}${marked[q] ? " — flagged for review" : ""}`}
                    >
                      {q}
                      {marked[q] && (
                        <span
                          className="absolute rounded-full"
                          style={{
                            top: 1,
                            right: 0,
                            width: 6,
                            height: 6,
                            background: "#e8a33d",
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* The action block, flush to the right and bottom edges. Icon only, as in
          the player — the ring around the glyph is the one addition, so it
          reads as a control rather than as a black corner of the chrome. The
          label and the answered tally live in its tooltip and its `aria-label`. */}
      <button
        type="button"
        onClick={review.onClick}
        disabled={review.loading || review.disabled}
        className={cn(
          "flex shrink-0 items-center justify-center transition-colors",
          "disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#568dc1]",
          "max-md:min-h-12 max-md:w-full",
          !review.done && !review.disabled && "hover:bg-[#2f2f2f]",
          review.done && "hover:bg-[#d6d6d6]",
        )}
        style={{
          width: 68,
          background: review.done
            ? "#e3e3e3"
            : review.disabled
              ? C.tickBg
              : C.next,
          color: review.done || review.disabled ? C.tickIcon : "#ffffff",
        }}
        title={
          review.disabled
            ? "Answer every question to submit"
            : hint
              ? `${review.label} — ${hint}`
              : review.label
        }
        aria-label={hint ? `${review.label}, ${hint}` : review.label}
      >
        <span
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full"
          style={{
            background:
              review.done || review.disabled ? "#ffffff" : "rgba(255,255,255,0.16)",
          }}
          aria-hidden
        >
          {review.loading ? (
            <span
              className="animate-spin rounded-full border-2 border-current border-t-transparent"
              style={{ width: 16, height: 16 }}
            />
          ) : (
            review.icon ?? <Check size={18} strokeWidth={3.2} />
          )}
        </span>
      </button>
    </footer>
  );
}

function NavArrow({
  label,
  onClick,
  disabled,
  tone,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone: "primary" | "secondary";
  children: React.ReactNode;
}) {
  const bg =
    tone === "primary"
      ? disabled
        ? "#9a9a9a"
        : C.next
      : disabled
        ? C.prevDisabled
        : C.prev;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex items-center justify-center text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1] focus-visible:ring-offset-2 disabled:cursor-not-allowed"
      style={{ width: 55, height: 55, borderRadius: 6, background: bg }}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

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
