"use client";

// Global click-sound: plays a soft tick when interactive elements are clicked.
// Mounted once in the root layout. Targets buttons/links/tabs only (not text
// fields), skips disabled controls, and respects the mute flag in lib/sound.

import { useEffect } from "react";
import { playClick } from "@/lib/sound";

const INTERACTIVE = "button, a[href], [role='button'], [role='tab'], summary";

export default function ClickSound() {
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return; // primary button / touch only
      const target = e.target as HTMLElement | null;
      const el = target?.closest?.(INTERACTIVE) as HTMLElement | null;
      if (!el) return;
      if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") return;
      if (el.closest("[data-click-sound='off']")) return;
      playClick();
    }
    // pointerdown fires before navigation/handlers, so the tick lands instantly.
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}
