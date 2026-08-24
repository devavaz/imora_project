/**
 * Re-letter a plan in reading order and re-derive the key.
 *
 *   node scripts/drills/relabel-plans.mjs           # write <id>.pending.json specs
 *   node scripts/drills/relabel-plans.mjs --check
 *
 * Only for the drills whose audio currently dictates the letter. While the
 * recording says "that's marked A", the letters on the plan are pinned to what
 * the speaker says, and the key comes out alphabetical — guessable without
 * listening. Once the rewritten narration in src/data/tts/scripts-pending/
 * has been synthesised, the letters are free again.
 *
 * The new assignment is not a shuffle. On a real paper the letters run in
 * reading order across the plan while the questions run in the order the
 * recording visits them, and the key scrambles because those two orders differ
 * — UCLES's library plan letters A–I across the drawing and keys H G D B F.
 * Reproducing that mechanism gives a key that is scrambled for a reason, and
 * stays sensible to anyone who looks at the drawing.
 *
 * Writes src/data/drill-maps/<id>.pending.json (the re-lettered spec) and puts
 * the matching key into the pending script's drill.answers, so synth and
 * build-maps agree the moment the swap happens. Nothing live is touched:
 * scripts/drills/apply-map-rewrite.mjs does the swap after re-synth.
 */

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SPEC_DIR = join(ROOT, "src/data/drill-maps");
const PENDING_SCRIPTS = join(ROOT, "src/data/tts/scripts-pending");
const EPISODES = join(ROOT, "src/data/tts/episodes.json");

const checkOnly = process.argv.includes("--check");

const episodes = JSON.parse(readFileSync(EPISODES, "utf8"));
const byId = new Map(episodes.map((e) => [e.id, e]));

/** Every lettered thing on the drawing, with the point it marks. */
function lettered(spec) {
  const out = [];
  for (const b of spec.boxes ?? []) {
    if (b.letter) out.push({ ref: b, letter: b.letter, x: b.x + b.w / 2, y: b.y + b.h / 2 });
  }
  for (const c of spec.callouts ?? []) {
    if (/^[A-J]$/.test(String(c.n))) out.push({ ref: c, letter: String(c.n), x: c.to[0], y: c.to[1] });
  }
  return out;
}

let written = 0;

// Drills with a rewritten script waiting are exactly the ones to re-letter.
const pending = existsSync(PENDING_SCRIPTS)
  ? readdirSync(PENDING_SCRIPTS).filter((f) => f.endsWith(".json")).sort()
  : [];

for (const file of pending) {
  const id = file.replace(/\.json$/, "");
  const specPath = join(SPEC_DIR, `${id}.json`);
  if (!existsSync(specPath)) {
    console.log(`  ${id}: no plan spec — skipped`);
    continue;
  }
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  const marks = lettered(spec);
  if (!marks.length) {
    console.log(`  ${id}: nothing lettered — skipped`);
    continue;
  }

  // Reading order: banded top-to-bottom, then left-to-right inside a band, so
  // two rooms roughly level with each other letter left-then-right.
  //
  // `letterOrder: "clockwise"` is the other convention site maps use — lettering
  // round the site from the entrance. It exists because a couple of recordings
  // happen to tour the site in reading order, and then the two orders coincide
  // and the key comes out alphabetical again. Both orders are authentic; pick
  // whichever one does not line up with the route the speaker takes.
  const band = 60;
  const cx = marks.reduce((s, m) => s + m.x, 0) / marks.length;
  const cy = marks.reduce((s, m) => s + m.y, 0) / marks.length;
  const order =
    spec.letterOrder === "clockwise"
      ? [...marks].sort(
          (a, b) =>
            (Math.atan2(a.y - cy, a.x - cx) + Math.PI * 2.5) % (Math.PI * 2) -
            ((Math.atan2(b.y - cy, b.x - cx) + Math.PI * 2.5) % (Math.PI * 2)),
        )
      : [...marks].sort(
          (a, b) => Math.round(a.y / band) - Math.round(b.y / band) || a.x - b.x,
        );
  const alphabet = marks.map((m) => m.letter).sort();
  const remap = new Map();
  order.forEach((m, i) => remap.set(m.letter, alphabet[i]));

  const episode = byId.get(id);
  const items = episode?.drill?.group?.items ?? [];
  const oldKey = spec.key ?? {};
  const newKey = Object.fromEntries(
    Object.entries(oldKey).map(([q, L]) => [q, remap.get(L) ?? L]),
  );
  const seq = items.map((it) => newKey[String(it.number)]);
  const monotonic = seq.every((k, i) => i === 0 || k > seq[i - 1]);

  console.log(
    `  ${id}: ${Object.values(oldKey).join("")} → ${seq.join(" ")}${monotonic ? "  ! still in order" : ""}`,
  );

  if (checkOnly) continue;

  // Apply the remap to the drawing itself.
  for (const m of marks) {
    const next = remap.get(m.letter);
    if (m.ref.letter !== undefined) m.ref.letter = next;
    else m.ref.n = next;
  }
  spec.key = newKey;
  writeFileSync(join(SPEC_DIR, `${id}.pending.json`), JSON.stringify(spec, null, 2) + "\n");

  // The script's answers are copied from the new key, not remapped through it.
  // Remapping assumes the script and the plan already agreed on which letter
  // marks which spot, and they need not: a plan re-keyed earlier (canal-lock)
  // had drifted from the letters its old audio spoke, so remapping produced two
  // different keys for one drill. The plan is the authority — the letter is
  // whatever is drawn at that position.
  const scriptPath = join(PENDING_SCRIPTS, `${id}.json`);
  const script = JSON.parse(readFileSync(scriptPath, "utf8"));
  if (script.drill) {
    script.drill.answers = { ...newKey };
    writeFileSync(scriptPath, JSON.stringify(script, null, 2) + "\n");
  }
  written++;
}

console.log(`\n${written} re-lettered spec(s) written${checkOnly ? " (check only)" : ""}`);
