import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyDocumentUpdates } from "@/lib/db/patch";

/**
 * `activateSubscriptionInTx` against the in-memory store `pro/grant-days.test.ts`
 * uses. What it pins: a purchase or admin grant never turns a lifetime account
 * into a timed one.
 */
const docs = new Map<string, Record<string, unknown>>();

function snapOf(path: string) {
  const data = docs.get(path);
  return { exists: data !== undefined, data: () => (data ? { ...data } : {}) };
}

const tx = {
  get: async (ref: { path: string }) => snapOf(ref.path),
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

vi.mock("@/lib/db", () => ({
  db: {
    collection: (col: string) => ({
      doc: (id: string) => ({ path: `${col}/${id}`, get: async () => snapOf(`${col}/${id}`) }),
    }),
    runTransaction: async <T>(fn: (t: unknown) => Promise<T>) => fn(tx),
  },
}));
vi.mock("@/lib/referrals/server", () => ({ markReferralConvertedToPro: vi.fn() }));
vi.mock("@/lib/invites/server", () => ({ grantInviterReward: vi.fn() }));
vi.mock("@/lib/analytics/server", () => ({ trackServerAsync: vi.fn() }));
vi.mock("@/lib/after-response", () => ({ runAfterResponse: vi.fn() }));

const { activateSubscriptionInTx, refundSubscriptionInTx } = await import("./payments");
const { isProActive } = await import("./plans");

const PATH = "profiles/u1";
const DAY = 86_400_000;

beforeEach(() => docs.clear());

describe("activateSubscriptionInTx", () => {
  it("leaves a lifetime account lifetime when a timed plan lands on it", async () => {
    docs.set(PATH, { isPro: true, proExpiresAt: null, proPlan: "lifetime" });
    const expiry = await activateSubscriptionInTx(tx as never, "u1", "1month", "lemonsqueezy");
    expect(expiry).toBeNull();
    expect(docs.get(PATH)).toMatchObject({ isPro: true, proExpiresAt: null, proPlan: "lifetime" });
    expect(isProActive(docs.get(PATH))).toBe(true);
  });

  it("still extends a timed plan from its current expiry", async () => {
    const current = new Date(Date.now() + 10 * DAY).toISOString();
    docs.set(PATH, { isPro: true, proExpiresAt: current, proPlan: "1month" });
    const expiry = await activateSubscriptionInTx(tx as never, "u1", "1month", "lemonsqueezy");
    expect(Date.parse(expiry!) - Date.parse(current)).toBe(30 * DAY);
  });

  it("starts from now for a lapsed account", async () => {
    docs.set(PATH, { isPro: true, proExpiresAt: "2020-01-01T00:00:00.000Z", proPlan: "1month" });
    const before = Date.now();
    const expiry = await activateSubscriptionInTx(tx as never, "u1", "1month", "lemonsqueezy");
    expect(Date.parse(expiry!)).toBeGreaterThanOrEqual(before + 30 * DAY);
  });
});

describe("refundSubscriptionInTx", () => {
  it("ends Pro when the refunded plan was all the time there was", async () => {
    docs.set(PATH, {
      isPro: true,
      proExpiresAt: new Date(Date.now() + 20 * DAY).toISOString(),
      proPlan: "1month",
    });
    const expiry = await refundSubscriptionInTx(tx as never, "u1", "1month");
    expect(expiry).toBeNull();
    expect(docs.get(PATH)).toMatchObject({ isPro: false, proExpiresAt: null, proPlan: null });
    expect(isProActive(docs.get(PATH))).toBe(false);
  });

  it("takes back only the refunded plan's days and keeps the rest", async () => {
    const before = Date.now() + 100 * DAY;
    docs.set(PATH, { isPro: true, proExpiresAt: new Date(before).toISOString(), proPlan: "3month" });
    const expiry = await refundSubscriptionInTx(tx as never, "u1", "1month");
    expect(expiry).not.toBeNull();
    const removed = before - Date.parse(expiry!);
    expect(removed).toBeGreaterThan(27 * DAY);
    expect(removed).toBeLessThan(32 * DAY);
    expect(isProActive(docs.get(PATH))).toBe(true);
  });

  it("leaves a lifetime account alone", async () => {
    docs.set(PATH, { isPro: true, proExpiresAt: null, proPlan: "lifetime" });
    expect(await refundSubscriptionInTx(tx as never, "u1", "1month")).toBeNull();
    expect(docs.get(PATH)).toMatchObject({ isPro: true, proExpiresAt: null, proPlan: "lifetime" });
  });

  it("does nothing to an account that is not Pro", async () => {
    docs.set(PATH, { isPro: false });
    expect(await refundSubscriptionInTx(tx as never, "u1", "1month")).toBeNull();
    expect(docs.get(PATH)).toEqual({ isPro: false });
  });
});
