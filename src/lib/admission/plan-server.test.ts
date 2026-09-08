import { describe, expect, it } from "vitest";

import { findAdmissionPackage, isLessonPublished } from "@/data/admission/packages";
import { packageBodies } from "@/data/admission/bodies";
import { lessonActionItems, planItemKey } from "./plan-items";
import { computePlanStats, isRealItem, packageLessons, readPlanItems } from "./plan-server";

const italy = findAdmissionPackage("italy")!;

async function everyKey(slug: string): Promise<string[]> {
  const pkg = findAdmissionPackage(slug)!;
  const bodies = await packageBodies(slug);
  return pkg.lessons
    .filter(isLessonPublished)
    .flatMap((lesson) =>
      lessonActionItems(bodies[lesson.slug] ?? []).map((item) =>
        planItemKey(slug, lesson.slug, item.id),
      ),
    );
}

describe("packageLessons", () => {
  it("finds the work the library already wrote", async () => {
    const lessons = await packageLessons(italy);
    expect(lessons.length).toBeGreaterThan(0);
    expect(lessons.reduce((n, l) => n + l.items.length, 0)).toBeGreaterThan(10);
  });

  it("never offers a tick on an unpublished lesson", async () => {
    const published = new Set(italy.lessons.filter(isLessonPublished).map((l) => l.slug));
    for (const lesson of await packageLessons(italy)) expect(published.has(lesson.slug)).toBe(true);
  });

  it("agrees with itself when asked twice (the answer is cached)", async () => {
    expect(await packageLessons(italy)).toEqual(await packageLessons(italy));
  });
});

describe("isRealItem", () => {
  it("accepts an id the content actually contains", async () => {
    const lesson = (await packageLessons(italy)).find((l) => l.items.length > 0)!;
    expect(await isRealItem("italy", lesson.slug, lesson.items[0].id)).toBe(true);
  });

  it("rejects an invented id, an unknown lesson and an unknown package", async () => {
    const lesson = (await packageLessons(italy)).find((l) => l.items.length > 0)!;
    expect(await isRealItem("italy", lesson.slug, "0000000")).toBe(false);
    expect(await isRealItem("italy", "no-such-lesson", lesson.items[0].id)).toBe(false);
    expect(await isRealItem("atlantis", lesson.slug, lesson.items[0].id)).toBe(false);
  });
});

describe("computePlanStats", () => {
  it("counts nothing before the reader has started anything", async () => {
    expect(await computePlanStats({})).toEqual({ packages: {}, open: 0, done: 0 });
  });

  it("only counts packages the reader has touched", async () => {
    const keys = await everyKey("italy");
    const stats = await computePlanStats({ [keys[0]]: true });

    // The whole library is thousands of steps. A reader one tick into Italy is
    // "1 of <Italy>", not "1 of everything" — the second number would say
    // nothing about the destination they are working on.
    expect(Object.keys(stats.packages)).toEqual(["italy"]);
    expect(stats.packages.italy).toEqual({ done: 1, total: keys.length });
    expect(stats.open).toBe(keys.length - 1);
    expect(stats.done).toBe(1);
  });

  it("closes out a package once every step is ticked", async () => {
    const ticked = Object.fromEntries((await everyKey("italy")).map((k) => [k, true as const]));
    const stats = await computePlanStats(ticked);
    expect(stats.open).toBe(0);
    expect(stats.packages.italy.done).toBe(stats.packages.italy.total);
  });

  it("ignores a key for content that no longer exists", async () => {
    // A reworded step leaves an orphan tick behind. It must not inflate `done`
    // past `total`, or the bar overfills and the nudge under-counts.
    const keys = await everyKey("italy");
    const stats = await computePlanStats({ [keys[0]]: true, "italy/gone-lesson#0000000": true });
    expect(stats.packages.italy.done).toBe(1);
    expect(stats.done).toBe(1);
  });

  it("adds up two packages independently", async () => {
    const it0 = (await everyKey("italy"))[0];
    const de = await everyKey("germany");
    const stats = await computePlanStats({ [it0]: true, [de[0]]: true, [de[1]]: true });
    expect(stats.packages.italy.done).toBe(1);
    expect(stats.packages.germany.done).toBe(2);
    expect(stats.done).toBe(3);
  });
});

describe("readPlanItems", () => {
  it("keeps only true entries, from only an object", async () => {
    expect(readPlanItems({ items: { a: true, b: false, c: 1, d: null } })).toEqual({ a: true });
    for (const bad of [undefined, {}, { items: null }, { items: [1, 2] }, { items: "x" }]) {
      expect(readPlanItems(bad as Record<string, unknown> | undefined)).toEqual({});
    }
  });
});
