/**
 * Validate the two *visual* drill types against the published task spec.
 *
 *   node scripts/drills/validate-visual.mjs            # everything
 *   node scripts/drills/validate-visual.mjs --listening
 *   node scripts/drills/validate-visual.mjs --reading
 *   node scripts/drills/validate-visual.mjs s2-art-gallery-map
 *   node scripts/drills/validate-visual.mjs --json      # machine-readable
 *
 * Why this exists as its own pass: validate-reading-drill.mjs checks the text
 * (answers in the passage, word limits, layout variety) and never looks at the
 * picture, so a map drill with no map at all scored a clean bill of health
 * while being literally unanswerable.
 *
 * The rules themselves live in scripts/lib/visual-rules.mjs, with a citation on
 * each — the get9admin Visuals console imports the same module, so the CLI and
 * the page someone actually eyeballs a plan in cannot disagree. This file is
 * only the file I/O and the printing.
 */

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { checkVisualDrill } from "../lib/visual-rules.mjs";
import { neonReadingDrillDocs } from "../lib/drill-corpus.mjs";

const ROOT = process.cwd();
const PUBLIC = join(ROOT, "public");
const EPISODES = join(ROOT, "src/data/tts/episodes.json");

const argv = process.argv.slice(2);
const only = argv.find((a) => !a.startsWith("--"));
const asJson = argv.includes("--json");
const wantListening = !argv.includes("--reading");
const wantReading = !argv.includes("--listening");

/**
 * The image has to exist where the app will look for it. resolveCambridgeAsset
 * rewrites every non-absolute path onto the R2 public domain as soon as
 * NEXT_PUBLIC_R2_PUBLIC_URL is set — which it is in .env.local too — so the
 * /public copy is never a runtime fallback. It is still the upload source of
 * truth (scripts/media/upload-cambridge-to-r2.mjs keys off public/), so a missing
 * file here means a missing object there.
 */
function imageResolves(url) {
  if (!url || !String(url).trim()) return false;
  if (/^https?:\/\//i.test(url)) return true;
  return existsSync(join(PUBLIC, String(url).replace(/^\/+/, "")));
}

const results = [];

if (wantListening && existsSync(EPISODES)) {
  for (const ep of JSON.parse(readFileSync(EPISODES, "utf8"))) {
    const type = ep.drill?.questionType ?? ep.drill?.group?.type;
    if (type !== "map_labeling" && type !== "diagram_labeling") continue;
    if (only && ep.id !== only) continue;
    const group = ep.drill.group ?? {};
    const url = group.imageUrl ?? ep.drill.listening?.mapImageUrl;
    results.push({
      id: ep.id,
      module: "listening",
      type,
      findings: checkVisualDrill(
        type,
        { group, answers: ep.drill.answers, transcript: ep.drill.listening?.transcript },
        { imageResolves: imageResolves(url) },
      ),
    });
  }
}

if (wantReading) {
  // The published reading drills — the only copy there is.
  for (const { id, doc: raw } of await neonReadingDrillDocs()) {
    const type = raw.question_type ?? raw.data?.group?.type;
    if (type !== "diagram_labeling" && type !== "map_labeling") continue;
    if (only && id !== only) continue;
    const group = raw.data?.group ?? {};
    results.push({
      id,
      module: "reading",
      type,
      findings: checkVisualDrill(
        type,
        { group, answers: raw.data?.answers },
        { imageResolves: imageResolves(group.imageUrl) },
      ),
    });
  }
}

const errors = results.reduce((n, r) => n + r.findings.filter((f) => f.level === "error").length, 0);
const warnings = results.reduce((n, r) => n + r.findings.filter((f) => f.level === "warn").length, 0);

if (asJson) {
  console.log(JSON.stringify({ checked: results.length, errors, warnings, results }, null, 2));
} else {
  for (const r of results) {
    if (!r.findings.length) continue;
    console.log(`\n${r.id}`);
    for (const f of r.findings) console.log(`  ${f.level.toUpperCase()}: ${f.message}`);
  }
  console.log(`\n${results.length} visual drill(s) checked — ${errors} error(s), ${warnings} warning(s)`);
  if (!errors) console.log("OK");
}

if (errors > 0) process.exit(1);
