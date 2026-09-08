#!/usr/bin/env node
/**
 * Which jobs carry research, without opening any of it.
 *
 *   npm run kasb:gen-index
 *
 * `researchedJobIds` and `sourcedJobIds` answer a question about the corpus,
 * not a question in it — the quiz uses the first to prefer a plate it can
 * actually explain, and the map uses the second to light a plate up. Reading
 * them out of the corpora meant loading every dossier and citation list to
 * learn a set of ids, which is what kept all 17MB pinned into every kasb
 * route's chunk.
 *
 * This is the same shape as `cambridge:gen-index` and `bbc:gen-index`: a
 * generated file, rebuilt in `prebuild`, pinned by a test that re-derives it
 * from the corpora and fails on any difference.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KASB = join(ROOT, "src/data/kasb");

/** `{ <field>: [<jobId>, …] }`, ids sorted so the file is diff-stable. */
function idsByField(dir, pick) {
  const out = {};
  let names;
  try {
    names = readdirSync(join(KASB, dir)).filter((n) => n.endsWith(".json")).sort();
  } catch {
    return out;
  }
  for (const name of names) {
    const slug = name.replace(/\.json$/, "");
    const parsed = JSON.parse(readFileSync(join(KASB, dir, name), "utf8"));
    const ids = pick(parsed).sort();
    if (ids.length) out[slug] = ids;
  }
  return out;
}

export function buildResearchIndex() {
  return {
    researched: idsByField("content", (j) => Object.keys(j.jobs ?? {})),
    // Exactly what `sourcedIdsOf` counts: the distinct `jobId` a citation
    // points at. Not the key it is filed under — a source filed under one job
    // may name another, and the plate that lights up is the one it names.
    sourced: idsByField("sources", (j) => [
      ...new Set(
        Object.values(j.jobs ?? {})
          .flat()
          .map((s) => s?.jobId)
          .filter(Boolean),
      ),
    ]),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const index = buildResearchIndex();
  const path = join(KASB, "research-index.json");
  writeFileSync(path, `${JSON.stringify(index, null, 2)}\n`);
  const jobs = Object.values(index.researched).reduce((n, a) => n + a.length, 0);
  const sourced = Object.values(index.sourced).reduce((n, a) => n + a.length, 0);
  console.log(`✓ research-index.json — ${jobs} researched, ${sourced} sourced`);
}
