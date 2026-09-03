import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { LEVELS, LEVEL_ORDER, NODES, nodesForLevel, type CurriculumLevel } from "./nodes";

/**
 * The level model, enforced.
 *
 * A reader picks their level and gets that roadmap, which puts two invariants
 * in the way of the next person to add a node — both of them silent failures
 * rather than crashes, which is why they are asserted here.
 *
 * 1. **Every node is on somebody's road.** A node with a level nobody selects
 *    is written, shipped, traced into the bundle and never rendered. Nothing
 *    breaks; it is simply gone.
 * 2. **An English level's lessons are written in English.** The content
 *    language is a property of the level (`LEVELS[...].lang`), and the whole
 *    point of the Advanced road is that a Band 7 candidate reads English
 *    explanations of English grammar. An Uzbek body filed under it defeats the
 *    feature quietly — it renders perfectly.
 */

const LESSONS = join(process.cwd(), "src/data/curriculum/lessons");
const EXERCISES = join(process.cwd(), "src/data/curriculum/exercises");

/**
 * Uzbek in this corpus is unmistakable: `oʻ`/`gʻ` are written with a straight
 * apostrophe, and they appear in ordinary words on every line of every body.
 * English prose has apostrophes too, but never as `o'`/`g'` digraphs — so this
 * is a specific test, not a language detector, and it fails loudly on the one
 * mistake it is here to catch.
 */
const UZBEK = /\b\w*[og]'\w/i;

describe("curriculum levels", () => {
  it("offers exactly the levels the switch can select", () => {
    expect(Object.keys(LEVELS).sort()).toEqual([...LEVEL_ORDER].sort());
  });

  it("puts every node on a road somebody can reach", () => {
    const reachable = new Set(
      LEVEL_ORDER.flatMap((level) => nodesForLevel(level).map((n) => n.id)),
    );
    for (const node of NODES) expect(reachable).toContain(node.id);
  });

  it("gives every level a road worth opening", () => {
    for (const level of LEVEL_ORDER) {
      // A level whose road is only the preface is a level with no course.
      expect(nodesForLevel(level).filter((n) => n.level !== "all").length).toBeGreaterThan(2);
    }
  });

  it("keeps each level's road in curriculum order", () => {
    for (const level of LEVEL_ORDER) {
      const road = nodesForLevel(level).map((n) => NODES.indexOf(n));
      expect(road).toEqual([...road].sort((a, b) => a - b));
    }
  });

  it("keeps the preface on every road", () => {
    const preface = NODES.filter((n) => n.level === "all");
    expect(preface.length).toBeGreaterThan(0);
    for (const level of LEVEL_ORDER) {
      for (const node of preface) expect(nodesForLevel(level)).toContain(node);
    }
  });
});

describe("content language follows the level", () => {
  /** The language a node's body and exercises must be written in. */
  const langOf = (level: CurriculumLevel | "all") =>
    level === "all" ? "uz" : LEVELS[level].lang;

  const written = readdirSync(LESSONS)
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => f.slice(0, -4));

  const english = NODES.filter((n) => langOf(n.level) === "en" && written.includes(n.id));

  it("has an English road to check", () => {
    // Vacuous today — no Advanced node is written yet. The assertion below is
    // what that road is authored against when it is.
    expect(LEVEL_ORDER.some((l) => LEVELS[l].lang === "en")).toBe(true);
  });

  it.each(english.map((n) => n.id))("%s reads in English, not Uzbek", (id) => {
    const body = readFileSync(join(LESSONS, `${id}.mdx`), "utf8");
    expect(UZBEK.test(body)).toBe(false);
  });

  it.each(english.map((n) => n.id))("%s has English exercises, if any", (id) => {
    let raw: string;
    try {
      raw = readFileSync(join(EXERCISES, `${id}.json`), "utf8");
    } catch {
      return; // No practice set is allowed; a translated one is not required.
    }
    expect(UZBEK.test(raw)).toBe(false);
  });
});
