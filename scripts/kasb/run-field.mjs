// One field, end to end: research → write → cite → check.
//
// The four steps have to run in this order and each one refuses to start
// without the last one's output, so running them by hand is four commands
// where three of them are "the same again". This is the command to reach for;
// the individual scripts are for redoing one job.
//
//   npm run kasb:field -- it                       the whole field
//   npm run kasb:field -- it --only=qa-muhandis    one job, start to finish
//   npm run kasb:field -- it --force               redo everything
//   npm run kasb:field -- it --fallback            retry failures on the other CLI
//
// It stops at the first step that fails, because every later step reads the
// earlier one's file: writing answers from half a dossier produces prose that
// validates and is wrong.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, root } from "./plan.mjs";

const argv = process.argv.slice(2);
const { field } = parseArgs(argv);
if (!field) {
  console.error("usage: npm run kasb:field -- <field> [--only=…] [--force] [--fallback]");
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const STEPS = [
  ["gen-dossiers.mjs", "research"],
  ["gen-answers.mjs", "write"],
  ["gen-sources.mjs", "cite"],
  ["validate.mjs", "check"],
];

for (const [i, [script, label]] of STEPS.entries()) {
  console.log(`\n── ${label} ─────────────────────────────────────────`);
  // validate takes no generation flags; passing --force to it is harmless but
  // --fallback would read as a field name if the arg order ever changed.
  const args = script === "validate.mjs" ? [field] : argv;
  const res = spawnSync("node", [path.join(here, script), ...args], {
    cwd: root,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    const next = STEPS[i + 1]?.[1] ?? "the end";
    console.error(`\n${label} failed — stopping before ${next}`);
    process.exit(res.status ?? 1);
  }
}
console.log(`\nkasb/${field} is ready.`);
