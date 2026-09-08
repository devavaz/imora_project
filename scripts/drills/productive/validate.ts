/**
 * Gate every generated Writing/Speaking pack before it is folded into the app.
 *
 *   npx tsx scripts/drills/productive/validate.ts            # everything on disk
 *   npx tsx scripts/drills/productive/validate.ts cue-card   # one kind
 *
 * This runs the app's OWN grading engine over the packs — `validateExercise`
 * and `validateSet` from src/lib/exercises/check.ts, the same functions the
 * player calls and `content.test.ts` asserts with. That is the whole reason
 * this file is TypeScript run under tsx rather than another .mjs: a validator
 * that reimplements the rules drifts from them, and the drift is silent until
 * a reader hits an exercise that cannot be answered.
 *
 * The registry's own `check` runs too, for the shape rules the engine cannot
 * know — that a pie's slices total 100, that syllables spell their word, that
 * two examiner answers really are a band apart.
 */
import { validateExercise, validateSet } from "../../../src/lib/exercises/check";
import type { Exercise } from "../../../src/lib/exercises/types";
import { REGISTRY, readPacks } from "./plan.mjs";

interface Kind {
  slug: string;
  skill: string;
  flat?: boolean;
  isExercise?: boolean;
  nestedId?: string;
  check?: (item: Record<string, unknown>) => string | null;
}

const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
const kinds = (REGISTRY as Kind[]).filter((k) => !only || k.slug === only);

if (only && !kinds.length) {
  console.error(`unknown kind "${only}". Known: ${(REGISTRY as Kind[]).map((k) => k.slug).join(", ")}`);
  process.exit(1);
}

const problems: string[] = [];
const seenIds = new Map<string, string>();
let packs = 0;
let exercises = 0;

for (const kind of kinds) {
  const items = readPacks(kind.slug) as Record<string, unknown>[];
  for (const item of items) {
    packs++;
    const id = String(item.id ?? "(no id)");
    const where = `${kind.slug}/${id}`;

    if (!item.id) problems.push(`${where}: pack has no id`);
    const clash = seenIds.get(id);
    if (clash) problems.push(`${where}: id also used by ${clash}`);
    else seenIds.set(id, where);

    // Generated ids carry a `g` so they can never collide with the hand-written
    // seed sets in content.ts. A pack that lost it would collide silently.
    if (item.id && !/-g\d+$/.test(id)) problems.push(`${where}: generated ids must end in -g<n>`);

    if (kind.nestedId) {
      const nested = item[kind.nestedId] as { id?: string } | undefined;
      if (!nested) problems.push(`${where}: missing "${kind.nestedId}"`);
      else if (nested.id !== id) problems.push(`${where}: ${kind.nestedId}.id is "${nested.id}", not "${id}"`);
    }

    const shape = kind.check?.(item);
    if (shape) problems.push(`${where}: ${shape}`);

    if (kind.isExercise) {
      exercises++;
      const err = validateExercise(item as unknown as Exercise);
      if (err) problems.push(`${where}: ${err}`);
    }

    const set = item.exercises as Exercise[] | undefined;
    if (Array.isArray(set)) {
      for (const ex of set) {
        exercises++;
        const err = validateExercise(ex);
        if (err) problems.push(`${where}: ${err}`);
        const exId = String((ex as { id?: string }).id ?? "");
        if (!exId.startsWith(`${id}-e`)) problems.push(`${where}: exercise id "${exId}" is not minted from the pack id`);
        const dup = seenIds.get(exId);
        if (dup && dup !== where) problems.push(`${where}: exercise id ${exId} also used by ${dup}`);
        else seenIds.set(exId, where);
      }
      const setErr = validateSet(set);
      if (setErr) problems.push(`${where}: ${setErr}`);
    } else if (!kind.flat) {
      problems.push(`${where}: this drill needs an exercises array`);
    }
  }
  if (items.length) console.log(`  ${kind.slug.padEnd(16)} ${items.length} pack(s)`);
}

console.log(`\n${packs} pack(s), ${exercises} exercise(s) across ${kinds.length} kind(s)`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log("All packs valid.");
