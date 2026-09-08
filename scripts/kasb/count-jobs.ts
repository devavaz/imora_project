/**
 * How many jobs each live field has, as JSON.
 *
 * `dump-jobs.ts` answers that for one field and costs a `tsx` start-up; a
 * driver deciding which of fifty fields still needs work would pay it fifty
 * times to learn fifty integers. This pays it once.
 *
 * Usage: npx tsx scripts/kasb/count-jobs.ts > jobcounts.json
 */
import { fieldJobsBare, type FieldSlug } from "../../src/data/kasb/it";
import { LIVE_FIELDS } from "./plan.mjs";

const out: Record<string, number> = {};
for (const f of LIVE_FIELDS as FieldSlug[]) out[f] = fieldJobsBare(f).length;
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
