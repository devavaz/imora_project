/**
 * Guards on the shape of the repository itself.
 *
 * Every rule here is a class of waste that had actually accumulated and that
 * nothing else could catch, because none of it breaks a build:
 *
 *  - 132 one-off Python and Markdown scratch files sat tracked at the repo
 *    root — a dossier word-count experiment, run once, whose real output was
 *    already committed under `scripts/kasb/`. Nothing imported them, so
 *    nothing failed; they simply made `ls` unreadable and rode into every
 *    clone.
 *  - 259 files sat tracked under `tmp/`, `.tmp/` and `.tmp-c17/` — 103MB of
 *    OCR intermediates that `.gitignore` already listed. Adding a path to
 *    `.gitignore` does not untrack what is already in the index, so the two
 *    disagreed silently for months.
 *  - Live `scripts/<domain>/` folders grew scripts that had already run and
 *    were wired to nothing. `scripts/archive/` is where those belong (see
 *    `scripts/archive/README.md`); a one-off left in a live folder reads as
 *    part of the pipeline to the next person looking for the entry point.
 *
 * All three are cheap to re-introduce and invisible once introduced, which is
 * exactly what a test is for.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");

const gitList = (...args) =>
  execFileSync("git", ["ls-files", "-z", ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 28,
  })
    .split("\0")
    .filter(Boolean);

/** What is committed — the subject of the hygiene assertions below. */
const tracked = gitList();

/**
 * What is on disk and not ignored. Used only as the corpus that decides
 * whether a script is referenced: a doc being written in this very change is
 * a real reference, and reading the index instead reports the script it
 * documents as an orphan.
 */
const present = gitList("--cached", "--others", "--exclude-standard");

/** Files the repo root is allowed to carry: config, ignore lists, two docs. */
const ROOT_ALLOWED = new Set([
  ".env.example",
  ".firebaserc",
  ".gitignore",
  ".nvmrc",
  ".vercelignore",
  "CLAUDE.md",
  "README.md",
  "components.json",
  "eslint.config.mjs",
  "firebase.json",
  "firestore.indexes.json",
  "firestore.rules",
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "tsconfig.json",
  "vercel.json",
  "vitest.config.ts",
]);

describe("the repo root", () => {
  it("carries only config and the two entry-point docs", () => {
    const loose = tracked.filter((f) => !f.includes("/") && !ROOT_ALLOWED.has(f));
    expect(
      loose,
      "New file at the repo root. Config belongs here; a script belongs in " +
        "scripts/<domain>/, a document in docs/, and scratch nowhere at all. " +
        "If this really is root config, add it to ROOT_ALLOWED.",
    ).toEqual([]);
  });

  it("has no scratch output committed anywhere outside the archive", () => {
    const scratch = tracked.filter(
      (f) =>
        /(^|\/)(scratch|draft|candidate|tmp)[-_][^/]*$/i.test(f) &&
        !f.startsWith("scripts/archive/"),
    );
    expect(scratch).toEqual([]);
  });
});

describe("gitignored directories", () => {
  // Paths .gitignore names that are kept on disk for in-flight work. Tracking
  // anything inside one means the ignore rule is a lie and the bytes ship.
  const IGNORED_TREES = ["tmp/", ".tmp/", ".tmp-c17/", "video/", ".preview/", "src/data/bbc/timings/"];

  it("are named in .gitignore", () => {
    const ignore = readFileSync(path.join(ROOT, ".gitignore"), "utf8");
    for (const tree of IGNORED_TREES) {
      expect(ignore, `${tree} is asserted below but not ignored`).toMatch(
        new RegExp(`^/?${tree.replace(/[.]/g, "\\.")}`, "m"),
      );
    }
  });

  it("have nothing tracked inside them", () => {
    for (const tree of IGNORED_TREES) {
      const inside = tracked.filter((f) => f.startsWith(tree));
      expect(
        inside,
        `${tree} is gitignored but ${inside.length} file(s) are still tracked. ` +
          "`.gitignore` does not untrack what is already in the index — run " +
          `\`git rm -r --cached ${tree}\` (the files stay on disk).`,
      ).toEqual([]);
    }
  });
});

describe("scripts/", () => {
  const scripts = tracked.filter(
    (f) => /^scripts\/.*\.(mjs|ts|js|py)$/.test(f) && !/\.test\.mjs$/.test(f),
  );

  it("keeps every one-off under scripts/archive/", () => {
    const live = scripts.filter((f) => !f.startsWith("scripts/archive/"));

    // A script counts as wired if anything else in the repo names it — an npm
    // script, another script that spawns it, or a doc that documents it.
    // Basename as well as full path: several are invoked through a path built
    // at runtime (`join(HERE, "ocr", "pdf-lines.py")`), which a path-only
    // search reports as dead.
    const corpus = present
      .filter((f) => /\.(mjs|ts|tsx|js|json|md|py|yml|yaml)$/.test(f) && f !== "package-lock.json")
      .flatMap((f) => {
        try {
          return [[f, readFileSync(path.join(ROOT, f), "utf8")]];
        } catch {
          return []; // deleted-but-staged, or a broken symlink
        }
      });

    const orphans = [];
    for (const s of live) {
      const base = path.basename(s);
      const referenced = corpus.some(([f, text]) => f !== s && text.includes(base));
      if (!referenced) orphans.push(s);
    }

    expect(
      orphans,
      "Unreferenced script in a live folder. If it has already run and its " +
        "output is committed, move it to scripts/archive/<domain>/ and add a " +
        "row to scripts/archive/README.md. If it is meant to be run, wire it " +
        "to an npm script or document it.",
    ).toEqual([]);
  });

  it("wires no archived script to an npm script", () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const wired = Object.entries(pkg.scripts ?? {}).filter(([, cmd]) =>
      cmd.includes("scripts/archive/"),
    );
    expect(
      wired.map(([name]) => name),
      "An archived script is reachable from npm. Archived means it already ran.",
    ).toEqual([]);
  });

  it("points every npm script at a file that exists", () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const missing = [];
    for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
      for (const m of cmd.matchAll(/(?:node|tsx)\s+(?:--no-warnings\s+)?([\w./@-]+\.(?:mjs|ts|js))/g)) {
        // Existence on disk, not in the index: a script being authored is
        // legitimately untracked, and failing that is noise, not a finding.
        if (!existsSync(path.join(ROOT, m[1]))) missing.push(`${name} -> ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
