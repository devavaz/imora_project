"use client";

import { useId } from "react";

import { COUNTRY_META, type CountryCode, type CountryMetaData } from "./country-meta";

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

/* `CountryCode` and the registry's data now live in `country-meta.ts`, which
   carries no `"use client"` directive — see the note at the top of that file
   for why a server module cannot read a value through this one. Re-exported
   here so the existing import sites keep working. */
export type { CountryCode } from "./country-meta";
export { COUNTRY_META, isCountryCode } from "./country-meta";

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

/**
 * A five-pointed star as a polygon, point-up, circumscribed by radius `r`.
 * Four of the flags below are mostly stars, and hand-writing each one's ten
 * vertices is how a star ends up subtly lopsided on one flag and not another.
 */
function starPoints(cx: number, cy: number, r: number, rot = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = (i % 2 === 0 ? r : r * 0.382);
    const a = (Math.PI / 5) * i - Math.PI / 2 + (rot * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

function FlagAT({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#ED2939" />
      <rect width="36" height="8" y="8" fill="#fff" />
      <rect width="36" height="8" y="16" fill="#ED2939" />
    </svg>
  );
}

function FlagNO({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#BA0C2F" />
      <rect x="0" y="8.5" width="36" height="7" fill="#fff" />
      <rect x="9.5" y="0" width="7" height="24" fill="#fff" />
      <rect x="0" y="10.5" width="36" height="3" fill="#00205B" />
      <rect x="11.5" y="0" width="3" height="24" fill="#00205B" />
    </svg>
  );
}

function FlagSE({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#006AA7" />
      <rect x="0" y="9.5" width="36" height="5" fill="#FECC00" />
      <rect x="10.5" y="0" width="5" height="24" fill="#FECC00" />
    </svg>
  );
}

function FlagHK({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#DE2910" />
      <circle cx="18" cy="12" r="5.5" fill="#fff" />
    </svg>
  );
}

function FlagTW({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#FE0000" />
      <rect width="18" height="12" fill="#000095" />
      <circle cx="9" cy="6" r="3.4" fill="#fff" />
    </svg>
  );
}

function FlagNZ({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#00247D" />
      <rect x="0" y="0" width="18" height="12" fill="#012169" />
      <rect x="0" y="4.5" width="18" height="3" fill="#fff" />
      <rect x="7.5" y="0" width="3" height="12" fill="#fff" />
      <circle cx="26" cy="8" r="1.3" fill="#CC142B" />
      <circle cx="30" cy="12" r="1.3" fill="#CC142B" />
      <circle cx="26" cy="17" r="1.3" fill="#CC142B" />
      <circle cx="22" cy="12" r="1.1" fill="#CC142B" />
    </svg>
  );
}

function FlagFI({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#fff" />
      <rect x="0" y="9.5" width="36" height="5" fill="#003580" />
      <rect x="10.5" y="0" width="5" height="24" fill="#003580" />
    </svg>
  );
}

function FlagPL({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="12" y="0" fill="#fff" />
      <rect width="36" height="12" y="12" fill="#DC143C" />
    </svg>
  );
}

function FlagHU({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#CD2A3E" />
      <rect width="36" height="8" y="8" fill="#fff" />
      <rect width="36" height="8" y="16" fill="#436F4D" />
    </svg>
  );
}

/** Hinomaru. The disc is 3/5 of the hoist, centred — not oversized. */
function FlagJP({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#fff" />
      <circle cx="18" cy="12" r="7.2" fill="#BC002D" />
    </svg>
  );
}

/**
 * Wu Xing Hong Qi. The four small stars each point at the centre of the large
 * one — that rotation is the detail that separates a correct rendering from a
 * scattering of stars, so each is rotated by its own bearing.
 */
function FlagCN({ className }: SvgProps) {
  const big = { x: 6, y: 6, r: 3.6 };
  const small = [
    { x: 12, y: 2.4 },
    { x: 14.4, y: 4.8 },
    { x: 14.4, y: 8.4 },
    { x: 12, y: 10.8 },
  ];
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#DE2910" />
      <polygon points={starPoints(big.x, big.y, big.r)} fill="#FFDE00" />
      {small.map((s, i) => {
        const bearing = (Math.atan2(big.y - s.y, big.x - s.x) * 180) / Math.PI + 90;
        return (
          <polygon key={i} points={starPoints(s.x, s.y, 1.2, bearing)} fill="#FFDE00" />
        );
      })}
    </svg>
  );
}

/**
 * Stars and Stripes. Thirteen stripes, red first and last. The union is 7
 * stripes tall and 2/5 of the fly, and its fifty stars are drawn as dots: a
 * correct 0.4px star is a smudge at chip size, and a regular 9-row grid of
 * 6 and 5 is what the eye actually reads there.
 */
function FlagUS({ className }: SvgProps) {
  const stripe = 24 / 13;
  const stars: React.ReactElement[] = [];
  for (let row = 0; row < 9; row++) {
    const n = row % 2 === 0 ? 6 : 5;
    for (let col = 0; col < n; col++) {
      const x = 1.2 + col * 2.4 + (row % 2 === 0 ? 0 : 1.2);
      const y = 1.05 + row * 1.4;
      stars.push(<circle key={`${row}-${col}`} cx={x} cy={y} r="0.42" fill="#fff" />);
    }
  }
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={i * 2 * stripe} width="36" height={stripe} fill="#B31942" />
      ))}
      <rect width="14.4" height={stripe * 7} fill="#0A3161" />
      {stars}
    </svg>
  );
}

