/**
 * Every drill, from where it actually lives.
 *
 * Two stores, and each holds something different:
 *
 *  - the Neon `drills` collection — **the reading drills.** The only copy the
 *    product serves and the only copy any tool judges. 1,008 rows and counting.
 *  - `content/tts/episodes/` — the listening corpus, one file per episode, read at
 *    runtime, so an edit here is live.
 *
 * There used to be a third: `src/data/reading-drills/*.json`, 256 "authoring
 * files" for a quarter of the rows. Measuring the files instead of the rows
 * gave the wrong answer about the product (`matching_sentence_endings` looked
 * flat across the files and was badly skewed live), `rebalance-keys` had to
 * mirror every fix back into a file or the next `--overwrite` seed would undo
 * it, and 233 of the files had quietly gone stale behind admin edits to the
 * rows. So the files are gone. A reading drill is authored as a **draft** in
 * `.tmp/reading-drills/<id>.json` (gitignored scratch), validated there
 * against the live corpus, and published to Neon by `cambridge:seed-reading`,
 * which deletes the draft on success — after that the row is the only copy.
 *
 * `origin` says where a drill came from so a writer can put it back.
 */
import { readFileSync, readdirSync, existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { EPISODES_DIR, loadEpisodes } from "./tts-episodes.mjs";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Where a reading drill sits between being generated and being published. */
export const READING_DRAFTS_DIR = join(ROOT, ".tmp/reading-drills");

export function draftPath(id) {
  return join(READING_DRAFTS_DIR, `${id}.json`);
}

export function ensureDraftsDir() {
  mkdirSync(READING_DRAFTS_DIR, { recursive: true });
  return READING_DRAFTS_DIR;
}

/** .env then .env.local, first wins — same order as the other scripts. */
export function loadEnv() {
  for (const f of [".env", ".env.local"]) {
    try {
      for (const line of readFileSync(join(ROOT, f), "utf8").split("\n")) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const i = t.indexOf("=");
        if (i < 0) continue;
        const k = t.slice(0, i).trim();
        let v = t.slice(i + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (process.env[k] === undefined) process.env[k] = v;
      }
    } catch { /* optional */ }
  }
}

/** One unpublished draft, or null. */
export function readDraft(id) {
  const path = draftPath(id);
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  return { id, origin: "draft", path, doc: JSON.parse(text) };
}

export function deleteDraft(id) {
  const path = draftPath(id);
  if (existsSync(path)) unlinkSync(path);
}

/** Every unpublished draft on this machine. */
export function draftReadingDrills() {
  if (!existsSync(READING_DRAFTS_DIR)) return [];
  return readdirSync(READING_DRAFTS_DIR)
    .filter((f) => f.endsWith(".json") && !f.startsWith("__"))
    .map((f) => readDraft(f.replace(/\.json$/, "")))
    .filter((d) => d?.doc?.data?.group)
    .map((d) => ({ ...d, skill: "reading", group: d.doc.data.group, answers: d.doc.data.answers ?? {} }));
}

export function listeningDrills() {
  if (!existsSync(EPISODES_DIR)) return [];
  // One array over every episode file. Units share it, so a caller that
  // mutates several and writes once (`rebalance-keys`) still writes once.
  const raw = loadEpisodes();
  return raw
    .filter((e) => e.drill?.group)
    .map((e) => ({
      id: e.id,
      skill: "listening",
      origin: "episodes",
      path: EPISODES_DIR,
      doc: raw,
      group: e.drill.group,
      answers: e.drill.answers ?? {},
    }));
}

async function sqlClient() {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set — cannot read the live drills");
  const { neon } = await import("@neondatabase/serverless");
  return neon(url);
}

/**
 * The live reading drills, group and answers only. One query rather than the
 * document store so only the fields a key or layout judgement needs cross the
 * wire — the passages are megabytes and none of that needs them.
 */
export async function neonReadingDrills() {
  const sql = await sqlClient();
  const rows = await sql`
    SELECT id AS row_id,
           COALESCE(NULLIF(data ->> 'id', ''), id) AS id,
           data -> 'data' -> 'group'   AS grp,
           data -> 'data' -> 'answers' AS answers
      FROM documents
     WHERE collection = 'drills'`;
  return rows
    .filter((r) => r.grp)
    .map((r) => ({
      id: r.id,
      rowId: r.row_id,
      skill: "reading",
      origin: "neon",
      group: r.grp,
      answers: r.answers ?? {},
    }));
}

/**
 * The live reading drills in full — passage included — for tools that patch
 * a row or compare passages. `doc` is the same shape a draft file has.
 *
 * `DRILL_CORPUS_CACHE` points at a JSON snapshot of this query. It exists for
 * one caller: `audit-corpus` runs the per-drill validator over all 1,038 rows,
 * and the validator loads the whole corpus on every run to compare a drill
 * against its peers. A thousand round trips for a thousand identical answers
 * is the difference between a sweep somebody runs and one nobody does — and a
 * sweep nobody runs is why 52 unanswerable drills sat in the corpus. The
 * snapshot is written on the first miss and read thereafter; unset the
 * variable and nothing changes.
 */
export async function neonReadingDrillDocs() {
  const cache = process.env.DRILL_CORPUS_CACHE;
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const sql = await sqlClient();
  const rows = await sql`SELECT id AS row_id, data FROM documents WHERE collection = 'drills'`;
  const docs = rows
    .filter((r) => r.data?.data?.group)
    .map((r) => ({
      id: r.data.id ?? r.row_id,
      rowId: r.row_id,
      skill: "reading",
      origin: "neon",
      doc: r.data,
      group: r.data.data.group,
      answers: r.data.data.answers ?? {},
    }));
  if (cache) {
    mkdirSync(dirname(cache), { recursive: true });
    writeFileSync(cache, JSON.stringify(docs));
  }
  return docs;
}

/** One live drill by id (document id first, then the `id` field), or null. */
export async function neonReadingDrill(id) {
  const sql = await sqlClient();
  const rows = await sql`
    SELECT id AS row_id, data FROM documents
     WHERE collection = 'drills' AND (id = ${id} OR data ->> 'id' = ${id})
     LIMIT 1`;
  const r = rows[0];
  if (!r) return null;
  return { id: r.data.id ?? r.row_id, rowId: r.row_id, origin: "neon", doc: r.data, group: r.data.data?.group, answers: r.data.data?.answers ?? {} };
}

/**
 * Write a group + answers back to one Neon row.
 *
 * `jsonb_set` twice rather than rewriting `data`: the row also holds the
 * passage, the difficulty and the source, and none of that is ours to resend.
 */
export async function writeNeonDrill(rowId, group, answers) {
  await patchNeonDrill(rowId, [["{data,group}", group], ["{data,answers}", answers]]);
}

/**
 * Set specific paths inside one row's `data`, leaving everything else as the
 * database holds it. `paths` is `[[jsonbPath, value], ...]`, e.g.
 * `[["{data,group,imageUrl}", url]]`. Each path is set in turn in one
 * statement, so a concurrent admin edit to another field is never overwritten.
 */
export async function patchNeonDrill(rowId, paths) {
  const sql = await sqlClient();
  let expr = "data";
  const params = [];
  for (const [path, value] of paths) {
    if (!/^\{[A-Za-z0-9_,]+\}$/.test(path)) throw new Error(`Bad jsonb path: ${path}`);
    params.push(JSON.stringify(value));
    expr = `jsonb_set(${expr}, '${path}', $${params.length}::jsonb, true)`;
  }
  params.push(rowId);
  await sql.query(
    `UPDATE documents SET data = ${expr}, updated_at = now()
      WHERE collection = 'drills' AND id = $${params.length}`,
    params,
  );
}

export async function neonDrillExists(id) {
  const sql = await sqlClient();
  const rows = await sql`SELECT 1 FROM documents WHERE collection = 'drills' AND id = ${id}`;
  return rows.length > 0;
}

/**
 * Publish a drill document as a Neon row. Refuses to replace an existing row
 * unless `overwrite` is set — the row may carry admin edits the draft does not.
 */
export async function upsertNeonDrill(doc, { overwrite = false } = {}) {
  const sql = await sqlClient();
  const id = doc.id;
  const existing = await sql`SELECT id FROM documents WHERE collection = 'drills' AND id = ${id}`;
  if (existing.length && !overwrite) return { written: false, existed: true };
  const data = { ...doc, created_at: doc.created_at ?? new Date().toISOString() };
  await sql`
    INSERT INTO documents (collection, id, data, updated_at)
    VALUES ('drills', ${id}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (collection, id)
    DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
  return { written: true, existed: existing.length > 0 };
}

/**
 * Everything, for a corpus-wide judgement: the live reading drills and the
 * listening episodes. Drafts are not the corpus — `--source=drafts` reads
 * them alone, for a look at what is waiting to be published.
 */
export async function loadCorpus(source = "all") {
  const out = [];
  if (source === "drafts") return draftReadingDrills();
  if (source === "listening" || source === "all") out.push(...listeningDrills());
  if (source === "neon" || source === "all") out.push(...(await neonReadingDrills()));
  return out;
}
