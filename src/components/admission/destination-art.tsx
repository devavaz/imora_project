"use client";

import type { CSSProperties, ReactElement } from "react";

import destinationPlates from "@/data/admission/destination-plates.json";
import { sceneTones } from "@/lib/admission/scene-tones";
import { COUNTRY_META, type CountryCode } from "./country-meta";

/**
 * A destination, drawn as a travel poster.
 *
 * ## Why drawn and not photographed, and why here and not in `/public`
 *
 * The course shelf makes its covers as generated rasters, and that is right
 * for a course: twenty-four covers are twenty-four *different schools of
 * design*, and a plate is the only thing that carries one. Thirty countries
 * are not thirty schools — they are one poster series with thirty subjects,
 * and the thing that has to hold across them is the *style*, which is exactly
 * what thirty separately generated images cannot promise. Ask an image model
 * for thirty landmark illustrations and you get thirty sets of lighting, line
 * weight and horizon height; the wall then reads as output rather than as a
 * series, which is the one failure the courses shelf spent a whole rewrite
 * escaping (see `cover-type.ts`).
 *
 * Drawn in SVG, the style is *shared code*: one sky ramp, one sun in one
 * position, one warm cream for every lit opening, one baseline every subject
 * stands on. A country differs only in its silhouette and in the colour
 * derived from its own flag.
 *
 * It also costs nothing. Thirty rasters at card size would be ~600KB on a page
 * that ships no images today; these are ~1KB of DOM each, they are sharp at
 * any density, they need no `next/image` hop, no R2 upload and no tracing
 * entry, and they cannot 404.
 *
 * ## The geometry every scene obeys
 *
 * `0 0 320 200`, and **the subject stands on y=200** — the bottom edge of the
 * artwork, which is the top edge of the card's title plate. The plate is
 * painted in `deep`, the same colour the silhouette is filled with, so the
 * landmark is not a picture sitting above a caption; it grows out of it. That
 * is the whole reason the title needs no scrim: it is set on a solid known
 * colour rather than over artwork, and `scene-tones.test.ts` holds that colour
 * to 4.5:1 against white for every country.
 *
 * Five fills, set as custom properties on the `<svg>`:
 *
 *   `--sky-1` / `--sky-2`  the vertical wash, paper at the top
 *   `--far`                anything behind the subject
 *   `--deep`               the subject, and the plate below it
 *   `--lit`               windows, arches, snow — one cream, all thirty
 *   `--sun`               the sun, same size and place on every card
 *
 * A landmark that wants depth reaches for `--far`, never for a sixth colour.
 */

/* ------------------------------------------------------------- primitives */

/** Fill shorthands — the drawings below are dense enough without `var(--…)`. */
const FAR = "var(--far)";
const DEEP = "var(--deep)";
const LIT = "var(--lit)";

/** A row of arched openings, the Colosseum's and every arcade's. */
function Arches({
  n,
  x,
  y,
  w,
  h,
  gap,
  fill = LIT,
}: {
  n: number;
  x: number;
  y: number;
  w: number;
  h: number;
  gap: number;
  fill?: string;
}) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const left = x + i * (w + gap);
        const r = w / 2;
        return (
          <path
            key={i}
            d={`M${left} ${y + h} V${y + r} a${r} ${r} 0 0 1 ${w} 0 V${y + h} Z`}
            fill={fill}
          />
        );
      })}
    </>
  );
}

/** Lit windows in a grid — what makes a tower read as inhabited. */
function Windows({
  cols,
  rows,
  x,
  y,
  w,
  h,
  gx,
  gy,
}: {
  cols: number;
  rows: number;
  x: number;
  y: number;
  w: number;
  h: number;
  gx: number;
  gy: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={x + c * (w + gx)}
            y={y + r * (h + gy)}
            width={w}
            height={h}
            fill={LIT}
            opacity={0.85}
          />
        )),
      )}
    </>
  );
}

/* -------------------------------------------------------------- landmarks */

/** Italy — the Colosseum, two storeys of arcade, ruined at the right. */
function ArtIT() {
  return (
    <g>
      <path d="M62 200 V112 Q62 72 160 72 Q258 72 258 112 V200 Z" fill={DEEP} />
      {/* The missing outer wall: the right third steps down, which is the one
          thing that separates this silhouette from any other round arena. */}
      <path d="M258 112 V200 H206 V96 Q236 98 258 112 Z" fill={FAR} />
      <Arches n={7} x={74} y={96} w={17} h={30} gap={8} />
      <Arches n={7} x={74} y={140} w={17} h={30} gap={8} />
      <rect x="62" y="188" width="196" height="12" fill={DEEP} />
    </g>
  );
}

/** Switzerland — the Matterhorn, with its summit hooked to the east. */
function ArtCH() {
  return (
    <g>
      <path d="M0 200 L64 104 L124 200 Z" fill={FAR} />
      <path d="M212 200 L266 122 L320 200 Z" fill={FAR} />
      <path d="M46 200 L146 92 L178 40 L200 88 L286 200 Z" fill={DEEP} />
      <path d="M178 40 L200 88 L180 80 L166 92 L150 86 Z" fill={LIT} />
    </g>
  );
}

/** Germany — the Brandenburg Gate: six columns, entablature, quadriga. */
function ArtDE() {
  return (
    <g>
      {/* Quadriga — four horses and a chariot, at the size a card renders. */}
      <path d="M134 66 h52 v10 h-52 Z" fill={DEEP} />
      <path d="M138 56 h8 v10 h-8 Z M152 52 h9 v14 h-9 Z M167 54 h9 v12 h-9 Z" fill={DEEP} />
      <path d="M180 50 h8 l4 -8 v24 h-12 Z" fill={DEEP} />
      <rect x="48" y="76" width="224" height="22" fill={DEEP} />
      <rect x="54" y="98" width="212" height="8" fill={FAR} />
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={60 + i * 36} width="20" y="106" height="86" fill={DEEP} />
      ))}
      <rect x="48" y="192" width="224" height="8" fill={DEEP} />
    </g>
  );
}

