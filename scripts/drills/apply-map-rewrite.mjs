/**
 * Promote a rewritten map drill once its new audio has been synthesised.
 *
 *   node scripts/drills/apply-map-rewrite.mjs <id>
 *   node scripts/drills/apply-map-rewrite.mjs --all
 *   node scripts/drills/apply-map-rewrite.mjs <id> --dry-run
 *
 * Ten map drills narrate their own key ("the ticket office, which is marked
 * with the letter C"), which is the one thing the published task description
 * never does — the UCLES tapescript names no letter, because locating the place
 * from the description *is* the task. Fixing that means new audio, so the work
 * sits in two staging areas until someone chooses to spend the TTS credits:
 *
 *   src/data/tts/scripts-pending/<id>.json   rewritten narration + new key
 *   src/data/drill-maps/<id>.pending.json    plan re-lettered in reading order
 *
 * Order matters. The staged files must be in place *before* synth, because
 * scripts/tts/synth.mjs reads the script and writes the episode (transcript and
 * drill included) into the manifest itself:
 *
 *   node scripts/drills/apply-map-rewrite.mjs <id>      # promote both files
 *   npm run tts:synth -- --script=<id> --provider=<the episode's ttsProvider>
 *   npm run drills:build-maps -- <id>                   # re-key from the new plan
 *   npm run r2:upload:drills                            # push the redrawn plan
 *   npm run drills:validate-visual -- <id>
 *
 * Until a drill is promoted its live audio, transcript and key stay consistent
 * with each other — a drill mid-migration is never served in a broken state.
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SPEC_DIR = join(ROOT, "src/data/drill-maps");
const SCRIPTS = join(ROOT, "src/data/tts/scripts");
const PENDING_SCRIPTS = join(ROOT, "src/data/tts/scripts-pending");
const EPISODES = join(ROOT, "src/data/tts/episodes.json");

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const all = argv.includes("--all");
const only = argv.find((a) => !a.startsWith("--"));

if (!all && !only) {
  console.error("Usage: apply-map-rewrite.mjs <id> | --all   [--dry-run]");
  process.exit(1);
}

const ids = all
  ? readdirSync(PENDING_SCRIPTS)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort()
  : [only];

const episodes = JSON.parse(readFileSync(EPISODES, "utf8"));
const providerOf = new Map(episodes.map((e) => [e.id, e.ttsProvider ?? "gemini"]));

let done = 0;
for (const id of ids) {
  const pendingScript = join(PENDING_SCRIPTS, `${id}.json`);
  const pendingSpec = join(SPEC_DIR, `${id}.pending.json`);
  if (!existsSync(pendingScript)) {
    console.error(`✗ ${id}: nothing staged at ${pendingScript}`);
    continue;
  }

  const script = JSON.parse(readFileSync(pendingScript, "utf8"));
  // Any bare capital A–J is a label being read aloud, however it is phrased —
  // "marked A", "Building D", "area D", "Letter D represents". A narrow regex
  // let "Building D has interactive displays" through once already, so this
  // checks for the letter itself and excuses only the pronoun "I" and the
  // article "A".
  const spoken = [];
  for (const turn of script.turns) {
    for (const m of String(turn.text).matchAll(/\b([A-J])\b(?![a-z'\u2019])/g)) {
      if (m[1] === "I") continue;
      if (m[1] === "A" && /^A\s+[a-z]/.test(turn.text.slice(m.index))) continue;
      spoken.push(turn.text.slice(Math.max(0, m.index - 30), m.index + 12));
    }
  }
  if (spoken.length) {
    console.error(`✗ ${id}: staged script still reads a letter aloud — not promoting`);
    for (const s of spoken.slice(0, 3)) console.error(`    …${s}…`);
    continue;
  }

  console.log(`${id}`);
  console.log(`  script → src/data/tts/scripts/${id}.json`);
  if (existsSync(pendingSpec)) console.log(`  plan   → src/data/drill-maps/${id}.json`);
  console.log(`  then:  npm run tts:synth -- --script=${id} --provider=${providerOf.get(id) ?? "gemini"}`);

  if (dryRun) continue;

  writeFileSync(join(SCRIPTS, `${id}.json`), JSON.stringify(script, null, 2) + "\n");
  unlinkSync(pendingScript);
  if (existsSync(pendingSpec)) renameSync(pendingSpec, join(SPEC_DIR, `${id}.json`));
  done++;
}

console.log(
  `\n${done} drill(s) promoted${dryRun ? " (dry run — nothing moved)" : ""}.` +
    (done ? " Run tts:synth for each, then drills:build-maps and r2:upload:drills." : ""),
);
