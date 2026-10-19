/**
 * The content rules, enforced — see content/README.md.
 *
 *  1. A `"use client"` module never imports content. The word bodies used to
 *     be a TypeScript module that seven client files imported, and the
 *     entire corpus shipped in the browser bundle of every deck and game
 *     route with the Pro gate applied afterwards. Content reaches the
 *     browser as props from a server component or as JSON from an API
 *     route — never as an import.
 *  2. A loader that opens `content/` is server-only, so the bundler refuses
 *     the import at build time as well as this test refusing it in CI.
 *  3. `content/` holds data, not code.
 *  4. The Speaking/Writing drill corpus under `src/data/drills/productive`
 *     — the model answers behind the Speaking room, the generated packs —
 *     never reaches a `"use client"` module, directly or through anything it
 *     imports. Rule 1 is about one `import` line; this one follows the graph,
 *     because the leak it closes was two hops away: the daily Speaking step
 *     imported `examiner-room.ts`, which imported `content.ts`, which imported
 *     `generated.ts`, and a 56KB chunk of band-8 model answers was served to
 *     every visitor of `/roadmap`. Those modules cannot be `server-only`:
 *     three npm scripts (`tts:shadowing`, `tts:examiner`,
 *     `drills:productive:gen`) read them under plain `tsx`, where that
 *     package throws. So this test is the guard.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

/**
 * Rule 4's targets: the modules that hold the Speaking/Writing drill corpus
 * — hand-written seed sets, the generated index, the room's turns — and the
 * per-item packs the index is built from. A `"use client"` module reaching
 * any of these, through any chain of static value imports, ships paid text.
 */
const PRODUCTIVE = "src/data/drills/productive";
const CORPUS_MODULES = new Set(
  ["generated.ts", "content.ts", "examiner-room.ts"].map((f) => join(ROOT, PRODUCTIVE, f)),
);
const PACKS_DIR = join(ROOT, PRODUCTIVE, "packs") + "/";
const isCorpus = (file: string) =>
  CORPUS_MODULES.has(file) || (file.startsWith(PACKS_DIR) && file.endsWith(".json"));

/**
 * A static value import's file, when it is one of ours. Packages and
 * `@content/` are not followed: the first is not content and the second is
 * rule 1's, caught on the importing line.
 */
function resolveSpec(fromFile: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(ROOT, "src", spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(fromFile), spec)
      : null;
  if (!base) return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, join(base, "index.ts"), join(base, "index.tsx")]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      /* try the next extension */
    }
  }
  return null;
}

/**
 * The first chain of static value imports from `entry` to a corpus module,
 * or null when there is none. Depth-first; `seen` is shared across entries
 * for the modules proven clean, since a module's reach does not depend on who
 * asked. Dynamic `import()` is not followed — the same choice
 * `content-barrels.test.ts` makes: a lazy chunk is still a client chunk, but
 * a `"use client"` module reached that way is walked as its own entry.
 */
function corpusChain(entry: string, clean: Set<string>, path: string[] = []): string[] | null {
  if (clean.has(entry) || path.includes(entry)) return null;
  const chain = [...path, entry];
  if (isCorpus(entry)) return chain;
  if (!/\.(ts|tsx)$/.test(entry)) {
    clean.add(entry);
    return null;
  }
  for (const spec of valueImports(readFileSync(entry, "utf8"))) {
    const next = resolveSpec(entry, spec);
    if (!next) continue;
    const found = corpusChain(next, clean, chain);
    if (found) return found;
  }
  clean.add(entry);
  return null;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const SRC = walk(join(ROOT, "src")).filter((p) => /\.(ts|tsx)$/.test(p));

/** `"use client"` as the first statement, allowing a leading comment block. */
function isClientModule(text: string): boolean {
  const head = text.replace(/^(\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/))*\s*/, "");
  return /^["']use client["']/.test(head);
}

/**
 * Value imports only — `import type` is erased and ships nothing. `export …
 * from` re-exports count: a barrel that re-exports a corpus carries it.
 */
function valueImports(text: string): string[] {
  const out: string[] = [];
  const re = /^\s*(?:import|export)\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1]);
  return out;
}

describe("content rules", () => {
  it("no client module imports content or a content loader", () => {
    const offenders: string[] = [];
    for (const file of SRC) {
      const text = readFileSync(file, "utf8");
      if (!isClientModule(text)) continue;
      for (const spec of valueImports(text)) {
        if (spec.startsWith("@content/") || spec.startsWith("@/lib/content/")) {
          offenders.push(`${relative(ROOT, file)} → ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("no client module reaches the Speaking/Writing drill corpus, through any import", () => {
    const clean = new Set<string>();
    const offenders: string[] = [];
    for (const file of SRC) {
      if (!isClientModule(readFileSync(file, "utf8"))) continue;
      const chain = corpusChain(file, clean);
      if (chain) offenders.push(chain.map((p) => relative(ROOT, p)).join(" → "));
    }
    expect(
      offenders,
      "A client module ships everything it imports. Read the corpus on the server — " +
        "a Pro-gated route under src/app/api/roadmap/* or a server component — and pass " +
        "the one item the screen needs as JSON or props (daily-speaking-step.tsx, player.tsx).",
    ).toEqual([]);
  });

  it("keeps rule 4's targets honest", () => {
    // A target that no longer exists is a rule with a hole in it.
    for (const file of CORPUS_MODULES) {
      expect(() => statSync(file), `${relative(ROOT, file)} is a target but missing`).not.toThrow();
    }
    expect(statSync(PACKS_DIR).isDirectory()).toBe(true);
  });

  it("every loader that opens content/ is server-only", () => {
    const loaders = SRC.filter(
      (p) => p.includes("/src/lib/content/") && !p.endsWith(".test.ts"),
    );
    for (const file of loaders) {
      const text = readFileSync(file, "utf8");
      if (!text.includes("@content/")) continue;
      expect(text, relative(ROOT, file)).toMatch(/^import "server-only";/m);
    }
  });

  it("content/ holds data files only", () => {
    // One documented exception (content/README.md, the varaq row): the Varaq
    // book is a static site copied byte for byte from the sibling repo's
    // build — pages, classic scripts and stylesheets served by `fs` under a
    // traced route, never imported as modules.
    const files = walk(join(ROOT, "content"))
      .map((p) => relative(ROOT, p))
      .filter((p) => !p.startsWith(join("content", "varaq") + "/"));
    const code = files.filter((p) => !/\.(json|md|mdx)$/.test(p));
    expect(code).toEqual([]);
  });
});
