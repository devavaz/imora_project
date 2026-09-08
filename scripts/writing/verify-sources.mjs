#!/usr/bin/env node
/**
 * Check that every source a Writing Task 1 drill cites still resolves.
 *
 *   node scripts/writing/verify-sources.mjs            # check every URL
 *   node scripts/writing/verify-sources.mjs --offline  # structure only, no network
 *
 * `task1-figures.test.ts` proves a printed number came from the fetched file.
 * It cannot prove the page the citation points at still exists — a World Bank
 * indicator gets retired, an encyclopedia article moves, a recycling charity
 * reorganises its site. A citation pointing at a 404 is worse than none: it
 * looks checkable and is not.
 *
 * URLs are read straight out of `task1-sourced.ts` and `task1-figures.json`
 * rather than from a second registry, so there is nothing to keep in sync.
 * Run it before a release, not on every build — it makes one request per
 * distinct host path and the publishers are not ours to hammer.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(HERE, "../../src/data/drills/productive");
const offline = process.argv.includes("--offline");

const ts = readFileSync(resolve(DATA, "task1-sourced.ts"), "utf8");
const figures = JSON.parse(readFileSync(resolve(DATA, "task1-figures.json"), "utf8"));

/** Every `url:` and REF(...) third argument in the drill module. */
// `${ref}` inside a template literal is a URL shape, not a URL. Skipping any
// match containing an interpolation is what stops the checker reporting the
// citation helper itself as a broken link.
const fromDrills = [...ts.matchAll(/https:\/\/[^"'`\s)]+/g)].map((m) => m[0]).filter((u) => !u.includes("${"));
const fromFigures = Object.values(figures.figures).flatMap((f) => f.urls);
const urls = [...new Set([...fromDrills, ...fromFigures])].sort();

// A citation with no publisher is a URL, not a source. Catch that without a
// network call, so the check is still worth running on a plane.
const uncited = [...ts.matchAll(/REF\(\s*"([^"]*)"\s*,\s*"([^"]*)"/g)].filter(([, pub, series]) => !pub || !series);
if (uncited.length > 0) {
  console.error(`✗ ${uncited.length} REF(...) call${uncited.length === 1 ? "" : "s"} missing a publisher or series name`);
  process.exit(1);
}

console.log(`${urls.length} distinct sources cited.\n`);
if (offline) {
  urls.forEach((u) => console.log(`  ${u}`));
  console.log("\n--offline: nothing fetched.");
  process.exit(0);
}

// A publisher that refuses a script is not a publisher that has deleted the
// page. Britannica, the USGS and most government sites answer a bot with 403
// or 429 whatever headers it sends; reporting those as broken would train
// everyone to ignore this script's output, which is the only way it can fail.
const BLOCKED = new Set([401, 403, 405, 406, 429]);

let bad = 0;
let blocked = 0;
for (const url of urls) {
  try {
    // HEAD first: most publishers answer it and it costs them nothing. Some
    // (Britannica, several government sites) return 403 or 405 to a HEAD from
    // a script, so a non-2xx falls through to a ranged GET before it counts
    // as a failure — a 403 on HEAD is a bot rule, not a dead link.
    let res = await fetch(url, { method: "HEAD", redirect: "follow" });
    if (!res.ok) res = await fetch(url, { method: "GET", redirect: "follow", headers: { Range: "bytes=0-2048" } });
    if (res.ok) {
      console.log(`✓ ${res.status} ${url}`);
    } else if (BLOCKED.has(res.status)) {
      blocked++;
      console.warn(`? ${res.status} ${url} — blocked to scripts, check by hand`);
    } else {
      bad++;
      console.error(`✗ ${res.status} ${url}`);
    }
  } catch (err) {
    bad++;
    console.error(`✗ ${err.message} — ${url}`);
  }
}

const note = blocked > 0 ? ` ${blocked} could not be checked (the publisher blocks scripts).` : "";
console.log(bad === 0 ? `\nNo broken sources.${note}` : `\n${bad} source${bad === 1 ? "" : "s"} did not resolve.${note}`);
process.exit(bad > 0 ? 1 : 0);
