"use client";

import { useId } from "react";

/**
 * Country identity for the admission packages — flag, names, accent.
 *
 * The flags are drawn here rather than pulled from an icon package for one
 * reason: each card needs the flag *twice*, at two levels of abstraction, and
 * both have to come from the same geometry or they stop reading as the same
 * country. `Flag` is the literal thing — accurate construction, correct
 * official colours, used at chip size where recognition is the whole job.
 * `Motif` is that flag stripped to the one shape you would still name it by
 * (Switzerland's cross, Italy's three bands, Korea's taegeuk), drawn in
 * `currentColor` so the card can tint it and blow it up as a watermark. A
 * full-colour flag at that size is a sticker; the motif is a watermark, which
 * is what the layout wants behind text.
 *
 * Every flag renders into the same 36x24 (3:2) box so the chips line up across
 * the grid, including Switzerland — whose flag is square, and which is drawn
 * here in the rectangular form used everywhere outside Swiss officialdom.
 */

export type CountryCode = "it" | "ch" | "de" | "gb" | "kr" | "tr";

type SvgProps = { className?: string; style?: React.CSSProperties };

/* ------------------------------------------------------------------ flags */

function FlagIT({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="12" height="24" x="0" fill="#008C45" />
      <rect width="12" height="24" x="12" fill="#F4F5F0" />
      <rect width="12" height="24" x="24" fill="#CD212A" />
    </svg>
  );
}

function FlagCH({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#D52B1E" />
      <rect x="11" y="9.9" width="14" height="4.2" fill="#fff" />
      <rect x="15.9" y="5" width="4.2" height="14" fill="#fff" />
    </svg>
  );
}

function FlagDE({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#000000" />
      <rect width="36" height="8" y="8" fill="#DD0000" />
      <rect width="36" height="8" y="16" fill="#FFCE00" />
    </svg>
  );
}

/**
 * Union Jack. The red saltire is *counterchanged* — offset to one side of the
 * white diagonal, mirrored across the centre — which is the detail cheap
 * renderings get wrong and the reason this needs a clip path rather than four
 * stroked lines.
 */
function FlagGB({ className }: SvgProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 60 30" className={className} aria-hidden>
      <clipPath id={id}>
        {/* Four wedges: the half of each diagonal quadrant the red arm sits in. */}
        <path d="M30,15 L60,15 L60,30 Z M30,15 L30,30 L0,30 Z M30,15 L0,15 L0,0 Z M30,15 L30,0 L60,0 Z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path
        d="M0,0 L60,30 M60,0 L0,30"
        stroke="#C8102E"
        strokeWidth="4"
        clipPath={`url(#${id})`}
      />
      <path d="M30,0 V30 M0,15 H60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

/**
 * Taegukgi. The taegeuk is rotated -33.69deg (atan 2/3, the flag's own
 * diagonal) so the divide runs lower-left to upper-right with red above it,
 * and each trigram is turned to sit parallel to the corner it occupies:
 * geon (three solid) at the hoist top, gon (three broken) opposite it.
 */
function FlagKR({ className }: SvgProps) {
  const bar = (x: number, y: number, broken: boolean) =>
    broken
      ? [
          <rect key="a" x={x} y={y} width="2.5" height="1" />,
          <rect key="b" x={x + 3.5} y={y} width="2.5" height="1" />,
        ]
      : [<rect key="a" x={x} y={y} width="6" height="1" />];

  /** `pattern` reads outward-to-inward: true = broken. */
  const trigram = (cx: number, cy: number, rot: number, pattern: boolean[]) => (
    <g transform={`rotate(${rot} ${cx} ${cy})`} fill="#000">
      {pattern.map((broken, i) => bar(cx - 3, cy - 2.25 + i * 1.75, broken))}
    </g>
  );

  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#fff" />
      <g transform="rotate(-33.69 18 12)">
        <circle cx="18" cy="12" r="4" fill="#0047A0" />
        <path
          d="M14,12 A4,4 0 0,1 22,12 A2,2 0 0,1 18,12 A2,2 0 0,0 14,12 Z"
          fill="#CD2E3A"
        />
      </g>
      {/* geon */}
      {trigram(7.5, 4.6, -56.31, [false, false, false])}
      {/* gam */}
      {trigram(28.5, 4.6, 56.31, [true, false, true])}
      {/* ri */}
      {trigram(7.5, 19.4, 56.31, [false, true, false])}
      {/* gon */}
      {trigram(28.5, 19.4, -56.31, [true, true, true])}
    </svg>
  );
}

