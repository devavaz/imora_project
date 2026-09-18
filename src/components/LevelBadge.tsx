"use client";

// One badge, drawn the same way everywhere.
//
// Before this, four surfaces each rendered a level as a numeral in a disc and
// each picked its own colour: amber-to-orange in the level-up modal, violet on
// `/home`, brand green on the profile avatar, near-black on the ladder. Nothing
// was wrong with any one of them and together they said the level system had no
// look at all. So every badge call site goes through this component, and they
// cannot drift apart again.
//
// ── Why a plain `<img>` and not `next/image` ───────────────────────────────
// `next/image` refuses to optimise SVG unless `dangerouslyAllowSVG` is on, and
// `next.config.ts` scopes that to a host allowlist for remote Wikimedia
// diagrams — widening it for local decoration would be the wrong trade, and
// there is nothing to optimise in 1.5KB of vector anyway. This is the same call
// `landing/illustration.tsx` makes, for the same reason.
//
// One file serves every size: 32px on the profile avatar, 40px on the ladder
// rung, 128px in the level-up modal. That is the whole reason these are drawn
// rather than generated as images — the raster version of this component needed
// two sizes in two formats and a `<picture>` to choose between them.
//
// ── Rendering nothing rather than something broken ─────────────────────────
// A level outside the ladder has no path, and a file that 404s fires `onError`.
// Both fall back to `fallback`, which is the chip the call site used to draw, so
// a forgotten `npm run levels:badges` costs decoration and never layout.

import { useState } from "react";

import { levelBadgeSrc } from "@/lib/level-badge";

export default function LevelBadge({
  level,
  px,
  locked = false,
  eager = false,
  className = "",
  fallback = null,
  title,
}: {
  level: number;
  /** Rendered CSS size in pixels. Square. */
  px: number;
  /** Not reached yet — greyed rather than hidden, so the ladder reads as a set. */
  locked?: boolean;
  eager?: boolean;
  className?: string;
  /** What to draw when there is no badge, or the file fails to load. */
  fallback?: React.ReactNode;
  /** Accessible name. Omit on a badge that sits beside its own title in text. */
  title?: string;
}) {
  const src = levelBadgeSrc(level);
  const [failed, setFailed] = useState(false);

  if (!src || failed) return <>{fallback}</>;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      width={px}
      height={px}
      alt={title ?? ""}
      aria-hidden={title ? undefined : true}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      onError={() => setFailed(true)}
      // `shrink-0` because every slot puts this in a flex row beside text that
      // is allowed to grow; without it a long title squashes the badge.
      className={`block shrink-0 select-none ${locked ? "opacity-45 grayscale" : ""} ${className}`}
      style={{ width: px, height: px }}
    />
  );
}
