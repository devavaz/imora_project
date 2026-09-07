import { describe, expect, it } from "vitest";

import { optionOrder } from "@/lib/exercises/check";
import { TASK1_SETS, TASK2_SETS } from "@/data/drills/productive/task-content";
import { TASK1_SOURCED_SETS } from "@/data/drills/productive/task1-sourced";

/**
 * The defect this exists to keep fixed: every authored `answer` in the Task 1
 * and Task 2 sets was `0`. All 100 of them. Tapping the top row scored full
 * marks on the entire corpus without reading a single question — a drill
 * that hands back a perfect score for no skill, which a learner has no way
 * to detect and every reason to believe.
 */

interface OptionExercise {
  id: string;
  kind: string;
  options?: string[];
  answer?: number;
}

function optionExercises(): OptionExercise[] {
  const sets = [...TASK1_SETS, ...TASK2_SETS, ...TASK1_SOURCED_SETS];
  const out: OptionExercise[] = [];
  for (const set of sets) {
    for (const e of (set.exercises ?? []) as OptionExercise[]) {
      if (Array.isArray(e.options) && typeof e.answer === "number") out.push(e);
    }
  }
  return out;
}

describe("optionOrder", () => {
  it("is deterministic for a given id", () => {
    expect(optionOrder("t1-line-b1", 4)).toEqual(optionOrder("t1-line-b1", 4));
  });

  it("is a permutation — every option is drawn exactly once", () => {
    for (const n of [2, 3, 4, 5]) {
      const order = optionOrder("some-exercise-id", n);
      expect(order).toHaveLength(n);
      expect([...order].sort((a, b) => a - b)).toEqual(
        Array.from({ length: n }, (_, i) => i),
      );
    }
  });

  it("never returns the identity, which would ship the key first anyway", () => {
    // Same guard, same reason, as matchingRights.
    for (let n = 2; n <= 5; n++) {
      for (const id of ["a", "b", "c", "t1-table-c1", "pp-g1-e1", "x9"]) {
        const order = optionOrder(id, n);
        expect(order.every((at, i) => at === i)).toBe(false);
      }
    }
  });

  it("leaves a single option alone", () => {
    expect(optionOrder("only-one", 1)).toEqual([0]);
  });
});

describe("the real Task 1 / Task 2 corpus", () => {
  const exercises = optionExercises();

  it("still has every answer authored at index 0 (the data is unchanged)", () => {
    // Documents *why* the view-layer shuffle is load-bearing. If someone ever
    // re-keys the data properly this will fail — that is a good failure, and
    // the shuffle stays correct either way.
    expect(exercises.length).toBeGreaterThan(50);
    expect(exercises.every((e) => e.answer === 0)).toBe(true);
  });

  it("no longer shows the key in the same place every time", () => {
    const positions = exercises.map((e) =>
      optionOrder(e.id, e.options!.length).indexOf(e.answer!),
    );
    const counts = new Map<number, number>();
    for (const p of positions) counts.set(p, (counts.get(p) ?? 0) + 1);

    // The key must land in at least three different display positions, and no
    // single position may carry more than 60% of the corpus — "always tap the
    // top row" and "always tap the last row" both have to stop working.
    expect(counts.size).toBeGreaterThanOrEqual(3);
    const worst = Math.max(...counts.values());
    expect(worst / positions.length).toBeLessThan(0.6);
  });

  it("puts the key first no more often than chance would", () => {
    const first = exercises.filter(
      (e) => optionOrder(e.id, e.options!.length)[0] === e.answer!,
    ).length;
    // Was 100%. Chance for mostly-4-option items is ~25%.
    expect(first / exercises.length).toBeLessThan(0.45);
  });
});
