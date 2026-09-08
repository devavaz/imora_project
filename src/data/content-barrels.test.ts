import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * No module may statically import a whole corpus.
 *
 * This is the one architectural defect this codebase keeps rebuilding. Three
 * times now a content type has been authored as one file per item and then
 * gathered into a single module with one `import` per item — vocabulary decks,
 * kasb field dossiers, admission lesson bodies. Every time, the bundler
 * compiles that barrel into one chunk holding the entire library, and every
 * route that touches any part of it loads all of it: measured on kasb, a
 * 16.1MB chunk costing 145ms and 32MB of heap on a cold instance to render one
 * job page. Each occurrence was found by symptom, months later, by someone
 * measuring a slow route.
 *
 * The fix is always the same and is written down as rule 5 of
 * `content/README.md`: a **registry of `() => import(…)`**, one per item,
 * resolved for the item actually asked for. Next traces each chunk on its own,
 * so nothing is lost and no `outputFileTracingIncludes` entry is needed.
 *
 * So this test does not measure bundle size or wait for a symptom — it fails on
 * the *shape*, on the commit that introduces it.
 *
 * The budget is in **bytes, not imports**, because bytes are the harm.
 *
 * Counting siblings cannot tell the two shapes apart. `italy.bodies.ts` gathers
 * that one package's fifteen lessons and *is* the unit that gets loaded lazily
 * — 172KB, correct as written. `bodies.ts` gathers all thirty packages and is
 * the defect — 4.2MB. Both are "one import per item"; only one of them grows
 * with the library.
 *
 * So this walks what a module statically pulls in, transitively, and fails when
 * the total is more than one page could plausibly need at once. A dynamic
 * `import()` is not followed: that is the fix, and its weight is paid only by
 * the caller that asks for it.
 */
const BUDGET_BYTES = 1_000_000;

const ROOT = resolve(__dirname, "..", "..");
const ROOTS = ["src/data", "src/lib/content", "content"];

/**
 * Modules that carry a corpus on purpose and are read whole.
 *
 * An entry here is a claim that every byte is needed on every read, with the
 * reason. It is not a way to silence a finding — if the module is read one item
 * at a time, it belongs in a registry instead.
 */
const READ_WHOLE: Record<string, string> = {
  // The 55 field maps: geometry only, no research (that is lazy — content.ts).
  // `FIELDS`, `fieldJobsBare` and the sitemap genuinely walk every field, so
  // there is no one-at-a-time read to defer to.
  "src/data/kasb/it.ts": "every field's geometry is read at once by the sitemap and the quiz pool",
};

function sourceFiles(dir: string, out: string[] = []): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

/**
 * Static imports of a *sibling or descendant* path, which is what a corpus
 * barrel is made of. An import of `@/lib/...` or a package is a dependency, not
 * a library being gathered, so only relative specifiers are counted.
 */
function resolveImport(fromFile: string, spec: string): string | null {
  const base = resolve(fromFile, "..", spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, join(base, "index.ts")]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      /* try the next extension */
    }
  }
  return null;
}

/** Bytes a module pulls in statically, following relative imports transitively. */
function staticWeight(entry: string, seen = new Set<string>()): number {
  if (seen.has(entry)) return 0;
  seen.add(entry);
  let total = 0;
  try {
    total += statSync(entry).size;
  } catch {
    return 0;
  }
  if (entry.endsWith(".json")) return total;
  let code: string;
  try {
    code = readFileSync(entry, "utf8");
  } catch {
    return total;
  }
  for (const spec of staticRelativeImports(code)) {
    const next = resolveImport(entry, spec);
    if (next) total += staticWeight(next, seen);
  }
  return total;
}

function staticRelativeImports(code: string): string[] {
  const out: string[] = [];
  // `import x from "./y"` / `import { a } from "../y"` / `export … from "./y"`.
  // Type-only imports are erased by the compiler and cost nothing at runtime.
  const re = /^\s*(?:import|export)\s+(?!type\b)(?:[^;'"]*?\bfrom\s*)?["'](\.[^"']+)["']/gm;
  for (const m of code.matchAll(re)) out.push(m[1]);
  return out;
}

describe("content barrels", () => {
  it("no module statically imports a whole corpus", () => {
    const offenders: string[] = [];

    for (const root of ROOTS) {
      for (const file of sourceFiles(join(ROOT, root))) {
        const rel = relative(ROOT, file);
        if (rel in READ_WHOLE) continue;

        const bytes = staticWeight(file);
        if (bytes > BUDGET_BYTES) {
          offenders.push(`${rel} statically pulls in ${(bytes / 1e6).toFixed(1)}MB`);
        }
      }
    }

    expect(
      offenders.sort(),
      "Gather a corpus with a registry of `() => import(…)` keyed by id, resolved " +
        "for the one item asked for — see src/data/kasb/content.ts and " +
        "src/lib/content/vocabulary.ts. content/README.md rule 5.",
    ).toEqual([]);
  });

  it("keeps its own exemptions honest", () => {
    // An exemption for a module that no longer exists is a rule with a hole in
    // it that nobody can see.
    for (const rel of Object.keys(READ_WHOLE)) {
      expect(() => statSync(join(ROOT, rel)), `${rel} is exempted but missing`).not.toThrow();
    }
  });
});
