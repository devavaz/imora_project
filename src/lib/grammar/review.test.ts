import { describe, expect, it } from "vitest";

import {
  FLAGGED_PER_NODE,
  REVIEW_SESSION_SIZE,
  applyResults,
  applyReviewResults,
  buildReviewQueue,
  dueCount,
  gradedScore,
  nextDueAt,
  nodeOfKey,
  ratingFor,
  reviewKey,
} from "@/lib/grammar/review";
import { applyRating, type SrsMap } from "@/lib/srs/leitner";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";

const DAY = 86_400_000;
const NOW = 1_700_000_000_000;

function result(over: Partial<ExerciseResult> & { id: string }): ExerciseResult {
  return { kind: "gap", firstTry: true, attempts: 1, revealed: false, ...over };
}

function gap(id: string): Exercise {
  return {
    kind: "gap",
    id,
    prompt: "p",
    why: "w",
    sentence: "a ___ b",
    options: ["x", "y"],
    answer: 0,
  };
}

describe("reviewKey", () => {
  it("is node-scoped, because exercise ids are only unique per file", () => {
    expect(reviewKey("articles", "a-1")).not.toBe(reviewKey("agreement", "a-1"));
    expect(nodeOfKey(reviewKey("articles", "a-1"))).toBe("articles");
  });

  it("reports null for anything that is not one of ours", () => {
    expect(nodeOfKey("w:exacerbate")).toBeNull();
  });
});

describe("ratingFor", () => {
  it("right first time is good", () => {
    expect(ratingFor(result({ id: "a" }))).toBe("good");
  });

  it("one miss is hard", () => {
    expect(ratingFor(result({ id: "a", firstTry: false, attempts: 2 }))).toBe("hard");
  });

  it("two misses is again", () => {
    expect(ratingFor(result({ id: "a", firstTry: false, attempts: 3 }))).toBe("again");
  });

  it("a revealed answer is again however few attempts came first", () => {
    // Asking to be shown is the one outcome that proves they did not know it.
    expect(ratingFor(result({ id: "a", revealed: true, attempts: 1 }))).toBe("again");
  });

  it("never returns easy — a graded exercise gives no such signal", () => {
    const every: ExerciseResult[] = [
      result({ id: "a" }),
      result({ id: "b", firstTry: false, attempts: 2 }),
      result({ id: "c", firstTry: false, attempts: 5 }),
      result({ id: "d", revealed: true }),
    ];
    expect(every.map(ratingFor)).not.toContain("easy");
  });
});

describe("applyResults", () => {
  it("schedules each answered exercise under its own key", () => {
    const delta = applyResults({}, "articles", [result({ id: "a-1" })], NOW);
    expect(Object.keys(delta)).toEqual(["articles::a-1"]);
    expect(delta["articles::a-1"].dueAt).toBe(NOW + DAY);
  });

  it("advances an existing entry rather than restarting it", () => {
    const first = applyResults({}, "n", [result({ id: "e" })], NOW);
    const second = applyResults(first, "n", [result({ id: "e" })], NOW + DAY);
    expect(second["n::e"].box).toBe(2);
  });

  it("schedules flashcards too — they are the one true recall kind", () => {
    const delta = applyResults({}, "n", [result({ id: "c", kind: "flashcard" })], NOW);
    expect(delta["n::c"]).toBeDefined();
  });
});

describe("gradedScore", () => {
  it("drops self-graded results, so 'I knew it' cannot pay", () => {
    expect(
      gradedScore([
        result({ id: "c", kind: "flashcard" }),
        result({ id: "g" }),
        result({ id: "h", firstTry: false, attempts: 2 }),
      ]),
    ).toEqual({ correct: 1, total: 2 });
  });

  it("a deck of nothing but cards scores nothing rather than everything", () => {
    expect(gradedScore([result({ id: "c", kind: "flashcard" })])).toEqual({
      correct: 0,
      total: 0,
    });
  });
});

describe("buildReviewQueue", () => {
  const pool = [
    { nodeId: "a", exercises: [gap("a1"), gap("a2"), gap("a3")] },
    { nodeId: "b", exercises: [gap("b1"), gap("b2")] },
  ];

  /** Every card answered once and now overdue by `days`. */
  function seeded(days: number): SrsMap {
    const entries: SrsMap = {};
    for (const { nodeId, exercises } of pool) {
      for (const e of exercises) {
        entries[reviewKey(nodeId, e.id)] = applyRating(null, "good", NOW - days * DAY);
      }
    }
    return entries;
  }

  it("returns nothing when nothing has been answered", () => {
    // The defect this pins: counting unseen items as due is what made the
    // vocabulary hub greet a first-time visitor with "1,186 words due today".
    expect(buildReviewQueue({ pool, entries: {}, now: NOW })).toEqual([]);
    expect(dueCount({ pool, entries: {}, now: NOW })).toBe(0);
  });

  it("returns nothing while the interval is still running", () => {
    const entries = seeded(0);
    expect(buildReviewQueue({ pool, entries, now: NOW })).toEqual([]);
  });

  it("interleaves across lessons rather than emptying one first", () => {
    const cards = buildReviewQueue({ pool, entries: seeded(5), now: NOW });
    expect(cards).toHaveLength(5);
    // a, b, a, b, a — every lesson gets a turn before any gets a second.
    expect(cards.slice(0, 4).map((c) => c.nodeId)).toEqual(["a", "b", "a", "b"]);
  });

  it("leads with the oldest debt", () => {
    const entries = seeded(2);
    entries["b::b1"] = applyRating(null, "good", NOW - 40 * DAY);
    const cards = buildReviewQueue({ pool, entries, now: NOW });
    expect(cards[0].key).toBe("b::b1");
  });

  it("caps a sitting", () => {
    const many = Array.from({ length: 40 }, (_, i) => gap(`x${i}`));
    const big = [{ nodeId: "a", exercises: many }];
    const entries: SrsMap = {};
    for (const e of many) entries[reviewKey("a", e.id)] = applyRating(null, "good", NOW - 5 * DAY);
    expect(buildReviewQueue({ pool: big, entries, now: NOW })).toHaveLength(REVIEW_SESSION_SIZE);
    // The count is the backlog, not the sitting — the rail must not say "12"
    // when forty are owed.
    expect(dueCount({ pool: big, entries, now: NOW })).toBe(40);
  });

  it("scopes to a chapter when asked — this is what a checkpoint is", () => {
    const cards = buildReviewQueue({
      pool,
      entries: seeded(5),
      now: NOW,
      nodeIds: new Set(["b"]),
    });
    expect(cards.map((c) => c.nodeId)).toEqual(["b", "b"]);
  });
});