/** The eleven-point leaf, on a pale (1:2:1) band structure. */
const MAPLE_LEAF =
  "M50,88 L48.5,63 L28,66 L31,57 L11,41 L17,38 L13,24 L27,27 L30,20 L42,33 " +
  "L38,10 L46,14 L50,4 L54,14 L62,10 L58,33 L70,20 L73,27 L87,24 L83,38 " +
  "L89,41 L69,57 L72,66 L51.5,63 Z";

function FlagCA({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#fff" />
      <rect width="9" height="24" x="0" fill="#D80621" />
      <rect width="9" height="24" x="27" fill="#D80621" />
      <g transform="translate(8.4 1.2) scale(0.204)">
        <path d={MAPLE_LEAF} fill="#D80621" />
      </g>
    </svg>
  );
}

/**
 * The Australian flag is 1:2, where the canton is exactly the top-left
 * quarter and so shares the Union Jack's own 2:1 proportion. Drawn into the
 * 3:2 box every chip here uses, the canton widens slightly — the same
 * compromise this file already makes for Switzerland, and preferable to one
 * flag breaking the grid.
 */
function FlagAU({ className }: SvgProps) {
  const id = useId();
  const cross = [
    { x: 27.5, y: 5.5, r: 1.5 },
    { x: 30.5, y: 12.5, r: 1.9 },
    { x: 26.5, y: 18.5, r: 1.5 },
    { x: 23.0, y: 13.6, r: 1.5 },
    { x: 28.6, y: 9.8, r: 0.9 },
  ];
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#00247D" />
      <g transform="scale(0.3 0.4)">
        <clipPath id={id}>
          <path d="M30,15 L60,15 L60,30 Z M30,15 L30,30 L0,30 Z M30,15 L0,15 L0,0 Z M30,15 L30,0 L60,0 Z" />
        </clipPath>
        <rect width="60" height="30" fill="#00247D" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path
          d="M0,0 L60,30 M60,0 L0,30"
          stroke="#C8102E"
          strokeWidth="4"
          clipPath={`url(#${id})`}
        />
        <path d="M30,0 V30 M0,15 H60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
      </g>
      {/* Commonwealth Star, under the canton. */}
      <polygon points={starPoints(9, 18, 3.4)} fill="#fff" />
      {cross.map((s, i) => (
        <polygon key={i} points={starPoints(s.x, s.y, s.r)} fill="#fff" />
      ))}
    </svg>
  );
}


/* --- second wave: nine more destinations, same 36x24 box --- */

function FlagNL({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#AE1C28" />
      <rect width="36" height="8" y="8" fill="#FFFFFF" />
      <rect width="36" height="8" y="16" fill="#21468B" />
    </svg>
  );
}

function FlagFR({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="12" height="24" x="0" fill="#002395" />
      <rect width="12" height="24" x="12" fill="#FFFFFF" />
      <rect width="12" height="24" x="24" fill="#ED2939" />
    </svg>
  );
}

/** Bandera de Espana without the arms — 1:2:1, not equal thirds. */
function FlagES({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="6" y="0" fill="#AA151B" />
      <rect width="36" height="12" y="6" fill="#F1BF00" />
      <rect width="36" height="6" y="18" fill="#AA151B" />
    </svg>
  );
}

