import { describe, expect, it } from "vitest";

import { drillSessionInput } from "./productive-session";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import type { TaskType } from "@/data/drills/productive/task-types";
import { SPEAKING_KINDS } from "@/data/drills/productive/kinds";
import { TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { maxTotalFor } from "@/lib/session-xp";

const SPEAKING: ProductiveKind = SPEAKING_KINDS.find((k) => k.slug === "rapid-fire")!;
const TASK2: TaskType = TASK2_TYPES.find((t) => t.slug === "opinion")!;
const TASK1: TaskType = TASK1_TYPES.find((t) => t.slug === "bar-chart")!;

describe("what a finished drill files", () => {
  it("keeps the speaking ids it has always filed under", () => {
    // Sessions already in the database are named this way. Change the spelling
    // and every history a reader has is severed from the drill that made it.
    const input = drillSessionInput(SPEAKING, { worked: true }, 1_000);
    expect(input.activityType).toBe("rapid-fire");
    expect(input.source).toBe("drill:speaking/rapid-fire");
    expect(input.label).toBe(SPEAKING.label);
    expect(input.module).toBe("speaking");
  });

  it("tells the two halves of the writing paper apart", () => {
    // Both are `kind.slug` alone on a type that carries its task number, and
    // the paper sets both. Filed on the slug, a Task 1 and a Task 2 drill of
    // the same name aggregate as one activity.
    const one = drillSessionInput(TASK1, { worked: true }, 1_000);
    const two = drillSessionInput(TASK2, { worked: true }, 1_000);
    expect(one.activityType).toBe("task-1/bar-chart");
    expect(two.activityType).toBe("task-2/opinion");
    expect(one.source).not.toBe(two.source);
    expect(two.label).toBe(`Task 2 · ${TASK2.label}`);
    expect(two.details?.task).toBe(2);
  });

  it("never sends a score as correct/total", () => {
    // `POST /api/sessions` caps `total_questions` at two for writing, so a
    // deck run reporting eight questions would be refused outright and
    // nothing at all would be logged. The score travels as detail instead.
    const input = drillSessionInput(
      TASK2,
      { worked: true, score: { correct: 6, outOf: 8, unit: "first try" } },
      1_000,
    );
    expect(input.correct).toBeUndefined();
    expect(input.total).toBeUndefined();
    expect(input.details).toMatchObject({ correct: 6, outOf: 8, unit: "first try" });
    expect(maxTotalFor("writing")).toBe(2);
  });

  it("carries the whole run, and cannot be talked out of its own identity", () => {
    const input = drillSessionInput(
      TASK2,
      {
        worked: true,
        details: { deckFirstTry: 5, band: 6.5, drill: "something-else", task: 1 },
      },
      1_000,
    );
    expect(input.details?.deckFirstTry).toBe(5);
    expect(input.details?.band).toBe(6.5);
    // The drill's own keys are written last on purpose.
    expect(input.details?.drill).toBe("opinion");
    expect(input.details?.task).toBe(2);
  });

  it("files an attempt that produced nothing as incomplete", () => {
    // Reaching the receipt is not doing the drill. `computeSessionXp` pays an
    // incomplete attempt nothing while still showing it in the history.
    expect(drillSessionInput(TASK2, { worked: false }, 1_000).incomplete).toBe(true);
    expect(drillSessionInput(TASK2, { worked: true }, 1_000).incomplete).toBe(false);
  });

  it("gives every set its own dedupe key", () => {
    // The default key is module+source+activityType, which every set of one
    // drill shares — a second honest set finished inside the three-minute
    // window would be swallowed as a double-click.
    const a = drillSessionInput(TASK2, { worked: true }, 1_000);
    const b = drillSessionInput(TASK2, { worked: true }, 2_000);
    expect(a.submitId).not.toBe(b.submitId);
    expect(a.submitId).toBe("writing:task-2/opinion:1000");
  });
});