function FlagTR({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 1200 800" className={className} aria-hidden>
      <rect width="1200" height="800" fill="#E30A17" />
      {/* Crescent: a white disc with a red disc bitten out of it. */}
      <circle cx="425" cy="400" r="200" fill="#fff" />
      <circle cx="500" cy="400" r="160" fill="#E30A17" />
      <polygon
        fill="#fff"
        points="730,300 752.45,369.1 825.11,369.1 766.33,411.8 788.78,480.9 730,438.2 671.22,480.9 693.67,411.8 634.89,369.1 707.55,369.1"
      />
    </svg>
  );
}

/* ----------------------------------------------------------------- motifs */
/* Single-colour, `currentColor`, cropped for use as an oversized watermark. */

function MotifIT({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="14" y="6" width="15" height="88" rx="7.5" />
      <rect x="42" y="6" width="15" height="88" rx="7.5" opacity="0.55" />
      <rect x="70" y="6" width="15" height="88" rx="7.5" />
    </svg>
  );
}

function MotifCH({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="8" y="38" width="84" height="24" rx="6" />
      <rect x="38" y="8" width="24" height="84" rx="6" />
    </svg>
  );
}

function MotifDE({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="15" rx="7.5" />
      <rect x="6" y="42" width="88" height="15" rx="7.5" opacity="0.55" />
      <rect x="6" y="70" width="88" height="15" rx="7.5" />
    </svg>
  );
}

/** The union's radiating arms — the shape the flag is unmistakable by. */
function MotifGB({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden>
      <g stroke="currentColor" fill="none" strokeLinecap="round">
        <path d="M8,8 L92,92 M92,8 L8,92" strokeWidth="10" opacity="0.5" />
        <path d="M50,4 V96 M4,50 H96" strokeWidth="16" />
      </g>
    </svg>
  );
}

function MotifKR({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <g transform="rotate(-33.69 50 50)">
        <path d="M14,50 A36,36 0 0,1 86,50 A18,18 0 0,1 50,50 A18,18 0 0,0 14,50 Z" />
        <path
          d="M86,50 A36,36 0 0,1 14,50 A18,18 0 0,1 50,50 A18,18 0 0,0 86,50 Z"
          opacity="0.45"
        />
      </g>
    </svg>
  );
}

function MotifTR({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M62,50 A28,28 0 1,1 38.5,22.4 A23,23 0 1,0 38.5,77.6 A28,28 0 0,1 62,50 Z" />
      <polygon
        opacity="0.6"
        points="76,32 81.6,49.3 99.8,49.3 85.1,60 90.7,77.3 76,66.6 61.3,77.3 66.9,60 52.2,49.3 70.4,49.3"
      />
    </svg>
  );
}

/* --------------------------------------------------------------- registry */

export interface CountryMeta {
  /** English name — the card headline. */
  name: string;
  /** The country's own name for itself. The card's quiet authenticity tell. */
  endonym: string;
  /** Drawn from the flag, dark enough to carry white text on the CTA pill. */
  accent: string;
  Flag: (props: SvgProps) => React.ReactElement;
  Motif: (props: SvgProps) => React.ReactElement;
}

export const COUNTRIES: Record<CountryCode, CountryMeta> = {
  it: { name: "Italy", endonym: "Italia", accent: "#007A3D", Flag: FlagIT, Motif: MotifIT },
  ch: { name: "Switzerland", endonym: "Svizzera", accent: "#D52B1E", Flag: FlagCH, Motif: MotifCH },
  de: { name: "Germany", endonym: "Deutschland", accent: "#8A6D1F", Flag: FlagDE, Motif: MotifDE },
  gb: { name: "United Kingdom", endonym: "Great Britain", accent: "#012169", Flag: FlagGB, Motif: MotifGB },
  kr: { name: "South Korea", endonym: "한국 · Hanguk", accent: "#0047A0", Flag: FlagKR, Motif: MotifKR },
  tr: { name: "Türkiye", endonym: "Türkiye", accent: "#B01823", Flag: FlagTR, Motif: MotifTR },
};

/**
 * The flag at chip size, in its "stamped on" housing — square-ish corners, a
 * hairline that survives against both a white card and a dark one, and a drop
 * shadow so it sits *on* the card rather than in it.
 */
export function FlagChip({
  code,
  className = "",
}: {
  code: CountryCode;
  className?: string;
}) {
  const { Flag, name } = COUNTRIES[code];
  return (
    <span
      role="img"
      aria-label={`Flag of ${name}`}
      className={`relative block overflow-hidden rounded-[3px] shadow-[0_2px_5px_-1px_rgb(0_0_0/0.3)] ${className}`}
    >
      <Flag className="block h-full w-full" />
      {/* Inner hairline — keeps white-heavy flags (Korea) off a white card. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[3px] ring-1 ring-inset ring-black/25"
      />
    </span>
  );
}