function FlagIE({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="12" height="24" x="0" fill="#169B62" />
      <rect width="12" height="24" x="12" fill="#FFFFFF" />
      <rect width="12" height="24" x="24" fill="#FF883E" />
    </svg>
  );
}

/**
 * The Czech flag's blue wedge reaches exactly the centre of the flag — half the
 * length, not a token corner. That depth is what stops it reading as Poland
 * with a decoration.
 */
function FlagCZ({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="12" y="0" fill="#FFFFFF" />
      <rect width="36" height="12" y="12" fill="#D7141A" />
      <polygon points="0,0 18,12 0,24" fill="#11457E" />
    </svg>
  );
}

/** Carmine, and 2:1:2 — the white stripe is a fifth, not a third. */
function FlagLV({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="9.6" y="0" fill="#9E3039" />
      <rect width="36" height="4.8" y="9.6" fill="#FFFFFF" />
      <rect width="36" height="9.6" y="14.4" fill="#9E3039" />
    </svg>
  );
}

function FlagLT({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#FDB913" />
      <rect width="36" height="8" y="8" fill="#006A44" />
      <rect width="36" height="8" y="16" fill="#C1272D" />
    </svg>
  );
}

/** Three horizontal bands with a red band down the hoist — a quarter of the fly. */
function FlagAE({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="8" y="0" fill="#00732F" />
      <rect width="36" height="8" y="8" fill="#FFFFFF" />
      <rect width="36" height="8" y="16" fill="#000000" />
      <rect width="9" height="24" x="0" fill="#FF0000" />
    </svg>
  );
}

/**
 * Jalur Gemilang. Fourteen stripes, red first and last, and a canton whose
 * star carries fourteen points — one per state and the federal territories.
 * The star is drawn as its own polygon rather than through `starPoints`,
 * which only makes five.
 */
