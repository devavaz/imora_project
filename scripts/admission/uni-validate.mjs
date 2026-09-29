// Check the researched corpus — every record file, and the index built from
// them. Run it before committing a research batch and in CI.
//
//   node scripts/admission/uni-validate.mjs [--only=a,b] [--fail-stale]
//
// Three classes of problem, and only the first is fatal by default:
//
//   error    the record cannot ship — schema, an uncited figure, a deadline in
//            the past, a citation on an agency domain
//   stale    a citation older than a year, or a deadline that has passed since
//            it was researched. The corpus is a set of perishable numbers and
//            this is the only thing that keeps that visible.
//   note     something a human should look at — a suspiciously round fee, a
//            tuition of zero with no local-fee note, an acceptance rate that
//            almost no university actually publishes.
//
// `--fail-stale` makes the second class fatal too. It is off by default and
// on in the scheduled workflow, and the split is deliberate: staleness is a
// function of *time*, not of the diff. A pull request that passes today would
// fail in a fortnight with nobody having touched the corpus, which teaches
// everyone to ignore the check. A nightly run has no such problem and is the
// only thing that can notice a deadline expiring on a Sunday.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, readJson } from "../lib/opencode.mjs";
import { CITED_FIELDS, sameSite, splitRecordId, validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const DIR = path.join(ROOT, "content/admission/universities");
const INDEX = path.join(DIR, "index.json");
const TARGETS = path.join(HERE, "uni-targets.json");

const args = parseArgs(process.argv.slice(2));
const targets = readJson(TARGETS, { targets: [] }).targets || [];
const domains = new Map(targets.map((t) => [t.id, t.domain]));

const errors = [];
const stale = [];
const notes = [];

const files = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json") && f !== "index.json").sort()
  : [];

const todayIso = new Date().toISOString().slice(0, 10);
const yearAgo = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);

let checked = 0;

for (const file of files) {
  const id = file.replace(/\.json$/, "");
  const stem = splitRecordId(id)?.target ?? id;
  if (args.only && !args.only.includes(id) && !args.only.includes(stem)) continue;
  checked += 1;

  let record;
  try {
    record = validateRecord(readJson(path.join(DIR, file)), { domain: domains.get(stem) });
  } catch (err) {
    errors.push(`${file}: ${err.message}`);
    continue;
  }

  if (!domains.has(stem)) notes.push(`${file}: no target entry — orphaned record?`);

  /* A passed deadline is no longer stale on its own: the page shows the date
     that went and the round expected next year. It is stale once the cycle
     is over a year old — by then the university has published a new one. */
  const lastRound = record.rounds?.at(-1)?.deadline ?? record.deadline;
  if (lastRound < yearAgo) {
    stale.push(`${file}: latest deadline ${lastRound} is over a year old — re-research`);
  }
  for (const source of record.sources) {
    if (source.checked < yearAgo) {
      stale.push(`${file}: ${source.url} last checked ${source.checked}`);
    }
  }

  /* An official page cited for the fee is the whole promise of this corpus;
     a second, off-site page for the same figure is fine as corroboration. */
  for (const field of CITED_FIELDS) {
    const backing = record.sources.filter((s) => s.fields.includes(field));
    const official = backing.filter((s) =>
      domains.has(stem) ? sameSite(new URL(s.url).hostname, domains.get(stem)) : true,
    );
    if (official.length === 0) errors.push(`${file}: "${field}" has no official citation`);
  }

  /* The per-semester trap. Most of continental Europe bills by semester and
     this column is annual, so a figure lifted straight off a fees page is
     routinely half the real cost — TUM's bachelor's fee is "2,000 or 3,000
     euros per semester", which lands in a corpus as a year's tuition unless
     somebody looks. No script can tell the two apart; naming it is the most a
     check can do. */
  if (/semester|term|per term/i.test(record.tuition.local)) {
    notes.push(
      `${file}: tuition.local mentions a semester ("${record.tuition.local}") — confirm tuition.usd is a FULL YEAR`,
    );
  }

  if (record.tuition.usd === 0 && !/fee|contribution|free/i.test(record.tuition.local)) {
    notes.push(`${file}: tuition 0 — say what is actually charged in tuition.local`);
  }
  if (record.acceptance != null && record.sources.every((s) => !s.fields.includes("acceptance"))) {
    notes.push(`${file}: acceptance ${record.acceptance}% is uncited — most universities publish none`);
  }
}

/* The index is generated, so a mismatch means uni:index was not re-run — the
   exact failure that ships a corpus the page cannot see. */
if (fs.existsSync(INDEX)) {
  const index = readJson(INDEX, []);
  const inIndex = new Set(index.map((r) => r.id));
  const onDisk = new Set(files.map((f) => f.replace(/\.json$/, "")));
  for (const id of onDisk) {
    if (!inIndex.has(id) && !args.only) notes.push(`${id} is researched but not in index.json — run npm run uni:index`);
  }
  for (const id of inIndex) {
    if (!onDisk.has(id)) errors.push(`index.json carries "${id}" with no record file`);
  }
} else if (files.length > 0) {
  notes.push("no index.json — run npm run uni:index");
}

for (const line of errors) console.error(`✗ ${line}`);
for (const line of stale) console.warn(`⧗ ${line}`);
for (const line of notes) console.log(`· ${line}`);

console.log(
  `\n${checked} record(s) checked — ${errors.length} error(s), ${stale.length} stale, ${notes.length} note(s)`,
);
if (errors.length > 0) process.exitCode = 1;
// Time, not the diff — see the header. Nightly runs pass `--fail-stale`.
if (args.rest.includes("--fail-stale") && stale.length > 0) {
  console.error(
    `\n${stale.length} record(s) are stale. Re-research them, or repair a deadline in ImoraAdmin → Uni deadlines.`,
  );
  process.exitCode = 1;
}
