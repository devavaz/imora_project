#!/usr/bin/env node
/**
 * Copy Excalidraw's runtime fonts into public/excalidraw/ so the editor never
 * reaches out to Excalidraw's CDN (its ASSETS_FALLBACK_URL) for them.
 *
 * Font filenames carry a content hash, so a package upgrade renames every file.
 * A stale copy therefore 404s and silently falls back to the CDN — which is why
 * this wipes the target directory instead of merging into it. Re-run after any
 * `npm i @excalidraw/excalidraw` bump: `npm run excalidraw:assets`.
 *
 * Xiaolai (CJK, 12MB of the 13MB font payload) is deliberately skipped — an
 * IELTS product has no use for it, and the editor degrades to a system font.
 *
 * Consequence, measured: Excalidraw registers every font it knows about with
 * its CDN as a fallback source, so on each canvas open the browser attempts
 * ~230 requests for fonts it cannot find locally (209 of them Xiaolai subsets).
 * Our CSP (`font-src 'self'`) blocks every one, so nothing reaches a third
 * party — but they do show up as console errors. Shipping Xiaolai would silence
 * them at a cost of 12MB of static assets; that trade was declined.
 */
import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const SRC = path.join(process.cwd(), "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const DEST = path.join(process.cwd(), "public/excalidraw/fonts");
const SKIP = new Set(["Xiaolai"]);

if (!existsSync(SRC)) {
  console.error(`✗ ${SRC} not found — run npm install first.`);
  process.exit(1);
}

await rm(DEST, { recursive: true, force: true });
await mkdir(DEST, { recursive: true });

let families = 0;
let bytes = 0;
for (const family of await readdir(SRC)) {
  if (SKIP.has(family)) continue;
  await cp(path.join(SRC, family), path.join(DEST, family), { recursive: true });
  families++;
  for (const f of await readdir(path.join(DEST, family))) {
    bytes += (await stat(path.join(DEST, family, f))).size;
  }
}

console.log(`✓ ${families} font families → public/excalidraw/fonts (${(bytes / 1024).toFixed(0)}KB)`);
console.log(`  skipped: ${[...SKIP].join(", ")}`);