function FlagMY({ className }: SvgProps) {
  const stripe = 24 / 14;
  const star: string[] = [];
  for (let i = 0; i < 28; i++) {
    const r = i % 2 === 0 ? 2.6 : 1.15;
    const a = (Math.PI / 14) * i - Math.PI / 2;
    star.push(`${(11.4 + r * Math.cos(a)).toFixed(2)},${(6 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#FFFFFF" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={i * 2 * stripe} width="36" height={stripe} fill="#CC0001" />
      ))}
      <rect width="18" height={stripe * 8} fill="#010066" />
      {/* Crescent: a yellow disc with the field's blue bitten out of it. */}
      <circle cx="6.6" cy="6" r="3.5" fill="#FFCC00" />
      <circle cx="7.9" cy="6" r="2.9" fill="#010066" />
      <polygon points={star.join(" ")} fill="#FFCC00" />
    </svg>
  );
}

function FlagSG({ className }: SvgProps) {
  const stars: { x: number; y: number }[] = [];
  const rRing = 2.0;
  for (let i = 0; i < 5; i++) {
    const a = ((Math.PI * 2) / 5) * i - Math.PI / 2;
    stars.push({ x: 9.8 + rRing * Math.cos(a), y: 6 + rRing * Math.sin(a) });
  }
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="12" fill="#ED2939" />
      <rect y="12" width="36" height="12" fill="#FFFFFF" />
      <circle cx="6.0" cy="6" r="3.6" fill="#FFFFFF" />
      <circle cx="7.3" cy="6" r="3.2" fill="#ED2939" />
      {stars.map((s, i) => (
        <polygon key={i} points={starPoints(s.x, s.y, 0.75)} fill="#FFFFFF" />
      ))}
    </svg>
  );
}

function FlagDK({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#C8102E" />
      <rect x="11" width="4" height="24" fill="#FFFFFF" />
      <rect y="10" width="36" height="4" fill="#FFFFFF" />
    </svg>
  );
}

function FlagBE({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="12" height="24" fill="#000000" />
      <rect x="12" width="12" height="24" fill="#FFD100" />
      <rect x="24" width="12" height="24" fill="#FF0F21" />
    </svg>
  );
}

function FlagSA({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#006C35" />
      <g fill="#FFFFFF">
        <path d="M7 8h22v1.8H7z M8 11.2h20v1.2H8z M10 7.2h2v4h-2z M14 6.8h1.8v4.4H14z M18 7h2v4.2h-2z M22 6.8h1.8v4.4H22z M25 7.2h2v4h-2z" opacity="0.9" />
        <path d="M28 16.5h-18c-1.5 0-2.8-.5-3.5-1.2.6 1.8 2.2 2.2 3.5 2.2h18v-1z" />
        <rect x="25.5" y="15" width="1.2" height="4" rx="0.5" />
        <circle cx="28.5" cy="17" r="0.9" />
      </g>
    </svg>
  );
}

function FlagQA({ className }: SvgProps) {
  const points: string[] = ["0,0", "9.5,0"];
  const toothH = 24 / 9;
  for (let i = 0; i < 9; i++) {
    const yMid = (i + 0.5) * toothH;
    const yEnd = (i + 1) * toothH;
    points.push(`13.5,${yMid.toFixed(2)}`);
    points.push(`9.5,${yEnd.toFixed(2)}`);
  }
  points.push("0,24");

  return (
    <svg viewBox="0 0 36 24" className={className} aria-hidden>
      <rect width="36" height="24" fill="#8A1538" />
      <polygon points={points.join(" ")} fill="#FFFFFF" />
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

function MotifAT({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="15" rx="7.5" />
      <rect x="6" y="42" width="88" height="15" rx="7.5" opacity="0.35" />
      <rect x="6" y="70" width="88" height="15" rx="7.5" />
    </svg>
  );
}

function MotifNO({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="42" width="88" height="16" rx="8" opacity="0.4" />
      <rect x="28" y="6" width="16" height="88" rx="8" />
    </svg>
  );
}

function MotifSE({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="40" width="88" height="20" rx="10" opacity="0.4" />
      <rect x="26" y="6" width="20" height="88" rx="10" />
    </svg>
  );
}

function MotifHK({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <circle cx="50" cy="50" r="30" opacity="0.4" />
      <circle cx="50" cy="50" r="14" />
    </svg>
  );
}

function MotifTW({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <circle cx="50" cy="50" r="30" opacity="0.4" />
      <circle cx="50" cy="50" r="15" />
    </svg>
  );
}

function MotifNZ({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <circle cx="34" cy="30" r="8" opacity="0.4" />
      <circle cx="62" cy="46" r="8" opacity="0.4" />
      <circle cx="38" cy="68" r="8" />
      <circle cx="66" cy="76" r="6" />
    </svg>
  );
}

function MotifFI({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="40" width="88" height="20" rx="10" opacity="0.4" />
      <rect x="26" y="6" width="20" height="88" rx="10" />
    </svg>
  );
}

function MotifPL({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="22" width="88" height="24" rx="12" opacity="0.4" />
      <rect x="6" y="54" width="88" height="24" rx="12" />
    </svg>
  );
}

function MotifHU({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="15" rx="7.5" />
      <rect x="6" y="42" width="88" height="15" rx="7.5" opacity="0.35" />
      <rect x="6" y="70" width="88" height="15" rx="7.5" opacity="0.7" />
    </svg>
  );
}

/** One disc. Nothing else on the flag, and nothing else needed. */
function MotifJP({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <circle cx="50" cy="50" r="34" />
    </svg>
  );
}

function MotifCN({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <polygon points={starPoints(38, 42, 30)} />
      <polygon points={starPoints(76, 20, 11, 20)} opacity="0.55" />
      <polygon points={starPoints(88, 44, 11, 45)} opacity="0.55" />
      <polygon points={starPoints(84, 72, 11, 70)} opacity="0.55" />
      <polygon points={starPoints(64, 86, 11, 100)} opacity="0.55" />
    </svg>
  );
}

/** Stripes and a star — the two halves of the flag, not fifty dots. */
function MotifUS({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="4" y="54" width="92" height="10" rx="5" />
      <rect x="4" y="70" width="92" height="10" rx="5" opacity="0.55" />
      <rect x="4" y="86" width="92" height="10" rx="5" />
      <polygon points={starPoints(50, 28, 26)} />
    </svg>
  );
}

function MotifCA({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path d={MAPLE_LEAF} />
    </svg>
  );
}

/** The Southern Cross — the half of the flag that is only Australia's. */
function MotifAU({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <polygon points={starPoints(52, 10, 13)} />
      <polygon points={starPoints(80, 44, 16)} />
      <polygon points={starPoints(46, 90, 13)} />
      <polygon points={starPoints(18, 52, 13)} />
      <polygon points={starPoints(58, 34, 7)} opacity="0.6" />
    </svg>
  );
}

/* --- second wave --- */

/*
 * Four of the nine below are plain tricolours, and a plain tricolour reduces to
 * bars — there is nothing else in it. Where two share an axis they are separated
 * by the one thing that is actually different about them: the Spanish band is
 * double height, the Latvian one is a fifth, and the rest carry their own
 * opacity step so no two watermarks read the same at card size.
 */

function MotifNL({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="15" rx="7.5" opacity="0.75" />
      <rect x="6" y="42" width="88" height="15" rx="7.5" opacity="0.3" />
      <rect x="6" y="70" width="88" height="15" rx="7.5" />
    </svg>
  );
}

function MotifFR({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="14" y="6" width="15" height="88" rx="7.5" />
      <rect x="42" y="6" width="15" height="88" rx="7.5" opacity="0.3" />
      <rect x="70" y="6" width="15" height="88" rx="7.5" opacity="0.65" />
    </svg>
  );
}

/** The wide middle band is the whole of what makes this flag Spanish. */
function MotifES({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="16" width="88" height="13" rx="6.5" />
      <rect x="6" y="37" width="88" height="26" rx="13" opacity="0.45" />
      <rect x="6" y="71" width="88" height="13" rx="6.5" />
    </svg>
  );
}

function MotifIE({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="14" y="6" width="15" height="88" rx="7.5" />
      <rect x="42" y="6" width="15" height="88" rx="7.5" opacity="0.3" />
      <rect x="70" y="6" width="15" height="88" rx="7.5" opacity="0.85" />
    </svg>
  );
}

/** The wedge, half the length of the flag — nothing else needed. */
function MotifCZ({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M6,10 L62,50 L6,90 Z" />
      <rect x="66" y="26" width="28" height="14" rx="7" opacity="0.4" />
      <rect x="66" y="60" width="28" height="14" rx="7" opacity="0.4" />
    </svg>
  );
}

/** A fifth, not a third — the Latvian stripe is the narrowest in Europe. */
function MotifLV({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="28" rx="14" />
      <rect x="6" y="48" width="88" height="10" rx="5" opacity="0.3" />
      <rect x="6" y="64" width="88" height="28" rx="14" />
    </svg>
  );
}

function MotifLT({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="14" width="88" height="15" rx="7.5" opacity="0.4" />
      <rect x="6" y="42" width="88" height="15" rx="7.5" opacity="0.7" />
      <rect x="6" y="70" width="88" height="15" rx="7.5" />
    </svg>
  );
}

/** The hoist band across the three horizontals — the flag's own L-shape. */
function MotifAE({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="6" y="8" width="20" height="84" rx="10" />
      <rect x="34" y="16" width="60" height="15" rx="7.5" opacity="0.75" />
      <rect x="34" y="42" width="60" height="15" rx="7.5" opacity="0.3" />
      <rect x="34" y="68" width="60" height="15" rx="7.5" opacity="0.75" />
    </svg>
  );
}

/** Crescent and the fourteen-point star, at watermark scale. */
function MotifMY({ className, style }: SvgProps) {
  const star: string[] = [];
  for (let i = 0; i < 28; i++) {
    const r = i % 2 === 0 ? 26 : 11.5;
    const a = (Math.PI / 14) * i - Math.PI / 2;
    star.push(`${(70 + r * Math.cos(a)).toFixed(2)},${(56 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M46,50 A32,32 0 1,1 19.2,18.6 A26,26 0 1,0 19.2,81.4 A32,32 0 0,1 46,50 Z" />
      <polygon points={star.join(" ")} opacity="0.55" />
    </svg>
  );
}

function MotifSG({ className, style }: SvgProps) {
  const stars: { x: number; y: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const a = ((Math.PI * 2) / 5) * i - Math.PI / 2;
    stars.push({ x: 62 + 18 * Math.cos(a), y: 50 + 18 * Math.sin(a) });
  }
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M42,50 A32,32 0 1,1 15.2,18.6 A26,26 0 1,0 15.2,81.4 A32,32 0 0,1 42,50 Z" />
      {stars.map((s, i) => (
        <polygon key={i} points={starPoints(s.x, s.y, 6.5)} opacity="0.6" />
      ))}
    </svg>
  );
}

function MotifDK({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="30" y="8" width="18" height="84" rx="6" />
      <rect x="8" y="41" width="84" height="18" rx="6" />
    </svg>
  );
}

function MotifBE({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <rect x="10" y="8" width="22" height="84" rx="8" />
      <rect x="39" y="8" width="22" height="84" rx="8" opacity="0.5" />
      <rect x="68" y="8" width="22" height="84" rx="8" opacity="0.8" />
    </svg>
  );
}

function MotifSA({ className, style }: SvgProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <path
        d="M50,15 Q50,45 50,55 M50,22 Q30,16 20,26 M50,26 Q70,18 80,30 M50,34 Q24,30 18,44 M50,38 Q76,34 82,48"
        stroke="currentColor"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path d="M82,72 H24 C18,72 12,68 8,62 C12,78 22,82 30,82 H82 Z" />
      <rect x="74" y="64" width="4" height="20" rx="2" />
      <circle cx="85" cy="74" r="3.5" />
    </svg>
  );
}

function MotifQA({ className, style }: SvgProps) {
  const points: string[] = ["8,8", "40,8"];
  const toothH = 84 / 9;
  for (let i = 0; i < 9; i++) {
    const yMid = 8 + (i + 0.5) * toothH;
    const yEnd = 8 + (i + 1) * toothH;
    points.push(`62,${yMid.toFixed(1)}`);
    points.push(`40,${yEnd.toFixed(1)}`);
  }
  points.push("8,92");
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden>
      <polygon points={points.join(" ")} />
    </svg>
  );
}

