/**
 * The badge system, as data. Everything a badge *is* — its tier, its metal, its
 * enamel colour, its motif — is one row here; `badge.mjs` turns a row into
 * geometry and `build.mjs` writes it out.
 *
 * `src/lib/levels.ts` stays the authority for which levels exist and what they
 * are called. `build.mjs` reads `LEVEL_TITLES` out of it and refuses to run if
 * this table disagrees, so a level renamed there cannot leave a badge drawn for
 * the old name sitting on the ladder.
 *
 * ── Three axes, because no single one works at every size ──────────────────
 *
 * **Metal and silhouette carry the tier.** Five tiers of three. A silhouette
 * change is the only difference that still reads at 32px, which is the size the
 * badge renders at on the profile avatar.
 *
 * **Enamel colour carries the level.** Fifteen fields, no repeats. This is what
 * makes the ladder a collection rather than five groups of three: at 40px in the
 * rung list, three identically-coloured badges in a tier are three badges nobody
 * can tell apart. The run warms and deepens as it climbs, and level 15 is the
 * only dark badge on the ladder.
 *
 * **The motif carries the identity**, and it only resolves at 128px in the
 * level-up modal. That split is deliberate: small sizes say how far up you are,
 * the hero says which badge you just won.
 *
 * Three of the fifteen are red, at three temperatures — coral at 3, scarlet at
 * 7, oxblood at 13. They sit far enough apart never to be seen side by side, and
 * each marks a place the tier turns over.
 */

/** Near-white. Every motif is drawn in it, against a saturated field. */
export const MOTIF = "#FFF8E7";

export const TIERS = {
  1: {
    name: "Foundation",
    shape: "circle",
    metal: "brushed copper",
    rim: "#C87F3C",
    shadow: "#8C5528",
  },
  2: {
    name: "Practice",
    shape: "rosette",
    metal: "brushed steel",
    rim: "#A8B2B8",
    shadow: "#6B767C",
  },
  3: {
    name: "Ascent",
    shape: "shield",
    metal: "polished gold",
    rim: "#D2A03F",
    shadow: "#8A6520",
  },
  4: {
    name: "Mastery",
    shape: "star8",
    metal: "gold with an amber inner ring",
    rim: "#D2A03F",
    shadow: "#8A6520",
    /** Drawn as a ring just inside the rim. */
    ring: "#FBBF24",
  },
  5: {
    name: "Legend",
    shape: "crest",
    metal: "platinum with a lime glow line",
    rim: "#DCE2E7",
    shadow: "#97A2A9",
    ring: "#9BE60C",
  },
};

export const LEVELS = [
  { lv: 1,  tier: 1, title: "Newcomer",           field: "#7AC70C", fieldName: "grass green",  accent: "#FFF3D6", glyph: "seedling" },
  { lv: 2,  tier: 1, title: "Word Collector",     field: "#F7A917", fieldName: "sunflower",    accent: "#5C3A12", glyph: "tiles" },
  { lv: 3,  tier: 1, title: "Sentence Builder",   field: "#FF6B6B", fieldName: "coral red",    accent: "#F7C948", glyph: "bricks" },
  { lv: 4,  tier: 2, title: "Steady Learner",     field: "#3BA9EE", fieldName: "sky blue",     accent: "#123A5C", glyph: "metronome" },
  { lv: 5,  tier: 2, title: "Skill Sharpener",    field: "#8B5CF6", fieldName: "violet",       accent: "#B7F04A", glyph: "whetstone" },
  { lv: 6,  tier: 2, title: "Paragraph Shaper",   field: "#12A594", fieldName: "jade",         accent: "#FFF3D6", glyph: "bars" },
  { lv: 7,  tier: 3, title: "Band Climber",       field: "#E23030", fieldName: "scarlet",      accent: "#F7C948", glyph: "mountain" },
  { lv: 8,  tier: 3, title: "Fluent Thinker",     field: "#4B48D6", fieldName: "indigo",       accent: "#5FE3D0", glyph: "ribbon" },
  { lv: 9,  tier: 3, title: "Task Strategist",    field: "#0B8A4B", fieldName: "emerald",      accent: "#F7C948", glyph: "fork" },
  { lv: 10, tier: 4, title: "Test Tactician",     field: "#F2760C", fieldName: "tangerine",    accent: "#12203A", glyph: "stopwatch" },
  { lv: 11, tier: 4, title: "Section Specialist", field: "#C42AB8", fieldName: "fuchsia",      accent: "#B7F04A", glyph: "quadrants" },
  { lv: 12, tier: 4, title: "Band Master",        field: "#116A73", fieldName: "deep teal",    accent: "#F7C948", glyph: "wreath" },
  { lv: 13, tier: 5, title: "Precision Writer",   field: "#9C1338", fieldName: "oxblood",      accent: "#E3E8EC", glyph: "nib" },
  { lv: 14, tier: 5, title: "Exam Virtuoso",      field: "#6A28C7", fieldName: "royal purple", accent: "#F7C948", glyph: "stars" },
  { lv: 15, tier: 5, title: "IELTS Legend",       field: "#141C18", fieldName: "obsidian",     accent: "#D4A72C", glyph: "radiant" },
];
