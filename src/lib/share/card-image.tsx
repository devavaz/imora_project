import type { ReactElement } from "react";

import { shareAccentFor, shareCardCopy, type ShareAccent } from "./card";
import type { SharedResult } from "./types";

/**
 * The share card as an element tree, separated from where its data came from.
 *
 * Split out of the route so every variant can be rendered in a test without a
 * database. That is not tidiness — it is the only way to catch this file's
 * characteristic failure, which is **silent and only appears on real data**:
 *
 *     Expected <div> to have explicit "display: flex" or "display: none"
 *     if it has more than one child node.
 *
 * Satori throws that on any element with more than one child that does not
 * declare a display mode, and `{name} scored` — an interpolation beside a
 * string literal — is two children, not one. The named variant 500s; the
 * unnamed variant, which omits that line, renders perfectly. So the card
 * worked in every check that used an anonymous or missing result and would
 * have shipped a broken preview for every card anybody actually published.
 * `card-image.test.tsx` renders all four combinations for that reason.
 *
 * The rules this tree keeps:
 *
 * **One figure, enormous.** At the size a chat app draws a link preview on a
 * phone, anything under about 100px of type is texture. The band is set at 200
 * and everything else supports it.
 *
 * **No image, no font file, no network.** Every remote asset is a way for the
 * card to fail silently — a chat app that cannot fetch it inside its own
 * timeout shows a bare link and the share is wasted. Text and flat colour
 * only, in whatever font stack Satori falls back to. That costs the brand face
 * and buys a card that always renders, which is the right trade for an asset
 * whose only job is to appear.
 *
 * **Every text node is one node.** Template literals, never `{a} b`.
 */

/**
 * The hex half of `ShareAccent`. Satori cannot read a stylesheet, so these
 * cannot be CSS variables — but the *token* is shared with the page, so the
 * two renderers can never disagree about which band gets which treatment,
 * only about the exact colour, which is the part a design change should be
 * free to move independently.
 */
const ACCENT: Record<ShareAccent, { ink: string; glow: string }> = {
  high: { ink: "#6db802", glow: "rgba(109,184,2,0.16)" },
  good: { ink: "#3b9dd8", glow: "rgba(59,157,216,0.16)" },
  fair: { ink: "#e0952f", glow: "rgba(224,149,47,0.16)" },
  base: { ink: "#8b8ba3", glow: "rgba(139,139,163,0.14)" },
};

const INK = "#12121c";
const MUTED = "#5c5c7a";
const PAPER = "#fbfbfd";

export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;

/**
 * The card for a revoked or unknown token.
 *
 * It still has to be an image. A chat that already cached the preview re-fetches
 * it, and a 404 there turns a card somebody sent into a broken rectangle beside
 * their message.
 */
export function shareCardFallbackElement(): ReactElement {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: PAPER,
        color: INK,
        fontSize: 54,
        fontWeight: 700,
        letterSpacing: -1,
      }}
    >
      Imora — IELTS practice
    </div>
  );
}

export function shareCardElement(result: SharedResult): ReactElement {
  const copy = shareCardCopy(result);
  const accent = ACCENT[shareAccentFor(result)];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: PAPER,
        padding: "64px 72px",
        position: "relative",
      }}
    >
      {/* The accent as a field behind the figure rather than a border: a rule
          along one edge disappears at thumbnail size, a wash does not.

          A *gradient*, not a block. The first cut was a flat 620px rectangle
          pinned to the right edge, which drew a hard vertical seam down the
          middle of the card — at a glance it read as a broken render rather
          than as colour, which is worse than no accent at all. Fading it in
          from the middle keeps the tint and loses the edge. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: 900,
          height: 630,
          background: `linear-gradient(100deg, rgba(255,255,255,0) 0%, ${accent.glow} 78%)`,
          display: "flex",
        }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: accent.ink, display: "flex" }} />
        <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: INK, letterSpacing: -0.5 }}>
          Imora
        </div>
        <div style={{ display: "flex", fontSize: 26, color: MUTED }}>IELTS practice</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        {copy.who ? (
          <div style={{ display: "flex", fontSize: 40, color: MUTED, marginBottom: 6 }}>
            {`${copy.who} scored`}
          </div>
        ) : null}
        <div style={{ display: "flex", alignItems: "baseline", gap: 24 }}>
          <div
            style={{
              display: "flex",
              fontSize: 200,
              lineHeight: 1,
              fontWeight: 800,
              color: accent.ink,
              letterSpacing: -6,
            }}
          >
            {copy.hero}
          </div>
          <div
            style={{ display: "flex", fontSize: 44, fontWeight: 700, color: MUTED, letterSpacing: -0.5 }}
          >
            {copy.heroLabel}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: INK, marginTop: 18 }}>{copy.sub}</div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: `2px solid ${accent.ink}`,
          paddingTop: 22,
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: MUTED }}>
          Real Cambridge papers, scored instantly
        </div>
        <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: accent.ink }}>
          imora.uz
        </div>
      </div>
    </div>
  );
}
