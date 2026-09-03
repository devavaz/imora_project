// Translate the field catalogue into English for the hub's language switch.
//
// This is the one step in the pipeline that is **translation, not research**,
// and it is separated for that reason. A field's label, title, description and
// blurb are editorial copy someone already wrote in Uzbek; there is nothing to
// verify against a register, and sending them through the dossier machinery
// would invite the model to "improve" claims that were a deliberate choice.
// So the instruction here is narrow: same claim, same length, same restraint,
// in English.
//
// It exists because the switch on the hub has to be honest. A control that
// changes the panel three clicks later but leaves the fifty cards under it in
// Uzbek is a control that looks broken, and the reader who most wants it is
// exactly the reader who will notice.
//
// Usage:
//   node scripts/kasb/gen-field-copy.mjs [--force] [--dry-run] [--only=it,moliya]
import path from "node:path";

import { cliName, runCliWithFallback } from "./cli.mjs";
import { extractJson, parseArgs, readJson, root, writeJson } from "./plan.mjs";
import { execFileSync } from "node:child_process";

const TIMEOUT_MS = Number(process.env.KASB_FIELDCOPY_TIMEOUT_MS) || 600_000;
const OUT = path.join(root, "src/data/kasb/fields.en.json");
/** Small enough that the model holds the whole batch's register in its head. */
const BATCH = 10;

const { only, force, dryRun, fallback } = parseArgs(process.argv.slice(2));

const fields = JSON.parse(
  execFileSync("npx", ["tsx", "scripts/kasb/dump-fields.ts"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  }),
);

function promptFor(batch) {
  return `Translate the Uzbek copy for these career-map fields into English. Return JSON and nothing else.

THE READER is an Uzbek 16-to-19-year-old who is studying for IELTS and is reading the English
version of this page partly as reading practice. Aim at B1-B2: clear and specific, never
simplified into vagueness.

Return exactly:
{
  "<slug>": { "label": "...", "title": "...", "description": "...", "blurb": "..." },
  …one entry per field below
}

WHAT EACH FIELD IS
- "label": the field's name on a card and in the sidebar. One or two words. Several are already
  English or international words ("IT", "Marketing", "Dizayn" -> "Design") — use the normal
  English name, not a transliteration of the Uzbek spelling.
- "title": the page's H1, a question-shaped statement. Keep it a statement about what jobs exist
  in this field, the same shape as the Uzbek.
- "description": the paragraph under the H1. Keep the same three moves the Uzbek makes — how many
  jobs, what is at the bottom of the map and what is at the top, and what the colour means.
- "blurb": one sentence on the hub card. Same claim, same length, same restraint.

RULES
- Translate the claim, do not change it. If the Uzbek says sixteen jobs, the English says sixteen.
  Never add a claim the Uzbek does not make, and never drop one it does.
- Keep the tone flat and factual. No marketing, no exclamation marks, no "exciting", no
  "rewarding", no second-person encouragement the Uzbek does not have.
- Numbers written as words in Uzbek ("Oʻn olti ta") become digits in English ("Sixteen" -> use the
  digit form the sentence reads best with, but keep the value identical).
- "qabul davlatlari" means the destination countries this product publishes admission packages
  for. Render it as "destination countries", not "admission countries".
- Keep it tight: the description is one paragraph, the blurb one sentence.

Output the JSON object only — no fence, no preamble.

THE FIELDS:
${JSON.stringify(batch, null, 2)}`;
}

const out = readJson(OUT, {});
const todo = fields.filter(
  (f) => (!only || only.has(f.slug)) && (force || !out[f.slug]),
);

if (!todo.length) {
  console.log("nothing to translate (use --force to redo)");
  process.exit(0);
}
console.log(`Translating ${todo.length} field(s) via ${cliName()}…`);

let changed = 0;
for (let i = 0; i < todo.length; i += BATCH) {
  const batch = todo.slice(i, i + BATCH);
  const label = `[${i + 1}-${Math.min(i + BATCH, todo.length)}/${todo.length}]`;
  let parsed;
  try {
    const { text } = runCliWithFallback(promptFor(batch), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    parsed = extractJson(text);
  } catch (err) {
    console.error(`${label} — FAILED: ${err.code || err.message}`);
    continue;
  }
  if (!parsed) {
    console.error(`${label} — output did not parse`);
    continue;
  }
  for (const f of batch) {
    const v = parsed[f.slug];
    const entry = {
      label: String(v?.label || "").trim(),
      title: String(v?.title || "").trim(),
      description: String(v?.description || "").trim(),
      blurb: String(v?.blurb || "").trim(),
    };
    if (!entry.label || !entry.title || !entry.description || !entry.blurb) {
      console.error(`  ${f.slug} — incomplete, skipped`);
      continue;
    }
    out[f.slug] = entry;
    changed++;
  }
  console.log(`${label} — ok`);
}

if (!changed) {
  console.log("no changes");
} else if (dryRun) {
  console.log(`dry run — ${changed} field(s) would change`);
} else {
  // Catalogue order, so the file diffs cleanly when one field is redone.
  const ordered = {};
  for (const f of fields) if (out[f.slug]) ordered[f.slug] = out[f.slug];
  writeJson(OUT, ordered);
  console.log(`wrote src/data/kasb/fields.en.json — ${changed} field(s)`);
}
