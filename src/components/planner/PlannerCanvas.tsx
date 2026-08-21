"use client";

import dynamic from "next/dynamic";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

/**
 * Excalidraw resolves its fonts against `window.EXCALIDRAW_ASSET_PATH`, and
 * falls back to Excalidraw's own CDN when it is unset — a third-party request
 * on every canvas open. The assignment has to land before the editor module is
 * evaluated, which is why it sits in the dynamic loader rather than in the
 * component file (ESM imports would hoist above it).
 *
 * It must be origin-absolute. Excalidraw resolves a root-relative value with
 * `new URL(path.replace(/^\/+/, ""), location.href)`, which on /planner yields
 * `/planner/excalidraw/...` — a 404 that falls back to the CDN, where our CSP
 * (`font-src 'self'`) then blocks it and every font silently degrades.
 *
 * Fonts are synced into public/excalidraw by `npm run excalidraw:assets`.
 *
 * ssr:false is mandatory: Excalidraw touches `window` at module scope.
 */
const CanvasEditor = dynamic(
  async () => {
    if (typeof window !== "undefined") window.EXCALIDRAW_ASSET_PATH = `${window.location.origin}/excalidraw/`;
    return (await import("./canvas-editor")).default;
  },
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[560px] items-center justify-center rounded-2xl border border-border bg-card">
        <span className="text-sm text-muted-foreground">Loading canvas…</span>
      </div>
    ),
  },
);

export default function PlannerCanvas() {
  return <CanvasEditor />;
}
