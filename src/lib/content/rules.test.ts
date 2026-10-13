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
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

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

/** Value imports only — `import type` is erased and ships nothing. */
function valueImports(text: string): string[] {
  const out: string[] = [];
  const re = /^\s*import\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm;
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
