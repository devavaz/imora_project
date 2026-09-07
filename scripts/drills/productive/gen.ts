/**
 * Generate Writing and Speaking drill content, one pack per file, via the
 * courses CLI (agy by default).
 *
 *   npm run drills:productive:gen -- writing            # every writing kind
 *   npm run drills:productive:gen -- speaking --n=3     # 3 packs per speaking kind
 *   npm run drills:productive:gen -- --kind=cue-card --n=5
 *   npm run drills:productive:gen -- --kind=chart-overview --dry
 *
 * Each pack is written to src/data/drills/productive/packs/<kind>/<id>.json and
 * nothing else is touched. That split is what makes the job shardable and
 * re-runnable: a pack is complete or it does not exist, two runs cannot corrupt
 * each other, and `build-index.mjs` folds whatever is on disk into the barrel.
 * Interrupt this at any point and you lose one pack, never a corpus.
 *
 * The hand-written seed sets in content.ts are never read, rewritten or deleted
 * by this script. They are the reference for tone; generated packs sit beside
 * them under ids carrying a `g`.
 *
 * **This is TypeScript, run under tsx, for one reason: the retry loop calls the
 * app's own `validateSet`.** The rule it enforces — a set must climb the
 * exercise ladder — is the failure a language model walks into most often, and
 * it is invisible from the JSON without knowing how the seven kinds rank. Catch
 * it here and the model is told what was wrong and asked again, which costs one
 * CLI call. Catch it in `validate.ts` instead and a human has to delete the pack
 * and start the run over.
 */
import fs from "node:fs";
import path from "node:path";
import { validateExercise, validateSet } from "../../../src/lib/exercises/check";
import type { Exercise } from "../../../src/lib/exercises/types";
import * as content from "../../../src/data/drills/productive/content";
import { runCoursesCli, coursesCliName } from "../../courses/cli.mjs";
import {
  COMMON_RULES,
  REGISTRY,
  exerciseId,
  extractJson,
  findKind,
  kindsFor,
  nextIndex,
  packPath,
  readPacks,
  setId,
} from "./plan.mjs";

/** A registry entry. `plan.mjs` is plain JS, so its shape is declared here. */
interface Kind {
  slug: string;
  skill: string;
  array: string;
  type: string;
  prefix: string;
  unit: string;
  shape: string;
  rules: string;
  flat?: boolean;
  isExercise?: boolean;
  nestedId?: string;
  check?: (item: Pack) => string | null;
}

/** One generated item. Everything past `id` is the drill's own shape. */
type Pack = Record<string, unknown> & { id?: string; exercises?: Exercise[] };

const TIMEOUT_MS = Number(process.env.DRILLS_GEN_TIMEOUT_MS) || 240_000;

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string, d?: string) => {
  const f = argv.find((a) => a.startsWith(`--${n}=`));
  return f ? f.slice(n.length + 3) : d;
};
const skill = argv.filter((a) => !a.startsWith("--"))[0];
const onlyKind = opt("kind");
const perKind = Number(opt("n", "2"));
const dry = flag("dry") || flag("dry-run");
const force = flag("force");

const registry = REGISTRY as Kind[];

if (!skill && !onlyKind) {
  console.error(
    "Usage: npm run drills:productive:gen -- <writing|speaking> [--n=2] [--kind=slug] [--dry]",
  );
  process.exit(1);
}

const targets: Kind[] = onlyKind
  ? ([findKind(onlyKind)].filter(Boolean) as Kind[])
  : (kindsFor(skill) as Kind[]);

if (!targets.length) {
  console.error(
    onlyKind
      ? `unknown kind "${onlyKind}". Known: ${registry.map((k) => k.slug).join(", ")}`
      : `unknown skill "${skill}". Use writing or speaking.`,
  );
  process.exit(1);
}

/* ── prompt ─────────────────────────────────────────────────────────────
 *
 * Every prompt carries what is already in the corpus as "do not repeat these".
 * Without it the model returns the same bar chart about museum visitors on
 * every run — not laziness, but the most typical example of the thing we asked
 * for, and each call is independent of the last.
 *
 * **The corpus is the seed sets AND the packs, and missing either half is not a
 * near-miss.** The first run against an empty pack directory asked for minimal
 * pairs and got ship/sheep, bad/bed, think/sink and walk/work — four of six
 * already hand-written in content.ts, because the avoid-list was built from the
 * packs alone and the packs were empty. So both halves are read: content.ts for
 * everything the app currently ships (seed plus whatever was last indexed), and
 * the packs for anything generated since.
 */
function labelOf(p: Pack): string | undefined {
  const chart = p.chart as { title?: string } | undefined;
  const pair = p.pair as string[] | undefined;
  return (
    chart?.title ??
    (p.topic as string) ??
    (p.task as string) ??
    (p.question as string) ??
    (p.source as string) ??
    (p.word as string) ??
    pair?.join("/") ??
    p.id
  );
}

function existingTitles(kind: Kind): string[] {
  const shipped = ((content as unknown as Record<string, unknown>)[kind.array] ?? []) as Pack[];
  const onDisk = readPacks(kind.slug) as Pack[];
  const seen = new Set<string>();
  for (const p of [...shipped, ...onDisk]) {
    const label = labelOf(p);
    if (label) seen.add(label);
  }
  return [...seen];
}

