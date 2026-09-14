import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyDocumentUpdates } from "@/lib/db/patch";

/**
 * What this file is protecting: the receipt is the only thing standing between
 * a hand-written `POST /api/sessions { module: "writing", band_estimate: 9 }`
 * and a band-9 XP award with no essay behind it. Every property the module's
 * own header calls load-bearing is asserted here, because none of them throws
 * when it breaks — the exploit simply reopens and pays out quietly.
 *
 * The in-memory store is the one `pro/grant-days.test.ts` uses, extended with
 * the nested `profiles/{uid}/gradeReceipts/{module}` path these receipts live
 * at, and running the real `applyDocumentUpdates` so a `{ merge: true }` write
 * behaves here exactly as it does in Neon.
 *
 * `runTransaction` here serialises callers on one mutex rather than locking a
 * row, which is what lets the concurrency test below actually interleave two
 * claims: the real `tx.get` is `SELECT … FOR UPDATE`, and the property both
 * are standing in for is the same one — the second claim does not observe the
 * receipt until the first has committed its write.
 */
const docs = new Map<string, Record<string, unknown>>();

function snapOf(path: string) {
  const data = docs.get(path);
  return { exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
}

function write(path: string, data: object, opts?: { merge?: boolean }) {
  const prev = opts?.merge ? (docs.get(path) ?? null) : null;
  docs.set(
    path,
    applyDocumentUpdates(prev, data as Record<string, unknown>, {
      merge: opts?.merge === true,
    }),
  );
}

function makeRef(path: string) {
  return {
    path,
    get: async () => snapOf(path),
    set: async (data: object, opts?: { merge?: boolean }) => write(path, data, opts),
    collection: (col: string) => ({ doc: (id: string) => makeRef(`${path}/${col}/${id}`) }),
  };
}

/** Serialises transaction bodies, the way the row lock serialises them in Neon. */
let txChain: Promise<unknown> = Promise.resolve();

const tx = {
  get: async (ref: { path: string }) => snapOf(ref.path),
  set: (ref: { path: string }, data: object, opts?: { merge?: boolean }) =>
    write(ref.path, data, opts),
  update: () => {},
  delete: () => {},
};

vi.mock("@/lib/db", () => ({
  db: {
    collection: (col: string) => ({ doc: (id: string) => makeRef(`${col}/${id}`) }),
    runTransaction: <T>(fn: (t: unknown) => Promise<T>): Promise<T> => {
      const run = txChain.then(() => fn(tx));
      txChain = run.catch(() => {});
      return run;
    },
  },
}));

const { claimGradedBand, recordGradedBand } = await import("./grade-band-receipt");

const UID = "u1";
const PATH = `profiles/${UID}/gradeReceipts/writing`;
const HOUR = 60 * 60_000;

function receipt(): Record<string, unknown> | undefined {
  return docs.get(PATH);
}

beforeEach(() => {
  docs.clear();
  txChain = Promise.resolve();
  vi.useRealTimers();
});

describe("recordGradedBand", () => {
  it("records the band the server actually produced", async () => {
    await recordGradedBand(UID, "writing", 7);

    expect(receipt()).toMatchObject({ band: 7, consumedBy: null });
    expect(Date.parse(String(receipt()!.issuedAt))).toBeGreaterThan(0);
  });

  it("files writing and speaking separately", async () => {
    await recordGradedBand(UID, "writing", 6);
    await recordGradedBand(UID, "speaking", 8);

    expect(docs.get(PATH)).toMatchObject({ band: 6 });
    expect(docs.get(`profiles/${UID}/gradeReceipts/speaking`)).toMatchObject({ band: 8 });
  });

  it("refuses a band no IELTS grade can be", async () => {
    // A caller that has not validated its own input must not be able to mint a
    // ceiling above the scale — the receipt would then authorise the very
    // claim it exists to bound.
    for (const band of [0, -1, 9.5, 100, NaN, Infinity]) {
      await recordGradedBand(UID, "writing", band);
      expect(receipt(), `band ${band} was recorded`).toBeUndefined();
    }
  });
});

describe("claimGradedBand", () => {
  it("returns nothing when the server has graded nothing", async () => {
    expect(await claimGradedBand(UID, "writing", "s1")).toBeNull();
  });

  it("hands back the graded band to the first submission that asks", async () => {
    await recordGradedBand(UID, "writing", 7);

    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);
    expect(receipt()).toMatchObject({ consumedBy: "s1" });
  });

  it("lets the SAME submission claim again — a retry keeps its band", async () => {
    await recordGradedBand(UID, "writing", 7);

    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);
    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);
    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);
  });

  it("refuses a DIFFERENT submission — one grade is not two payouts", async () => {
    await recordGradedBand(UID, "writing", 7);

    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);
    expect(await claimGradedBand(UID, "writing", "s2")).toBeNull();
  });

  it("spends the receipt even for a session carrying no dedupe key", async () => {
    // Without this a null-keyed session would leave `consumedBy` null and
    // could claim the same grade indefinitely.
    await recordGradedBand(UID, "writing", 7);

    expect(await claimGradedBand(UID, "writing", null)).toBe(7);
    expect(receipt()).toMatchObject({ consumedBy: "" });
    expect(await claimGradedBand(UID, "writing", null)).toBeNull();
  });

  it("expires after two hours, so a receipt cannot be banked", async () => {
    await recordGradedBand(UID, "writing", 7);

    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.now() + 2 * HOUR - 60_000));
    expect(await claimGradedBand(UID, "writing", "s1")).toBe(7);

    docs.set(PATH, { ...receipt()!, consumedBy: null });
    vi.setSystemTime(new Date(Date.now() + 2 * HOUR));
    expect(await claimGradedBand(UID, "writing", "s2")).toBeNull();
  });

  it("treats an unreadable or missing issuedAt as expired", async () => {
    // Fails closed: a receipt whose age cannot be established is not evidence.
    for (const issuedAt of [undefined, "", "not-a-date"]) {
      docs.set(PATH, { band: 7, issuedAt, consumedBy: null });
      expect(await claimGradedBand(UID, "writing", "s1")).toBeNull();
    }
  });

  it("ignores a receipt whose band is missing or malformed", async () => {
    for (const band of [undefined, 0, -3, "seven", null]) {
      docs.set(PATH, { band, issuedAt: new Date().toISOString(), consumedBy: null });
      expect(await claimGradedBand(UID, "writing", "s1"), `band ${band}`).toBeNull();
    }
  });

  it("pays only one of two submissions racing for the same receipt", async () => {
    // The read and the write are one atomic step. Unserialised, both callers
    // see `consumedBy: null`, both claim, and one grade pays twice — the very
    // exploit this module closes, at a narrower window.
    await recordGradedBand(UID, "writing", 8);

    const [a, b] = await Promise.all([
      claimGradedBand(UID, "writing", "s1"),
      claimGradedBand(UID, "writing", "s2"),
    ]);

    expect([a, b].filter((x) => x !== null)).toEqual([8]);
    expect(receipt()!.consumedBy).toBe(a === 8 ? "s1" : "s2");
  });

  it("does not let a writing receipt pay for a speaking session", async () => {
    await recordGradedBand(UID, "writing", 9);

    expect(await claimGradedBand(UID, "speaking", "s1")).toBeNull();
  });
});
