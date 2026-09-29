import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyDocumentUpdates } from "@/lib/db/patch";
import { FieldValue } from "@/lib/db/field-value";

/**
 * In-memory stand-in for the document store. It runs the *real*
 * `applyDocumentUpdates`, so a test here fails for the same reason production
 * would — which is the whole point: the bug this file exists to lock down was a
 * `set(..., {merge:true})` whose nested object replaced the completion map
 * instead of adding to it.
 */
const docs = new Map<string, Record<string, unknown>>();

function snapOf(path: string) {
  const data = docs.get(path);
  return { exists: data !== undefined, data: () => (data ? { ...data } : {}) };
}

function makeRef(path: string) {
  return {
    path,
    collection: (sub: string) => ({ doc: (id: string) => makeRef(`${path}/${sub}/${id}`) }),
    get: async () => snapOf(path),
  };
}

const tx = {
  get: async (ref: { path: string }) => snapOf(ref.path),
  claim: async (ref: { path: string }, data: object) => {
    if (docs.has(ref.path)) return false;
    docs.set(ref.path, applyDocumentUpdates(null, data as Record<string, unknown>, { merge: false }));
    return true;
  },
  set: (ref: { path: string }, data: object, opts?: { merge?: boolean }) => {
    const prev = opts?.merge ? (docs.get(ref.path) ?? null) : null;
    docs.set(
      ref.path,
      applyDocumentUpdates(prev, data as Record<string, unknown>, {
        merge: opts?.merge === true,
      }),
    );
  },
  update: () => {},
  delete: () => {},
};

vi.mock("@/lib/db", async () => {
  const { FieldValue: FV } = await import("@/lib/db/field-value");
  return {
    FieldValue: FV,
    db: {
      collection: (col: string) => ({ doc: (id: string) => makeRef(`${col}/${id}`) }),
      runTransaction: async <T>(fn: (t: unknown) => Promise<T>) => fn(tx),
    },
  };
});

vi.mock("@/lib/home-data", () => ({ invalidateHomePayload: vi.fn() }));

const { awardLessonCompletion } = await import("./award");
const { XP_PER_LESSON } = await import("@/lib/curriculum-core");
const { DAY_XP_FIELD } = await import("@/lib/daily-xp");

const UID = "u1";
const PROFILE = `profiles/${UID}`;

function profile(): Record<string, unknown> {
  return docs.get(PROFILE) ?? {};
}

function progress(): Record<string, boolean> {
  return (profile().courseProgress as Record<string, boolean>) ?? {};
}

describe("awardLessonCompletion", () => {
  beforeEach(() => {
    docs.clear();
    // A profile with a fixed timezone keeps the daily-activity doc id stable.
    docs.set(PROFILE, { timezone: "Asia/Tashkent", xp: 0 });
  });

  it("pays the lesson rate and records the completion", async () => {
    const res = await awardLessonCompletion({
      uid: UID,
      key: "reading/skimming/lesson-1",
      minutes: 12,
    });

    expect(res.firstTime).toBe(true);
    expect(res.xpEarned).toBe(XP_PER_LESSON);
    expect(res.xp).toBe(XP_PER_LESSON);
    expect(profile().xp).toBe(XP_PER_LESSON);
    expect(profile().completedLessons).toBe(1);
    expect(progress()["reading/skimming/lesson-1"]).toBe(true);
  });

  it("keeps every earlier completion when a second lesson lands", async () => {
    await awardLessonCompletion({ uid: UID, key: "reading/skimming/lesson-1" });
    await awardLessonCompletion({ uid: UID, key: "admission/foundation/true-cost" });
    await awardLessonCompletion({ uid: UID, key: "curriculum/clause" });

    expect(progress()).toEqual({
      "reading/skimming/lesson-1": true,
      "admission/foundation/true-cost": true,
      "curriculum/clause": true,
    });
    expect(profile().xp).toBe(XP_PER_LESSON * 3);
  });

  it("pays a lesson once, however many times it is submitted", async () => {
    await awardLessonCompletion({ uid: UID, key: "grammar/articles" });
    const again = await awardLessonCompletion({ uid: UID, key: "grammar/articles" });

    expect(again).toMatchObject({ firstTime: false, xpEarned: 0 });
    expect(profile().xp).toBe(XP_PER_LESSON);
    expect(profile().completedLessons).toBe(1);
  });

  it("earns the day: streak, study seconds and a problem on the daily row", async () => {
    await awardLessonCompletion({ uid: UID, key: "curriculum/clause", minutes: 8 });

    expect(profile().streak).toBe(1);
    const today = String(profile().last_active_date);
    const daily = docs.get(`${PROFILE}/dailyActivity/${today}`)!;
    expect(daily.lessonsCompleted).toBe(1);
    expect(daily.lessonSeconds).toBe(8 * 60);
    expect(daily.problemsSolved).toBe(1);
  });

  it("puts the payout on the day's XP counter, so home's weekly bar sees it", async () => {
    // A lesson writes no `practice_sessions` row, so this counter is the only
    // place the dashboard can find the XP it just paid.
    await awardLessonCompletion({ uid: UID, key: "curriculum/clause" });
    await awardLessonCompletion({ uid: UID, key: "curriculum/tense" });

    const today = String(profile().last_active_date);
    const daily = docs.get(`${PROFILE}/dailyActivity/${today}`)!;
    expect(daily[DAY_XP_FIELD]).toBe(2 * XP_PER_LESSON);
  });

  it("adds nothing to the day's XP when the lesson pays nothing", async () => {
    await awardLessonCompletion({ uid: UID, key: "curriculum/free", xp: 0 });

    const today = String(profile().last_active_date);
    const daily = docs.get(`${PROFILE}/dailyActivity/${today}`)!;
    expect(daily[DAY_XP_FIELD]).toBeUndefined();
  });

  it("credits ranked XP so lessons show up on the leaderboard", async () => {
    await awardLessonCompletion({ uid: UID, key: "curriculum/clause" });

    const score = [...docs.entries()].find(([path]) =>
      path.startsWith("leaderboard_scores/"),
    );
    expect(score).toBeDefined();
    expect(score![1].xp).toBe(XP_PER_LESSON);
  });

  it("clamps an absurd `minutes` rather than trusting it", async () => {
    await awardLessonCompletion({ uid: UID, key: "curriculum/clause", minutes: 100_000 });

    const today = String(profile().last_active_date);
    const daily = docs.get(`${PROFILE}/dailyActivity/${today}`)!;
    expect(daily.lessonSeconds).toBe(90 * 60);
  });

  it("refuses a key that would write outside the completion map", async () => {
    await expect(
      awardLessonCompletion({ uid: UID, key: "xp.streak" }),
    ).rejects.toThrow(/unusable lesson key/);
    expect(profile().xp).toBe(0);
  });
});

describe("FieldValue increment (sanity)", () => {
  it("is the real implementation, not a stub", () => {
    expect(applyDocumentUpdates({ xp: 4 }, { xp: FieldValue.increment(6) }, { merge: true })).toEqual(
      { xp: 10 },
    );
  });
});