/** United Kingdom — Elizabeth Tower over the Palace of Westminster roofline. */
function ArtGB() {
  return (
    <g>
      <rect x="196" y="140" width="124" height="60" fill={FAR} />
      {Array.from({ length: 5 }, (_, i) => (
        <path key={i} d={`M${206 + i * 24} 140 l8 -22 l8 22 Z`} fill={FAR} />
      ))}
      <rect x="0" y="156" width="128" height="44" fill={FAR} />
      <path d="M132 200 V64 h56 V200 Z" fill={DEEP} />
      <rect x="126" y="52" width="68" height="14" fill={DEEP} />
      <path d="M128 52 L160 6 L192 52 Z" fill={DEEP} />
      <circle cx="160" cy="98" r="17" fill={LIT} />
      <path d="M160 98 V86 M160 98 l9 6" stroke={DEEP} strokeWidth="3" strokeLinecap="round" />
      <Windows cols={2} rows={3} x={142} y={128} w={12} h={12} gx={8} gy={12} />
    </g>
  );
}

/** South Korea — N Seoul Tower on Namsan. */
function ArtKR() {
  return (
    <g>
      <path d="M0 200 C58 148 96 124 150 122 C206 124 250 152 320 200 Z" fill={FAR} />
      <path d="M130 200 L146 118 L174 118 L190 200 Z" fill={DEEP} />
      <rect x="152" y="70" width="16" height="48" fill={DEEP} />
      <path d="M136 70 h48 l-7 -18 h-34 Z" fill={DEEP} />
      <rect x="138" y="58" width="44" height="6" fill={LIT} opacity="0.9" />
      <rect x="157" y="14" width="6" height="38" fill={DEEP} />
      <Windows cols={3} rows={1} x={142} y={128} w={10} h={10} gx={12} gy={0} />
    </g>
  );
}

/** Türkiye — Hagia Sophia: cascading domes between two minarets. */
function ArtTR() {
  return (
    <g>
      <rect x="86" y="146" width="148" height="54" fill={DEEP} />
      <path d="M72 146 A34 30 0 0 1 140 146 Z" fill={FAR} />
      <path d="M180 146 A34 30 0 0 1 248 146 Z" fill={FAR} />
      <rect x="104" y="118" width="112" height="28" fill={DEEP} />
      <path d="M104 118 A56 48 0 0 1 216 118 Z" fill={DEEP} />
      <rect x="158" y="52" width="4" height="18" fill={DEEP} />
      {[62, 246].map((x) => (
        <g key={x}>
          <rect x={x} y="62" width="12" height="138" fill={DEEP} />
          <path d={`M${x} 62 l6 -22 l6 22 Z`} fill={DEEP} />
          <rect x={x - 3} y="96" width="18" height="5" fill={LIT} opacity="0.9" />
        </g>
      ))}
      <Arches n={5} x={100} y={160} w={16} h={26} gap={9} />
    </g>
  );
}

/** United States — Liberty, torch arm raised, on her star pedestal. */
function ArtUS() {
  return (
    <g>
      <rect x="96" y="184" width="128" height="16" fill={DEEP} />
      <path d="M112 184 V142 h96 v42 Z" fill={DEEP} />
      <rect x="120" y="152" width="80" height="6" fill={LIT} opacity="0.65" />
      <path d="M138 142 L150 96 h22 l12 46 Z" fill={DEEP} />
      <path d="M150 108 l-14 30 h10 Z" fill={DEEP} />
      <path d="M170 100 L184 58 l10 3 -14 42 Z" fill={DEEP} />
      <path d="M180 58 l9 -16 l9 16 Z" fill={LIT} />
      <rect x="184" y="56" width="10" height="6" fill={DEEP} />
      <circle cx="160" cy="88" r="9" fill={DEEP} />
      {Array.from({ length: 7 }, (_, i) => {
        const a = (-90 + (i - 3) * 26) * (Math.PI / 180);
        return (
          <circle key={i} cx={160 + Math.cos(a) * 15} cy={88 + Math.sin(a) * 15} r="2.6" fill={DEEP} />
        );
      })}
    </g>
  );
}

/** Canada — the CN Tower over the downtown block. */
function ArtCA() {
  return (
    <g>
      <rect x="14" y="146" width="44" height="54" fill={FAR} />
      <rect x="64" y="128" width="34" height="72" fill={FAR} />
      <rect x="216" y="140" width="40" height="60" fill={FAR} />
      <rect x="262" y="158" width="44" height="42" fill={FAR} />
      <path d="M146 200 L154 96 h12 l8 104 Z" fill={DEEP} />
      <path d="M132 96 h56 l-8 -20 h-40 Z" fill={DEEP} />
      <rect x="128" y="84" width="64" height="7" fill={LIT} opacity="0.9" />
      <rect x="152" y="52" width="16" height="24" fill={DEEP} />
      <rect x="158" y="12" width="4" height="40" fill={DEEP} />
    </g>
  );
}

