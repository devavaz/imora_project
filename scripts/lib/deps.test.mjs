/**
 * Fails on a declared dependency nothing imports.
 *
 * `gray-matter` and `@playwright/test` sat in `package.json` with no importer
 * anywhere — 13 packages installed on every CI run and every cold `npm ci` to
 * serve code that had been deleted. Nothing catches this: an unused dependency
 * installs cleanly, typechecks cleanly, and tree-shakes to nothing in the
 * bundle, so its only cost is install time and a lockfile that misreports what
 * the project needs.
 *
 * The inverse matters more and is cheaper to get wrong: `next.config.ts` listed
 * `lucide-react` in `optimizePackageImports` months after the package was
 * removed, which is configuration addressing something that cannot exist.
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));

const sources = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 },
)
  .split("\0")
  .filter((f) => /\.(ts|tsx|mjs|js|cjs|css)$/.test(f));

const text = sources
  .map((f) => {
    try {
      return readFileSync(path.join(ROOT, f), "utf8");
    } catch {
      return "";
    }
  })
  .join("\n");

/** An import of the package itself or any subpath of it. */
const imported = (name) =>
  new RegExp(
    `(?:from|import|require\\(|@import)\\s*\\(?\\s*["']${name.replace(/[/@.]/g, "\\$&")}(?:/[^"']*)?["']`,
  ).test(text);

/**
 * Packages that are legitimately never imported by name. Each entry states why,
 * because "it must be needed for something" is how the list stops meaning
 * anything.
 */
const NOT_IMPORTED_BY_NAME = {
  // Toolchain invoked as a binary or auto-loaded by another tool.
  typescript: "tsc, and the language service",
  eslint: "the lint command",
  "eslint-config-next": "referenced by name inside eslint.config.mjs",
  tsx: "the runner for scripts/**/*.ts",
  vitest: "imported by test files only, which this corpus excludes",
  tailwindcss: "loaded by @tailwindcss/postcss",
  "@tailwindcss/postcss": "named as a string in postcss.config.mjs",
  shadcn: "the component-add CLI; its stylesheet is @imported from globals.css",
  jsdom: "selected per test file by the `@vitest-environment jsdom` pragma",
  // Type-only packages: consumed by tsc from node_modules/@types, never imported.
  "@types/node": "ambient types",
  "@types/react": "ambient types",
  "@types/react-dom": "ambient types",
  "@types/three": "ambient types",
  "@types/luxon": "ambient types — luxon ships none of its own",
  "@types/canvas-confetti": "ambient types",
  // Required peers of a package we do import.
  "@tiptap/pm": "peer dependency of @tiptap/react, which the writing editor uses",
};

describe("package.json", () => {
  it("declares nothing that no source file imports", () => {
    const declared = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    const unused = declared.filter((d) => !(d in NOT_IMPORTED_BY_NAME) && !imported(d));
    expect(
      unused,
      "Dependency with no importer. Remove it, or — if it is a binary, a peer " +
        "or a types package — add it to NOT_IMPORTED_BY_NAME with the reason.",
    ).toEqual([]);
  });

  it("keeps the exemption list honest", () => {
    const declared = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ]);
    const stale = Object.keys(NOT_IMPORTED_BY_NAME).filter((d) => !declared.has(d));
    expect(stale, "Exemption for a package that is no longer declared.").toEqual([]);
  });
});

describe("next.config.ts", () => {
  it("optimizes only packages that are actually installed", () => {
    const config = readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
    const block = config.match(/optimizePackageImports:\s*\[([\s\S]*?)\]/);
    expect(block, "optimizePackageImports block not found").not.toBeNull();

    const declared = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ]);
    const listed = [...block[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
    // Subpath entries ("firebase/auth") belong to their root package.
    const missing = listed.filter((name) => !declared.has(name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/")));
    expect(
      missing,
      "optimizePackageImports names a package that is not a dependency — " +
        "configuration for something that cannot be imported.",
    ).toEqual([]);
  });
});
