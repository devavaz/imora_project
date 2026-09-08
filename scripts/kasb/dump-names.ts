/** Every field's job names, for the name-translation step. */
import { FIELDS, fieldJobsBare } from "../../src/data/kasb/it";
import { say } from "../../src/data/kasb/layout";

const out: Record<string, Record<string, string>> = {};
for (const f of FIELDS) {
  out[f.slug] = Object.fromEntries(
    fieldJobsBare(f.slug).map((j) => [j.id, say(j.name, "uz")]),
  );
}
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