/** Australia — the Opera House shells against the harbour. */
function ArtAU() {
  return (
    <g>
      <rect x="24" y="182" width="272" height="18" fill={DEEP} />
      <path d="M52 182 C52 134 92 118 112 182 Z" fill={FAR} />
      <path d="M78 182 C78 112 130 94 152 182 Z" fill={DEEP} />
      <path d="M104 182 C104 86 172 70 196 182 Z" fill={FAR} />
      <path d="M138 182 C142 108 194 92 214 182 Z" fill={DEEP} />
      <path d="M212 182 C218 140 250 130 264 182 Z" fill={FAR} />
      <rect x="24" y="194" width="272" height="6" fill={FAR} />
    </g>
  );
}

/** Austria — Stephansdom: the tiled nave and the south tower. */
function ArtAT() {
  return (
    <g>
      <rect x="96" y="140" width="108" height="60" fill={DEEP} />
      <path d="M88 140 L150 100 L212 140 Z" fill={FAR} />
      {Array.from({ length: 4 }, (_, i) => (
        <path key={i} d={`M${112 + i * 22} 140 l10 -16 l10 16 Z`} fill={DEEP} opacity="0.85" />
      ))}
      <rect x="206" y="88" width="34" height="112" fill={DEEP} />
      <path d="M204 88 L223 20 L242 88 Z" fill={DEEP} />
      <rect x="219" y="10" width="4" height="12" fill={DEEP} />
      <circle cx="150" cy="160" r="11" fill={LIT} />
      <Arches n={3} x={110} y={176} w={14} h={24} gap={12} />
    </g>
  );
}

/** Poland — the Palace of Culture and Science, tier by tier. */
function ArtPL() {
  const tiers = [
    [92, 168, 136],
    [108, 138, 104],
    [122, 110, 76],
    [134, 82, 52],
    [144, 56, 32],
  ] as const;
  return (
    <g>
      <rect x="42" y="182" width="236" height="18" fill={FAR} />
      {tiers.map(([x, y, w]) => (
        <rect key={y} x={x} y={y} width={w} height={200 - y} fill={DEEP} />
      ))}
      <path d="M152 56 L160 8 L168 56 Z" fill={DEEP} />
      <Windows cols={5} rows={3} x={104} y={146} w={8} h={12} gx={16} gy={12} />
      <Windows cols={3} rows={2} x={132} y={90} w={7} h={10} gx={14} gy={10} />
    </g>
  );
}

/** Hungary — Parliament on the Danube: the dome and its spired wings. */
function ArtHU() {
  return (
    <g>
      <rect x="26" y="152" width="268" height="40" fill={DEEP} />
      <rect x="60" y="126" width="200" height="26" fill={DEEP} />
      {[74, 100, 220, 246].map((x) => (
        <path key={x} d={`M${x} 126 l9 -30 l9 30 Z`} fill={DEEP} />
      ))}
      <rect x="140" y="92" width="40" height="34" fill={DEEP} />
      <path d="M140 92 A20 24 0 0 1 180 92 Z" fill={DEEP} />
      <path d="M156 68 L160 40 L164 68 Z" fill={DEEP} />
      <Arches n={9} x={38} y={162} w={14} h={30} gap={13} />
      <rect x="0" y="192" width="320" height="8" fill={FAR} />
    </g>
  );
}

/** China — the Temple of Heaven, three roofs on a round terrace. */
function ArtCN() {
  const roof = (y: number, half: number, rise: number) =>
    `M${160 - half} ${y} C${160 - half + 18} ${y - rise} ${160 + half - 18} ${y - rise} ${160 + half} ${y} Z`;
  return (
    <g>
      <rect x="46" y="186" width="228" height="14" fill={FAR} />
      <rect x="96" y="162" width="128" height="24" fill={DEEP} />
      <path d={roof(162, 94, 34)} fill={DEEP} />
      <rect x="108" y="118" width="104" height="14" fill={DEEP} />
      <path d={roof(118, 78, 28)} fill={DEEP} />
      <rect x="122" y="78" width="76" height="12" fill={DEEP} />
      <path d={roof(78, 62, 24)} fill={DEEP} />
      <circle cx="160" cy="46" r="8" fill={LIT} />
      <rect x="158" y="30" width="4" height="16" fill={DEEP} />
      <Arches n={3} x={128} y={168} w={18} h={18} gap={14} />
    </g>
  );
}

/** Japan — Fuji behind a torii, which is the postcard and also the truth. */
function ArtJP() {
  return (
    <g>
      <path d="M8 200 L134 60 Q160 42 186 60 L312 200 Z" fill={FAR} />
      <path d="M126 68 Q160 42 194 68 L182 76 L168 66 L156 78 L142 68 Z" fill={LIT} />
      <rect x="96" y="112" width="14" height="88" fill={DEEP} />
      <rect x="210" y="112" width="14" height="88" fill={DEEP} />
      <path d="M78 116 Q160 98 242 116 L238 106 Q160 88 82 106 Z" fill={DEEP} />
      <rect x="88" y="128" width="144" height="10" fill={DEEP} />
      <rect x="154" y="116" width="12" height="14" fill={DEEP} />
    </g>
  );
}

/** Netherlands — a polder mill, sails caught mid-turn. */
function ArtNL() {
  return (
    <g>
      <rect x="0" y="188" width="320" height="12" fill={FAR} />
      <path d="M256 188 L262 154 L276 154 L282 188 Z" fill={FAR} />
      <path d="M124 200 L138 104 L182 104 L196 200 Z" fill={DEEP} />
      <path d="M132 104 Q160 80 188 104 Z" fill={DEEP} />
      <g transform="rotate(24 160 96)">
        <rect x="155" y="20" width="10" height="152" fill={DEEP} />
        <rect x="84" y="91" width="152" height="10" fill={DEEP} />
      </g>
      <circle cx="160" cy="96" r="7" fill={FAR} />
      <path d="M152 200 v-26 h16 v26 Z" fill={LIT} opacity="0.85" />
    </g>
  );
}

