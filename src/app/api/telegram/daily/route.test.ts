import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DateTime } from "luxon";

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

let scans = 0;
let dueQueryFails = false;
const dueReturned: string[] = [];
const sweeps: number[] = [];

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
          scans++;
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
/**
 * Stands in for the SQL in `due-profiles.ts`: the enabled rows whose local
 * hour is within ±1 of their reminder hour, projected. Deliberately wider than
 * the route's gate, as the real query is, so the gate is what gets tested.
 */
vi.mock("@/lib/telegram/due-profiles", () => ({
  async loadDueReminderPage(opts: {
    cursor?: string;
    anyHour: boolean;
    defaultTz: string;
    defaultHour: number;
  }) {
    if (dueQueryFails) throw new Error("relation pg_timezone_names does not exist");
    const rows = [...store.entries()]
      .filter(([id, d]) => d.telegramRemindersEnabled === true && id > (opts.cursor ?? ""))
      .filter(([, d]) => {
        if (opts.anyHour) return true;
        const tz = (d.telegramTimezone as string) || opts.defaultTz;
        const hour = typeof d.telegramReminderHour === "number" ? d.telegramReminderHour : opts.defaultHour;
        const now = DateTime.now().setZone(tz);
        if (!now.isValid) return true;
        return [0, 1, 23].includes((now.hour - hour + 24) % 24);
      })
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, d]) => ({
        id,
        data: {
          telegramChatId: d.telegramChatId,
          telegramTimezone: d.telegramTimezone,
          telegramReminderHour: d.telegramReminderHour,
          telegramLastSentDate: d.telegramLastSentDate,
        },
      }));
    dueReturned.push(...rows.map((r) => r.id));
    return rows;
  },
}));
vi.mock("@/lib/db/sweep", () => ({
  async sweepExpired() {
    sweeps.push(new Date().getUTCHours());
    return { dedupe: 0 };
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
  scans = 0;
  dueQueryFails = false;
  dueReturned.length = 0;
  sweeps.length = 0;
  for (const id of ["a", "b", "c"]) {
    store.set(id, { telegramRemindersEnabled: true, telegramChatId: 1, admissionOpenTasks: 2 });
  }
});

afterEach(() => {
  vi.useRealTimers();
});

// 03:00 UTC is 08:00 in Tashkent, the default reminder hour.
const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
const hourly = () =>
  GET(
    new Request("https://imora.uz/api/telegram/daily", {
      headers: { authorization: "Bearer s3cret" },
    }),
  );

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

  it("reads only readers due about now, and sends only the ones due exactly", async () => {
    at("2026-09-29T03:10:00Z");
    store.set("a", { telegramRemindersEnabled: true, telegramChatId: 1, telegramReminderHour: 8 });
    store.set("b", { telegramRemindersEnabled: true, telegramChatId: 1, telegramReminderHour: 9 });
    store.set("c", { telegramRemindersEnabled: true, telegramChatId: 1, telegramReminderHour: 15 });
    // 08:00 in London is 07:00 UTC in September (BST), so not due at 03:10.
    store.set("d", {
      telegramRemindersEnabled: true,
      telegramChatId: 1,
      telegramReminderHour: 8,
      telegramTimezone: "Europe/London",
    });
    const res = await hourly();
    expect(await res.json()).toMatchObject({ ok: true, done: true, sent: 1 });
    // b is inside the query's ±1h window; c and d never leave the database.
    expect(dueReturned.sort()).toEqual(["a", "b"]);
    expect(sends).toEqual(["a"]);
    expect(scans).toBe(0);
  });

  it("follows the zone across DST rather than a stored UTC hour", async () => {
    store.clear();
    const london = { telegramRemindersEnabled: true, telegramChatId: 1, telegramReminderHour: 8, telegramTimezone: "Europe/London" };
    store.set("l", { ...london });
    at("2026-12-01T08:05:00Z"); // GMT: 08:00 local is 08:00 UTC
    await hourly();
    expect(sends).toEqual(["l"]);
  });

  it("still sends to rows with no hour or zone set (the defaults)", async () => {
    at("2026-09-29T03:10:00Z");
    const res = await hourly();
    expect(await res.json()).toMatchObject({ sent: 3 });
    expect(sends.sort()).toEqual(["a", "b", "c"]);
  });

  it("falls back to the full scan when the due query fails, so nobody is skipped", async () => {
    at("2026-09-29T03:10:00Z");
    dueQueryFails = true;
    store.set("z", { telegramRemindersEnabled: true, telegramChatId: 1, telegramReminderHour: 15 });
    const res = await hourly();
    expect(await res.json()).toMatchObject({ sent: 3 });
    expect(scans).toBeGreaterThan(0);
    expect(sends.sort()).toEqual(["a", "b", "c"]);
  });

  it("runs the expiry sweep once a day, on the sweep hour only", async () => {
    at("2026-09-29T03:10:00Z");
    await hourly();
    expect(sweeps).toEqual([]);
    at("2026-09-29T22:10:00Z");
    const res = await hourly();
    expect(sweeps).toEqual([22]);
    expect(await res.json()).toMatchObject({ swept: { dedupe: 0 } });
  });
});
