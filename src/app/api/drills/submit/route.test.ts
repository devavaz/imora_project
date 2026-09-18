import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Drill } from "@/data/drills/types";

/**
 * The answers this route gives when it cannot score a drill.
 *
 * Each of them is read by a learner who has just finished the work, so the
 * difference between them is the difference between "press Submit again" and
 * "the drill you are looking at does not exist". A swallowed database error
 * used to produce the second: `getDrillById` caught everything and returned
 * null, the gate read that as "no such drill", and a connection spike — the
 * one thing that happens when everybody submits at once — answered 404, the
 * one status a client is right never to retry.
 */
const DRILL = {
  id: "rd-tfng-reefs",
  skill: "reading",
  questionType: "true_false_not_given",
  source: "original",
  difficulty: "medium",
  passage: {
    number: 1,
    title: "Coral",
    paragraphs: [{ text: "Reefs cover little of the ocean floor." }],
    questionRange: [1, 2],
    groups: [],
  },
  group: {
    type: "true_false_not_given",
    range: [1, 2],
    items: [
      { number: 1, prompt: "Reefs cover little of the ocean floor." },
      { number: 2, prompt: "Reefs are found only in cold water." },
    ],
  },
  answers: { 1: "TRUE", 2: "FALSE" },
} as unknown as Drill;

class PoolExhausted extends Error {
  code = "53300";
  constructor() {
    super("remaining connection slots are reserved");
  }
}

let loadDrill: (id: string) => Drill | null = () => DRILL;
let free = true;
let proRead: () => Record<string, unknown> | null = () => ({ pro: true });

vi.mock("@/lib/auth-server", () => ({ getUser: async () => ({ uid: "u-1" }) }));
vi.mock("@/lib/rate-limit", () => ({
  callerKey: () => "u:u-1",
  checkRateLimit: async () => null,
}));
vi.mock("@/data/drills/queries", () => ({
  getDrillById: async (id: string) => loadDrill(id),
}));
vi.mock("@/data/drills/list", () => ({ isDrillIdFree: async () => free }));
vi.mock("@/data/tts/timings", () => ({ getAnswerTimings: () => null }));
vi.mock("@/lib/analytics/server", () => ({ trackServerAsync: () => {} }));
vi.mock("@/lib/db", () => ({
  db: {
    collection: () => ({
      doc: () => ({
        get: async () => {
          const data = proRead();
          return { exists: data !== null, data: () => data ?? {} };
        },
      }),
    }),
  },
}));

const { POST } = await import("./route");

function post(body: unknown): Request {
  return new Request("https://imora.uz/api/drills/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  loadDrill = () => DRILL;
  free = true;
  proRead = () => ({ pro: true });
  vi.stubEnv("NODE_ENV", "production");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/drills/submit", () => {
  it("marks the drill against the key the client never had", async () => {
    const res = await POST(post({ drillId: DRILL.id, answers: { 1: "TRUE", 2: "TRUE" } }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, drillId: DRILL.id, correct: 1, total: 2 });
    expect(body.correctAnswers).toEqual({ "1": "TRUE", "2": "FALSE" });
  });

  it("answers 503, not 404, when the database cannot be reached", async () => {
    loadDrill = () => {
      throw new PoolExhausted();
    };
    const res = await POST(post({ drillId: DRILL.id, answers: { 1: "TRUE" } }));
    expect(res.status).toBe(503);
  });

  it("answers 503, not 403, when the Pro check itself failed", async () => {
    // A paying learner told "Pro required" because a profile read timed out is
    // sent to the pricing page, and the attempt is gone.
    free = false;
    proRead = () => {
      throw new PoolExhausted();
    };
    const res = await POST(post({ drillId: DRILL.id, answers: { 1: "TRUE" } }));
    expect(res.status).toBe(503);
  });

  it("still refuses a paid drill to a free account", async () => {
    free = false;
    proRead = () => ({ pro: false });
    const res = await POST(post({ drillId: DRILL.id, answers: { 1: "TRUE" } }));
    expect(res.status).toBe(403);
  });

  it("still answers 404 for a drill that genuinely is not there", async () => {
    loadDrill = () => null;
    const res = await POST(post({ drillId: "no-such-drill", answers: { 1: "TRUE" } }));
    expect(res.status).toBe(404);
  });
});
