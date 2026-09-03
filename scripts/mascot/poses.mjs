/**
 * The pose set. Each entry is one slot from
 * `public/landing/illustrations/MASCOT-PROMPTS.md`, expressed as geometry
 * instead of as a `POSE:` line for an image model.
 *
 * Two registers, and the split is the whole point of the file — calm for the
 * landing page and exam surfaces, bright for mobile moments the learner has
 * just earned. A prop only ever enters through `behind` (canvas space, under
 * the figure), `held` (over the body, under the crest) or `front` (over
 * everything); `mittens()` puts the hands back on top of anything held.
 */
import { C, imo, mittens, crest } from "./imo.mjs";

const paper = `fill="${C.white}" stroke="#DCE9DA" stroke-width="1.5"`;

/* ── props ─────────────────────────────────────────────────────────────────── */

/** Mortarboard, sat back so both crest peaks clear it. */
const cap = () => `
<path d="M120 34 172 54 120 74 68 54Z" fill="${C.ink}"/>
<path d="M96 64v20a26 12 0 0 0 48 0V64l-24 9Z" fill="${C.ink}" opacity=".9"/>
<path d="M170 55v26" stroke="${C.coral}" stroke-width="3.5" stroke-linecap="round"/>
<circle cx="170" cy="84" r="5" fill="${C.coral}"/>`;

/** Rolled diploma, coral ribbon. */
const diploma = () => `
<g transform="rotate(-24 190 186)">
<rect x="180" y="158" width="20" height="56" rx="10" fill="${C.white}" stroke="#DCE9DA" stroke-width="1.5"/>
<rect x="176" y="178" width="28" height="9" rx="4.5" fill="${C.coral}"/>
</g>`;

/** A score card: one ascending 3-bar chart, no digits — the copy says the rest. */
const scoreCard = () => `
<rect x="86" y="146" width="68" height="52" rx="9" ${paper}/>
${[[98, 20], [113, 29], [128, 38]]
  .map(([x, h]) => `<rect x="${x}" y="${188 - h}" width="11" height="${h}" rx="4" fill="${C.mid}"/>`)
  .join("")}`;

/** Open book, pages deliberately blank — a squiggle would read as text. */
const book = () => `
<path d="M120 168c-12-9-27-11-42-7v34c15-4 30-2 42 7Z" ${paper}/>
<path d="M120 168c12-9 27-11 42-7v34c-15-4-30-2-42 7Z" ${paper}/>
<path d="M120 168v34" stroke="#DCE9DA" stroke-width="1.5"/>`;

/** Band tucks under the crest; only two waves — a third vanishes at 104px. */
const headphoneBand = () => `
<path d="M64 128a56 58 0 0 1 112 0" fill="none" stroke="${C.white}" stroke-width="10" stroke-linecap="round"/>`;
const headphoneCups = () => `
${[[48, 1], [168, -1]]
  .map(([x]) => `<rect x="${x}" y="122" width="24" height="38" rx="11" ${paper}/>`)
  .join("")}
<path d="M200 130a20 20 0 0 1 0 22M210 122a32 32 0 0 1 0 38" fill="none" stroke="${C.mid}" stroke-width="4.5" stroke-linecap="round"/>`;

/** Calendar: empty grid, three days done. No numbers. */
const calendar = () => {
  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const x = 166 + c * 21, y = 122 + r * 21;
      const done = r * 3 + c < 3;
      cells.push(
        `<rect x="${x}" y="${y}" width="16" height="16" rx="4.5" fill="${done ? C.mid : "#EFF5ED"}"/>` +
          (done
            ? `<path d="M${x + 4.4} ${y + 8.4}l2.8 3 4.6-5.4" fill="none" stroke="${C.white}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
            : ""),
      );
    }
  }
  return `<rect x="156" y="100" width="72" height="92" rx="11" ${paper}/>
<rect x="156" y="100" width="72" height="16" rx="8" fill="${C.mid}"/>
<rect x="156" y="108" width="72" height="8" fill="${C.mid}"/>
${cells.join("")}`;
};

/** Persistence, not celebration — one clean flame, no confetti. */
const flame = () => `
<path d="M120 12c11 14 19 21 19 31a19 19 0 0 1-38 0c0-10 8-17 19-31Z" fill="${C.coral}"/>
<path d="M120 26c5 7 9 11 9 16a9 9 0 0 1-18 0c0-5 4-9 9-16Z" fill="#FFB0A6"/>`;

const bubble = () => `
<rect x="6" y="52" width="80" height="52" rx="14" ${paper}/>
<path d="M74 98l14 16-3-19Z" fill="${C.white}" stroke="#DCE9DA" stroke-width="1.5"/>`;

const confetti = () =>
  [
    [40, 60, -20, C.mid], [66, 34, 24, C.coral], [196, 56, 18, C.mid],
    [172, 28, -12, C.coral], [30, 120, 12, C.coral], [208, 118, -24, C.mid],
    [96, 20, 32, C.mid], [148, 14, -30, C.coral],
  ]
    .map(([x, y, r, f]) => `<rect x="${x}" y="${y}" width="9" height="5" rx="2.5" fill="${f}" transform="rotate(${r} ${x} ${y})"/>`)
    .join("");

/* ── the sheet ─────────────────────────────────────────────────────────────── */

export const POSES = {
  /* calm register — landing page and exam surfaces */
  "imo": { note: "master — standing at ease", build: () => imo() },

  "hero-mascot": {
    note: "hero spot — small greeting, empty bubble",
    build: () => imo({ handKind: "greet", shift: [16, 0], behind: bubble() }),
  },

  "cta-graduation": {
    note: "closing CTA — quietly proud, not celebrating",
    build: () => imo({ behind: cap(), front: diploma() }),
  },

  "row-band-score": {
    note: "a band score, with the reasons",
    build: () => imo({ handKind: "hold", held: scoreCard(), front: mittens("hold") }),
  },

  "row-reading-trace": {
    note: "every answer traces back to a line",
    build: () => imo({ handKind: "hold", held: book(), front: mittens("hold") }),
  },

  "row-listening": {
    note: "nothing goes by too fast",
    build: () => imo({ eyes: "closed", held: headphoneBand(), front: headphoneCups() }),
  },

  "row-planner": {
    note: "a plan that moves when you do",
    build: () => imo({ handKind: "point", shift: [-34, 0], front: calendar() }),
  },

  "row-streak": {
    note: "the hard part is showing up daily",
    build: () => imo({ behind: flame() }),
  },

  /* bright register — mobile only, for a moment already earned */
  "imo-cheer": {
    note: "lesson complete",
    build: () => imo({ mode: "bright", handKind: "up", behind: confetti() }),
  },

  "imo-streak-hop": {
    note: "streak extended",
    build: () => imo({ mode: "bright", handKind: "up", behind: flame() + confetti() }),
  },

  "imo-sleep": {
    note: "streak at risk / idle",
    build: () => imo({ eyes: "closed", tilt: -6 }),
  },

  "imo-peek": {
    note: "empty state — waving in from the edge",
    build: () => imo({ mode: "bright", handKind: "greet", shift: [-62, 14] }),
  },
};

/** The tile mark itself, for favicons and share cards — same curve, no character. */
export function tile() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"><rect width="240" height="240" rx="54" fill="${C.top}"/><path d="${crest(120, 120, 172)}" fill="${C.white}"/></svg>\n`;
}
