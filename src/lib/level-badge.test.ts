import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { levelBadgeSrc } from "./level-badge";
import { MAX_LEVEL, levelTitle } from "./levels";
import { render, appTitles } from "../../scripts/levels/build.mjs";
import { LEVELS, TIERS, MOTIF } from "../../scripts/levels/data.mjs";
import { ACCENT_ON_INK } from "../../scripts/levels/motifs.mjs";

/**
 * The badges are generated, so the useful guarantees are about the generator
 * agreeing with the app and with what actually shipped — not about the drawing,
 * which a test cannot judge.
 *
 * `scripts/mascot/build.mjs` claims in its header that `mascot.test.ts` "rebuilds
 * and fails on drift". That file does not exist, and the mascot SVGs have been
 * hand-editable ever since with nothing to notice. This is that test, for this
 * generator.
 */
const ROOT = resolve(__dirname, "..", "..");
const PUBLIC = join(ROOT, "public", "levels");

type Level = { lv: number; tier: number; title: string; field: string; accent: string; glyph: string };
const ROWS = LEVELS as Level[];
const TIER_BY_ID = TIERS as Record<number, { name: string } | undefined>;

describe("level badges", () => {
  it("covers the ladder exactly", () => {
    expect(ROWS.map((L) => L.lv)).toEqual(Array.from({ length: MAX_LEVEL }, (_, i) => i + 1));
  });

  /**
   * The badge is drawn for a *named* level — level 3 is a wall of bricks because
   * it is called "Sentence Builder". Rename it in `levels.ts` and the art is
   * wrong while every file listing still looks right.
   */
  it("is drawn for the titles the app actually uses", () => {
    expect(appTitles()).toEqual(Array.from({ length: MAX_LEVEL }, (_, i) => levelTitle(i + 1)));
    for (const L of ROWS) {
      expect(L.title, `level ${L.lv} was drawn for a different name`).toBe(levelTitle(L.lv));
    }
  });

  it("ships a file for every level, and the path the app asks for", () => {
    for (let lv = 1; lv <= MAX_LEVEL; lv++) {
      const src = levelBadgeSrc(lv);
      expect(src).toBe(`/levels/${lv}.svg`);
      expect(existsSync(join(PUBLIC, `${lv}.svg`)), `public/levels/${lv}.svg is missing`).toBe(true);
    }
  });

  it("answers null outside the ladder rather than a path that 404s", () => {
    for (const bad of [0, -1, MAX_LEVEL + 1, 1.5, NaN]) {
      expect(levelBadgeSrc(bad), `level ${bad}`).toBeNull();
    }
  });

  /** The drift guard: what is on disk is what the generator produces today. */
  it("has not been hand-edited since it was generated", () => {
    const built = render() as Record<string, string>;
    for (const [name, svg] of Object.entries(built)) {
      const path = join(PUBLIC, name);
      expect(existsSync(path), `${name} is missing — run npm run levels:badges`).toBe(true);
      expect(readFileSync(path, "utf8"), `${name} differs from the generator — run npm run levels:badges`).toBe(svg);
    }
  });

  /**
   * Colour is what tells two badges apart at 40px on the ladder, where the motif
   * has stopped resolving. Two levels sharing a field would be two rungs nobody
   * can distinguish — and inside a tier, which also shares a silhouette and a
   * metal, they would be indistinguishable outright.
   */
  it("gives every level its own enamel field", () => {
    const fields = ROWS.map((L) => L.field.toUpperCase());
    expect(new Set(fields).size).toBe(MAX_LEVEL);
  });

  /**
   * An accent the same value as whatever sits behind it is an accent that does
   * not exist. Level 3's bricks alternated near-white with near-white, and
   * level 4's pendulum was paper on a near-white metronome — both rendered as
   * one flat shape, and neither is visible in a diff.
   *
   * What it has to clear depends on where the motif puts it: `ACCENT_ON_INK`
   * names the three that draw over the motif itself; the rest sit on the
   * saturated field.
   */
  it("keeps every accent distinguishable from what sits behind it", () => {
    const lum = (h: string) =>
      [1, 3, 5]
        .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    for (const L of ROWS) {
      const onInk = ACCENT_ON_INK.has(L.glyph);
      const behind = lum(onInk ? MOTIF : L.field);
      const a = lum(L.accent);
      const ratio = (Math.max(behind, a) + 0.05) / (Math.min(behind, a) + 0.05);
      expect(
        ratio,
        `level ${L.lv}'s accent ${L.accent} vanishes against the ${onInk ? "motif ink" : "field"}`,
      ).toBeGreaterThan(1.35);
    }
  });

  it("puts every level on a tier that exists", () => {
    for (const L of ROWS) {
      expect(TIER_BY_ID[L.tier], `level ${L.lv} names tier ${L.tier}`).toBeTruthy();
    }
  });
});