describe("nextDueAt", () => {
  it("is null before anything has been answered", () => {
    expect(nextDueAt({ pool: [{ nodeId: "a", exercises: [gap("a1")] }], entries: {} })).toBeNull();
  });

  it("names the soonest card so the rail can say when, not just that", () => {
    const entries = applyResults({}, "a", [result({ id: "a1" })], NOW);
    expect(nextDueAt({ pool: [{ nodeId: "a", exercises: [gap("a1")] }], entries })).toBe(NOW + DAY);
  });
});

describe("applyReviewResults", () => {
  const cards = [
    { key: "a::e1", nodeId: "a", exercise: gap("e1"), dueAt: NOW },
    { key: "b::e2", nodeId: "b", exercise: gap("e2"), dueAt: NOW },
  ];

  it("sends each result back to the lesson it was dealt from", () => {
    const delta = applyReviewResults(
      {},
      cards,
      [result({ id: "e1" }), result({ id: "e2", firstTry: false, attempts: 2 })],
      NOW,
    );
    expect(Object.keys(delta).sort()).toEqual(["a::e1", "b::e2"]);
    expect(delta["a::e1"].box).toBe(1);
  });

  it("drops a result it cannot place rather than guessing a lesson", () => {
    expect(applyReviewResults({}, cards, [result({ id: "ghost" })], NOW)).toEqual({});
  });
});

describe("buildReviewQueue id collisions", () => {
  it("never deals two cards with the same exercise id", () => {
    // PracticeDeck keys its state and its reported results by exercise.id, and
    // ids are only unique within a file — two lessons naming one the same way
    // would land both results on whichever card the map hit last.
    const pool = [
      { nodeId: "a", exercises: [gap("shared")] },
      { nodeId: "b", exercises: [gap("shared")] },
    ];
    const entries: SrsMap = {
      "a::shared": applyRating(null, "good", NOW - 5 * DAY),
      "b::shared": applyRating(null, "good", NOW - 5 * DAY),
    };
    const cards = buildReviewQueue({ pool, entries, now: NOW });
    expect(cards).toHaveLength(1);
    expect(new Set(cards.map((c) => c.exercise.id)).size).toBe(cards.length);
  });
});

describe("flagged nodes", () => {
  const pool = [
    { nodeId: "a", exercises: [gap("a1"), gap("a2"), gap("a3")] },
    { nodeId: "b", exercises: [gap("b1"), gap("b2"), gap("b3"), gap("b4"), gap("b5")] },
  ];

  it("puts a never-opened lesson into the deck when the examiner names it", () => {
    // The whole point: the reader has an error the road has not asked them
    // about yet, often in a lesson they have never opened.
    const cards = buildReviewQueue({
      pool,
      entries: {},
      now: NOW,
      flagged: new Set(["b"]),
    });
    expect(cards.map((c) => c.nodeId)).toEqual(["b", "b", "b"]);
  });

  it("is worth three exercises, not a whole lesson", () => {
    // One essay can flag three nodes; three whole sets is up to 24 items, a
    // backlog wearing the costume of a to-do list.
    const cards = buildReviewQueue({
      pool,
      entries: {},
      now: NOW,
      flagged: new Set(["a", "b"]),
    });
    for (const nodeId of ["a", "b"]) {
      expect(cards.filter((c) => c.nodeId === nodeId).length).toBeLessThanOrEqual(
        FLAGGED_PER_NODE,
      );
    }
  });

  it("still counts as work to do, so the rail says so", () => {
    expect(dueCount({ pool, entries: {}, flagged: new Set(["b"]) })).toBe(FLAGGED_PER_NODE);
  });

  it("ranks behind anything genuinely overdue", () => {
    // An error the reader met and forgot outranks one just named.
    const entries: SrsMap = { "a::a1": applyRating(null, "good", NOW - 9 * DAY) };
    const cards = buildReviewQueue({
      pool,
      entries,
      now: NOW,
      flagged: new Set(["b"]),
    });
    expect(cards[0].key).toBe("a::a1");
    expect(cards.slice(1).every((c) => c.nodeId === "b")).toBe(true);
  });

  it("never re-deals an exercise that is already on the schedule", () => {
    // Answered once, it follows the normal interval — the flag must not drag
    // it back and reset what the reader has built.
    const entries: SrsMap = { "b::b1": applyRating(null, "good", NOW) };
    const cards = buildReviewQueue({
      pool,
      entries,
      now: NOW,
      flagged: new Set(["b"]),
    });
    expect(cards.map((c) => c.exercise.id)).not.toContain("b1");
  });

  it("changes nothing when the flag names a lesson the reader cannot reach", () => {
    expect(
      buildReviewQueue({ pool, entries: {}, now: NOW, flagged: new Set(["ghost"]) }),
    ).toEqual([]);
  });
});
