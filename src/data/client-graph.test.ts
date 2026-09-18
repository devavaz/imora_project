import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * No `"use client"` module may statically import a corpus.
 *
 * This is `content-barrels.test.ts`'s rule aimed one level out. That test asks
 * whether a *data module* gathers a whole library; this one asks whether a
 * module that runs **in the browser** reaches a library at all. They fail on
 * different commits and neither subsumes the other.
 *
 * Both existing guards had this exact shape of hole, and a real defect sat in
 * it. `task-player.tsx` — a client component — imported `setsForType`,
 * `cohesionForType`, `examinerForType` and `sessionFor`, every one of which
 * reads `task-content.ts`, the barrel over every Task 1 and Task 2 set on the
 * paper. So `/drills/writing` and both `[type]` routes shipped a 528KB chunk
 * of authored charts, prompts, options and answer keys to run **one** type,
 * and the hub beside them pulled the same barrel to print fourteen small
 * integers. Neither guard saw it:
 *
 *  - `content-barrels.test.ts` budgets 1MB and that graph is 817KB — it is a
 *    correctly-sized module, read by the wrong side.
 *  - `src/lib/content/rules.test.ts` checks client modules for `@content/` and
 *    `@/lib/content/` specifiers only, so `@/data/**` was out of scope.
 *
 * The fix is the one `content/README.md` already prescribes for the server
 * side, applied to the client boundary: **resolve the slice in the server
 * component and pass it down as a prop.** It is what `/drills/writing`'s hub
 * does with `samples`, what the admission lesson page does with `sources`, and
 * what the two writing `[type]/page.tsx` files now do with `taskTypeContent()`.
 *
 * Scored in **bytes of corpus**, not bytes of graph, so a genuinely large
 * component tree is not flagged for being large: the landing page's static
 * graph is ~362KB of its own components and that is simply what the page is.
 * What is measured is how much of `src/data/**` and `content/**` comes with it.
 */
const BUDGET_BYTES = 250_000;

const ROOT = resolve(__dirname, "..", "..");

/**
 * The ceiling is set above what the honest client corpora actually weigh, not
 * at the smallest number that passes. The heaviest today is `/majors` at
 * 155KB — the plate geometry and the quiz model, read whole by a client that
 * genuinely walks every plate — and `/job`'s hub at 87KB behind it. A budget
 * pinned to 155KB would fail on the next major added rather than on the next
 * barrel imported, which is the opposite of what this is for.
 *
 * If a legitimate client really does need more, the answer is a `READ_WHOLE`
 * entry naming it and why, exactly as the barrel test does — not a higher
 * number here, which lifts the rule for everything at once.
 */
const READ_WHOLE: Record<string, string> = {};

const DATA_ROOTS = ["src/data", "content"];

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

/** `"use client"` as the first statement, allowing a leading comment block. */
function isClientModule(code: string): boolean {
  const head = code.replace(/^(?:\s*\/\*[\s\S]*?\*\/|\s*\/\/.*)*/, "").trimStart();
  return /^["']use client["']/.test(head);
}

/**
 * Value imports only, resolved through the `@/` alias as well as relative
 * paths — a client component reaches a corpus by `@/data/...` far more often
 * than by `../../..`. `import type` is erased and ships nothing.
 */
function staticImports(code: string): string[] {
  const out: string[] = [];
  const re = /^\s*(?:import|export)\s+(?!type\b)(?:[^;'"]*?\bfrom\s*)?["']((?:\.|@\/|@content\/)[^"']+)["']/gm;
  for (const m of code.matchAll(re)) out.push(m[1]);
  return out;
}

function resolveImport(fromFile: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? resolve(ROOT, "src", spec.slice(2))
    : spec.startsWith("@content/")
      ? resolve(ROOT, "content", spec.slice("@content/".length))
      : resolve(fromFile, "..", spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, join(base, "index.ts"), join(base, "index.tsx")]) {
    try {
      if (statSync(c).isFile()) return c;
    } catch {
      /* try the next extension */
    }
  }
  return null;
}

const isCorpus = (file: string) => {
  const rel = relative(ROOT, file);
  return DATA_ROOTS.some((r) => rel.startsWith(r.replace(/\//g, sep) + sep));
};

/**
 * Bytes of `src/data/**` and `content/**` a module pulls in statically.
 *
 * A dynamic `import()` is deliberately not followed: deferring the corpus
 * behind one is the other half of the fix, and its weight is paid only by the
 * caller that asks for it.
 */
function corpusWeight(entry: string, seen = new Set<string>()): number {
  if (seen.has(entry)) return 0;
  seen.add(entry);
  let total = isCorpus(entry) ? statSync(entry).size : 0;
  if (entry.endsWith(".json")) return total;
  let code: string;
  try {
    code = readFileSync(entry, "utf8");
  } catch {
    return total;
  }
  for (const spec of staticImports(code)) {
    const next = resolveImport(entry, spec);
    if (next) total += corpusWeight(next, seen);
  }
  return total;
}

describe("client graphs", () => {
  it("no client module statically imports a corpus", () => {
    const offenders: string[] = [];

    for (const file of sourceFiles(join(ROOT, "src"))) {
      const rel = relative(ROOT, file);
      if (rel in READ_WHOLE) continue;
      let code: string;
      try {
        code = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      if (!isClientModule(code)) continue;

      const bytes = corpusWeight(file);
      if (bytes > BUDGET_BYTES) {
        offenders.push(`${rel} statically pulls in ${(bytes / 1024).toFixed(0)}KB of corpus`);
      }
    }

    expect(
      offenders.sort(),
      "Resolve the slice in the server component and pass it as a prop — see " +
        "src/app/drills/writing/task-1/[type]/page.tsx (taskTypeContent) and " +
        "src/app/drills/writing/page.tsx (sampleLinks, typeSizes). " +
        "content/README.md rule 5.",
    ).toEqual([]);
  });

  it("keeps its own exemptions honest", () => {
    for (const rel of Object.keys(READ_WHOLE)) {
      expect(() => statSync(join(ROOT, rel)), `${rel} is exempted but missing`).not.toThrow();
    }
  });
});
