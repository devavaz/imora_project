import { describe, expect, it } from "vitest";

import { drillSetSessionInput, drillSetSubmitId } from "./set-session";

const base = {
  type: "short_answer",
  label: "Short answer",
  skill: "reading",
  drillIds: ["rd-short-answer-coral"],
  correct: 5,
  total: 6,
};

describe("what a finished drill set files", () => {
  it("tells two different sets apart even when they share a source", () => {
    // The bug this module exists for. `recordPracticeSession` derives its
    // dedupe key from module + source + activity type when none is given, and
    // 88 of the published reading drills share a (source, question type) pair
    // with another — seven `short_answer` drills all read "original". Two of
    // them finished inside the three-minute window became one session: the
    // second earned no XP, advanced no streak, reached no attempts feed and
    // marked none of its drills done on the account.
    const first = drillSetSessionInput({ ...base, source: "original", runId: "a1" });
    const second = drillSetSessionInput({
      ...base,
      source: "original",
      drillIds: ["rd-short-answer-volcano"],
      runId: "b2",
    });
    expect(first.submitId).not.toBe(second.submitId);
  });

  it("gives one run one id, so a retry of the same POST still dedupes", () => {
    // The other half: `postJsonWithRetry` re-sends the identical body, and that
    // must not pay the learner twice.
    const once = drillSetSessionInput({ ...base, source: "original", runId: "a1" });
    const retried = drillSetSessionInput({ ...base, source: "original", runId: "a1" });
    expect(once.submitId).toBe(retried.submitId);
  });

  it("keeps a partial save distinct from finishing the same run", () => {
    // Mark three, leave, come back and finish: two facts, not one repeated.
    expect(drillSetSubmitId("short_answer", "a1", true)).not.toBe(
      drillSetSubmitId("short_answer", "a1", false),
    );
  });

  it("does not key on the source, which is what collided", () => {
    const a = drillSetSessionInput({ ...base, source: "Wikipedia/Coral_reef", runId: "a1" });
    const b = drillSetSessionInput({ ...base, source: "NASA", runId: "a1" });
    expect(a.submitId).toBe(b.submitId);
  });

  it("files the fields the hub and the attempts feed read", () => {
    const input = drillSetSessionInput({
      ...base,
      source: "original",
      runId: "a1",
      durationSeconds: 214,
      perDrill: [{ correct: 5, total: 6, seconds: 214 }],
    });
    // `activity_type` is what per-type accuracy folds on; `skill` is what puts
    // the attempt under the right tab; `drill_ids` is what marks the cards done
    // on the learner's other devices.
    expect(input.module).toBe("drill");
    expect(input.activityType).toBe("short_answer");
    expect(input.skill).toBe("reading");
    expect(input.drillIds).toEqual(["rd-short-answer-coral"]);
    expect(input.label).toBe("Short answer drill");
    expect(input.durationSeconds).toBe(214);
    expect(input.details).toEqual({ perDrill: [{ correct: 5, total: 6, seconds: 214 }] });
    expect(input.incomplete).toBeUndefined();
  });

  it("flags an abandoned set and sends it on the unload path", () => {
    const input = drillSetSessionInput({
      ...base,
      source: "original",
      runId: "a1",
      incomplete: true,
      keepalive: true,
    });
    expect(input.incomplete).toBe(true);
    expect(input.keepalive).toBe(true);
    expect(input.submitId?.endsWith(":i")).toBe(true);
  });
});
