/**
 * Dump a field's map as JSON so the .mjs pipeline can read it.
 *
 * The maps are TypeScript modules with computed geometry (`colX`, `priced`),
 * so there is no way to read them from plain node without either running tsc
 * or re-implementing the layout maths in the script — and a second copy of the
 * pricing table is exactly the drift this repo keeps testing against. So the
 * scripts shell out to `tsx` once per run and read the real thing.
 *
 * Usage: npx tsx scripts/kasb/dump-jobs.ts <field>
 */
import { fieldEdges, fieldJobs, findField, type FieldSlug } from "../../src/data/kasb/it";

const slug = process.argv[2] as FieldSlug;
const field = findField(slug);
if (!field) {
  console.error(`unknown field: ${slug}`);
  process.exit(1);
}

const jobs = fieldJobs(slug).map((j) => ({
  id: j.id,
  name: j.name,
  kind: j.kind,
  degree: j.degree,
  band: j.y,
  firms: j.firms,
  // The hand-authored Uzbek, so the researcher can see what the map already
  // claims and either confirm it or say plainly that it is wrong.
  authored: {
    day: typeof j.day === "string" ? j.day : j.day.uz,
    need: typeof j.need === "string" ? j.need : j.need.uz,
    fromUz: typeof j.fromUz === "string" ? j.fromUz : j.fromUz.uz,
    englishNote:
      typeof j.englishNote === "string" ? j.englishNote : j.englishNote.uz,
    time: typeof j.time === "string" ? j.time : j.time.uz,
  },
}));

process.stdout.write(
  `${JSON.stringify({ field, jobs, edges: fieldEdges(slug) }, null, 2)}\n`,
);