/** France — the Eiffel Tower: two curved legs, an arch, three platforms. */
function ArtFR() {
  return (
    <g>
      <path
        d="M42 200 C90 154 126 118 138 70 L182 70 C194 118 230 154 278 200 L246 200 C222 160 202 130 190 90 L130 90 C118 130 98 160 74 200 Z"
        fill={DEEP}
      />
      <path d="M92 170 Q160 122 228 170 L216 170 Q160 136 104 170 Z" fill={DEEP} />
      <rect x="86" y="142" width="148" height="10" fill={DEEP} />
      <rect x="116" y="102" width="88" height="9" fill={DEEP} />
      <path d="M142 90 L150 38 h20 l8 52 Z" fill={DEEP} />
      <rect x="154" y="22" width="12" height="16" fill={DEEP} />
      <rect x="158" y="6" width="4" height="16" fill={DEEP} />
    </g>
  );
}

/** Spain — the Sagrada Família's needles, no two the same height. */
function ArtES() {
  const spires = [
    [70, 108],
    [98, 74],
    [128, 46],
    [162, 38],
    [194, 66],
    [222, 96],
    [248, 120],
  ] as const;
  return (
    <g>
      <rect x="56" y="172" width="212" height="28" fill={DEEP} />
      {spires.map(([x, top]) => (
        <g key={x}>
          <path
            d={`M${x - 11} 176 L${x - 6} ${top + 16} Q${x} ${top} ${x + 6} ${top + 16} L${x + 11} 176 Z`}
            fill={DEEP}
          />
          <circle cx={x} cy={top + 6} r="3" fill={LIT} />
        </g>
      ))}
      <Arches n={3} x={132} y={178} w={16} h={22} gap={12} />
    </g>
  );
}

/** Ireland — the Cliffs of Moher, and O'Brien's Tower on the headland. */
function ArtIE() {
  return (
    <g>
      <rect x="0" y="180" width="320" height="20" fill={FAR} />
      <path d="M0 184 V96 L44 82 L92 116 L136 94 L182 128 L226 106 L272 140 L320 124 V184 Z" fill={DEEP} />
      <path d="M0 184 V132 L60 148 L128 136 L196 158 L262 148 L320 164 V184 Z" fill={FAR} opacity="0.55" />
      <rect x="36" y="58" width="18" height="26" fill={DEEP} />
      <path d="M34 58 h22 v-6 h-22 Z" fill={DEEP} />
      <rect x="41" y="64" width="6" height="9" fill={LIT} />
    </g>
  );
}

/** Czechia — a Charles Bridge tower, St Vitus behind it. */
function ArtCZ() {
  return (
    <g>
      <rect x="176" y="96" width="26" height="104" fill={FAR} />
      <rect x="210" y="96" width="26" height="104" fill={FAR} />
      <path d="M174 96 L189 40 L204 96 Z M208 96 L223 40 L238 96 Z" fill={FAR} />
      <rect x="150" y="132" width="120" height="68" fill={FAR} opacity="0.7" />
      <rect x="96" y="76" width="56" height="124" fill={DEEP} />
      <path d="M92 76 L124 26 L156 76 Z" fill={DEEP} />
      {[96, 146].map((x) => (
        <path key={x} d={`M${x} 76 v-16 l3 -8 l3 8 v16 Z`} fill={DEEP} />
      ))}
      <path d="M116 200 v-40 a8 8 0 0 1 16 0 v40 Z" fill={LIT} opacity="0.9" />
      <Arches n={4} x={0} y={176} w={20} h={24} gap={6} fill={FAR} />
    </g>
  );
}

/** Latvia — the Blackheads' stepped gable, St Peter's spire behind. */
function ArtLV() {
  return (
    <g>
      <rect x="216" y="94" width="28" height="106" fill={FAR} />
      <path d="M216 94 L230 22 L244 94 Z" fill={FAR} />
      <circle cx="230" cy="66" r="7" fill={FAR} />
      <path
        d="M84 200 V122 h12 v-14 h12 v-14 h12 v-14 h10 L142 62 l12 24 h10 v14 h12 v14 h12 v14 h12 v78 Z"
        fill={DEEP}
      />
      <circle cx="142" cy="118" r="11" fill={LIT} />
      <Arches n={3} x={110} y={168} w={18} h={32} gap={14} />
    </g>
  );
}

/** Lithuania — Gediminas Tower on its hill over Vilnius. */
function ArtLT() {
  return (
    <g>
      <path d="M0 200 C64 178 108 142 160 140 C212 142 254 178 320 200 Z" fill={FAR} />
      <rect x="130" y="72" width="60" height="70" fill={DEEP} />
      <path d="M126 72 h68 v-12 h-10 v6 h-12 v-6 h-12 v6 h-12 v-6 h-12 Z" fill={DEEP} />
      <rect x="146" y="94" width="10" height="18" fill={LIT} />
      <rect x="166" y="94" width="10" height="18" fill={LIT} />
      <rect x="158" y="34" width="4" height="26" fill={DEEP} />
      <path d="M162 34 l18 6 -18 6 Z" fill={DEEP} />
    </g>
  );
}

