import React from "react";
import { LOGO_VIEWBOX, UniversityLogoSprite } from "./university-logo-sprite";

/**
 * The hero's university row.
 *
 * Marks come from one shared `<defs>` sprite (`university-logo-sprite.tsx`) and
 * are pulled in per lockup with `<use>`. They are inline SVG in `currentColor`
 * rather than files behind next/image for three reasons:
 *
 *  1. The row sits on the hero photo, so a file per mark costs thirteen
 *     requests inside the LCP window. The sprite is one preloaded, cached
 *     file (it was inline, at 108KB of every landing view — see the sprite's
 *     header for why it moved).
 *  2. `currentColor` means a crest and the name beside it tint together — one
 *     `text-white/80 → text-white` hover transition covers both. A
 *     `brightness-0 invert` filter can't animate against the text (it survives
 *     only for NUS, the sole raster).
 *  3. Crests carry fine detail — mottos, books, open crowns — that turns to mud
 *     at a shared size. Each mark declares its own optical height, so a wide
 *     horizontal lockup and a square shield read at the same weight.
 *
 * ── Adding or swapping a logo ──────────────────────────────────────────────
 * Prefer the institution's own site: most serve their current logo as an SVG
 * in the page header or footer, frequently already in a white/reversed variant,
 * which is what this row wants. Add the symbol to the sprite (see that file's
 * header — the conversion has real traps) and set `logoHeight` so the mark sits
 * at the same optical weight as its neighbours. Set `includesName` when the
 * mark spells the institution out, or the row prints the name twice.
 *
 * A university with no `logo` and no `raster` degrades to a plain wordmark.
 * That is a deliberate fallback, not a broken state — the row stays even.
 *
 * ── Before you add one ─────────────────────────────────────────────────────
 * University crests are registered trademarks and most identity policies
 * (Harvard, MIT and Oxford name this explicitly) forbid third-party use that
 * could imply affiliation, endorsement or a partnership. A logo wall on a
 * commercial hero is exactly the use they mean. Add a mark only for an
 * institution you have permission from; the wordmark fallback exists so the
 * row still works for the rest.
 */

type UniversityMark = {
  /** Short form shown in the row. */
  name: string;
  /** Full legal name — tooltip and accessible label. */
  full: string;
  /** Sprite key from `university-logo-sprite.tsx`. Omit for a wordmark. */
  logo?: keyof typeof LOGO_VIEWBOX;
  /** Raster fallback for the one institution that publishes no vector mark. */
  raster?: string;
  /** Optical height in px. Crests ≈ 28–33, typographic lockups ≈ 18–26. */
  logoHeight?: number;
  /**
   * True when the mark spells the institution out, so the row would otherwise
   * print the name twice side by side.
   */
  includesName?: boolean;
};

const UNIVERSITIES: UniversityMark[] = [
  // Crest-only marks: the row prints the name beside them.
  { name: "Harvard", full: "Harvard University", logo: "harvard", logoHeight: 31 },
  { name: "Stanford", full: "Stanford University", logo: "stanford", logoHeight: 28 },
  { name: "Melbourne", full: "University of Melbourne", logo: "melbourne", logoHeight: 31 },
  { name: "MIT", full: "Massachusetts Institute of Technology", logo: "mit", logoHeight: 24 },
  { name: "Oxford", full: "University of Oxford", logo: "oxford", logoHeight: 33 },

  // Full lockups: the mark already spells the institution out.
  { name: "Cambridge", full: "University of Cambridge", logo: "cambridge", logoHeight: 25, includesName: true },
  { name: "Imperial College", full: "Imperial College London", logo: "imperial", logoHeight: 26, includesName: true },
  {
    name: "Carnegie Mellon",
    full: "Carnegie Mellon University",
    logo: "cmu",
    // A light serif needs more height than the grotesques to hold equal weight.
    logoHeight: 18,
    includesName: true,
  },
  { name: "ETH Zürich", full: "ETH Zürich", logo: "eth", logoHeight: 20, includesName: true },
  { name: "Toronto", full: "University of Toronto", logo: "toronto", logoHeight: 25, includesName: true },
  { name: "UCL", full: "University College London", logo: "ucl", logoHeight: 21, includesName: true },
  { name: "Sydney", full: "University of Sydney", logo: "sydney", logoHeight: 30, includesName: true },

  // NUS publishes no SVG — a PNG knocked to white by filter. Sole raster here.
  { name: "NUS", full: "National University of Singapore", raster: "/universities/nus.png", logoHeight: 28, includesName: true },
];

function Lockup({ u }: { u: UniversityMark }) {
  const { logo, raster, logoHeight = 22 } = u;
  // Per-mark data, not a design token — as a Tailwind class each of these
  // would be its own arbitrary-value utility.
  const size = { height: logoHeight };
  return (
    <span
      title={u.full}
      className="flex shrink-0 items-center gap-2.5 text-white/80 transition-colors duration-300 hover:text-white"
    >
      {logo ? (
        <svg viewBox={LOGO_VIEWBOX[logo]} role="img" aria-label={u.full} className="w-auto shrink-0" style={size}>
          <use href={`#ulogo-${logo}`} />
        </svg>
      ) : null}
      {raster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={raster}
          alt={u.full}
          className="w-auto shrink-0 [filter:brightness(0)_invert(1)]"
          style={size}
        />
      ) : null}
      {(logo || raster) && u.includesName ? null : (
        <span className="reading-serif text-[15.5px] font-bold leading-none tracking-[0.01em]">
          {u.name}
        </span>
      )}
    </span>
  );
}

/**
 * Continuous marquee. The list is rendered twice because the CSS animation
 * translates by -50% for a seamless wrap; the second copy is `aria-hidden` so
 * screen readers hear each university once.
 */
export function UniversityRow() {
  return (
    <div className="rise rise-4 relative w-full pb-10 pt-8">
      {/* The row lands on sunlit grass, where white-on-white loses the marks
          entirely. A scrim rising out of the bottom edge buys the contrast back
          without darkening the park itself. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -bottom-px -top-24 bg-[linear-gradient(180deg,transparent_0%,rgba(6,32,21,0.30)_38%,rgba(6,32,21,0.60)_70%,rgba(6,32,21,0.72)_100%)]"
      />

      <UniversityLogoSprite />

      <div className="university-marquee relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] [text-shadow:0_1px_3px_rgba(8,44,24,0.55),0_1px_12px_rgba(8,44,24,0.45)]">
        {/* The gap repeats on the strip itself, not just inside each copy, so the
            seam between the two copies matches every other interval. */}
        <div className="marquee-strip flex items-center gap-16 whitespace-nowrap">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex items-center gap-16" aria-hidden={copy === 1}>
              {UNIVERSITIES.map((u) => (
                <Lockup key={`${copy}-${u.name}`} u={u} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
