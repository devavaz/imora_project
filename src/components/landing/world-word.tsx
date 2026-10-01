import type { CSSProperties } from "react";

/*
  The hero's accent word, staged as the picture behind it: a gate opening onto
  a new world, with paper planes flying out of it.

  Every 15s a Telegram-style paper plane flies in from the painted sky on the
  right, trailing dots, swoops over the word, curls round its left side and
  hits it. On impact it bursts into sparks and a warm light blooms through the
  letters. The letters themselves never move — only their colour changes.

  One clock: everything is a 15s cycle starting at 1.2s. The flight is SMIL
  (`animateMotion` is the only way to steer an element along a drawn path);
  the burst and the glow are CSS keyframes whose percentages line up with the
  SMIL keyTimes — impact at 1.7s, i.e. 11.33% of the cycle. If the timing
  changes, move IMPACT below and the 11.33% keyframes in globals.css together.

  Reduced motion hides the plane, trail and sparks (see `.world-*` in
  globals.css); the word is left as plain text.
*/

// Enters from the lower right (where the painting's planes fly), arcs up over
// the word, sweeps across its top, curls down round the left and strikes it.
const FLIGHT =
  "M430 175 C 350 150, 310 -40, 205 -52 C 110 -62, 36 -44, 26 8 C 18 58, 66 92, 104 74 C 116 68, 124 60, 130 50";

const CYCLE = "15s";
const START = "1.2s";
const IMPACT = "0.1133"; // 1.7s of the 15s cycle
const SPLINES = "0.42 0 0.3 1; 0 0 1 1";

// Sparks thrown from the impact point: [dx, dy] in px, colour, size.
const SPARKS: ReadonlyArray<[number, number, string, number]> = [
  [-110, -46, "#ffffff", 16],
  [-80, 40, "#fff1c2", 12],
  [-26, -86, "#b9f24a", 12],
  [18, 80, "#ffffff", 10],
  [64, -74, "#fff1c2", 18],
  [118, -16, "#ffffff", 13],
  [96, 52, "#b9f24a", 12],
  [-130, 6, "#fff1c2", 10],
  [140, 30, "#ffffff", 9],
  [-50, -110, "#ffffff", 9],
  [40, -118, "#b9f24a", 10],
  [-12, 108, "#fff1c2", 11],
  [-150, -70, "#ffffff", 7],
  [160, -60, "#fff1c2", 8],
];

export function WorldWord() {
  return (
    <span data-flight-origin className="accent-serif world-word relative inline-block whitespace-nowrap px-1">
      <span className="sr-only">world</span>
      <span aria-hidden>
        {"world".split("").map((ch, i) => (
          // Light spreads outward from the hit point, between "r" and "l".
          <span key={i} className="world-letter" style={{ "--gap": Math.abs(i - 2.5) } as CSSProperties}>
            {ch}
          </span>
        ))}
      </span>

      <svg
        viewBox="0 0 240 100"
        fill="none"
        preserveAspectRatio="none"
        overflow="visible"
        className="world-flight pointer-events-none absolute -inset-x-5 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+2.5rem)]"
        aria-hidden
      >
        <defs>
          <mask id="world-trail-mask" maskUnits="userSpaceOnUse" x="-400" y="-400" width="1200" height="900">
            <path d={FLIGHT} pathLength={1} stroke="#fff" strokeWidth="14" strokeDasharray="1" strokeDashoffset="1">
              <animate
                attributeName="stroke-dashoffset"
                values="1;0;0"
                keyTimes={`0;${IMPACT};1`}
                calcMode="spline"
                keySplines={SPLINES}
                dur={CYCLE}
                begin={START}
                repeatCount="indefinite"
              />
            </path>
          </mask>
        </defs>

        {/* Dotted contrail, revealed behind the plane and faded after the hit. */}
        <g opacity="0" mask="url(#world-trail-mask)">
          <path
            d={FLIGHT}
            className="world-trail"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="0.5 7"
            vectorEffect="non-scaling-stroke"
          />
          <animate
            attributeName="opacity"
            values="0;0.85;0.85;0;0"
            keyTimes={`0;0.01;${IMPACT};0.16;1`}
            dur={CYCLE}
            begin={START}
            repeatCount="indefinite"
          />
        </g>

        {/* The plane — Telegram's shape, drawn nose-right so rotate="auto" steers it. */}
        <g className="world-plane" opacity="0">
          <g transform="scale(1.7) rotate(-8)">
            <path d="M-11 -2 L12 -9 L3 10 L-1 3 Z" fill="#ffffff" />
            <path d="M-1 3 L12 -9 L1.5 5.2 Z" fill="#cfe0f3" />
            <path d="M-1 3 L1.5 5.2 L0 8.5 Z" fill="#a9c2de" />
          </g>
          <animateMotion
            dur={CYCLE}
            begin={START}
            repeatCount="indefinite"
            rotate="auto"
            keyPoints="0;1;1"
            keyTimes={`0;${IMPACT};1`}
            calcMode="spline"
            keySplines={SPLINES}
            path={FLIGHT}
          />
          <animate
            attributeName="opacity"
            values="0;1;1;0;0"
            keyTimes={`0;0.01;0.104;${IMPACT};1`}
            dur={CYCLE}
            begin={START}
            repeatCount="indefinite"
          />
        </g>
      </svg>

      {/* Impact burst — sits at the flight's end point (130,50 in the SVG). */}
      <span className="world-burst pointer-events-none absolute left-[55%] top-[50%]" aria-hidden>
        <span className="world-flash" />
        {SPARKS.map(([dx, dy, color, size], i) => (
          <span
            key={i}
            className="world-spark"
            style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, background: color, width: size, height: size } as CSSProperties}
          />
        ))}
      </span>
    </span>
  );
}
