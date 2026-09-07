/**
 * Renders every pose in `poses.mjs` to `public/mascot/<slot>.svg`.
 *
 * The output is generated, not authored — edit `imo.mjs` / `poses.mjs` and
 * re-run. `mascot.test.ts` rebuilds and fails on drift, the same way
 * `catalog-index.test.ts` pins the Cambridge index.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POSES, tile } from "./poses.mjs";

const OUT = path.join(fileURLToPath(new URL("../../", import.meta.url)), "public/mascot");

export function render() {
  const files = { "imo-tile.svg": tile() };
  for (const [name, pose] of Object.entries(POSES)) files[`${name}.svg`] = pose.build();
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(OUT, { recursive: true });
  const files = render();
  for (const [name, svg] of Object.entries(files)) {
    fs.writeFileSync(path.join(OUT, name), svg);
    console.log(`${name.padEnd(24)} ${(svg.length / 1024).toFixed(1)} KB`);
  }
  console.log(`\n${Object.keys(files).length} files -> public/mascot/`);
}
