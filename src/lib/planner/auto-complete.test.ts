import { describe, expect, it } from "vitest";

import type { PlanTask } from "./plan";
import {
  hasMatchableEvidence,
  sessionCompletesTask,
  taskIdentity,
  tasksCompletedBy,
  type SessionEvidence,
} from "./auto-complete";

function task(over: Partial<PlanTask> & { href: string }): PlanTask {
  return {
    id: over.id ?? "t1",
    title: "Task",
    type: "reading",
    timeEstimate: "20m",
    ...over,
  };
}

/** A finished daily drill set, as `drill-runner.tsx` records it. */
const drillSession: SessionEvidence = {
  module: "drill",
  activityType: "note_completion",
  source: "daily",
  drillIds: ["a3f9", "b7c2"],
};

/** A submitted reading paper, as `/api/exams/submit` records it. */
const readingSession: SessionEvidence = {
  module: "reading",
  source: "cambridge-18/test-1",
  activityType: "full",
};

describe("taskIdentity", () => {
  it("reads the drill id out of a plan link", () => {
    expect(taskIdentity("/drills/note_completion?id=a3f9&source=daily")).toEqual({
      kind: "drill",
      drillId: "a3f9",
    });
    expect(taskIdentity("/drills/matching?skill=listening&id=s2-x1")).toMatchObject({
      drillId: "s2-x1",
    });
  });

  it("reads book, test and part out of an exam link", () => {
    expect(taskIdentity("/tests/reading/cambridge-18/1")).toEqual({
      kind: "test",
      skill: "reading",
      source: "cambridge-18/test-1",
      part: null,
    });
    expect(taskIdentity("/tests/writing/cambridge-18/3?part=2")).toEqual({
      kind: "test",
      skill: "writing",
      source: "cambridge-18/test-3",
      part: 2,
    });
  });

  it("has nothing to say about links that name no single item", () => {
    // Every one of these is a real plan href.
    expect(taskIdentity("/vocabulary")).toBeNull();
    expect(taskIdentity("/tests/speaking")).toBeNull();
    expect(taskIdentity("/drills")).toBeNull();
    expect(taskIdentity("/drills/note_completion?skill=listening")).toBeNull();
    expect(taskIdentity("/tests?skill=Writing")).toBeNull();
    expect(taskIdentity("https://elsewhere.example/tests/reading/x/1")).toBeNull();
  });
});

describe("sessionCompletesTask", () => {
  it("closes the drill the plan linked to", () => {
    expect(
      sessionCompletesTask(task({ href: "/drills/note_completion?id=a3f9" }), drillSession),
    ).toBe(true);
  });

  it("leaves a different drill of the same type open", () => {
    expect(
      sessionCompletesTask(task({ href: "/drills/note_completion?id=zz99" }), drillSession),
    ).toBe(false);
  });

  it("closes the paper the plan named", () => {
    expect(
      sessionCompletesTask(task({ href: "/tests/reading/cambridge-18/1" }), readingSession),
    ).toBe(true);
  });

  it("leaves a different book, test or skill open", () => {
    for (const href of [
      "/tests/reading/cambridge-15/1",
      "/tests/reading/cambridge-18/2",
      "/tests/listening/cambridge-18/1",
    ]) {
      expect(sessionCompletesTask(task({ href }), readingSession)).toBe(false);
    }
  });

  it("does not close a whole paper on one passage of it", () => {
    // Real practice, real XP — just not the thing the plan asked for.
    expect(
      sessionCompletesTask(task({ href: "/tests/reading/cambridge-18/1" }), {
        ...readingSession,
        activityType: "passage-2",
      }),
    ).toBe(false);
  });

  it("closes a writing task by that task, or by the full sitting", () => {
    const t = task({ href: "/tests/writing/cambridge-18/1?part=2", type: "writing" });
    const writing = { module: "writing", source: "cambridge-18/test-1" };
    expect(sessionCompletesTask(t, { ...writing, activityType: "academic-task-2" })).toBe(true);
    expect(sessionCompletesTask(t, { ...writing, activityType: "full" })).toBe(true);
    expect(sessionCompletesTask(t, { ...writing, activityType: "academic-task-1" })).toBe(false);
  });

  it("proves nothing from an abandoned set", () => {
    expect(
      sessionCompletesTask(task({ href: "/drills/note_completion?id=a3f9" }), {
        ...drillSession,
        incomplete: true,
      }),
    ).toBe(false);
  });

  it("never re-closes a task already done", () => {
    expect(
      sessionCompletesTask(
        task({ href: "/drills/note_completion?id=a3f9", done: true }),
        drillSession,
      ),
    ).toBe(false);
  });
});

describe("tasksCompletedBy", () => {
  it("closes every task the session proves, and only those", () => {
    const day: PlanTask[] = [
      task({ id: "drill", href: "/drills/note_completion?id=b7c2" }),
      task({ id: "paper", href: "/tests/reading/cambridge-18/1" }),
      task({ id: "vocab", href: "/vocabulary", type: "vocab" }),
      task({ id: "other-drill", href: "/drills/matching?id=zzz" }),
    ];
    expect(tasksCompletedBy(day, drillSession)).toEqual(["drill"]);
    expect(tasksCompletedBy(day, readingSession)).toEqual(["paper"]);
  });

  it("closes both writing tasks of a full sitting", () => {
    const day: PlanTask[] = [
      task({ id: "w1", href: "/tests/writing/cambridge-18/1?part=1", type: "writing" }),
      task({ id: "w2", href: "/tests/writing/cambridge-18/1?part=2", type: "writing" }),
    ];
    expect(
      tasksCompletedBy(day, {
        module: "writing",
        source: "cambridge-18/test-1",
        activityType: "full",
      }),
    ).toEqual(["w1", "w2"]);
  });

  it("survives a day with no plan", () => {
    expect(tasksCompletedBy(undefined, drillSession)).toEqual([]);
    expect(tasksCompletedBy(null, readingSession)).toEqual([]);
  });
});

describe("hasMatchableEvidence", () => {
  /** The guard exists so unplannable practice never costs a plan read. */
  it("is false for work no plan link can name", () => {
    expect(hasMatchableEvidence({ module: "speaking", source: "cue-card" })).toBe(false);
    expect(hasMatchableEvidence({ module: "podcast", source: "6-minute-english" })).toBe(false);
    expect(hasMatchableEvidence({ module: "drill", drillIds: [] })).toBe(false);
    expect(hasMatchableEvidence({ module: "reading" })).toBe(false);
  });

  it("is true for a finished drill set or a named paper", () => {
    expect(hasMatchableEvidence(drillSession)).toBe(true);
    expect(hasMatchableEvidence(readingSession)).toBe(true);
  });

  it("is false for an abandoned set, however much it carries", () => {
    expect(hasMatchableEvidence({ ...drillSession, incomplete: true })).toBe(false);
  });
});
