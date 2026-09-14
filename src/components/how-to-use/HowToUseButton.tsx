"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PlayCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { FLAGS } from "@/lib/flags";
import { DraggableSheet, type SnapKey } from "./draggable-sheet";

/**
 * "How this app works" — a global launcher that opens the walkthrough video
 * in a draggable sheet instead of a fixed modal.
 *
 * The point of dragging is the peek state: pull the sheet down to a small
 * strip and it keeps playing while you actually try the thing it just
 * explained, instead of forcing watch → close → try-to-remember. Drag it
 * back up to focus on it again. See `draggable-sheet.tsx` for the mechanics.
 *
 * Same route-hiding rationale as `FeedbackButton`: fullscreen exam/drill UI
 * and lesson players already claim fixed screen edges, and a second fixed
 * button there is a collision, not a feature.
 */

const HIDDEN_ROUTES = [
  "/tests/listening",
  "/tests/reading",
  "/tests/writing",
  "/tests/speaking",
  "/drills/",
  "/grammar",
  "/general/grammar",
];

// Which walkthrough plays depends on which part of the app the reader opened
// it from — a Home tour doesn't explain the Kasb map. Checked in order
// against the pathname; the first prefix match wins, first item unreachable
// last. Anything not listed (home, profile, progress, news, …) gets the
// `home` default rather than a section of its own — a file per top-level
// route would mean producing and maintaining two dozen videos for areas that
// don't need their own tour.
//
// `/grammar` and `/general/grammar` are declared here for when a future
// change lets the button surface on those routes — today they're always in
// HIDDEN_ROUTES above, so `grammar.mp4` is never actually requested.
const VIDEO_SECTIONS: [prefix: string, section: string][] = [
  ["/tests", "tests"],
  ["/drills", "drills"],
  ["/grammar", "grammar"],
  ["/general/grammar", "grammar"],
  ["/admission", "admission"],
  ["/kasb", "kasb"],
  ["/planner", "planner"],
];

function sectionForPath(pathname: string): string {
  return VIDEO_SECTIONS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "home";
}

// One file per section, same convention throughout — no per-asset env var to
// add, same shape as bbc/timings and drills/maps under the public bucket. No
// configured bucket → no button: a launcher pointed at a 404 is worse than no
// launcher.
function videoUrlForSection(section: string): string | null {
  return process.env.NEXT_PUBLIC_R2_PUBLIC_URL
    ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/app/how-to-use/${section}.mp4`
    : null;
}

const R2_CONFIGURED = !!process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

const RESUME_KEY = (section: string) => `imora.howToUse.t.${section}`;

export default function HowToUseButton() {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  const [snap, setSnap] = useState<SnapKey>("half");
  // Captured at the moment the button is pressed, not tracked live against
  // `pathname` while the sheet is open — the whole point of "peek" is
  // dragging the sheet small and navigating on to try the thing it just
  // explained, and a live section would swap the video out from under that.
  const [section, setSection] = useState("home");
  const videoRef = useRef<HTMLVideoElement>(null);

  const hiddenOnRoute = HIDDEN_ROUTES.some((p) => pathname.startsWith(p));
  const visible = FLAGS.howToUseVideo && R2_CONFIGURED && !hiddenOnRoute;
  const videoUrl = videoUrlForSection(section);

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

    const resumeKey = RESUME_KEY(section);
    const saved = Number(localStorage.getItem(resumeKey) || 0);
    const onLoaded = () => {
      if (saved > 1 && saved < video.duration - 2) video.currentTime = saved;
    };
    video.addEventListener("loadedmetadata", onLoaded);

    let lastSaved = 0;
    const onTime = () => {
      if (video.currentTime - lastSaved < 4) return;
      lastSaved = video.currentTime;
      localStorage.setItem(resumeKey, String(video.currentTime));
    };
    video.addEventListener("timeupdate", onTime);

    return () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("timeupdate", onTime);
    };
  }, [open, section]);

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
          setSection(sectionForPath(pathname));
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
          {videoUrl && (
            <video
              // Keyed so a section change (a click while a previous sheet's
              // video was mid-teardown, or simply a different open) mounts a
              // fresh element — reusing one across `src` changes can leave a
              // stale frame or a paused state from the last section's video.
              key={section}
              ref={videoRef}
              src={videoUrl}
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
