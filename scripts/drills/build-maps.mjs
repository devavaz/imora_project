/**
 * Plan specs → SVG plans → patched listening drills.
 *
 *   node scripts/drills/build-maps.mjs                 # build every spec
 *   node scripts/drills/build-maps.mjs --dry-run
 *   node scripts/drills/build-maps.mjs s2-art-gallery-map
 *
 * Each spec in src/data/drill-maps/<id>.json carries the drawing *and* the key:
 *
 *   { ...plan-svg spec..., "key": { "1": "G", "2": "B", … } }
 *
 * The key lives beside the drawing on purpose. The old data assigned letters in
 * episodes.json with no picture to be consistent with, which is how eight drills
 * ended up keyed A B C D E — answerable without playing the audio. Deriving the
 * key from the plan makes that class of bug impossible to introduce silently:
 * a letter that is not drawn on the plan fails the build.
 *
 * Writes public/drills/maps/<id>.svg (upload source of truth for R2 — see
 * scripts/media/upload-cambridge-to-r2.mjs --root=drills) and rewrites, per drill:
 *   group.imageUrl   → the plan
 *   group.choices    → the lettered positions on the plan, bare letters only
 *   group.instructions → the letter range actually drawn
 *   drill.answers    → the spec key
 */

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { render, lettersOf } from "../lib/plan-svg.mjs";

const ROOT = process.cwd();
const SPEC_DIR = join(ROOT, "src/data/drill-maps");
const OUT_DIR = join(ROOT, "public/drills/maps");
const EPISODES = join(ROOT, "src/data/tts/episodes.json");

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const only = argv.find((a) => !a.startsWith("--"));

if (!existsSync(SPEC_DIR)) {
  console.error(`✗ No spec directory at ${SPEC_DIR}`);
  process.exit(1);
}

const nameOf = (b) => (b.letter ? `box ${b.letter}` : `"${String(b.label ?? "?").split("\n")[0]}"`);

const episodes = JSON.parse(readFileSync(EPISODES, "utf8"));
const byId = new Map(episodes.map((e) => [e.id, e]));

let built = 0;
let patched = 0;
let failed = 0;

for (const file of readdirSync(SPEC_DIR).sort()) {
  if (!file.endsWith(".json")) continue;
  // <id>.pending.json holds a re-lettered spec waiting on a re-synth — it is
  // not a plan of its own. apply-map-rewrite.mjs promotes it when the new audio
  // lands; until then building it would rename letters the live audio names.
  if (file.endsWith(".pending.json")) continue;
  const id = file.replace(/\.json$/, "");
  if (only && id !== only) continue;

  const spec = JSON.parse(readFileSync(join(SPEC_DIR, file), "utf8"));
  const letters = lettersOf(spec);
  if (letters.length !== new Set(letters).size) {
    console.error(`✗ ${id}: duplicate letter on the plan (${letters.join(" ")})`);
    failed++;
    continue;
  }

  // Overlapping boxes are the one drawing bug that is invisible in JSON and
  // obvious on screen — two rooms sharing pixels, or a caption printed across a
  // letter. Cheaper to catch here than by rendering 35 plans and looking.
  const boxes = spec.boxes ?? [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        console.log(`  ! ${id}: ${nameOf(a)} overlaps ${nameOf(b)}`);
      }
    }
  }
  if (spec.shell) {
    const s = spec.shell;
    for (const b of boxes) {
      const inside = b.x >= s.x && b.y >= s.y && b.x + b.w <= s.x + s.w && b.y + b.h <= s.y + s.h;
      const outside = b.x + b.w <= s.x || b.x >= s.x + s.w || b.y + b.h <= s.y || b.y >= s.y + s.h;
      if (!inside && !outside) console.log(`  ! ${id}: ${nameOf(b)} straddles the outline`);
    }
  }
  // Captions are centred on (x, y); treat them as a rough block.
  for (const n of spec.notes ?? []) {
    const halfW = Math.min(String(n.text).length, n.maxChars ?? 24) * (n.size ?? 12) * 0.28;
    const nb = { x: n.x - halfW, y: n.y - 9, w: halfW * 2, h: 18 };
    for (const b of boxes) {
      if (nb.x < b.x + b.w && b.x < nb.x + nb.w && nb.y < b.y + b.h && b.y < nb.y + nb.h) {
        console.log(`  ! ${id}: note "${n.text.slice(0, 22)}" sits on ${nameOf(b)}`);
      }
    }
  }
  if (spec.compass && spec.compass !== true) {
    const c = spec.compass;
    if (c.x + 10 > (spec.w ?? 620) || c.y - 14 < 0) console.log(`  ! ${id}: compass is clipped by the canvas edge`);
    for (const b of boxes) {
      if (c.x + 10 > b.x && b.x + b.w > c.x - 10 && c.y + 30 > b.y && b.y + b.h > c.y - 14) {
        console.log(`  ! ${id}: compass sits on ${nameOf(b)}`);
      }
    }
  }

  const svg = render(spec);
  if (!dryRun) {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(join(OUT_DIR, `${id}.svg`), svg);
  }
  built++;

  const episode = byId.get(id);
  if (!episode) {
    console.log(`  ${id}: plan built, no listening episode with that id (reading drill?)`);
    continue;
  }

  const drill = episode.drill;
  const group = drill.group;
  const items = group.items ?? [];

  // Every question must be keyed to a letter that is actually drawn.
  const key = spec.key ?? {};
  const missing = items.filter((it) => !key[String(it.number)]);
  if (missing.length) {
    console.error(`✗ ${id}: spec key has no letter for question(s) ${missing.map((m) => m.number).join(", ")}`);
    failed++;
    continue;
  }
  const undrawn = Object.entries(key).filter(([, L]) => !letters.includes(L));
  if (undrawn.length) {
    console.error(`✗ ${id}: key uses letter(s) not on the plan: ${undrawn.map(([q, L]) => `Q${q}=${L}`).join(", ")}`);
    failed++;
    continue;
  }
  const keyed = items.map((it) => key[String(it.number)]);
  if (new Set(keyed).size !== keyed.length) {
    console.error(`✗ ${id}: two questions share a position (${keyed.join(" ")})`);
    failed++;
    continue;
  }

  const last = letters[letters.length - 1];
  const range = group.range ?? [items[0]?.number, items[items.length - 1]?.number];

  group.imageUrl = `/drills/maps/${id}.svg`;
  // Bare positions. Option text that repeats the question's place name is the
  // answer key in plain sight — the renderer suppresses the pool for this type,
  // but the payload should not carry it either.
  group.choices = letters.map((L) => ({ label: L, text: L }));
  group.instructions =
    (spec.instructionLead ?? "Label the plan below.") +
    `\nWrite the correct letter, A–${last}, next to Questions ${range[0]}–${range[1]}.`;
  drill.answers = Object.fromEntries(items.map((it) => [String(it.number), key[String(it.number)]]));

  patched++;
  console.log(`  ${id}: ${letters.length} positions (A–${last}), key ${keyed.join(" ")}`);
}

if (!dryRun && patched) {
  writeFileSync(EPISODES, JSON.stringify(episodes, null, 2) + "\n");
}

console.log(
  `\n${built} plan(s) rendered, ${patched} drill(s) patched, ${failed} failed${dryRun ? " (dry run)" : ""}`,
);
if (failed) process.exit(1);
