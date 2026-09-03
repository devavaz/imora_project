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
 *
 * The signed URL is stored *with the gated path it was fetched for*, and the
 * return value is derived from that pair rather than reset in an effect. Two
 * things follow: there is no setState in the effect body, and — the reason it
 * matters — switching tracks no longer serves the previous track's signed URL
 * for the render between the new path arriving and the effect clearing it.
 */
export function useGatedAudioSrc(path: string | null | undefined): string {
  const gated = resolveCambridgeAsset(path);
  const [signed, setSigned] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!gated.startsWith("/api/cambridge-audio")) return;
    const sep = gated.includes("?") ? "&" : "?";
    let cancelled = false;
    void fetch(`${gated}${sep}signed=1`, { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { url?: unknown } | null) => {
        if (cancelled) return;
        if (typeof body?.url === "string" && body.url) {
          setSigned({ path: gated, url: body.url });
        }
      })
      .catch(() => {
        /* keep the gated path — 302 or stream, depending on the route */
      });
    return () => {
      cancelled = true;
    };
  }, [gated]);

  return signed?.path === gated ? signed.url : gated;
}
