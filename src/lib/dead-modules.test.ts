/**
 * Fails on a module under `src/` that nothing can reach.
 *
 * Ten of these had accumulated, and every one was invisible: an unreferenced
 * module compiles, typechecks, lints and ships. The pattern behind all ten was
 * the same — a screen was replaced and its predecessor was left behind.
 * `UniversitiesBrowser` / `UniversityDetail` were superseded by
 * `UniversityList` plus a dialog; `plan-setup-modal` and `ui/modal` by the
 * setup flow that took their place; `data/tts/queries.ts` was a compatibility
 * barrel whose last caller had moved to `@/lib/content/tts`. Each was found
 * months later by someone reading nearby code and wondering which file was
 * live, which is the real cost: dead code is not wasted bytes so much as a
 * wrong answer to "where does this happen?".
 *
 * Reachability is computed from the App Router's own entry points, so a new
 * `page.tsx` needs nothing added here.
 *
 * This walks the source tree with `fs` at test time; it is a build guard, not
 * application code.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "src"], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 1 << 28,
})
  .split("\0")
  .filter((f) => /^src\/.*\.(ts|tsx)$/.test(f))
  .filter((f) => existsSync(path.join(ROOT, f)));

const fileSet = new Set(files);
const RESOLVE_EXT = ["", ".ts", ".tsx", ".mjs", ".js", ".json", ".mdx"];

function resolveImport(spec: string, from: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join("src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.normalize(path.join(path.dirname(from), spec));
  else return null;

  for (const ext of RESOLVE_EXT) {
    const p = base + ext;
    if (fileSet.has(p)) return p;
  }
  for (const ext of RESOLVE_EXT.slice(1)) {
    const p = path.join(base, `index${ext}`);
    if (fileSet.has(p)) return p;
  }
  return null;
}

const IMPORT_RE = /(?:from\s*|import\s*|require\(\s*|import\(\s*)["']([^"']+)["']/g;

const edges = new Map<string, Set<string>>();
for (const f of files) {
  const text = readFileSync(path.join(ROOT, f), "utf8");
  const out = new Set<string>();
  for (const m of text.matchAll(IMPORT_RE)) {
    const target = resolveImport(m[1], f);
    if (target) out.add(target);
  }
  edges.set(f, out);
}

/**
 * App Router file conventions plus the two instrumentation entry points. Next
 * loads each of these by name; nothing in `src/` imports them.
 */
const ROUTE_FILE =
  /(^|\/)(page|layout|route|error|not-found|global-error|template|loading|default|sitemap|robots|manifest|icon|opengraph-image|twitter-image|apple-icon)\.(ts|tsx)$/;

const entries = files.filter(
  (f) =>
    (f.startsWith("src/app/") && ROUTE_FILE.test(f)) ||
    /\.test\.(ts|tsx)$/.test(f) ||
    f === "src/instrumentation.ts" ||
    f === "src/proxy.ts" ||
    // Aliased in vitest.config.ts rather than imported — see the comment there.
    f === "src/lib/testing/server-only.ts",
);

const reachable = new Set<string>();
const stack = [...entries];
while (stack.length) {
  const f = stack.pop()!;
  if (reachable.has(f)) continue;
  reachable.add(f);
  for (const dep of edges.get(f) ?? []) if (!reachable.has(dep)) stack.push(dep);
}

describe("every module under src/ is reachable", () => {
  it("from a route, an entry point or a test", () => {
    const orphans = files.filter((f) => !reachable.has(f)).sort();
    expect(
      orphans,
      "Unreachable module(s). Nothing imports these and no route loads them, " +
        "so they ship as dead weight and mislead the next reader. Delete them " +
        "— git history keeps them — or wire them up. If a module is loaded by " +
        "a mechanism this graph cannot see, add it to the entry list above " +
        "with a comment saying what loads it.",
    ).toEqual([]);
  });

  it("has entry points at all (the graph is not silently empty)", () => {
    // A resolver change that broke every alias would make the assertion above
    // pass by leaving nothing to reach.
    expect(files.length).toBeGreaterThan(500);
    expect(entries.length).toBeGreaterThan(50);
    expect(reachable.size).toBeGreaterThan(files.length * 0.9);
  });
});