/** United Arab Emirates — the Burj, stepping back to a single spire. */
function ArtAE() {
  return (
    <g>
      <path d="M0 200 C46 180 84 188 122 200 Z" fill={FAR} />
      <path d="M198 200 C238 182 280 188 320 200 Z" fill={FAR} />
      <rect x="112" y="158" width="26" height="42" fill={DEEP} />
      <rect x="182" y="158" width="26" height="42" fill={DEEP} />
      <path
        d="M136 200 V132 h8 V98 h6 V64 h6 L158 16 h4 l2 48 h6 v34 h6 v34 h8 v68 Z"
        fill={DEEP}
      />
      <rect x="158" y="4" width="4" height="14" fill={DEEP} />
      <Windows cols={2} rows={4} x={144} y={140} w={4} h={8} gx={12} gy={9} />
    </g>
  );
}

/** Malaysia — the Petronas towers and the skybridge between them. */
function ArtMY() {
  const tower = (x: number) => (
    <g key={x}>
      <path d={`M${x} 200 V96 h6 V80 h12 v-14 h12 v14 h12 v16 h6 V200 Z`} fill={DEEP} />
      <path d={`M${x + 24} 66 l3 -30 h2 l3 30 Z`} fill={DEEP} />
      <Windows cols={2} rows={5} x={x + 12} y={112} w={5} h={8} gx={16} gy={12} />
    </g>
  );
  return (
    <g>
      <rect x="0" y="184" width="320" height="16" fill={FAR} />
      {[100, 172].map(tower)}
      <rect x="148" y="128" width="24" height="8" fill={DEEP} />
      <path d="M148 136 l-14 22 h5 l14 -22 Z M172 136 l14 22 h-5 l-14 -22 Z" fill={DEEP} />
    </g>
  );
}

/** Finland — Helsinki Cathedral, white steps and green dome. */
function ArtFI() {
  return (
    <g>
      <rect x="44" y="186" width="232" height="14" fill={FAR} />
      <rect x="60" y="176" width="200" height="10" fill={DEEP} opacity="0.6" />
      <rect x="92" y="142" width="136" height="34" fill={DEEP} />
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={100 + i * 22} y="148" width="8" height="28" fill={LIT} opacity="0.5" />
      ))}
      <path d="M84 142 L160 110 L236 142 Z" fill={DEEP} />
      <rect x="136" y="74" width="48" height="36" fill={DEEP} />
      <path d="M132 74 A28 30 0 0 1 188 74 Z" fill={DEEP} />
      <rect x="154" y="46" width="12" height="16" fill={DEEP} />
      <path d="M158 32 h4 v14 h-4 Z M154 36 h12 v4 h-12 Z" fill={DEEP} />
      {[104, 216].map((x) => (
        <g key={x}>
          <rect x={x - 12} y="112" width="24" height="30" fill={FAR} />
          <path d={`M${x - 12} 112 A12 14 0 0 1 ${x + 12} 112 Z`} fill={FAR} />
        </g>
      ))}
    </g>
  );
}

/** Norway — a stave church in the fjord. */
function ArtNO() {
  return (
    <g>
      <path d="M0 200 V88 L56 56 L104 200 Z" fill={FAR} />
      <path d="M320 200 V78 L252 50 L208 200 Z" fill={FAR} />
      <rect x="0" y="188" width="320" height="12" fill={FAR} opacity="0.6" />
      <rect x="126" y="158" width="68" height="42" fill={DEEP} />
      <path d="M116 158 L160 124 L204 158 Z" fill={DEEP} />
      <rect x="138" y="112" width="44" height="14" fill={DEEP} />
      <path d="M128 112 L160 84 L192 112 Z" fill={DEEP} />
      <rect x="150" y="66" width="20" height="20" fill={DEEP} />
      <path d="M144 66 L160 42 L176 66 Z" fill={DEEP} />
      <path d="M158 42 h4 v-12 h-4 Z M152 34 h16 v4 h-16 Z" fill={DEEP} />
      <path d="M116 158 l-10 -8 l12 -2 Z M204 158 l10 -8 l-12 -2 Z" fill={DEEP} />
      <rect x="152" y="176" width="16" height="24" fill={LIT} opacity="0.85" />
    </g>
  );
}

/** Sweden — Stockholm City Hall, three crowns on the lantern. */
function ArtSE() {
  return (
    <g>
      <rect x="0" y="190" width="320" height="10" fill={FAR} opacity="0.6" />
      <rect x="40" y="134" width="146" height="56" fill={DEEP} />
      <Arches n={6} x={50} y={152} w={16} h={38} gap={7} />
      <rect x="186" y="60" width="52" height="130" fill={DEEP} />
      <rect x="180" y="48" width="64" height="12" fill={DEEP} />
      <rect x="192" y="26" width="40" height="22" fill={DEEP} />
      <path d="M192 26 L212 4 L232 26 Z" fill={DEEP} />
      {[202, 212, 222].map((x) => (
        <rect key={x} x={x - 3} y="34" width="6" height="6" fill={LIT} />
      ))}
      <Windows cols={2} rows={3} x={198} y={80} w={8} h={12} gx={16} gy={14} />
    </g>
  );
}

/** Hong Kong — the harbour skyline, Bank of China braced in front. */
function ArtHK() {
  return (
    <g>
      <rect x="10" y="150" width="34" height="50" fill={FAR} />
      <rect x="48" y="128" width="26" height="72" fill={FAR} />
      <rect x="196" y="96" width="30" height="104" fill={FAR} />
      <path d="M196 96 h30 l-8 -18 h-14 Z" fill={FAR} />
      <rect x="209" y="60" width="4" height="18" fill={FAR} />
      <rect x="234" y="140" width="32" height="60" fill={FAR} />
      <rect x="272" y="160" width="34" height="40" fill={FAR} />
      <path d="M118 200 V82 L142 34 L166 82 V200 Z" fill={DEEP} />
      <path
        d="M118 82 L142 200 M166 82 L142 200 M118 140 L166 140"
        stroke={LIT}
        strokeWidth="2.5"
        opacity="0.8"
        fill="none"
      />
      <rect x="0" y="192" width="320" height="8" fill={FAR} opacity="0.7" />
    </g>
  );
}

