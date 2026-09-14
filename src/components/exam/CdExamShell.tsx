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
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  Bell,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SquarePen,
  Wifi,
  WifiOff,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useExamClockSeconds, type ExamClock } from "./exam-clock";

import { ExamNotesPad } from "./ExamNotesPad";
import {
  C, CD_FONT, CD_SHELL, CD_SCALE, CdScaleContext,
  formatExamTime, formatRemaining, timeAnnouncement,
  type CdFontScale, type CdFontFamily,
} from "./cd-exam-shared";

// Preserve the established entry point while responsibilities live separately.
export { CdExamNav, type CdExamNavProps, type CdPart } from "./CdExamNav";
export { CdPauseOverlay, CdStartGate, CdSubmitConfirm, CdScoringVeil } from "./CdExamOverlays";
export { CdScrollArea, CdPartBanner } from "./CdExamLayout";
export { ExamNotesPad } from "./ExamNotesPad";
export {
  CD_FONT, CD_SHELL, CD_SCALE, bookLabelFrom, candidateIdFrom, focusQuestion,
  formatExamTime, formatRemaining, timeAnnouncement, hasAnswer, useCdScale,
  type CdFontScale, type CdFontFamily,
} from "./cd-exam-shared";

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

