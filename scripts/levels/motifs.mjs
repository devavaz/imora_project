/**
 * The fifteen motifs — what sits inside the enamel field.
 *
 * Each is `(m, a, f) => string`: `m` is the near-white motif ink, `a` the
 * level's accent, `f` the field behind it (used where a shape has to be cut
 * *out* of the motif, like the needle on a dial). They are drawn in the badge's
 * own 100×100 space, centred on (50,50), and `badge.mjs` scales and clips each
 * one to the silhouette it lands in.
 *
 * Three rules, and they are the same ones the image brief carried, because they
 * come from the rendering size rather than from the medium:
 *
 * - **One dominant shape**, roughly 60% of the field. No scenes, no props.
 * - **Nothing thinner than ~4 units** (1/12 of the field). Below that a stroke
 *   disappears at the 32px avatar and aliases into mud at 40px on the ladder.
 * - **Near-white on a saturated field.** It is the highest-contrast pair
 *   available, and the accent is spent on exactly one detail so the motif still
 *   reads as one object.
 *
 * Level 15 is the exception to the last rule and inverts: a gold star on
 * obsidian. It is the only dark badge on the ladder, which is what makes the top
 * of it look like the top of it.
 *
 * ── Why level 9 is a forking path and not a chess knight ───────────────────
 * "Task Strategist" asked for a knight, and a knight is the one motif in the
 * set that vector does badly: it is a silhouette carrying all its meaning in
 * small curvature — a mane, a muzzle, an ear — which is exactly what the "no
 * detail thinner than 4 units" rule forbids. Drawn to the rule it stops reading
 * as a horse and starts reading as a smudge. A branching path with the chosen
 * route marked says *strategy* directly rather than by way of a game that
 * happens to involve it, and it is built from shapes this size can hold.
 */

const star = (cx, cy, outer, inner, points, rotate = -Math.PI / 2) => {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i + rotate;
    d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(2) + " " + (cy + r * Math.sin(a)).toFixed(2) + " ";
  }
  return d + "Z";
};

/**
 * Which motifs draw their accent *on top of the motif ink* rather than on the
 * enamel field behind it. It decides what the accent has to contrast with, and
 * getting it wrong is invisible in a diff: level 3's bricks alternated
 * near-white with near-white and level 4's pendulum was paper on a near-white
 * metronome, so both shipped as one flat shape until somebody looked at them.
 *
 * Everything else sits on the field, where the saturated colour does the work.
 * `src/lib/level-badge.test.ts` checks each accent against the right backdrop.
 */
export const ACCENT_ON_INK = new Set(["bricks", "metronome", "ribbon"]);