/* --------------------------------------------------------------- registry */

export interface CountryMeta extends CountryMetaData {
  Flag: (props: SvgProps) => React.ReactElement;
  Motif: (props: SvgProps) => React.ReactElement;
}

/* Only the drawings are listed here; name, endonym and accent come off
   `COUNTRY_META`. Two lists to keep in step was how Switzerland ended up with
   an accent in one and not the other. */
const ART: Record<CountryCode, Pick<CountryMeta, "Flag" | "Motif">> = {
  it: { Flag: FlagIT, Motif: MotifIT },
  ch: { Flag: FlagCH, Motif: MotifCH },
  de: { Flag: FlagDE, Motif: MotifDE },
  gb: { Flag: FlagGB, Motif: MotifGB },
  kr: { Flag: FlagKR, Motif: MotifKR },
  tr: { Flag: FlagTR, Motif: MotifTR },
  us: { Flag: FlagUS, Motif: MotifUS },
  ca: { Flag: FlagCA, Motif: MotifCA },
  au: { Flag: FlagAU, Motif: MotifAU },
  at: { Flag: FlagAT, Motif: MotifAT },
  pl: { Flag: FlagPL, Motif: MotifPL },
  hu: { Flag: FlagHU, Motif: MotifHU },
  cn: { Flag: FlagCN, Motif: MotifCN },
  jp: { Flag: FlagJP, Motif: MotifJP },
  nl: { Flag: FlagNL, Motif: MotifNL },
  fr: { Flag: FlagFR, Motif: MotifFR },
  es: { Flag: FlagES, Motif: MotifES },
  ie: { Flag: FlagIE, Motif: MotifIE },
  cz: { Flag: FlagCZ, Motif: MotifCZ },
  lv: { Flag: FlagLV, Motif: MotifLV },
  lt: { Flag: FlagLT, Motif: MotifLT },
  ae: { Flag: FlagAE, Motif: MotifAE },
  no: { Flag: FlagNO, Motif: MotifNO },
  se: { Flag: FlagSE, Motif: MotifSE },
  hk: { Flag: FlagHK, Motif: MotifHK },
  tw: { Flag: FlagTW, Motif: MotifTW },
  nz: { Flag: FlagNZ, Motif: MotifNZ },
  fi: { Flag: FlagFI, Motif: MotifFI },
  my: { Flag: FlagMY, Motif: MotifMY },
  sg: { Flag: FlagSG, Motif: MotifSG },
  dk: { Flag: FlagDK, Motif: MotifDK },
  be: { Flag: FlagBE, Motif: MotifBE },
  sa: { Flag: FlagSA, Motif: MotifSA },
  qa: { Flag: FlagQA, Motif: MotifQA },
};

export const COUNTRIES: Record<CountryCode, CountryMeta> = Object.fromEntries(
  (Object.keys(COUNTRY_META) as CountryCode[]).map((c) => [c, { ...COUNTRY_META[c], ...ART[c] }]),
) as Record<CountryCode, CountryMeta>;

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
