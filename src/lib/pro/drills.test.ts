import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Drill } from "@/data/drills/types";

/**
 * What this file protects: the two answers `/api/drills/submit` gives a learner
 * who has just finished a drill and cannot be scored.
 *
 * "Pro required" is a sentence about their account. Sending it because the
 * profile store was unreachable for a moment points a paying learner at the
 * pricing page and throws away the attempt they just spent ten minutes on.
 * `degraded` is how the route tells the two apart and answers 503 instead.
 */
const DRILL = {
  id: "rd-tfng-immune-system",
  skill: "reading",
  questionType: "true_false_not_given",
  source: "original",
  passage: { number: 1, title: "t", paragraphs: [], questionRange: [1, 6], groups: [] },
  group: { type: "true_false_not_given", range: [1, 6], items: [] },
  answers: {},
} as unknown as Drill;

let profileRead: () => Record<string, unknown> | null = () => null;
let freeIds: string[] = [];
let uid: string | null = "u-1";

vi.mock("@/lib/db", () => ({
  db: {
    collection: () => ({
      doc: () => ({
        get: async () => {
          const data = profileRead();
          return { exists: data !== null, data: () => data ?? {} };
        },
      }),
    }),
  },
}));
vi.mock("@/data/drills/queries", () => ({
  getDrillById: async (id: string) => (id === DRILL.id ? DRILL : null),
}));
vi.mock("@/data/drills/list", () => ({
  isDrillIdFree: async (drill: Drill) => freeIds.includes(drill.id),
}));
vi.mock("@/lib/auth-server", () => ({
  getUser: async () => (uid ? { uid } : null),
}));

const { canAccessDrill } = await import("./drills");

beforeEach(() => {
  profileRead = () => null;
  freeIds = [];
  uid = `u-${Math.random().toString(36).slice(2)}`; // `readUserPro` memoizes per uid
  vi.stubEnv("NODE_ENV", "production");
  // The degraded path logs the real error on purpose; the suite does not need
  // a stack trace printed through it to know the test passed.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the drill gate", () => {
  it("hands back the drill it loaded, so the caller need not load it twice", async () => {
    // Two full row reads per submit, on the path every learner ends every
    // drill on — and a window in which an admin edit could make the copy that
    // was checked and the copy that is marked disagree.
    freeIds = [DRILL.id];
    const access = await canAccessDrill(DRILL.id);
    expect(access.allowed).toBe(true);
    expect(access.drill).toBe(DRILL);
  });

  it("says a missing drill is missing, and carries no drill", async () => {
    const access = await canAccessDrill("no-such-drill");
    expect(access.found).toBe(false);
    expect(access.drill).toBeNull();
    expect(access.degraded).toBe(false);
  });

  it("refuses a paid drill to a free account without calling it degraded", async () => {
    profileRead = () => ({ pro: false });
    const access = await canAccessDrill(DRILL.id);
    expect(access.allowed).toBe(false);
    expect(access.degraded).toBe(false);
  });

  it("flags a profile read that failed rather than reporting 'not Pro'", async () => {
    profileRead = () => {
      throw Object.assign(new Error("too many connections"), { code: "53300" });
    };
    const access = await canAccessDrill(DRILL.id);
    expect(access.allowed).toBe(false);
    expect(access.degraded).toBe(true);
  });
});
