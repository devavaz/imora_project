import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyDocumentUpdates } from "./db/patch";
import { writePracticeSession, type WriteSessionInput } from "./session-write";
import { RETAKE_XP_FACTOR, XP_PER_CORRECT_SERVER } from "./session-xp";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  autoComplete: vi.fn(),
  invalidate: vi.fn(),
  nextId: 0,
}));

vi.mock("@/lib/db", async () => {
  const { FieldValue } = await import("./db/field-value");
  const collection = (path: string) => ({
    doc: (id = `session-${++mocks.nextId}`) => ({
      id,
      path: `${path}/${id}`,
      collection: (name: string) => collection(`${path}/${id}/${name}`),
    }),
  });
  return { FieldValue, db: { collection, runTransaction: mocks.transaction } };
});
vi.mock("@/lib/home-data", () => ({ invalidateHomePayload: mocks.invalidate }));
vi.mock("@/lib/planner/auto-complete.server", () => ({
  autoCompletePlanTasks: mocks.autoComplete,
}));

type Data = Record<string, unknown>;
type Ref = { path: string };
type TestTx = {
  claim(ref: Ref, data: Data): Promise<boolean>;
  get(ref: Ref): Promise<{ exists: boolean; data(): Data | undefined }>;
  set(ref: Ref, data: Data, options?: { merge?: boolean }): void;
};

// Model the adapter's READ COMMITTED behavior: missing SELECT FOR UPDATE
// results are cached but do not lock anything; unique-key claims wait for
// competing inserts. Writes become visible together at commit. This exercises
// the real session/XP/streak/leaderboard workflow without connecting to a DB.
function transactionalStore() {
  const rows = new Map<string, Data>();
  const locks = new Map<string, Promise<void>>();
  async function run<T>(callback: (tx: TestTx) => Promise<T>): Promise<T> {
    const held = new Set<string>();
    const release: (() => void)[] = [];
    const cache = new Map<string, Data | undefined>();
    const inserted = new Map<string, Data>();
    const writes: { ref: Ref; data: Data; merge: boolean }[] = [];
    const lock = async (path: string) => {
      if (held.has(path)) return;
      const previous = locks.get(path) ?? Promise.resolve();
      let unlock!: () => void;
      const waiting = new Promise<void>((resolve) => { unlock = resolve; });
      locks.set(path, previous.then(() => waiting));
      await previous;
      held.add(path);
      release.push(unlock);
    };
    try {
      const result = await callback({
        async claim(ref, data) {
          // Existing rows need no insertion; the subsequent get locks them.
          if (rows.has(ref.path)) {
            cache.delete(ref.path);
            return false;
          }
          await lock(ref.path);
          if (rows.has(ref.path)) {
            cache.delete(ref.path);
            return false;
          }
          inserted.set(ref.path, structuredClone(data));
          cache.set(ref.path, structuredClone(data));
          return true;
        },
        async get(ref) {
          if (!cache.has(ref.path)) {
            if (rows.has(ref.path)) await lock(ref.path);
            cache.set(ref.path, structuredClone(rows.get(ref.path)));
          }
          const data = cache.get(ref.path);
          return { exists: data !== undefined, data: () => structuredClone(data) };
        },
        set(ref, data, options) {
          writes.push({ ref, data, merge: options?.merge === true });
        },
      });
      const committed = new Map(inserted);
      for (const { ref, data, merge } of writes) {
        const current = committed.has(ref.path)
          ? committed.get(ref.path)
          : cache.has(ref.path) ? cache.get(ref.path) : rows.get(ref.path);
        committed.set(ref.path, applyDocumentUpdates(current ?? null, data, { merge }));
      }
      for (const [path, data] of committed) rows.set(path, data);
      return result;
    } finally {
      for (const unlock of release.reverse()) unlock();
    }
  }
  return { rows, run };
}

/* Derived from the rate rather than typed, so a rate change shows up as one
   failing assertion in session-write.test.ts and not as six here. */
const EXAM_XP = 10 * XP_PER_CORRECT_SERVER;
const RETAKE_XP = Math.round(EXAM_XP * RETAKE_XP_FACTOR);

const input: WriteSessionInput = {
  uid: "learner",
  module: "reading",
  correct_count: 10,
  total_questions: 40,
  server_scored: true,
  submit_id: "submission-1",
};

