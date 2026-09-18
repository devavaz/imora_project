#!/usr/bin/env node
/**
 * Renders every level badge to `public/levels/<n>.svg`.
 *
 *   npm run levels:badges
 *
 * The output is generated, not authored — edit `data.mjs` (colours),
 * `motifs.mjs` (what is inside) or `badge.mjs` (the chrome) and re-run.
 * `src/lib/level-badge.test.ts` re-renders and fails on drift, so a hand-edit
 * to a shipped SVG cannot quietly diverge from the generator.
 *
 * ── Why these are drawn and not generated as images ────────────────────────
 * The brief this replaced asked an image model for "flat matte enamel, each
 * cell one flat colour, no gradient mush, no texture, nothing thinner than 1/12
 * of the width, perfectly front-on, no perspective" — which is a description of
 * vector art written in the hope that a raster model would approximate it. It
 * also needed two sizes in two formats (sixty files), a transparency guard, an
 * opacity guard, a squareness guard, and a master-image workflow whose only
 * purpose was to stop fifteen separate generations drifting apart.
 *
 * All of that was the cost of the medium. Fifteen SVGs are ~45KB against ~400KB,
 * crisp at 32px and at 384px from one file, and the rim weight is one number
 * rather than something fifteen images have to agree on by luck.
 *
 * ── The one thing this must stay in step with ──────────────────────────────
 * `src/lib/levels.ts` owns which levels exist and what they are called. This
 * reads `LEVEL_TITLES` out of it and refuses to write if `data.mjs` disagrees:
 * a badge drawn for a name the ladder no longer uses is the one kind of drift a
 * file listing cannot show you.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";

import { LEVELS } from "./data.mjs";
import { renderBadge } from "./badge.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = join(ROOT, "public/levels");

/**
 * The titles, read out of the app's own table. A `.mjs` script cannot import a
 * TypeScript `as const` array, and keeping a second copy here is exactly the
 * drift this check exists to catch — so it is parsed rather than duplicated.
 */
export function appTitles() {
  const src = readFileSync(join(ROOT, "src/lib/levels.ts"), "utf8");
  const block = src.match(/const LEVEL_TITLES = \[([\s\S]*?)\] as const;/);
  if (!block) throw new Error("could not find LEVEL_TITLES in src/lib/levels.ts");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/** Every badge, as `{ "<n>.svg": "<svg…>" }`. The test calls this too. */
export function render() {
  const titles = appTitles();

  if (LEVELS.length !== titles.length) {
    throw new Error(
      `data.mjs has ${LEVELS.length} levels, src/lib/levels.ts has ${titles.length}. ` +
        `Add or remove the badge row to match the ladder.`,
    );
  }
  LEVELS.forEach((L, i) => {
    if (L.lv !== i + 1) throw new Error(`data.mjs is out of order at index ${i}: found level ${L.lv}`);
    if (L.title !== titles[i]) {
      throw new Error(
        `level ${L.lv} is "${titles[i]}" in src/lib/levels.ts but "${L.title}" in data.mjs.\n` +
          `       The badge was drawn for the old name — redraw the motif, then update data.mjs.`,
      );
    }
  });

  const files = {};
  for (const L of LEVELS) files[`${L.lv}.svg`] = renderBadge(L);
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  const files = render();

  /* Sweep first. A level removed from the ladder would otherwise leave its badge
     on disk, where the app — which builds its path from the level number — would
     never ask for it again and nothing would ever notice it was there. */
  for (const name of readdirSync(OUT)) {
    if (name.endsWith(".svg") && !files[name]) {
      unlinkSync(join(OUT, name));
      console.log(`${name.padEnd(10)} removed — no such level`);
    }
  }

  let total = 0;
  for (const [name, svg] of Object.entries(files)) {
    writeFileSync(join(OUT, name), svg);
    total += svg.length;
    const L = LEVELS[Number(name.split(".")[0]) - 1];
    console.log(`${name.padEnd(10)} ${L.title.padEnd(20)} ${(svg.length / 1024).toFixed(1)} KB`);
  }
  console.log(`\n${Object.keys(files).length} badges -> public/levels/  (${(total / 1024).toFixed(1)} KB total)`);
}
