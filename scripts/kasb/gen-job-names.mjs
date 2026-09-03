// Translate the plate names on every career map into English.
//
// Sibling of `gen-field-copy.mjs`, and separate from the research pipeline for
// the same reason it is: a job title is editorial copy someone wrote in Uzbek
// next to the coordinates that place its plate. There is nothing to verify
// against a register — "Frontend dasturchi" is "Frontend developer" — and
// sending a title through the dossier machinery would invite the model to
// rename the job.
//
// It exists because the switch on the hub has to be honest all the way down.
// The panel behind a plate has been bilingual since the switch shipped; the
// plate itself was not, so a reader who picked English got a translated answer
// under an untranslated title, on a board of sixteen untranslated names.
//
// Output is `src/data/kasb/jobs.en.json`, laid over the maps by `job-copy.ts`.
// Names are never written back into the field module: generated copy stays out
// of the hand-edited source a human moves plates in.
//
// Usage:
//   node scripts/kasb/gen-job-names.mjs [--force] [--dry-run] [--only=it,moliya]
import path from "node:path";
import { execFileSync } from "node:child_process";

import { cliName, runCliWithFallback } from "./cli.mjs";
import { extractJson, parseArgs, readJson, root, writeJson } from "./plan.mjs";

const TIMEOUT_MS = Number(process.env.KASB_JOBNAMES_TIMEOUT_MS) || 600_000;
const OUT = path.join(root, "src/data/kasb/jobs.en.json");

const { only, force, dryRun, fallback } = parseArgs(process.argv.slice(2));

/** Every field's plate names, straight from the maps the app reads. */
const names = JSON.parse(
  execFileSync("npx", ["tsx", "scripts/kasb/dump-names.ts"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  }),
);

function promptFor(slug, jobs) {
  return `Translate these Uzbek job titles into English. Return JSON and nothing else.

CONTEXT: they are the plates on a career map for the "${slug}" field, read by an Uzbek
16-to-19-year-old who is studying for IELTS and has switched the page to English.

Return exactly:
{ "<job id>": "<English title>", …one entry per job below }

RULES
- Give the job its ordinary English name, the one a vacancy would be posted under. Not a
  transliteration of the Uzbek spelling: "Moliyaviy analitik" is "Financial analyst", not
  "Moliyaviy analyst".
- Many titles are already English or international ("QA tester", "DevOps muhandis"). Keep the
  English half as it stands and translate only what is Uzbek.
- Same seniority, same specialism. "Katta" is Senior, "Bosh" is Chief or Head of, "Yordamchisi"
  is assistant, "Stajyor" is intern or trainee. Do not promote or demote a job.
- "Xorij" / "chet el" means the job is done abroad. Render it as the job plus ", abroad" or
  "abroad", not as "foreign".
- Keep it short. These are plates about 150px wide — three words is long, five is too many.
- Do not invent a specialism the Uzbek does not name, and do not drop one it does.

Output the JSON object only — no fence, no preamble.

THE JOBS:
${JSON.stringify(jobs, null, 2)}`;
}

const out = readJson(OUT, {});
const slugs = Object.keys(names).filter((s) => !only || only.has(s));

let changed = 0;
for (const slug of slugs) {
  const todo = Object.fromEntries(
    Object.entries(names[slug]).filter(([id]) => force || !out[slug]?.[id]),
  );
  if (!Object.keys(todo).length) continue;

  let parsed;
  try {
    const { text } = runCliWithFallback(promptFor(slug, todo), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    parsed = extractJson(text);
  } catch (err) {
    console.error(`${slug} — FAILED: ${err.code || err.message}`);
    continue;
  }
  if (!parsed) {
    console.error(`${slug} — output did not parse`);
    continue;
  }

  out[slug] ??= {};
  for (const id of Object.keys(todo)) {
    const name = String(parsed[id] || "").trim();
    if (!name) {
      console.error(`  ${slug}/${id} — missing, skipped`);
      continue;
    }
    // The digraph is the giveaway that nothing was translated at all.
    if (/[oOgG][ʻʼ'’]/u.test(name)) {
      console.error(`  ${slug}/${id} — still Uzbek ("${name}"), skipped`);
      continue;
    }
    out[slug][id] = name;
    changed++;
  }
  console.log(`${slug} — ok (${Object.keys(todo).length} name(s), via ${cliName()})`);
}

if (!changed) {
  console.log("nothing to translate (use --force to redo)");
} else if (dryRun) {
  console.log(`dry run — ${changed} name(s) would change`);
} else {
  // Map order, so the file diffs cleanly when one field is redone.
  const ordered = {};
  for (const slug of Object.keys(names)) {
    if (!out[slug]) continue;
    ordered[slug] = {};
    for (const id of Object.keys(names[slug])) {
      if (out[slug][id]) ordered[slug][id] = out[slug][id];
    }
  }
  writeJson(OUT, ordered);
  console.log(`wrote src/data/kasb/jobs.en.json — ${changed} name(s)`);
}