describe("writePracticeSession transactional workflow", () => {
  let store: ReturnType<typeof transactionalStore>;
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.nextId = 0;
    store = transactionalStore();
    mocks.transaction.mockImplementation(store.run);
  });

  it.each([false, true])("deduplicates concurrent first submissions (existing profile: %s)", async (existingProfile) => {
    if (existingProfile) store.rows.set("profiles/learner", { xp: 20, displayName: "Ada" });
    const results = await Promise.all(Array.from({ length: 6 }, () => writePracticeSession(input)));
    expect(results.filter((result) => result.duplicate)).toHaveLength(5);
    expect(new Set(results.map((result) => result.sessionId)).size).toBe(1);
    expect(results.map((result) => result.xp_earned)).toEqual(Array(6).fill(EXAM_XP));
    expect([...store.rows.keys()].filter((path) => path.startsWith("practice_sessions/"))).toHaveLength(1);
    expect(store.rows.get("profiles/learner")?.xp).toBe(existingProfile ? 20 + EXAM_XP : EXAM_XP);
    const daily = [...store.rows.entries()].find(([path]) => path.includes("/dailyActivity/"))?.[1];
    expect(daily?.problemsSolved).toBe(1);
    expect(store.rows.get("profiles/learner/aggregates/recent")?.sessions).toHaveLength(1);
    const ranked = [...store.rows.entries()].find(([path]) => path.startsWith("leaderboard_scores/"))?.[1];
    expect(ranked?.sessions).toBe(1);
    expect(ranked?.xp).toBe(EXAM_XP);
    expect(mocks.autoComplete).toHaveBeenCalledTimes(1);
  });

  it("preserves distinct concurrent first sessions and reduces the retake award", async () => {
    const results = await Promise.all(["first", "second"].map((submit_id) => writePracticeSession({
      ...input, submit_id, source: "paper-1", activity_type: "full-test",
    })));
    expect(results.every((result) => !result.duplicate)).toBe(true);
    expect(results.map((result) => result.xp_earned).sort((a, b) => a - b)).toEqual([RETAKE_XP, EXAM_XP]);
    expect(store.rows.get("profiles/learner")?.xp).toBe(EXAM_XP + RETAKE_XP);
    expect(store.rows.get("profiles/learner/aggregates/recent")?.sessions).toHaveLength(2);
    const daily = [...store.rows.entries()].find(([path]) => path.includes("/dailyActivity/"))?.[1];
    expect(daily?.problemsSolved).toBe(2);
  });

  it("gives a blank sheet no completion key, so the real attempt after it is a first attempt", async () => {
    const blank = await writePracticeSession({
      ...input, correct_count: 0, incomplete: true,
      submit_id: "blank-1", source: "paper-1", activity_type: "full-test",
    });
    expect(blank.xp_earned).toBe(0);
    expect(store.rows.get("profiles/learner/aggregates/completedTests")).toBeUndefined();

    const real = await writePracticeSession({
      ...input, submit_id: "real-1", source: "paper-1", activity_type: "full-test",
    });
    expect(real.xp_earned).toBe(EXAM_XP);
  });

  it("treats overlapping scopes of one paper as a retake, and disjoint ones as fresh", async () => {
    const p1 = await writePracticeSession({
      ...input, submit_id: "p1", source: "paper-1", activity_type: "passage-1",
    });
    expect(p1.xp_earned).toBe(EXAM_XP);
    // A different passage of the same paper is new material.
    const p2 = await writePracticeSession({
      ...input, submit_id: "p2", source: "paper-1", activity_type: "passage-2",
    });
    expect(p2.xp_earned).toBe(EXAM_XP);
    // The full paper covers both passages already done — a retake. Before the
    // overlap check this was the harvest: probe each part for its key, then
    // hand in the full paper perfectly at full XP.
    const full = await writePracticeSession({
      ...input, submit_id: "f", source: "paper-1", activity_type: "full",
    });
    expect(full.xp_earned).toBe(RETAKE_XP);
    // And a passage after the full paper is a retake the other way round.
    const p3 = await writePracticeSession({
      ...input, submit_id: "p3", source: "paper-1", activity_type: "passage-3",
    });
    expect(p3.xp_earned).toBe(RETAKE_XP);
  });

  it("counts both of two learners opening a tier's season at once", async () => {
    await Promise.all(["ada", "bo"].map((uid) => writePracticeSession({ ...input, uid })));
    const cursor = [...store.rows.entries()].find(([path]) => path.startsWith("leaderboard_divisions/"))?.[1];
    expect(cursor?.filled).toBe(2);
  });

  it("allows an expired key once and deduplicates concurrent retries", async () => {
    const first = await writePracticeSession(input);
    const dedupe = [...store.rows.entries()].find(([path]) => path.includes("/dedupe_"))!;
    store.rows.set(dedupe[0], { ...dedupe[1], completedAt: new Date(Date.now() - 180_001).toISOString() });
    const results = await Promise.all([writePracticeSession(input), writePracticeSession(input)]);
    expect(results.filter((result) => result.duplicate)).toHaveLength(1);
    expect(results[0].sessionId).not.toBe(first.sessionId);
    expect(results[1].sessionId).toBe(results[0].sessionId);
    expect(store.rows.get("profiles/learner")?.xp).toBe(EXAM_XP * 2);
  });

  it("rolls back the initial profile claim when the workflow fails", async () => {
    mocks.transaction.mockImplementation((callback: (tx: TestTx) => Promise<unknown>) => store.run(async (tx) => {
      await callback(tx);
      throw new Error("commit failed");
    }));
    await expect(writePracticeSession(input)).rejects.toThrow("commit failed");
    expect(store.rows.size).toBe(0);
    expect(mocks.autoComplete).not.toHaveBeenCalled();
    expect(mocks.invalidate).not.toHaveBeenCalled();
  });
});