function buildPrompt(kind: Kind, count: number, seen: string[]): string {
  const avoid = seen.length
    ? `\n\nAlready in the corpus — write about something else entirely:\n${seen
        .map((t) => `  - ${t}`)
        .join("\n")}`
    : "";
  const wantsExercises = !kind.flat;
  return `You are authoring IELTS ${kind.skill} drill content for a practice app. Return JSON only.

DRILL: ${kind.slug} — ${kind.unit}

Return a JSON array of exactly ${count} items. Each item is:
${kind.shape}

Rules for this drill:${kind.rules}
${wantsExercises ? `\n${COMMON_RULES}` : ""}${avoid}

Return the JSON array and nothing else. No prose before it, no code fence around it.`;
}

/* ── shaping what comes back ───────────────────────────────────────────── */

/** Strip any id the model wrote and stamp ours, on the pack and its exercises. */
function stampIds(kind: Kind, item: Pack, n: number): Pack {
  const id = setId(kind.prefix, n);
  const out: Pack = { ...item, id };

  // A flat pack has no exercises, and a model that was told so anyway will
  // still invent them — three examiner-eye packs arrived carrying a full set
  // the player has no way to render, because the retry message asked for one.
  // Drop the field rather than trusting the shape we asked for.
  if (kind.flat && !kind.isExercise) {
    delete out.exercises;
  } else if (Array.isArray(out.exercises)) {
    out.exercises = out.exercises.map((e, i) => ({ ...e, id: exerciseId(id, i) }));
  }

  // Some packs wrap a typed sub-object that carries an id of its own — cohesion's
  // `reorder` is a ReorderSet, and the type requires one. It is the same drill,
  // so it gets the same id rather than an id the model chose.
  if (kind.nestedId && out[kind.nestedId] && typeof out[kind.nestedId] === "object") {
    out[kind.nestedId] = { ...(out[kind.nestedId] as object), id };
  }
  return out;
}

/**
 * Everything a pack has to satisfy before it is allowed on disk.
 *
 * The registry's `check` covers what the exercise engine cannot know — that a
 * pie's slices total 100, that syllables spell their word. `validateExercise`
 * and `validateSet` are the app's own, so an accepted pack is one the player
 * can actually run.
 */
function check(kind: Kind, item: Pack): string | null {
  if (!item || typeof item !== "object") return "not an object";
  const own = kind.check?.(item) ?? null;
  if (own) return own;

  // An error hunt's pack is one exercise rather than a set of them, so it is
  // graded directly. Without this the engine never sees it, and a `wrong` index
  // pointing past the end of `tokens` reaches the player.
  if (kind.isExercise) return validateExercise(item as unknown as Exercise);

  const set = item.exercises;
  if (!Array.isArray(set)) {
    return kind.flat ? null : "this drill needs an exercises array";
  }
  for (const e of set) {
    const err = validateExercise(e);
    if (err) return err;
  }
  return validateSet(set);
}

/* ── run ───────────────────────────────────────────────────────────────── */

let made = 0;
let failed = 0;
const failures: string[] = [];

console.log(
  `Authoring ${targets.length} drill kind(s) via ${coursesCliName()} — ${perKind} pack(s) each` +
    `${dry ? " (dry run — nothing written)" : ""}`,
);

for (const kind of targets) {
  const seen = existingTitles(kind);
  const start = force ? 1 : (nextIndex(kind.slug) as number);
  const prompt = buildPrompt(kind, perKind, seen);

  let items: Pack[] | null = null;
  let lastErr: string | null = null;

  // Two attempts, the second told exactly what was wrong with the first. Most
  // failures are one malformed field or a set that does not climb, and re-asking
  // beats hand-repair or dropping the kind out of the run.
  for (let attempt = 1; attempt <= 2 && !items; attempt++) {
    try {
      const ask =
        attempt === 1
          ? prompt
          : `${prompt}\n\nYour previous attempt was rejected: ${lastErr}. Return the corrected JSON array only.`;
      const raw = extractJson(runCoursesCli(ask, { timeoutMs: TIMEOUT_MS })) as Pack[];
      const staged = raw.slice(0, perKind).map((item, i) => stampIds(kind, item, start + i));
      for (const item of staged) {
        const err = check(kind, item);
        if (err) throw new Error(`${item.id}: ${err}`);
      }
      items = staged;
    } catch (e) {
      lastErr = String((e as Error).message).slice(0, 200);
      if (attempt === 2) break;
      console.log(`  retry ${kind.slug}: ${lastErr}`);
    }
  }

  if (!items) {
    failed++;
    failures.push(`${kind.slug}: ${lastErr}`);
    console.log(`  FAIL ${kind.slug}: ${lastErr}`);
    continue;
  }

  for (const item of items) {
    const out = packPath(kind.slug, item.id) as string;
    if (!dry) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(item, null, 2) + "\n");
    }
    made++;
  }
  console.log(`  ok   ${kind.slug} — ${items.length} pack(s): ${items.map((i) => i.id).join(", ")}`);
}

console.log(`\nDONE made=${made} failed=${failed}`);
if (failures.length) {
  console.log("\nFailures:");
  for (const f of failures) console.log(`  ${f}`);
}
if (made && !dry) {
  console.log("\nNext: npm run drills:productive:validate && npm run drills:productive:index");
}
// A failed kind must fail the command: these runs are long and are often left
// unattended, and "DONE failed=3" scrolling past in a log is not a signal.
if (failed) process.exit(1);
