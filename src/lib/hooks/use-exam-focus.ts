"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";

type UseExamFocusOptions = {
  active?: boolean;
};

export function useExamFocus({ active = true }: UseExamFocusOptions = {}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [blurCount, setBlurCount] = useState(0);
  const activeRef = useRef(active);
  // Counted in a ref so the toast fires from the event handler. Inside a
  // setState updater it ran during DrillRunner's render (React warns) and
  // twice under StrictMode.
  const blurCountRef = useRef(0);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      if (!activeRef.current) return;
      const next = ++blurCountRef.current;
      setBlurCount(next);
      const message = "Leaving the exam tab is logged in real test conditions.";
      if (next >= 3) {
        toast.error(message, {
          description: `Tab switch ${next} detected. Repeated leaves may invalidate your attempt.`,
        });
      } else {
        toast.warning(message, {
          description: `Tab switch ${next} of 3 before escalation.`,
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      const request = document.documentElement.requestFullscreen();
      if (request && typeof request.then === "function") {
        request.catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : "Fullscreen request was blocked.";
          toast.error("Fullscreen unavailable", { description: message });
        });
      }
    } else {
      const exit = document.exitFullscreen();
      if (exit && typeof exit.then === "function") {
        exit.catch(() => {});
      }
    }
  }, []);

  return { isFullscreen, toggleFullscreen, blurCount };
}
