"use client";

import { useEffect, useState } from "react";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";

/**
 * Resolve a Cambridge MP3 to a URL the player can hit directly.
 *
 * The asset helper still points at `/api/cambridge-audio` (session gate).
 * Safari drops Range headers across a 302 to a different origin, so we ask
 * the route for a JSON `{ url }` and set that as `src` — R2 then handles
 * Range itself, and the bytes never transit Vercel.
 */
export function useGatedAudioSrc(path: string | null | undefined): string {
  const gated = resolveCambridgeAsset(path);
  const [src, setSrc] = useState(gated);

  useEffect(() => {
    setSrc(gated);
    if (!gated.startsWith("/api/cambridge-audio")) return;
    const sep = gated.includes("?") ? "&" : "?";
    let cancelled = false;
    void fetch(`${gated}${sep}signed=1`, { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { url?: unknown } | null) => {
        if (cancelled) return;
        if (typeof body?.url === "string" && body.url) setSrc(body.url);
      })
      .catch(() => {
        /* keep the gated path — 302 or stream, depending on the route */
      });
    return () => {
      cancelled = true;
    };
  }, [gated]);

  return src;
}
