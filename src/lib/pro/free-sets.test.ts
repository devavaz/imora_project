import { describe, expect, it } from "vitest";

import { FIELDS } from "@/data/kasb/fields";
import { LEVEL_ORDER, roadFor, startIndexFor } from "@/app/grammar/nodes";
import { FREE_KASB_FIELD_SLUGS, isKasbFieldFree } from "@/lib/pro/kasb";
import { CLUSTERS } from "@/data/majors/layout";
import { FREE_MAJOR_CLUSTER_SLUGS, isMajorClusterFree } from "@/lib/pro/majors";
import {
  FREE_KASB_FIELDS,
  FREE_MAJOR_CLUSTERS,
  selectFreeGrammarNodes,
} from "@/lib/pro/access";
import {
  FREE_GRAMMAR_NODE_IDS,
  freeGrammarLessonFor,
  isGrammarNodeFree,
} from "@/lib/pro/grammar-road";

/**
 * The free sets are computed from the catalogues themselves, which is what
 * keeps them the same on the server and in the browser — and also what makes
 * them silently sensitive to a reorder. Both failure modes are total and
 * neither shows up as an error: a bad slice locks the whole career map, or
 * opens all fifty fields.
 */
describe("free career-map fields", () => {
  it("is `it`, whatever order the hub happens to be in", () => {
    // Named in `lib/pro/kasb.ts`, not sliced off the front of the catalogue —
    // so putting a new field first on the hub (as `ai` is now) is a layout
    // change and nothing more.
    expect([...FREE_KASB_FIELD_SLUGS]).toEqual(["it"]);
    expect(isKasbFieldFree("it")).toBe(true);
    expect(FIELDS[0].slug, "this test would pass trivially if `it` led").not.toBe("it");
  });

  it("names as many fields as FREE_KASB_FIELDS allows", () => {
    // The list says which, the constant says how many. If someone raises the
    // count and forgets the list — or the reverse — the gate quietly keeps the
    // old set.
    expect(FREE_KASB_FIELD_SLUGS.size).toBe(FREE_KASB_FIELDS);
  });

  it("only names fields that exist", () => {
    const slugs = new Set(FIELDS.map((f) => f.slug));
    for (const slug of FREE_KASB_FIELD_SLUGS) {
      expect(slugs, `free field "${slug}" is not in the catalogue`).toContain(slug);
    }
  });

  it("locks every other field", () => {
    const locked = FIELDS.filter((f) => !isKasbFieldFree(f.slug));
    expect(locked.length).toBe(FIELDS.length - 1);
  });
});

describe("free majors-map clusters", () => {
  it("keeps IT as the named free sample", () => {
    expect([...FREE_MAJOR_CLUSTER_SLUGS]).toEqual(["ict"]);
    expect(isMajorClusterFree("ict")).toBe(true);
  });

  it("opens exactly the configured number of real clusters", () => {
    expect(FREE_MAJOR_CLUSTER_SLUGS.size).toBe(FREE_MAJOR_CLUSTERS);
    const slugs = new Set(CLUSTERS.map((cluster) => cluster.slug));
    for (const slug of FREE_MAJOR_CLUSTER_SLUGS) expect(slugs).toContain(slug);
    expect(CLUSTERS.filter((cluster) => !isMajorClusterFree(cluster.slug))).toHaveLength(
      CLUSTERS.length - FREE_MAJOR_CLUSTERS,
    );
  });
});

describe("free grammar nodes", () => {
  it("samples every level at that level's own starting point", () => {
    for (const level of LEVEL_ORDER) {
      const road = roadFor(level);
      const own = selectFreeGrammarNodes(road, startIndexFor(level));
      const free = road.filter((n) => own.has(n.id));
      expect(free.filter((n) => n.chapter === "start")).toHaveLength(1);

      const lessons = free.filter((n) => n.chapter !== "start");
      expect(lessons).toHaveLength(1);
      // The free lesson is where *this* reader's own work begins, not the
      // foundation a higher level is allowed to walk past.
      expect(road.indexOf(lessons[0])).toBe(startIndexFor(level));
      expect(freeGrammarLessonFor(level)).toBe(lessons[0].id);
      expect(FREE_GRAMMAR_NODE_IDS.has(lessons[0].id)).toBe(true);
    }
  });

  it("is the union of the three roads' samples — free on one is free on all", () => {
    // Deliberate: a node locked because the reader reached it from a level
    // whose sample it is not reads as a bug, and level is device-local.
    const free = [...FREE_GRAMMAR_NODE_IDS];
    expect(free).toHaveLength(2 * LEVEL_ORDER.length);
  });

  it("locks the rest of the road but never a checkpoint", () => {
    const road = roadFor("beginner");
    const open = road.filter((n) => isGrammarNodeFree(n.id, n.kind));
    const checkpoints = road.filter((n) => n.kind === "checkpoint");
    const lessons = open.filter((n) => n.kind !== "checkpoint");
    expect(checkpoints.every((n) => isGrammarNodeFree(n.id, n.kind))).toBe(true);
    // The beginner's own preface and first lesson, plus the two other roads'
    // free lessons, which are on this road too.
    expect(lessons).toHaveLength(4);
    expect(open.length).toBeLessThan(road.length / 2);
  });
});
