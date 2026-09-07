import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  LEVELS,
  LEVEL_ORDER,
  NODES,
  checkpointCovers,
  roadFor,
  startIndexFor,
  type CurriculumChapter,
  type CurriculumLevel,
} from "./nodes";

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

describe("one road, entered at your level", () => {
  it("offers exactly the levels the switch can select", () => {
    expect(Object.keys(LEVELS).sort()).toEqual([...LEVEL_ORDER].sort());
  });

  it("puts every lesson and checkpoint on every road", () => {
    // Level used to be a filter, and the three roads were disjoint: an
    // Intermediate reader had no tenses, and an Advanced one got
    // `mixed-conditionals` on a road without `conditionals`. Every
    // prerequisite chain crossed a boundary and every boundary was a wall.
    const teaching = NODES.filter((n) => n.chapter !== "start");
    for (const level of LEVEL_ORDER) {
      const ids = new Set(roadFor(level).map((n) => n.id));
      for (const node of teaching) expect(ids).toContain(node.id);
    }
  });

  it("opens every road with exactly its own preface", () => {
    // The one thing still filtered. Three prefaces argue for three different
    // roads; all three at once opens the course by making the case three
    // times in two languages.
    for (const level of LEVEL_ORDER) {
      const road = roadFor(level);
      const prefaces = road.filter((n) => n.chapter === "start");
      expect(prefaces).toHaveLength(1);
      expect(road[0]).toBe(prefaces[0]);
      expect(prefaces[0].level === level || prefaces[0].level === "all").toBe(true);
    }
  });

  it("keeps the road in curriculum order", () => {
    for (const level of LEVEL_ORDER) {
      const road = roadFor(level).map((n) => NODES.indexOf(n));
      expect(road).toEqual([...road].sort((a, b) => a - b));
    }
  });

  it("starts each level at its own first node, not at the top", () => {
    for (const level of LEVEL_ORDER) {
      const road = roadFor(level);
      const at = startIndexFor(level);
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(road.length);
      expect(road[at].level).toBe(level);
      // Everything before it belongs to an earlier level — that is what makes
      // it foundation the reader may skip rather than work they are owed.
      for (let i = 1; i < at; i++) expect(road[i].level).not.toBe(level);
    }
  });

  it("starts the three levels in curriculum order", () => {
    const starts = LEVEL_ORDER.map((level) => {
      const road = roadFor(level);
      return NODES.indexOf(road[startIndexFor(level)]);
    });
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("gives every level a road worth opening", () => {
    for (const level of LEVEL_ORDER) {
      expect(roadFor(level).filter((n) => n.chapter !== "start").length).toBeGreaterThan(2);
    }
  });
});

describe("prerequisites", () => {
  const withPrereq = NODES.filter((n) => n.prereq?.length);

  it("declares some", () => {
    expect(withPrereq.length).toBeGreaterThan(0);
  });

  it("names only real nodes", () => {
    const ids = new Set(NODES.map((n) => n.id));
    for (const node of withPrereq) {
      for (const dep of node.prereq!) {
        expect(ids, `${node.id} needs "${dep}"`).toContain(dep);
      }
    }
  });

  it("never points forward", () => {
    // A prerequisite the reader meets *after* the lesson that assumes it is a
    // chip that can never be satisfied in order — worse than no chip at all.
    const at = new Map(NODES.map((n, i) => [n.id, i]));
    for (const node of withPrereq) {
      for (const dep of node.prereq!) {
        expect(
          at.get(dep)!,
          `${node.id} needs "${dep}", which comes later on the road`,
        ).toBeLessThan(at.get(node.id)!);
      }
    }
  });

  it("never depends on a checkpoint", () => {
    const checkpoints = new Set(
      NODES.filter((n) => n.kind === "checkpoint").map((n) => n.id),
    );
    for (const node of withPrereq) {
      for (const dep of node.prereq!) expect(checkpoints.has(dep)).toBe(false);
    }
  });

  it("does not repeat itself", () => {
    for (const node of withPrereq) {
      expect(new Set(node.prereq!).size).toBe(node.prereq!.length);
      expect(node.prereq).not.toContain(node.id);
    }
  });
});

describe("checkpointCovers", () => {
  const road = roadFor("advanced");
  const checkpoints = NODES.filter((n) => n.kind === "checkpoint");

  it("covers the unbroken run of lessons behind it", () => {
    for (const cp of checkpoints) {
      const covered = checkpointCovers(road, cp.id);
      expect(covered.length, `${cp.id} covers nothing`).toBeGreaterThanOrEqual(4);
      for (const n of covered) expect(n.kind).not.toBe("checkpoint");
    }
  });

  it("gives no two checkpoints the same lesson", () => {
    // Chapter-scoping did, once the road became one road: `complex` holds two
    // checkpoints, and both would have claimed all twenty of its lessons.
    const seen = new Set<string>();
    for (const cp of checkpoints) {
      for (const n of checkpointCovers(road, cp.id)) {
        expect(seen.has(n.id), `${n.id} is covered twice`).toBe(false);
        seen.add(n.id);
      }
    }
  });

  it("covers every lesson between the first checkpoint and the last", () => {
    const ids = new Set(checkpoints.flatMap((cp) => checkpointCovers(road, cp.id).map((n) => n.id)));
    const first = road.findIndex((n) => n.kind === "checkpoint");
    const last = road.length - 1 - [...road].reverse().findIndex((n) => n.kind === "checkpoint");
    for (let i = first; i < last; i++) {
      if (road[i].kind === "checkpoint") continue;
      expect(ids, `${road[i].id} is tested by nothing`).toContain(road[i].id);
    }
  });

  it("is empty for an id that is not on the road", () => {
    expect(checkpointCovers(road, "not-a-node")).toEqual([]);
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

describe("chapter checkpoints", () => {
  const checkpoints = NODES.filter((n) => n.kind === "checkpoint");

  it("ships some", () => {
    expect(checkpoints.length).toBeGreaterThan(0);
  });

  it("closes a stretch of one level's work", () => {
    // It used to have to close a *chapter*. On one road it cannot: `complex`
    // holds twenty lessons across three levels, and the intermediate
    // checkpoint sits in the middle of it by design — it tests the stretch a
    // reader at that level has just walked, not the whole chapter they share
    // with everybody else.
    for (const level of LEVEL_ORDER) {
      const road = roadFor(level);
      road.forEach((node, i) => {
        if (node.kind !== "checkpoint") return;
        const next = road[i + 1];
        if (!next) return;
        expect(
          next.chapter !== node.chapter || next.level !== node.level,
          `${node.id} is followed by more of its own level's ${node.chapter}`,
        ).toBe(true);
      });
    }
  });

  it("is never given a stretch too short to be worth one", () => {
    // Four is the floor: below it the checkpoint deals nearly the same items
    // the reader just answered, which is the lesson again, not a test of it.
    const road = roadFor("advanced");
    for (const cp of checkpoints) {
      expect(
        checkpointCovers(road, cp.id).length,
        `${cp.id} tests too little`,
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it("never sits next to another checkpoint", () => {
    const road = roadFor("advanced");
    road.forEach((node, i) => {
      if (node.kind !== "checkpoint") return;
      expect(road[i + 1]?.kind).not.toBe("checkpoint");
    });
  });

  it("has no body or exercises of its own", () => {
    // It deals from the lessons above it. A file here would be a lesson
    // nobody can reach, since the board never renders a checkpoint as one.
    const bodies = new Set(readdirSync(LESSONS));
    const sets = new Set(readdirSync(EXERCISES));
    for (const cp of checkpoints) {
      expect(bodies.has(`${cp.id}.mdx`)).toBe(false);
      expect(sets.has(`${cp.id}.json`)).toBe(false);
    }
  });
});

describe("the preface counts its own chapter", () => {
  /**
   * The defect this exists to keep fixed: the prefaces state lesson counts in
   * words ("jami to'qqiz dars"), and nothing connected them to `NODES`. Adding
   * the checkpoints made every one of those sentences a claim about a road that
   * had just changed shape — and prose that is wrong about the thing the reader
   * is looking at is worse than prose that says nothing.
   */
  const UZBEK_NUMERAL: Record<number, string> = {
    3: "uchta",
    4: "to'rtta",
    5: "beshta",
    6: "oltita",
    7: "yetti",
    8: "sakkiz",
    9: "to'qqiz",
    10: "o'nta",
    11: "o'n bitta",
  };

  const CLAIMS: {
    preface: string;
    level: CurriculumLevel;
    chapter: CurriculumChapter;
  }[] = [
    { preface: "what-this-is", level: "beginner", chapter: "foundation" },
    { preface: "what-this-is", level: "beginner", chapter: "time" },
    { preface: "what-this-is-intermediate", level: "intermediate", chapter: "complex" },
  ];

  it.each(CLAIMS)("$preface states the real $chapter count", ({ preface, level, chapter }) => {
    const lessons = NODES.filter(
      (n) => n.level === level && n.chapter === chapter && n.kind !== "checkpoint",
    ).length;
    const numeral = UZBEK_NUMERAL[lessons];
    expect(numeral, `no numeral known for ${lessons} — add one`).toBeDefined();
    const body = readFileSync(join(LESSONS, `${preface}.mdx`), "utf8").toLowerCase();
    expect(
      body.includes(`${numeral} dars`),
      `${preface} should say "${numeral} dars" for ${level}/${chapter}`,
    ).toBe(true);
  });
});
