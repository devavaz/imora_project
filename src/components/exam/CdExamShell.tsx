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
 *   tick block    77 x 53.5 #efefef at the far right, flush to both edges
 *   arrows        55px squares, r6, #ddd + #000, fixed at right 32 / bottom 144
 *   type          Arial — the single biggest reason a copy reads as "not it"
 *
 * The one honest deviation: the player's own controls (menu, messages, notes)
 * are ours, because the real ones talk to an invigilator we do not have.
 */

import React, {
  useCallback,
  useEffect,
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
  "relative flex h-screen min-h-screen flex-col overflow-hidden bg-white";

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

export type CdFontScale = "sm" | "base" | "lg";
export type CdFontFamily = "sans" | "serif";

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

  return (
    <div
      className={cn(CD_SHELL, className)}
      style={{ fontFamily: CD_FONT, color: C.ink }}
    >
      <header
        className="relative z-30 flex shrink-0 items-center transition-colors duration-700"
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
              aria-live="polite"
            >
              {statusLine}
            </p>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center" style={{ gap: 12 }}>
          <HeaderButton label={online ? "Connected" : "No connection"}>
            {online ? (
              <Wifi size={28} strokeWidth={2.6} />
            ) : (
              <WifiOff size={28} strokeWidth={2.6} color="#c1121f" />
            )}
          </HeaderButton>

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
  const id = `get9:exam-notes:${storageKey}`;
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
  return (
    <div
      className={className}
      style={{
        background: C.bannerBg,
        border: `1px solid ${C.bannerRule}`,
        padding: "14px 18px 14px",
      }}
    >
      <p className="font-bold" style={{ fontSize: 15, lineHeight: "18px" }}>
        {title}
      </p>
      {description != null && (
        <p
          style={{
            fontSize: 15,
            lineHeight: "20px",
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
  /** Far-right tick block — submit before marking, results after. */
  review: {
    label: string;
    onClick: () => void;
    loading?: boolean;
    done?: boolean;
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
  review,
}: CdExamNavProps) {
  const answeredIn = useCallback(
    ([lo, hi]: [number, number]) => {
      let n = 0;
      for (let q = lo; q <= hi; q += 1) if (hasAnswer(answers[q])) n += 1;
      return n;
    },
    [answers],
  );

  return (
    <footer
      className="relative z-20 flex shrink-0 bg-white"
      style={{ height: 53.5, fontFamily: CD_FONT }}
    >
      {/* Prev / next — the player parks these at right 32 / bottom 144. */}
      <div className="absolute flex" style={{ right: 32, bottom: 91, gap: 4 }}>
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
                      className="relative inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1]"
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

      {/* Review block: 77px wide, flush to the right and bottom edges. */}
      <button
        type="button"
        onClick={review.onClick}
        disabled={review.loading}
        className="flex shrink-0 items-center justify-center transition-[filter] hover:brightness-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#568dc1]"
        style={{
          width: 77,
          background: review.done ? "#e3e3e3" : C.tickBg,
          color: C.tickIcon,
        }}
        title={review.label}
        aria-label={review.label}
      >
        {review.loading ? (
          <span
            className="animate-spin rounded-full border-2 border-current border-t-transparent"
            style={{ width: 20, height: 20 }}
          />
        ) : (
          <Check size={26} strokeWidth={3} />
        )}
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

function Overlay({
  label,
  width = 384,
  children,
}: {
  label: string;
  width?: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      style={{ fontFamily: CD_FONT, color: C.ink }}
    >
      <div className="absolute inset-0 bg-black/45" />
      <div
        className="relative w-full rounded-lg bg-white p-7 text-center shadow-[0_24px_80px_rgba(0,0,0,0.2)] animate-in zoom-in-95 duration-200"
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
  secondaryAction?: { label: string; onClick: () => void };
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
          <Monitor size={14} strokeWidth={2.2} />
          {secondaryAction.label}
        </button>
      )}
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