/** Taiwan — Taipei 101, eight flared segments and the pinnacle. */
function ArtTW() {
  return (
    <g>
      <rect x="126" y="176" width="68" height="24" fill={DEEP} />
      {Array.from({ length: 8 }, (_, i) => {
        const bottom = 176 - i * 16;
        const top = bottom - 16;
        return (
          <path
            key={i}
            d={`M${138} ${bottom} L${182} ${bottom} L${188} ${top} L${132} ${top} Z`}
            fill={DEEP}
          />
        );
      })}
      <rect x="132" y="40" width="56" height="6" fill={LIT} opacity="0.55" />
      <path d="M150 48 L157 10 h6 l7 38 Z" fill={DEEP} />
      <rect x="158" y="2" width="4" height="10" fill={DEEP} />
      <rect x="70" y="164" width="40" height="36" fill={FAR} />
      <rect x="212" y="152" width="44" height="48" fill={FAR} />
    </g>
  );
}

/** New Zealand — the Sky Tower over the Waitematā hills. */
function ArtNZ() {
  return (
    <g>
      <path d="M0 200 C56 164 96 152 148 156 C204 152 258 168 320 200 Z" fill={FAR} />
      <rect x="60" y="168" width="34" height="32" fill={FAR} />
      <rect x="226" y="162" width="38" height="38" fill={FAR} />
      <path d="M148 200 L153 92 h14 l5 108 Z" fill={DEEP} />
      <path d="M132 92 h56 l-6 -24 h-44 Z" fill={DEEP} />
      <rect x="128" y="80" width="64" height="7" fill={LIT} opacity="0.9" />
      <rect x="152" y="52" width="16" height="16" fill={DEEP} />
      <rect x="158" y="8" width="4" height="44" fill={DEEP} />
    </g>
  );
}

/** Singapore — Marina Bay Sands, three towers under the cantilever sky-park. */
function ArtSG() {
  return (
    <g>
      <rect x="20" y="170" width="40" height="30" fill={FAR} />
      <rect x="260" y="160" width="44" height="40" fill={FAR} />
      <path d="M78 200 L84 76 h24 l-4 124 Z" fill={DEEP} />
      <path d="M136 200 L140 76 h24 l-2 124 Z" fill={DEEP} />
      <path d="M194 200 L196 76 h24 l4 124 Z" fill={DEEP} />
      <path d="M60 74 C90 70 210 68 256 62 C262 61 264 68 254 74 C208 80 88 84 62 82 Z" fill={DEEP} />
      <rect x="68" y="70" width="180" height="3" fill={LIT} opacity="0.8" />
      <rect x="0" y="194" width="320" height="6" fill={FAR} opacity="0.6" />
    </g>
  );
}

/** Denmark — Nyhavn gabled canal houses and the spiral spire of Vor Frelsers Kirke. */
function ArtDK() {
  return (
    <g>
      <path d="M40 200 L44 90 L52 20 L60 90 L64 200 Z" fill={FAR} />
      <rect x="50" y="10" width="4" height="15" fill={FAR} />
      <path d="M70 200 V124 L92 98 L114 124 V200 Z" fill={DEEP} />
      <path d="M114 200 V136 L134 112 L154 136 V200 Z" fill={DEEP} />
      <path d="M154 200 V118 L178 88 L202 118 V200 Z" fill={DEEP} />
      <path d="M202 200 V140 L220 120 L238 140 V200 Z" fill={DEEP} />
      <rect x="84" y="130" width="16" height="20" fill={LIT} opacity="0.85" />
      <rect x="126" y="142" width="16" height="20" fill={LIT} opacity="0.85" />
      <rect x="170" y="126" width="16" height="20" fill={LIT} opacity="0.85" />
      <rect x="0" y="192" width="320" height="8" fill={FAR} opacity="0.8" />
    </g>
  );
}

/** Belgium — Brussels Town Hall Gothic spire and Grand Place guildhalls. */
function ArtBE() {
  return (
    <g>
      <rect x="40" y="140" width="50" height="60" fill={FAR} />
      <path d="M40 140 L65 110 L90 140 Z" fill={FAR} />
      <rect x="230" y="140" width="50" height="60" fill={FAR} />
      <path d="M230 140 L255 110 L280 140 Z" fill={FAR} />
      <rect x="120" y="140" width="80" height="60" fill={DEEP} />
      <path d="M120 140 L160 100 L200 140 Z" fill={DEEP} />
      <rect x="144" y="90" width="32" height="30" fill={DEEP} />
      <path d="M144 90 L160 20 L176 90 Z" fill={DEEP} />
      <rect x="159" y="8" width="2" height="15" fill={DEEP} />
      <rect x="152" y="100" width="16" height="24" rx="8" fill={LIT} opacity="0.9" />
      <rect x="132" y="156" width="12" height="18" rx="6" fill={LIT} opacity="0.8" />
      <rect x="176" y="156" width="12" height="18" rx="6" fill={LIT} opacity="0.8" />
    </g>
  );
}

