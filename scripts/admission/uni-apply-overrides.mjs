// Fold hand-set deadlines back into the corpus, then drop the rows.
//
//   node scripts/admission/uni-apply-overrides.mjs [--dry-run] [--only=a,b]
//
// ## Why this exists
//
// `content/README.md` rule 1 is "one home per content type", and it names the
// failure it is guarding against: the reading drills grew 256 files beside
// 1,008 rows, 233 of the files were stale behind admin edits, and an audit
// that read the files gave the wrong answer about the product.
//
// The deadline override is a deliberate second home for exactly one field —
// legitimate under the same rule, which sends anything "edited at runtime
// through an admin screen" to Neon, because a deadline expires on its own and
// waiting for a deploy to fix one is not an option. But a second home is only
// safe while it is *temporary*. This is the drain: every override becomes an
// edit to the record file it belongs to, and the row goes away.
//
// Run it before a research pass, or whenever the console has collected a few.
// After it, `content/admission/universities/` is once again the whole truth.
//
// The write goes through `validateRecord` with the university's own domain, so
// a record cannot be repaired into a state the research pipeline would reject.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, readJson } from "../lib/opencode.mjs";
import { validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const DIR = path.join(ROOT, "content/admission/universities");
const TARGETS = path.join(HERE, "uni-targets.json");

const args = parseArgs(process.argv.slice(2));
const dry = args.dryRun;
const only = args.only ? new Set(args.only) : null;

const domains = new Map(
  (readJson(TARGETS, { targets: [] }).targets || []).map((t) => [t.id, t.domain]),
);

/** The record id is `<target>-ba` / `<target>-ma`; the domain is the target's. */
function domainFor(id) {
  const base = id.replace(/-(ba|ma)$/, "");
  return domains.get(base) ?? null;
}

async function main() {
  // Imported here rather than at the top: this script is the only thing in the
  // admission folder that needs a database, and a missing DATABASE_URL should
  // fail with a sentence rather than at import time.
  if (!process.env.DATABASE_URL) {
    const env = path.join(ROOT, ".env.local");
    if (fs.existsSync(env)) {
      for (const line of fs.readFileSync(env, "utf8").split("\n")) {
        const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set — nothing to read overrides from.");
    process.exitCode = 1;
    return;
  }

  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);

  const rows = await sql.query(
    "select id, data from documents where collection = $1 order by id",
    ["university_deadlines"],
  );

  if (rows.length === 0) {
    console.log("No pending deadline overrides — the corpus is already the whole truth.");
    return;
  }

  const applied = [];
  const skipped = [];

  for (const row of rows) {
    const id = row.id;
    if (only && !only.has(id)) continue;

    const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    const file = path.join(DIR, `${id}.json`);
    if (!fs.existsSync(file)) {
      skipped.push(`${id}: no record file — the override outlived its university`);
      continue;
    }

    const record = readJson(file, null);
    if (!record) {
      skipped.push(`${id}: record file could not be parsed`);
      continue;
    }

    if (record.deadline === data.deadline) {
      // Already folded in — a previous run, or a research pass that happened
      // to land on the same date. Dropping the row is the whole job.
      applied.push({ id, from: record.deadline, to: data.deadline, noop: true });
      continue;
    }

    const next = {
      ...record,
      deadline: data.deadline,
      // Same swap the reader sees: the citation moves with the date rather
      // than joining it, so the Sources list never points at a page showing a
      // different deadline. `lib/admission/university-deadline.ts` is the
      // runtime half of this rule.
      sources: [
        ...(record.sources ?? [])
          .map((s) => ({ ...s, fields: s.fields.filter((f) => f !== "deadline") }))
          .filter((s) => s.fields.length > 0),
        {
          fields: ["deadline"],
          title: "Application deadline",
          url: data.sourceUrl,
          checked: new Date(data.updatedAt || Date.now()).toISOString().slice(0, 10),
        },
      ],
    };

    try {
      validateRecord(next, { domain: domainFor(id) });
    } catch (e) {
      skipped.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }

    if (!dry) fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    applied.push({ id, from: record.deadline, to: data.deadline, noop: false });
  }

  for (const a of applied) {
    console.log(
      `${dry ? "would apply" : "applied"} ${a.id}: ${a.from} → ${a.to}${a.noop ? " (already in the file)" : ""}`,
    );
  }
  for (const s of skipped) console.error(`✗ ${s}`);

  if (!dry && applied.length > 0) {
    // Only the rows that actually landed. A skipped override stays pending so
    // the next run — or a human — still sees it; silently dropping one would
    // lose the correction and leave the expired date in the file.
    await sql.query("delete from documents where collection = $1 and id = any($2)", [
      "university_deadlines",
      applied.map((a) => a.id),
    ]);
  }

  console.log(
    `\n${applied.length} applied, ${skipped.length} skipped${dry ? " (dry run — nothing written, nothing deleted)" : ""}`,
  );
  if (!dry && applied.some((a) => !a.noop)) {
    console.log("Next: npm run uni:index && npm run uni:validate");
  }
  if (skipped.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
