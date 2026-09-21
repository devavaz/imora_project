import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyDocumentUpdates } from "@/lib/db/patch";
import type { SessionFingerprint } from "@/lib/aggregates";

/** In-memory document store: enough of `@/lib/db` for the loader, counting reads. */
const docs = new Map<string, Record<string, unknown>>();
let reads = 0;

function makeRef(path: string) {
  return {
    path,
    collection: (sub: string) => ({ doc: (id: string) => makeRef(`${path}/${sub}/${id}`) }),
    get: async () => {
      reads++;
      const data = docs.get(path);
      return { exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
    },
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
      docs.set(path, applyDocumentUpdates(opts?.merge ? (docs.get(path) ?? null) : null, data, { merge: opts?.merge === true }));
    },
  };
}

vi.mock("@/lib/db", async () => {
  const { FieldValue } = await import("@/lib/db/field-value");
  return { FieldValue, db: { collection: (c: string) => ({ doc: (id: string) => makeRef(`${c}/${id}`) }) } };
});

const { buildStudentSnapshot, getStudentSnapshot, snapshotForModel, hasPracticeData, _clearSnapshotMemo } =
  await import("./context");

const at = (day: string) => `${day}T09:00:00.000Z`;
const drill = (over: Partial<SessionFingerprint>): SessionFingerprint => ({
  module: "drill",
  skill: "reading",
  activity_type: "matching_headings",
  correct_count: 3,
  total_questions: 7,
  completed_at: at("2026-09-18"),
  time_spent_seconds: 600,
  ...over,
});

const profile = {
  displayName: "Aziza Karimova",
  targetBand: 7,
  satTestDate: "2026-10-12",
  telegramTimezone: "Asia/Tashkent",
  streak: 4,
};

const sessions: SessionFingerprint[] = [
  drill({}),
  drill({ correct_count: 5, total_questions: 12, completed_at: at("2026-09-17") }),
  drill({ activity_type: "map_labeling", skill: "listening", correct_count: 4, total_questions: 5 }),
  // Legacy row with no skill: a listening-only type still lands on listening.
  drill({ activity_type: "map_labeling", skill: null, correct_count: 1, total_questions: 5 }),
  // Grammar checkpoints are saved as drills and are not an IELTS question type.
  drill({ activity_type: "grammar-checkpoint", skill: "grammar", correct_count: 0, total_questions: 10 }),
  // An abandoned run is not evidence.
  drill({ activity_type: "true_false_not_given", correct_count: 0, total_questions: 10, incomplete: true }),
  {
    module: "writing",
    band_estimate: 6,
    criteria: [
      { name: "Task Response", band: 5.5 },
      { name: "Lexical Resource", band: 6.5 },
    ],
    completed_at: at("2026-09-10"),
  },
  {
    module: "speaking",
    band_estimate: 6.5,
    criteria: [{ name: "Lexical Resource", band: 7 }],
    completed_at: at("2026-09-09"),
  },
  { module: "reading", activity_type: "full", band_estimate: 5.5, completed_at: at("2026-09-08") },
];

describe("buildStudentSnapshot", () => {
  const snap = buildStudentSnapshot({
    profile,
    sessions,
    day: "2026-09-19",
    flagged: {
      "agreement": { at: 1 },
      "conditionals": { at: 5 },
      "not-a-node": { at: 9 },
    },
    planTasks: {
      "2026-09-19": [{ done: true, minutes: 20 }, { minutes: 25 }],
      "2026-09-18": [{ done: true }, { done: false }],
      "2026-09-15": [{ done: true }],
      "2026-09-01": [{ done: false }], // outside the week
    },
  });

  it("reads accuracy per question type, reading and listening apart, weakest first", () => {
    expect(snap.types).toEqual([
      { skill: "reading", type: "matching_headings", label: "Matching Headings", acc: 42, q: 19, n: 2 },
      { skill: "listening", type: "map_labeling", label: "Map / Plan Labelling", acc: 50, q: 10, n: 2 },
    ]);
  });

  it("keeps writing and speaking criteria apart — Lexical Resource is in both", () => {
    expect(snap.writing).toEqual([
      { c: "Task Response", band: 5.5, n: 1 },
      { c: "Lexical Resource", band: 6.5, n: 1 },
    ]);
    expect(snap.speaking).toEqual([{ c: "Lexical Resource", band: 7, n: 1 }]);
  });

  it("carries the goal, the exam countdown and the gap", () => {
    expect(snap.name).toBe("Aziza");
    expect(snap.target).toBe(7);
    expect(snap.daysToExam).toBe(23);
    expect(snap.bands.reading).toBe(5.5);
    expect(snap.weakestSkill).toBe("reading");
    expect(snap.gap).toBe(round1(7 - (snap.overall as number)));
  });

  it("counts plan ticks for today and the seven days before", () => {
    expect(snap.plan).toEqual({
      today: { done: 1, total: 2, minutes: 45 },
      week: { done: 2, total: 3, pct: 67 },
    });
  });

  it("keeps only flagged grammar nodes that exist, newest first", () => {
    expect(snap.grammar.map((g) => g.id)).toEqual(["conditionals", "agreement"]);
    expect(snap.grammar[0].title).toBeTruthy();
  });

  it("summarises recent activity", () => {
    expect(snap.activity).toEqual({
      lastPractice: "2026-09-18",
      daysSincePractice: 1,
      sessions7d: 6,
      minutes7d: 60,
      streak: 4,
    });
  });

  it("goes to the model as one line, with nothing empty in it", () => {
    const wire = snapshotForModel(buildStudentSnapshot({ profile: {}, sessions: [], day: "2026-09-19" }));
    expect(wire).not.toContain("\n");
    expect(wire).not.toContain("null");
    expect(wire).not.toContain("[]");
    expect(JSON.parse(wire).day).toBe("2026-09-19");
    expect(snapshotForModel(snap)).not.toMatch(/\n| {2}/);
  });

  it("says when there is nothing to coach yet", () => {
    expect(hasPracticeData(snap)).toBe(true);
    expect(hasPracticeData(buildStudentSnapshot({ profile: {}, sessions: [], day: "2026-09-19" }))).toBe(false);
  });
});

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

describe("getStudentSnapshot caching", () => {
  beforeEach(() => {
    docs.clear();
    reads = 0;
    _clearSnapshotMemo();
    docs.set("profiles/u1", profile);
    docs.set("profiles/u1/aggregates/recent", { sessions });
  });

  it("builds once per local day, then answers from the cache", async () => {
    const morning = new Date("2026-09-19T04:00:00Z");
    const first = await getStudentSnapshot("u1", { profile, now: morning });
    expect(first.day).toBe("2026-09-19");
    expect(docs.get("profiles/u1/aggregates/student_snapshot")).toBeTruthy();

    // Same instance: no reads at all.
    reads = 0;
    await getStudentSnapshot("u1", { profile, now: morning });
    expect(reads).toBe(0);

    // Another instance (memory empty): one read of the cached doc.
    _clearSnapshotMemo();
    reads = 0;
    const again = await getStudentSnapshot("u1", { profile, now: morning });
    expect(reads).toBe(1);
    expect(again).toEqual(first);
  });

  it("rebuilds on a new local day", async () => {
    await getStudentSnapshot("u1", { profile, now: new Date("2026-09-19T04:00:00Z") });
    const next = await getStudentSnapshot("u1", { profile, now: new Date("2026-09-19T20:00:00Z") });
    // 20:00 UTC is 01:00 the next day in Tashkent.
    expect(next.day).toBe("2026-09-20");
  });
});