/** Saudi Arabia — Riyadh Kingdom Centre with inverted parabolic skybridge. */
function ArtSA() {
  return (
    <g>
      <path d="M0 200 Q70 178 140 190 Q220 172 320 200 Z" fill={FAR} opacity="0.5" />
      <rect x="50" y="166" width="45" height="34" fill={FAR} />
      <rect x="225" y="160" width="48" height="40" fill={FAR} />
      <path d="M125 200 L135 24 L185 24 L195 200 Z" fill={DEEP} />
      <path d="M145 24 C145 78 175 78 175 24 Z" fill="var(--sky-2, #FFFFFF)" />
      <rect x="144" y="22" width="32" height="4" fill={DEEP} />
      <rect x="148" y="23" width="24" height="2" fill={LIT} opacity="0.9" />
    </g>
  );
}

function ArtQA() {
  return (
    <g>
      <path d="M230 200 Q242 120 232 50 Q248 120 260 200 Z" fill={FAR} />
      <rect x="0" y="188" width="320" height="12" fill={FAR} opacity="0.7" />
      <rect x="60" y="160" width="140" height="30" fill={DEEP} />
      <rect x="80" y="130" width="100" height="30" fill={DEEP} />
      <rect x="100" y="100" width="60" height="30" fill={DEEP} />
      <path d="M110 100 L130 70 L150 100 Z" fill={DEEP} />
      <rect x="118" y="112" width="24" height="12" fill={LIT} opacity="0.9" />
    </g>
  );
}

/** Qatar — Museum of Islamic Art stepped cubist geometric terraces & Tornado tower. */
/** The primer — no country, so no landmark. A compass and a plotted route. */
function ArtFoundation() {
  return (
    <g>
      <circle cx="160" cy="122" r="66" fill="none" stroke={DEEP} strokeWidth="6" />
      <circle cx="160" cy="122" r="52" fill="none" stroke={FAR} strokeWidth="3" />
      <path d="M160 62 L176 122 L160 122 Z" fill={DEEP} />
      <path d="M160 182 L144 122 L160 122 Z" fill={FAR} />
      <path d="M160 122 L160 122" fill="none" />
      <circle cx="160" cy="122" r="7" fill={LIT} />
      {[0, 90, 180, 270].map((deg) => (
        <rect
          key={deg}
          x="158"
          y="42"
          width="4"
          height="12"
          fill={DEEP}
          transform={`rotate(${deg} 160 122)`}
        />
      ))}
      <path
        d="M12 178 C70 160 96 196 150 178 C206 160 250 192 308 170"
        fill="none"
        stroke={DEEP}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="9 9"
        opacity="0.5"
      />
    </g>
  );
}

/* --------------------------------------------------------------- registry */

/**
 * The drawings, exported for `destination-art.test.tsx`.
 *
 * The test used to reach them through `DestinationScene`, which stopped
 * working the moment real plates landed: a plated country renders its `<img>`
 * and no drawing at all, so eleven assertions about the artwork started
 * failing without anything being wrong. Worse, the guarantee they existed for
 * — every country has a distinct fallback that uses the shared fills — would
 * have quietly evaporated one country at a time as the shelf filled up.
 * Testing the registry directly keeps it true whatever is or is not plated.
 */
export const DESTINATION_LANDMARKS: Record<CountryCode, () => ReactElement> = {
  it: ArtIT,
  ch: ArtCH,
  de: ArtDE,
  gb: ArtGB,
  kr: ArtKR,
  tr: ArtTR,
  us: ArtUS,
  ca: ArtCA,
  au: ArtAU,
  at: ArtAT,
  pl: ArtPL,
  hu: ArtHU,
  cn: ArtCN,
  jp: ArtJP,
  nl: ArtNL,
  fr: ArtFR,
  es: ArtES,
  ie: ArtIE,
  cz: ArtCZ,
  lv: ArtLV,
  lt: ArtLT,
  ae: ArtAE,
  no: ArtNO,
  se: ArtSE,
  hk: ArtHK,
  tw: ArtTW,
  nz: ArtNZ,
  fi: ArtFI,
  my: ArtMY,
  sg: ArtSG,
  dk: ArtDK,
  be: ArtBE,
  sa: ArtSA,
  qa: ArtQA,
};

/**
 * The accent the primer's scene is painted from — it has no flag to ask, so
 * it has no `wash` either and fades from its own colour into paper.
 *
 * It was `#4a6d8c`, a slate that is barely a colour: saturation is what a
 * tint keeps, and a desaturated input tints to *grey*, so the one card every
 * reader meets first was the only dull card on the shelf. This is a teal
 * drawn from the app's own rail (`--rail-bg`), which is the right family for
 * it — the primer is the card that is not a country, and borrowing the
 * product's own chrome says so without borrowing a flag.
 *
 * Exported because the card paints its type from the same tones and the two
 * must not drift; a title in one blue over a sky mixed from another is a seam.
 */
export const PRIMER_ACCENT = "#1F6F7A";

/** The primer's drawing, exported for the same reason as the registry. */
export const PrimerLandmark = ArtFoundation;

/* ------------------------------------------------------------------ plates */

/**
 * A painted plate for a destination — a **transparent** PNG of the landmark,
 * standing in for the drawing above.
 *
 * The transparency is the whole design, and it is what makes this different
 * from the course covers. A course plate is the entire board: it arrives with
 * its own ground, its own light and its own edges, and the build script has to
 * *measure* what came back before it dares set type on it. A destination plate
 * is only the subject. The sky it stands against, the sun, the horizon and the
 * title plate below it are all still generated from the country's own accent
 * by `sceneTones`, so:
 *
 * - the series still holds. Thirty separately generated pictures cannot agree
 *   on a horizon height or a light direction; thirty subjects on one generated
 *   sky have nothing left to disagree about.
 * - the contrast guarantee survives. The title is set on `deep`, which no
 *   illustration can move, so no plate can ever be shipped that quietly makes
 *   a title unreadable — the failure mode `build-cover-plates.mjs` exists to
 *   catch on the course shelf.
 * - a plate can land one country at a time. The twenty-nine still drawn look
 *   like the series, not like an unfinished half of it.
 *
 * Written by `scripts/admission/build-destination-plates.mjs`; the brief the
 * images are generated from is `scripts/admission/DESTINATIONS.md`.
 */
