#!/usr/bin/env node
/**
 * Check that every page the majors research cites still resolves.
 *
 *   node scripts/majors/verify-sources.mjs                  # the whole corpus
 *   node scripts/majors/verify-sources.mjs --cluster=ict    # one file
 *   node scripts/majors/verify-sources.mjs --offline        # list them, fetch nothing
 *
 * `src/lib/content/majors.test.ts` proves a printed number is carried by a
 * figure and that the figure names a source. It cannot prove the page that
 * source points at exists — a BLS handbook page moves between editions, a
 * Eurostat table gets a new code, an OECD chapter is renumbered. A citation
 * pointing at a 404 is worse than no citation: it looks checkable and is not.
 *
 * URLs are read out of the corpus itself, so there is no second registry to
 * keep in sync. Run it after a research pass, not on every build — it is one
 * request per distinct URL and these publishers are not ours to hammer.
 */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = resolve(HERE, "../../content/majors");

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const only = arg("cluster");
const offline = process.argv.includes("--offline");

const files = readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .filter((f) => !only || f === `${only}.json`);

if (files.length === 0) {
  console.error(only ? `✗ no such cluster file: ${only}.json` : "✗ no corpus files");
  process.exit(1);
}

/** url → the majors that cite it, so a failure names what it breaks. */
const cited = new Map();
for (const file of files) {
  const { majors } = JSON.parse(readFileSync(join(DIR, file), "utf8"));
  for (const [id, major] of Object.entries(majors ?? {})) {
    for (const s of major.sources ?? []) {
      if (!cited.has(s.url)) cited.set(s.url, new Set());
      cited.get(s.url).add(id);
    }
  }
}

const urls = [...cited.keys()].sort();
console.log(`${urls.length} distinct sources cited across ${files.length} file(s).\n`);

if (offline) {
  for (const u of urls) console.log(`  ${u}  ← ${[...cited.get(u)].join(", ")}`);
  console.log("\n--offline: nothing fetched.");
  process.exit(0);
}

/* A publisher that refuses a script has not deleted the page. Statistical
   agencies answer a bot with 403 or 429 whatever headers it sends, and
   reporting those as broken would train everyone to ignore this output —
   which is the only way a checker like this can fail. */
const BLOCKED = new Set([401, 403, 405, 406, 429, 999]);

/* Same reason: several of these sites answer a bare fetch with a challenge
   page and a real browser string with the document. */
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

let bad = 0;
let blocked = 0;

for (const url of urls) {
  const who = [...cited.get(url)].join(", ");
  try {
    // HEAD first — most publishers answer it and it costs them nothing. A
    // non-2xx falls through to a ranged GET before it counts as a failure.
    let res = await fetch(url, { method: "HEAD", redirect: "follow", headers: { "User-Agent": UA } });
    if (!res.ok) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": UA, Range: "bytes=0-2048" },
      });
    }
    if (res.ok) {
      console.log(`✓ ${res.status} ${url}`);
    } else if (BLOCKED.has(res.status)) {
      blocked++;
      console.warn(`? ${res.status} ${url} — blocked to scripts, check by hand (${who})`);
    } else {
      bad++;
      console.error(`✗ ${res.status} ${url} — cited by ${who}`);
    }
  } catch (err) {
    bad++;
    console.error(`✗ ${err.message} ${url} — cited by ${who}`);
  }
}

console.log(
  `\n${urls.length - bad - blocked} resolved, ${blocked} blocked to scripts, ${bad} broken.`,
);
process.exit(bad > 0 ? 1 : 0);