export const MOTIFS = {
  /** 1 · Newcomer — a seedling: the smallest thing that is already growing. */
  seedling: (m, a) => `
<rect x="47.6" y="46" width="4.8" height="24" rx="2.4" fill="${m}"/>
<ellipse cx="37" cy="42" rx="12" ry="6.8" transform="rotate(-27 37 42)" fill="${m}"/>
<ellipse cx="63" cy="42" rx="12" ry="6.8" transform="rotate(27 63 42)" fill="${m}"/>
<ellipse cx="50" cy="28" rx="6.4" ry="8.4" fill="${a}"/>`,

  /** 2 · Word Collector — blank tiles in a pouch. Blank: models spell, we don't. */
  tiles: (m, a) => `
<path d="M28 54 H72 L66 72 H34 Z" fill="${a}"/>
<rect x="31" y="28" width="15" height="15" rx="2.5" fill="${m}"/>
<rect x="54" y="28" width="15" height="15" rx="2.5" fill="${m}"/>
<rect x="42.5" y="41" width="15" height="15" rx="2.5" fill="${m}"/>`,

  /** 3 · Sentence Builder — five bricks locked into one bar. */
  bricks: (m, a) =>
    [0, 1, 2, 3, 4]
      .map((i) => `<rect x="${24 + i * 10.4}" y="42" width="9" height="16" rx="2" fill="${i % 2 ? a : m}"/>`)
      .join("\n"),

  /** 4 · Steady Learner — a metronome, pendulum at rest dead centre. */
  metronome: (m, a) => `
<path d="M34 70 L44 34 H56 L66 70 Z" fill="${m}"/>
<rect x="47.8" y="24" width="4.4" height="36" rx="2.2" fill="${a}"/>
<circle cx="50" cy="40" r="5.2" fill="${a}"/>`,

  /** 5 · Skill Sharpener — a pencil honed on a stone. */
  whetstone: (m, a) => `
<rect x="24" y="58" width="52" height="13" rx="4" fill="${m}"/>
<g transform="rotate(30 50 40)">
<rect x="44.5" y="16" width="11" height="24" rx="2.5" fill="${a}"/>
<path d="M44.5 40 H55.5 L50 54 Z" fill="${m}"/>
</g>`,

  /** 6 · Paragraph Shaper — three bars under a chisel. */
  bars: (m, a) => `
<path d="M42 22 H58 V38 L50 48 L42 38 Z" fill="${a}"/>
<rect x="28" y="52" width="44" height="7.5" rx="3.75" fill="${m}"/>
<rect x="32" y="62" width="36" height="7.5" rx="3.75" fill="${m}"/>
<rect x="36" y="72" width="28" height="7.5" rx="3.75" fill="${m}"/>`,

  /** 7 · Band Climber — stepped ground and a flag on the last one. */
  mountain: (m, a) => `
<path d="M22 72 V60 H37 V48 H52 V36 H66 V72 Z" fill="${m}"/>
<rect x="63.5" y="16" width="4" height="22" rx="2" fill="${a}"/>
<path d="M67.5 17.5 L82 23 L67.5 28.5 Z" fill="${a}"/>`,

  /** 8 · Fluent Thinker — one unbroken ribbon through itself. No ends. */
  ribbon: (m, a) => `
<path d="M31 50 C31 35 48 35 50 50 C52 65 69 65 69 50 C69 35 52 35 50 50 C48 65 31 65 31 50 Z"
 fill="none" stroke="${m}" stroke-width="8" stroke-linejoin="round"/>
<circle cx="50" cy="50" r="4.4" fill="${a}"/>`,

  /** 9 · Task Strategist — a route chosen at a fork, not a chess piece. */
  fork: (m, a) => `
<path d="M50 74 V54 L32 36" fill="none" stroke="${m}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M50 54 L68 36" fill="none" stroke="${a}" stroke-width="7" stroke-linecap="round"/>
<circle cx="50" cy="76" r="7" fill="${m}"/>
<circle cx="30" cy="34" r="7" fill="${m}"/>
<circle cx="70" cy="34" r="8.5" fill="${a}"/>`,

  /** 10 · Test Tactician — a clock over an answer grid. */
  stopwatch: (m, a, f) => `
<rect x="44.5" y="16" width="11" height="7" rx="2.5" fill="${m}"/>
<rect x="47.8" y="22" width="4.4" height="6" fill="${m}"/>
<circle cx="50" cy="45" r="18" fill="${m}"/>
<rect x="48.4" y="32" width="3.2" height="14" rx="1.6" fill="${f}"/>
<circle cx="39" cy="70" r="4.6" fill="${a}"/><circle cx="61" cy="70" r="4.6" fill="${a}"/>
<circle cx="39" cy="81" r="4.6" fill="${a}"/><circle cx="61" cy="81" r="4.6" fill="${a}"/>`,

  /** 11 · Section Specialist — the four papers, one per quadrant. */
  quadrants: (m, a) => `
<rect x="47.6" y="20" width="4.8" height="60" fill="${a}"/>
<rect x="20" y="47.6" width="60" height="4.8" fill="${a}"/>
<path d="M28 42 A10 10 0 0 1 44 42 V45 H39.5 V42 A5.5 5.5 0 0 0 32.5 42 V45 H28 Z" fill="${m}"/>
<path d="M56 34 H72 V45 H56 Z M63.8 34 V45" fill="${m}"/>
<path d="M36 56 L42 70 L36 76 L30 70 Z" fill="${m}"/>
<path d="M56 56 H72 V68 H65 L60 74 V68 H56 Z" fill="${m}"/>`,

  /** 12 · Band Master — a dial inside a wreath. No ticks: nothing to misread. */
  wreath: (m, a, f) => `
<path d="M33 37 A23 23 0 0 0 33 67" fill="none" stroke="${a}" stroke-width="7" stroke-linecap="round"/>
<path d="M67 37 A23 23 0 0 1 67 67" fill="none" stroke="${a}" stroke-width="7" stroke-linecap="round"/>
<circle cx="50" cy="52" r="17" fill="${m}"/>
<rect x="48.4" y="38" width="3.2" height="15" rx="1.6" fill="${f}"/>`,

  /** 13 · Precision Writer — a nib, sighted. */
  nib: (m, a, f) => `
<circle cx="50" cy="52" r="20" fill="none" stroke="${a}" stroke-width="3.5"/>
<rect x="22" y="50.2" width="56" height="3.6" fill="${a}"/>
<rect x="48.2" y="24" width="3.6" height="56" fill="${a}"/>
<path d="M50 28 L62 52 L50 72 L38 52 Z" fill="${m}"/>
<circle cx="50" cy="52" r="4.6" fill="${f}"/>`,

  /** 14 · Exam Virtuoso — a scroll under a constellation. */
  stars: (m, a) => `
<rect x="26" y="68" width="48" height="11" rx="5.5" fill="${a}"/>
<path d="${star(50, 40, 18, 7.6, 5)}" fill="${m}"/>
<path d="${star(26, 32, 7.5, 3.2, 5)}" fill="${m}"/>
<path d="${star(74, 32, 7.5, 3.2, 5)}" fill="${m}"/>
<path d="${star(32, 56, 5.8, 2.4, 5)}" fill="${m}"/>
<path d="${star(68, 56, 5.8, 2.4, 5)}" fill="${m}"/>`,

  /**
   * 15 · IELTS Legend — the one inverted badge: gold on obsidian.
   * `m` is unused here on purpose; near-white would read as any other rung.
   */
  radiant: (m, a) => `
<path d="${star(50, 50, 36, 11, 4)}" fill="${a}" opacity=".35"/>
<path d="M50 12 L56 42 L74 26 L60 46 L88 50 L60 54 L74 74 L56 58 L50 88 L44 58 L26 74 L40 54 L12 50 L40 46 L26 26 L44 42 Z" fill="${a}"/>
<circle cx="50" cy="50" r="9" fill="${a}"/>`,
};
