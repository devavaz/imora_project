"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DotsSixVertical, MonitorPlay, X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { FLAGS } from "@/lib/flags";

/**
 * The home walkthrough, as a player the reader can park anywhere.
 *
 * It is deliberately **not** a modal. A walkthrough is watched *against* the
 * screen it describes — a reader who has to close the video to look at the card
 * it just mentioned has to remember the video instead of following it. So there
 * is no backdrop, no scroll lock and no focus trap: the dashboard stays live
 * underneath, and the player moves out of the way of whatever it is covering.
 *
 * Moving it is a drag on the header strip only. The video's own controls sit
 * inside the same card, and a drag that started anywhere would eat every
 * play/pause/seek tap. Where it is left is remembered, along with how far in
 * the video got, so re-opening resumes both.
 *
 * Dragging never goes through React. A pointermove fires far more often than
 * the screen refreshes, so a `setState` per event re-rendered the tree dozens
 * of times a frame — and `left`/`top` made each one a layout. The moving card
 * is instead written straight to the node as a `translate3d`, once per
 * animation frame, on its own compositor layer; React state holds only the
 * *settled* position, which is what gets clamped on resize and persisted.
 */

const HOME_ROUTE = "/home";

const VIDEO_URL = process.env.NEXT_PUBLIC_R2_PUBLIC_URL
  ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/app/how-to-use/home.mp4`
  : null;

const RESUME_KEY = "imora.howToUse.t.home";
const POSITION_KEY = "imora.howToUse.pos";

/** Desktop width; on a narrow screen the card takes the viewport minus margins. */
const PLAYER_WIDTH = 384;
const HEADER_HEIGHT = 40;
const MARGIN = 16;
/** Arrow-key nudge, for moving the card without a pointer. */
const NUDGE = 24;
/** How long the player waits for the first frame of metadata before giving up. */
const STALL_TIMEOUT_MS = 8000;

type Point = { x: number; y: number };

function playerSize(): { w: number; h: number } {
  const w = Math.min(PLAYER_WIDTH, window.innerWidth - MARGIN * 2);
  return { w, h: HEADER_HEIGHT + (w * 9) / 16 };
}

/** Keep the whole card on screen — after a drag, a resize, or a stale save. */
function clamp({ x, y }: Point): Point {
  const { w, h } = playerSize();
  return {
    x: Math.min(
      Math.max(x, MARGIN),
      Math.max(MARGIN, window.innerWidth - w - MARGIN),
    ),
    y: Math.min(
      Math.max(y, MARGIN),
      Math.max(MARGIN, window.innerHeight - h - MARGIN),
    ),
  };
}

/**
 * Where the card opens: bottom-right, opposite the launcher, clear of the
 * mobile bottom bar. A saved position wins, once it still fits.
 */
function openingPosition(): Point {
  try {
    const saved = localStorage.getItem(POSITION_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Point>;
      if (typeof parsed.x === "number" && typeof parsed.y === "number") {
        return clamp({ x: parsed.x, y: parsed.y });
      }
    }
  } catch {
    // A corrupt or blocked store is not worth a broken player.
  }
  const { w, h } = playerSize();
  return clamp({
    x: window.innerWidth - w - MARGIN,
    y: window.innerHeight - h - MARGIN * 5,
  });
}

export default function HowToUseButton() {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  const [pos, setPos] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  /** The clip is served from R2; a missing upload must not spin forever. */
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /** Pointer offset inside the header at grab time, so the card does not jump. */
  const grabOffset = useRef<Point>({ x: 0, y: 0 });
  /** Where the drag is right now — read by the frame, never rendered from. */
  const livePos = useRef<Point>({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);

  const visible = FLAGS.howToUseVideo && !!VIDEO_URL && pathname === HOME_ROUTE;

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setEntered(true), 40);
    return () => {
      window.clearTimeout(timer);
      setEntered(false);
    };
  }, [visible]);

  /** Opening reads the saved spot; closing leaves it saved. */
  const toggle = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }
    setPos(openingPosition());
    setFailed(false);
    setOpen(true);
  }, [open]);

  const persist = useCallback((next: Point) => {
    try {
      localStorage.setItem(POSITION_KEY, JSON.stringify(next));
    } catch {
      // Private browsing: the card still moves, it just won't be remembered.
    }
  }, []);

  // A window that shrank must not leave the player half off-screen.
  useEffect(() => {
    if (!open) return;
    const onResize = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Resume where the reader left off. Persist occasionally rather than on
  // every timeupdate tick; this is a friendly bookmark, not playback state.
  useEffect(() => {
    const video = videoRef.current;
    if (!open || !video) return;

    const saved = Number(localStorage.getItem(RESUME_KEY) || 0);
    // A clip that is missing from the bucket leaves Chrome in NETWORK_LOADING
    // with no `error` event — a spinner that never resolves. If no metadata has
    // arrived by now, say so instead.
    const stalled = window.setTimeout(() => {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) setFailed(true);
    }, STALL_TIMEOUT_MS);

    const handleLoaded = () => {
      window.clearTimeout(stalled);
      if (saved > 1 && saved < video.duration - 2) video.currentTime = saved;
    };
    video.addEventListener("loadedmetadata", handleLoaded);

    let lastSaved = 0;
    const handleTime = () => {
      if (video.currentTime - lastSaved < 4) return;
      lastSaved = video.currentTime;
      localStorage.setItem(RESUME_KEY, String(video.currentTime));
    };
    video.addEventListener("timeupdate", handleTime);

    return () => {
      window.clearTimeout(stalled);
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("timeupdate", handleTime);
      video.pause();
    };
  }, [open]);

  /** One write per frame, straight to the node. No render, no layout. */
  const paint = useCallback(() => {
    frame.current = null;
    const card = cardRef.current;
    if (!card) return;
    const { x, y } = livePos.current;
    card.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pos || event.button !== 0) return;
    // Capture keeps the moves coming even when the pointer outruns the strip.
    // It throws if the pointer is already gone, which is not a reason to
    // refuse the drag.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* no capture: moves still arrive while the pointer stays on the strip */
    }
    grabOffset.current = { x: event.clientX - pos.x, y: event.clientY - pos.y };
    livePos.current = pos;
    setDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    event.preventDefault();
    livePos.current = clamp({
      x: event.clientX - grabOffset.current.x,
      y: event.clientY - grabOffset.current.y,
    });
    // Coalesce: several moves can land inside one frame, and only the last
    // one is worth drawing.
    if (frame.current === null) frame.current = requestAnimationFrame(paint);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    setDragging(false);
    // Hand the final spot back to React, which re-renders the same transform
    // the node already carries — so nothing moves on the commit.
    setPos(livePos.current);
    persist(livePos.current);
  };

  /** Arrow keys move the card too — a drag handle nobody can drag is a wall. */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const step: Record<string, Point> = {
      ArrowUp: { x: 0, y: -NUDGE },
      ArrowDown: { x: 0, y: NUDGE },
      ArrowLeft: { x: -NUDGE, y: 0 },
      ArrowRight: { x: NUDGE, y: 0 },
    };
    const delta = step[event.key];
    if (!delta || !pos) return;
    event.preventDefault();
    const next = clamp({ x: pos.x + delta.x, y: pos.y + delta.y });
    livePos.current = next;
    setPos(next);
    persist(next);
  };

  if (!visible) return null;

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-label="How this app works"
        aria-pressed={open}
        className={cn(
          "group fixed bottom-5 left-5 z-40 grid h-[52px] w-[52px] place-items-center rounded-2xl border border-border/70",
          "bg-card/95 text-foreground shadow-[0_10px_30px_rgba(15,15,20,0.14),0_1px_0_rgba(255,255,255,0.5)_inset] backdrop-blur-md",
          "transition-[transform,box-shadow,border-color] duration-300 ease-out",
          "hover:-translate-y-1 hover:border-foreground/15 hover:shadow-[0_16px_38px_rgba(15,15,20,0.2),0_1px_0_rgba(255,255,255,0.55)_inset]",
          "active:translate-y-0 active:scale-[0.96]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          "min-[901px]:left-[calc(var(--rail)+20px)]",
          "max-md:bottom-[calc(env(safe-area-inset-bottom)+76px)] max-md:left-4",
          open && "border-foreground/15 text-primary",
          entered
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-3 scale-90 opacity-0",
        )}
      >
        <MonitorPlay
          size={26}
          weight="duotone"
          className="transition-transform duration-300 group-hover:scale-105"
        />
        {!open && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-coral ring-2 ring-card" />
        )}
      </button>

      {open && pos && (
        <div
          ref={cardRef}
          /* Two elements, two jobs. This one is *where the card is*: `left`
             and `top` stay at 0 and the position rides on a transform, so a
             moving card never makes the page compute layout. The card inside
             owns the opening animation — which is itself a transform, and
             would otherwise overwrite the position while it ran. */
          style={{
            left: 0,
            top: 0,
            transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
          }}
          className="fixed left-0 top-0 z-[90] w-[min(384px,calc(100vw-2rem))] will-change-transform"
        >
          <section
            aria-label="How this app works"
            /* The card is opaque, so it carries no backdrop-blur — blurring what
             is behind something you cannot see through costs a repaint per
             frame and buys nothing. */
            className={cn(
              "overflow-hidden rounded-2xl border border-border/70 bg-card",
              "shadow-[0_24px_60px_-18px_rgba(15,15,20,0.45)]",
              dragging
                ? "select-none"
                : "duration-200 animate-in fade-in zoom-in-95",
            )}
          >
            {/* The only draggable surface: everything below it is the video's. */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={cn(
                "flex h-10 touch-none items-center gap-1.5 border-b border-border/60 bg-card px-2.5",
                dragging ? "cursor-grabbing" : "cursor-grab",
              )}
            >
              {/* Focusable, so the card can be moved without a pointer. */}
              <button
                type="button"
                aria-label="Move the player with the arrow keys"
                onKeyDown={handleKeyDown}
                className="grid h-7 w-6 flex-none place-items-center rounded-md text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <DotsSixVertical size={16} weight="bold" />
              </button>
              <span className="truncate text-xs font-bold text-foreground">
                How this app works
              </span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setOpen(false)}
                aria-label="Close the player"
                className="ml-auto grid h-7 w-7 flex-none place-items-center rounded-full text-muted transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <X size={14} weight="bold" />
              </button>
            </div>

            <div className="relative aspect-video w-full bg-black">
              {failed ? (
                <p className="absolute inset-0 grid place-items-center px-6 text-center text-xs font-medium leading-relaxed text-white/70">
                  The walkthrough isn&rsquo;t available right now. Try again
                  later.
                </p>
              ) : (
                <video
                  ref={videoRef}
                  src={VIDEO_URL ?? undefined}
                  onError={() => setFailed(true)}
                  className="absolute inset-0 h-full w-full bg-black object-contain"
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                />
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
