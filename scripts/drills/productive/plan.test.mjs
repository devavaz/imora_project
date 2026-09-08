/**
 * Guards on the drill registry itself.
 *
 * The registry is the only place that knows what a Writing or Speaking drill
 * is, and every one of these failures used to be silent. `flat` disagreeing
 * with the declared shape failed five of thirteen kinds on every generation run
 * — every pack rejected with "this drill needs an exercises array" — and the
 * only symptom was a run that produced nothing.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REGISTRY, TASK_TYPES } from "./plan.mjs";

const content = fs.readFileSync(
  path.join(process.cwd(), "src/data/drills/productive/content.ts"),
  "utf8",
);

describe("productive drill registry", () => {
  it("every kind declares a slug, skill, array, type and prefix", () => {
    for (const k of REGISTRY) {
      for (const field of ["slug", "skill", "array", "type", "prefix", "unit", "shape", "rules"]) {
        expect(k[field], `${k.slug}.${field}`).toBeTruthy();
      }
      expect(["writing", "speaking"]).toContain(k.skill);
    }
  });

  it("slugs, arrays and prefixes are unique", () => {
    for (const field of ["slug", "array", "prefix"]) {
      const seen = REGISTRY.map((k) => k[field]);
      expect(new Set(seen).size, field).toBe(seen.length);
    }
  });

  // The check that cost five kinds: a pack either carries an `exercises` array
  // or it does not, and `flat` is that fact. Getting it wrong rejects every
  // pack the generator writes for that kind.
  it("flat matches whether the declared shape carries exercises", () => {
    for (const k of REGISTRY) {
      const shapeHasExercises = k.shape.includes('"exercises"');
      expect(Boolean(k.flat), `${k.slug}: flat should be ${!shapeHasExercises}`).toBe(
        !shapeHasExercises,
      );
    }
  });

  it("only a flat pack can be an exercise in its own right", () => {
    for (const k of REGISTRY) {
      if (k.isExercise) expect(k.flat, k.slug).toBe(true);
    }
  });

  it("every kind's array is one content.ts actually exports", () => {
    for (const k of REGISTRY) {
      expect(content, k.array).toContain(`export const ${k.array} = [...SEED_${k.array}`);
      expect(content, `${k.array} generated half`).toContain(`...gen.GEN_${k.array}]`);
    }
  });

  it("task type lists match the slugs the Writing hub renders", () => {
    const types = fs.readFileSync(
      path.join(process.cwd(), "src/data/drills/productive/task-types.ts"),
      "utf8",
    );
    for (const slug of [...TASK_TYPES[1], ...TASK_TYPES[2]]) {
      expect(types, slug).toContain(`slug: "${slug}"`);
    }
  });
});