interface DestinationPlate {
  /** WebP, and the `<img src>` — the copy every browser can read. */
  src: string;
  /**
   * AVIF, offered first. 40% smaller than the WebP on this artwork, which is
   * the opposite of what `CLAUDE.md` records for the course covers — those are
   * texture, where no codec wins; these are flat colour with clean edges,
   * which is AVIF's best case. Optional, because a plate built before the
   * second encode existed has only the WebP and must still render.
   */
  avif?: string;
  /** Intrinsic size of the trimmed artwork, as a layout-shift hint. */
  w: number;
  h: number;
  /**
   * How much of the scene's height the subject takes, 0–1. A tower wants the
   * full height; a cliff line or a bridge wants less, or it reads as looming.
   * Recorded by the script from `--height`, which is a person's decision.
   */
  height?: number;
}

const PLATES = destinationPlates as Record<string, DestinationPlate | undefined>;

/**
 * The poster. `country` absent means the primer, which gets the compass.
 *
 * `plate` is where a generated raster would go if one is ever made for a
 * destination — the same escape hatch `cover-plates.json` gives the course
 * shelf, where a plate *replaces* the drawn board rather than sitting beside
 * it. Nothing populates it today and nothing has to.
 */
export function DestinationScene({
  country,
  className,
  eager = false,
}: {
  country?: CountryCode;
  className?: string;
  /**
   * Above the fold. `loading="lazy"` on a card the reader is already looking
   * at costs a round trip they have to wait through — the first row is
   * fetched at high priority instead, and everything below it stays lazy so
   * thirty plates never decode at once. The course shelf makes the same split
   * on `gridIndex < 4`.
   */
  eager?: boolean;
}) {
  const meta = country ? COUNTRY_META[country] : null;
  const tones = sceneTones(meta?.accent ?? PRIMER_ACCENT, meta?.wash ?? PRIMER_ACCENT);
  const Art = country ? DESTINATION_LANDMARKS[country] : ArtFoundation;
  const plate = PLATES[country ?? "foundation"];

  return (
    <div
      className={`relative overflow-hidden ${className ?? ""}`}
      style={{
        /* The three fills every drawing reaches for. They are set here, on the
           board, rather than on the `<svg>`, because the drawings are the only
           consumers and a custom property that is declared on one element and
           read two levels down is easier to lose in a refactor than one
           declared beside the thing it paints — which is exactly what happened
           once: the scene was rewritten from a 16:10 band into a full board,
           the style object went with it, and every landmark on the page
           rendered with no fill at all. Invisible, with no error anywhere. */
        "--far": tones.far,
        "--deep": tones.deep,
        "--lit": tones.lit,

        /* The sky is the whole board, and it lives on the container rather
           than in the SVG — an SVG `<linearGradient>` needs an id, thirty of
           these paint on one page, and a duplicated id means every scene
           inherits whichever one the document defined first. A CSS gradient
           has no name to collide with.

           It also has to run the full height of the *card*, not of the
           artwork: the title is set on this sky, so a gradient that stopped
           where the drawing starts would leave the type on a flat band. */
        /* Runs the whole card. It used to hold `sky1` flat for the first 30%,
           which is exactly the band the title sits in — so the type was always
           on the one part of the card with no colour in it, and the two flag
           colours only met below the fold of the eye. */
        backgroundImage: `linear-gradient(180deg, ${tones.sky1} 0%, ${tones.sky2} 100%)`,
      } as CSSProperties}
      aria-hidden
    >
      {/* The subject stands on the bottom edge of the board, in a band of the
          scene's own 16:10. Everything above it is sky, which is where the
          title goes — the poster proportion, and the reason the card can carry
          type without a scrim anywhere on it. */}
      <div className="absolute inset-x-0 bottom-0 aspect-[16/10]">
        {/* No sun. It was one amber disc in the same corner of all thirty
            cards, and once the plates arrived it was landing on top of the
            artwork as often as beside it — a flat circle with no relationship
            to the drawing it overlapped. The sky carries the scene now. */}
        {plate ? null : (
          <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax meet" className="block h-full w-full">
            <Art />
          </svg>
        )}

        {plate ? (
          /* `object-bottom` is the load-bearing half: the subject stands on
             the bottom edge of the band, which is the bottom edge of the card.
             `object-contain` means a plate can never be cropped — the build
             script has already trimmed it to its own ink.

             Straight from `/public`, no `next/image` hop — the same call the
             course shelf makes for the same reason: these are pre-compressed
             to the size a card actually renders, thirty of them paint on one
             page, and the optimizer has nothing left to win for a round trip
             per plate on a cold CDN. */
          /* `display: contents` on the <picture>: it is a format switch, not a
             box, and the positioning has to land on the <img> itself or the
             plate detaches from the bottom edge it is supposed to stand on. */
          <picture className="contents">
            {plate.avif ? <source srcSet={plate.avif} type="image/avif" /> : null}
            <img
              src={plate.src}
              width={plate.w}
              height={plate.h}
              alt=""
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
              className="absolute inset-x-0 bottom-0 mx-auto block w-full object-contain object-bottom"
              style={{ height: `${(plate.height ?? 0.86) * 100}%` }}
            />
          </picture>
        ) : null}
      </div>
    </div>
  );
}
