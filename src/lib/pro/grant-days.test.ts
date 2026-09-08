import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyDocumentUpdates } from "@/lib/db/patch";

/**
 * Same in-memory store `lessons/award.test.ts` uses, running the real
 * `applyDocumentUpdates` so a merge behaves here exactly as it does in Neon.
 *
 * What this file is protecting: `grantProDays` writes to the *same* profile
 * fields a paid subscription lives in. Getting it wrong does not throw — it
 * silently shortens or downgrades a plan somebody paid for, and the only
 * symptom is a support message weeks later.
 */
const docs = new Map<string, Record<string, unknown>>();

function snapOf(path: string) {
  const data = docs.get(path);
  return { exists: data !== undefined, data: () => (data ? { ...data } : {}) };
}

function makeRef(path: string) {
  return { path, get: async () => snapOf(path) };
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
    collection: (col: string) => ({ doc: (id: string) => makeRef(`${col}/${id}`) }),
    runTransaction: async <T>(fn: (t: unknown) => Promise<T>) => fn(tx),
  },
}));

const { grantProDays } = await import("./grant-days");
const { isProActive } = await import("@/lib/plans");

const UID = "u1";
const PATH = `profiles/${UID}`;
const DAY = 86_400_000;

function profile(): Record<string, unknown> {
  return docs.get(PATH) ?? {};
}

function daysFromNow(n: number): string {
  return new Date(Date.now() + n * DAY).toISOString();
}

beforeEach(() => {
  docs.clear();
});

describe("grantProDays", () => {
  it("turns a free account Pro for the granted window", async () => {
    docs.set(PATH, { displayName: "A", xp: 10 });

    const expiry = await grantProDays(UID, 7, "invite-trial");

    expect(expiry).not.toBeNull();
    expect(profile().isPro).toBe(true);
    expect(profile().proPlan).toBe("invite-trial");
    expect(isProActive(profile())).toBe(true);
    // ~7 days out, allowing a second of clock drift through the call.
    const delta = new Date(expiry!).getTime() - Date.now();
    expect(delta).toBeGreaterThan(7 * DAY - 5_000);
    expect(delta).toBeLessThan(7 * DAY + 5_000);
    // Untouched fields survive the merge.
    expect(profile().xp).toBe(10);
  });

  it("extends an unexpired subscription instead of replacing it", async () => {
    const existing = daysFromNow(60);
    docs.set(PATH, { isPro: true, proExpiresAt: existing, proPlan: "6month" });

    const expiry = await grantProDays(UID, 30, "invite-reward");

    // 60 days already paid for + 30 rewarded, not 30 total.
    const delta = new Date(expiry!).getTime() - new Date(existing).getTime();
    expect(Math.round(delta / DAY)).toBe(30);
  });

  it("never downgrades a paid plan to a reward label", async () => {
    // The dangerous case: `proPlan` also drives hasAdmissionAccess, so
    // overwriting "6month" here would revoke the Admission Center as a side
    // effect of paying someone a reward.
    docs.set(PATH, {
      isPro: true,
      proExpiresAt: daysFromNow(60),
      proPlan: "6month",
    });

    await grantProDays(UID, 30, "invite-reward");

    expect(profile().proPlan).toBe("6month");
  });

  it("claims the plan slot when the previous subscription has lapsed", async () => {
    docs.set(PATH, {
      isPro: true,
      proExpiresAt: daysFromNow(-3),
      proPlan: "1month",
    });

    await grantProDays(UID, 7, "invite-trial");

    // Expired means free, so the grant is this account's only live plan and
    // the window starts now rather than three days ago.
    expect(profile().proPlan).toBe("invite-trial");
    expect(new Date(profile().proExpiresAt as string).getTime()).toBeGreaterThan(
      Date.now(),
    );
  });

  it("leaves a lifetime account alone rather than writing it an expiry", async () => {
    docs.set(PATH, { isPro: true, proExpiresAt: null, proPlan: "lifetime" });

    const expiry = await grantProDays(UID, 30, "invite-reward");

    // Writing any expiry here would take Pro *away* on that date.
    expect(expiry).toBeNull();
    expect(profile().proExpiresAt).toBeNull();
    expect(profile().proPlan).toBe("lifetime");
  });

  it("ignores a non-positive or non-finite grant", async () => {
    docs.set(PATH, { displayName: "A" });

    expect(await grantProDays(UID, 0, "invite-trial")).toBeNull();
    expect(await grantProDays(UID, -5, "invite-trial")).toBeNull();
    expect(await grantProDays(UID, Number.NaN, "invite-trial")).toBeNull();
    expect(profile().isPro).toBeUndefined();
  });
});
