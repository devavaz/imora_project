import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Two sweeps that overlap — a scheduler retry, or a manual `?force=1` fired
 * while the hourly run is still going — each read the page before either has
 * stamped anyone. The day has to be claimed under the row lock before the
 * send, or every reader on the page hears from the bot twice.
 */

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();
let sendResult: { sent: boolean; reason?: "send-failed" } = { sent: true };
const sends: string[] = [];
const nudges: string[] = [];

// Transactions run one at a time, as the row lock makes them.
let chain: Promise<unknown> = Promise.resolve();

function ref(id: string) {
  return {
    id,
    async set(data: Doc) {
      store.set(id, { ...(store.get(id) ?? {}), ...data });
    },
  };
}

vi.mock("@/lib/db", () => ({
  db: {
    collection: () => {
      const query = {
        where: () => query,
        orderBy: () => query,
        limit: () => query,
        startAfter: () => query,
        async get() {
          const docs = [...store.entries()]
            .filter(([, d]) => d.telegramRemindersEnabled === true)
            .map(([id, d]) => ({ id, data: () => ({ ...d }) }));
          return { empty: docs.length === 0, docs };
        },
        doc: (id: string) => ref(id),
      };
      return query;
    },
    runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const run = chain.then(() => {
        const writes: [string, Doc][] = [];
        const tx = {
          get: async (r: { id: string }) => {
            const d = store.get(r.id);
            return { exists: !!d, data: () => (d ? { ...d } : undefined) };
          },
          set: (r: { id: string }, data: Doc) => writes.push([r.id, data]),
        };
        return fn(tx).then((out) => {
          for (const [id, data] of writes) store.set(id, { ...(store.get(id) ?? {}), ...data });
          return out;
        });
      });
      chain = run.catch(() => {});
      return run;
    },
  },
}));
vi.mock("@/lib/telegram/daily", () => ({
  DEFAULT_HOUR: 8,
  DEFAULT_TZ: "Asia/Tashkent",
  sendTodaysPlan: async (uid: string) => {
    await new Promise((r) => setTimeout(r, 5));
    sends.push(uid);
    return sendResult;
  },
}));
vi.mock("@/lib/telegram/admission", () => ({
  sendAdmissionPlan: async (uid: string) => {
    nudges.push(uid);
    return { sent: true };
  },
}));

process.env.CRON_SECRET = "s3cret";
const { GET } = await import("./route");

const fire = () =>
  GET(
    new Request("https://imora.uz/api/telegram/daily?force=1", {
      headers: { authorization: "Bearer s3cret" },
    }),
  );

beforeEach(() => {
  store.clear();
  sends.length = 0;
  nudges.length = 0;
  sendResult = { sent: true };
  for (const id of ["a", "b", "c"]) {
    store.set(id, { telegramRemindersEnabled: true, telegramChatId: 1, admissionOpenTasks: 2 });
  }
});

describe("GET /api/telegram/daily", () => {
  it("sends each reader once when two sweeps overlap", async () => {
    const [r1, r2] = await Promise.all([fire(), fire()]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(sends.sort()).toEqual(["a", "b", "c"]);
    expect(nudges.sort()).toEqual(["a", "b", "c"]);
  });

  it("hands the day back when the send fails, so a re-run can retry", async () => {
    sendResult = { sent: false, reason: "send-failed" };
    await fire();
    expect(sends.sort()).toEqual(["a", "b", "c"]);
    sendResult = { sent: true };
    await fire();
    expect(sends.length).toBe(6);
  });

  it("refuses without the cron secret", async () => {
    const res = await GET(new Request("https://imora.uz/api/telegram/daily?force=1"));
    expect(res.status).toBe(401);
    expect(sends).toEqual([]);
  });
});
