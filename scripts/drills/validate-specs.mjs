#!/usr/bin/env node
/**
 * Geometry guard for every diagram and map spec.
 *
 *   npm run drills:validate-specs                        # all 73 specs
 *   npm run drills:validate-specs -- greenhouse-effect   # one, by id or substring
 *   npm run drills:validate-specs -- --json
 *
 * Why this exists next to `drills:validate-visual`: that pass checks the drill
 * around the picture (an image exists, the letters match the answer key). It
 * never opens the coordinates, so 23 pointers shipped that landed on a sunlight
 * arrow, in empty canvas, or under a badge covering a given label — all fixed
 * by hand, all invisible to every other check we run. The arithmetic lives in
 * `scripts/lib/spec-geometry.mjs`; this file is the walk, the print and the
 * exit code.
 *
 * Exits 1 on any error so CI fails the way `drills:validate-keys` does. Warnings
 * are printed and do not fail: crowding and leader-line grazes are judgement
 * calls that sometimes read fine at the size a drawing is actually rendered.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

import { checkSpecGeometry } from "../lib/spec-geometry.mjs";

const ROOT = process.cwd();
const SPEC_DIRS = [
  join(ROOT, "src/data/drill-diagrams"),
  join(ROOT, "src/data/drill-maps"),
];

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const only = args.find((a) => !a.startsWith("--"));

/** Every `<dir>/<id>.json`, in a stable order, optionally narrowed to one spec. */
function specFiles() {
  const out = [];
  for (const dir of SPEC_DIRS) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith(".json")) continue;
      const id = file.replace(/\.json$/, "");
      if (only && id !== only && !id.includes(only)) continue;
      out.push({ id, path: join(dir, file) });
    }
  }
  return out;
}

const files = specFiles();
if (only && !files.length) {
  console.error(`No spec matches "${only}" in ${SPEC_DIRS.join(" or ")}`);
  process.exit(1);
}

const results = [];
for (const { id, path } of files) {
  let findings;
  try {
    findings = checkSpecGeometry(JSON.parse(readFileSync(path, "utf8")));
  } catch (e) {
    findings = [{ level: "error", code: "spec-unreadable", message: e.message }];
  }
  results.push({ id, path, findings });
}

const errors = results.reduce((a, r) => a + r.findings.filter((f) => f.level === "error").length, 0);
const warnings = results.reduce((a, r) => a + r.findings.filter((f) => f.level === "warn").length, 0);

if (asJson) {
  console.log(JSON.stringify({ specs: results.length, errors, warnings, results }, null, 2));
} else {
  for (const r of results) {
    if (!r.findings.length) {
      console.log(`✓ ${r.id}`);
      continue;
    }
    const mark = r.findings.some((f) => f.level === "error") ? "✗" : "~";
    console.log(`\n${mark} ${r.id}`);
    for (const f of r.findings) {
      console.log(`    ${f.level === "error" ? "error" : "warn "}  ${f.code.padEnd(18)} ${f.message}`);
    }
    console.log("");
  }
  const clean = results.length - results.filter((r) => r.findings.length).length;
  console.log(
    `\n── ${results.length} spec(s): ${clean} clean, ${errors} error(s), ${warnings} warning(s)`,
  );
}

process.exit(errors ? 1 : 0);
