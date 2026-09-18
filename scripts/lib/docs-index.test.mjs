/**
 * Guards the CLAUDE.md → docs/ split.
 *
 * The split traded one 1,942-line file for a map and eleven documents. That is
 * only an improvement while the map is true: a link that rots turns "open the
 * one your task touches" into "the detail is somewhere, good luck", which is
 * worse than the single file it replaced. And an orphan — a document nothing
 * links to — is the same failure from the other end, since nobody reading
 * CLAUDE.md will ever learn it exists.
 *
 * So: every relative link resolves, every document is linked, and CLAUDE.md
 * stays short enough to be worth loading in full.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");

/** Markdown files whose relative links must resolve. */
const INDEXES = ["CLAUDE.md", "docs/README.md", "scripts/README.md", "scripts/archive/README.md"];

/** Every link target that is a path, not a URL or a bare anchor. */
function relativeLinks(markdown, fromFile) {
  const out = [];
  for (const m of markdown.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = m[1].split("#")[0];
    if (!target || /^(https?:|mailto:)/.test(target)) continue;
    out.push({ target, resolved: path.join(ROOT, path.dirname(fromFile), target) });
  }
  return out;
}

describe("the documentation index", () => {
  it.each(INDEXES)("resolves every relative link in %s", (file) => {
    const broken = relativeLinks(read(file), file)
      .filter((l) => !existsSync(l.resolved))
      .map((l) => l.target);
    expect(broken, `${file} links to files that do not exist`).toEqual([]);
  });

  it("links every document in docs/ from docs/README.md", () => {
    const present = readdirSync(path.join(ROOT, "docs"))
      .filter((f) => f !== "README.md" && /\.(md|txt)$/.test(f))
      .sort();
    const index = read("docs/README.md");
    const orphans = present.filter((f) => !index.includes(`(${f})`));
    expect(
      orphans,
      "A document nobody can find from the index may as well not exist — add a row to docs/README.md.",
    ).toEqual([]);
  });

  it("keeps CLAUDE.md short enough to load in full", () => {
    // It is read at the start of every session. 400 lines is roughly four
    // times the current map and still a fifth of what it replaced — the point
    // is that detail goes to docs/, not that the map can never grow.
    const lines = read("CLAUDE.md").split("\n").length;
    expect(
      lines,
      `CLAUDE.md is ${lines} lines. Detail belongs in a docs/ file, linked from the map.`,
    ).toBeLessThan(400);
  });

  it("points CLAUDE.md at a document for every area it claims to index", () => {
    const claude = read("CLAUDE.md");
    const linked = relativeLinks(claude, "CLAUDE.md")
      .map((l) => l.target)
      .filter((t) => t.startsWith("docs/"));
    // The map is the whole reason the file is short; an empty or near-empty
    // table means someone deleted the pointers along with the prose.
    expect(new Set(linked).size).toBeGreaterThanOrEqual(10);
  });
});
