/**
 * Every live field's job ids, as one JSON object.
 *
 * Coverage questions ("which jobs still have no answers?") span the catalogue,
 * and `dump-jobs.ts` costs a `tsx` start-up per field. This pays it once.
 *
 * Usage: npx tsx scripts/kasb/dump-all-jobs.ts > jobs.json
 */
import { fieldJobsBare, type FieldSlug } from "../../src/data/kasb/it";
import { LIVE_FIELDS } from "./plan.mjs";

const out: Record<string, string[]> = {};
for (const f of LIVE_FIELDS as FieldSlug[]) out[f] = fieldJobsBare(f).map((j) => j.id);
process.stdout.write(`${JSON.stringify(out)}\n`);
