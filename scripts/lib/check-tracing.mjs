#!/usr/bin/env node
/**
 * Post-build gate: every route that reads `src/data/**` off disk must have
 * those files traced into its serverless function.
 *
 *   node scripts/lib/check-tracing.mjs        # after `next build`
 *
 * The failure this catches is silent and production-only. A route that reads
 * a JSON file with `fs` works on every laptop, because the file is always
 * there; on Vercel the function ships only what NFT traced, NFT cannot see an
 * `fs` path, and the read returns nothing — a 404, an empty page, a Firestore
 * fallback. `/api/podcast/episode` shipped exactly that
 * way, and `next.config.ts` carries a hand-kept `outputFileTracingIncludes`
 * map that only a person remembers to extend.
 *
 * How it works: for each route's `.nft.json`, read every JS chunk the route
 * pulls in and look for a literal `src/data/<dir>` path — the string an `fs`
 * read has to contain. If one is there, the same `.nft.json` must list at
 * least one file under that directory. Static `import()`s never trip this
 * (their chunks are traced, and there is no path literal), which is the
 * whole argument for content/README.md rule 5.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = join(ROOT, ".next/server/app");

/** Directories a runtime `fs` read may point at. */
const FS_ROOTS = [
  "src/data/cambridge/books",
  "src/data/curriculum/lessons",
  "src/data/curriculum/exercises",
  "src/data/tts/episodes.json",
  "src/data/tts/timings",
];

/**
 * How a path shows up in compiled code: either the literal
 * (`"src/data/tts/episodes.json"`) or as `path.join` segments
 * (`"src","data","cambridge","books"`), which is how the Cambridge loader
 * writes it and which a literal search walked straight past.
 */
function mentions(code, root) {
  if (code.includes(root)) return true;
  const segs = root.split("/").map((x) => `["']${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`);
  return new RegExp(segs.join("\\s*,\\s*")).test(code);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".nft.json")) out.push(p);
  }
  return out;
}

if (!existsSync(APP)) {
  console.error("✗ .next/server/app not found — run `next build` first");
  process.exit(1);
}

const chunkText = new Map();
function readChunk(path) {
  if (!chunkText.has(path)) {
    try { chunkText.set(path, readFileSync(path, "utf8")); } catch { chunkText.set(path, ""); }
  }
  return chunkText.get(path);
}

const verbose = process.argv.includes("--verbose");
const problems = [];
const seen = [];
let routes = 0;
for (const nft of walk(APP)) {
  routes++;
  const files = JSON.parse(readFileSync(nft, "utf8")).files.map((f) => resolve(dirname(nft), f));
  const code = [nft.replace(/\.nft\.json$/, ""), ...files.filter((f) => f.endsWith(".js"))];
  for (const root of FS_ROOTS) {
    const readsIt = code.some((f) => mentions(readChunk(f), root));
    if (!readsIt) continue;
    const traced = files.some((f) => relative(ROOT, f).startsWith(root));
    seen.push(`${relative(APP, nft).replace(/\.nft\.json$/, "")} → ${root}${traced ? "" : "  ✗ UNTRACED"}`);
    if (!traced) {
      problems.push(`${relative(APP, nft).replace(/\.nft\.json$/, "")} reads ${root} with fs but traces none of it`);
    }
  }
}

if (problems.length) {
  console.error(`✗ ${problems.length} route(s) would serve nothing in production:`);
  for (const p of problems) console.error(`  ${p}`);
  console.error("  Add the path to outputFileTracingIncludes in next.config.ts — or, better, import the file (content/README.md, rule 5).");
  process.exit(1);
}
if (verbose) for (const line of seen) console.log(`  ${line}`);
console.log(`✓ tracing: ${routes} routes checked, ${seen.length} fs reads found, every one traced`);
