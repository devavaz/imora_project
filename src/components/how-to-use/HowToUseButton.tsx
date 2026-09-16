"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PlayCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { FLAGS } from "@/lib/flags";
import { DraggableSheet, type SnapKey } from "./draggable-sheet";

/**
 * "How this app works" — the dashboard launcher that opens the walkthrough
 * video in a draggable sheet instead of a fixed modal.
 *
 * The point of dragging is the peek state: pull the sheet down to a small
 * strip and it keeps playing while you actually try the thing it just
 * explained, instead of forcing watch → close → try-to-remember. Drag it
 * back up to focus on it again. See `draggable-sheet.tsx` for the mechanics.
 *
 * It launches on the dashboard (`/home`) and nowhere else. A fixed button on
 * every route is a fixed button on top of something: the exam and drill
 * players, the lesson stage and the kasb map all claim their own screen
 * edges, and a launcher parked over them is a collision rather than a
 * feature. One place, one video — the reader learns where it lives instead
 * of meeting it everywhere.
 */

const HOME_ROUTE = "/home";

// One file, same convention as the rest of the public bucket (bbc/timings,
// drills/maps) — no per-asset env var to add. No configured bucket → no
// button: a launcher pointed at a 404 is worse than no launcher.
const VIDEO_URL = process.env.NEXT_PUBLIC_R2_PUBLIC_URL
  ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/app/how-to-use/home.mp4`
  : null;

const RESUME_KEY = "imora.howToUse.t.home";

export default function HowToUseButton() {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  const [snap, setSnap] = useState<SnapKey>("half");
  const videoRef = useRef<HTMLVideoElement>(null);

  const visible = FLAGS.howToUseVideo && !!VIDEO_URL && pathname === HOME_ROUTE;

  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(() => setEntered(true), 40);
    return () => {
      window.clearTimeout(t);
      setEntered(false);
    };
  }, [visible]);

  // Resume where the reader left off, and check back in every few seconds
  // rather than on every `timeupdate` tick — this is a courtesy, not a
  // scrub-accurate bookmark.
  useEffect(() => {
    const video = videoRef.current;
    if (!open || !video) return;

    const saved = Number(localStorage.getItem(RESUME_KEY) || 0);
    const onLoaded = () => {
      if (saved > 1 && saved < video.duration - 2) video.currentTime = saved;
    };
    video.addEventListener("loadedmetadata", onLoaded);

    let lastSaved = 0;
    const onTime = () => {
      if (video.currentTime - lastSaved < 4) return;
      lastSaved = video.currentTime;
      localStorage.setItem(RESUME_KEY, String(video.currentTime));
    };
    video.addEventListener("timeupdate", onTime);

    return () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("timeupdate", onTime);
    };
  }, [open]);

  // Dropping to peek is "keep playing, small"; closing outright pauses it —
  // nobody wants a hidden voiceover still running in the background.
  const handleSnapChange = (next: SnapKey) => {
    setSnap(next);
    if (next === "peek") videoRef.current?.play().catch(() => {});
  };

  if (!visible) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          // Reset here, not in an effect keyed on `open`: DraggableSheet
          // itself remounts fresh on every open (it renders null while
          // closed), but this component stays mounted globally, so its own
          // `snap` copy — kept only to gate native video `controls` — has to
          // be told the same thing at the one place `open` actually flips.
          setSnap("half");
          setOpen(true);
        }}
        aria-label="How this app works"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "group fixed bottom-5 left-5 z-40 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full",
          "bg-foreground text-white shadow-[0_10px_28px_rgba(26,26,46,0.22),0_0_0_1px_rgba(255,255,255,0.08)_inset]",
          "transition-all duration-300 ease-out",
          "hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(26,26,46,0.28)]",
          "active:translate-y-0 active:scale-[0.98]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          // The desktop rail (`Navbar.tsx`) is a fixed, opaque, full-height
          // panel at left-0, `--rail` wide, z-[60] — same breakpoint it
          // appears at (min-[901px]). Left uncorrected, `left-5` sits inside
          // that column and the rail's higher z-index paints straight over
          // this button; it isn't hidden, it's buried.
          "min-[901px]:left-[calc(var(--rail)+20px)]",
          "max-md:bottom-[calc(env(safe-area-inset-bottom)+76px)] max-md:left-4",
          entered
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-90 opacity-0 pointer-events-none",
        )}
      >
        <PlayCircle size={22} weight="fill" className="drop-shadow-sm" />
      </button>

      <DraggableSheet
        open={open}
        onOpenChange={setOpen}
        initialSnap="half"
        title="How this app works"
        onSnapChange={handleSnapChange}
      >
        {/* A bounded aspect-ratio box, not a flex-stretched one: the panel's
            own height never changes (see draggable-sheet.tsx), so anything
            sized off "the space available" would size itself off the panel's
            full 92dvh height even at a peek — flexbox has no way to know
            most of that height is sitting below the viewport. Pinning the
            video to its natural aspect ratio means the top of the frame is
            always exactly at the top of the content, which is the only part
            a peek ever shows. */}
        <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black">
          {VIDEO_URL && (
            <video
              ref={videoRef}
              src={VIDEO_URL}
              className="absolute inset-0 h-full w-full object-cover object-top"
              controls={snap !== "peek"}
              autoPlay
              playsInline
              preload="metadata"
            />
          )}
        </div>
        {snap !== "peek" && (
          <p className="shrink-0 py-3 text-[12px] leading-relaxed text-muted-foreground">
            Drag the handle down to keep this playing while you try it — tap
            it again, or drag back up, when you want the controls back.
          </p>
        )}
      </DraggableSheet>
    </>
  );
}
