import { describe, it, expect, beforeEach } from "vitest";
import { DocSnap, type DocRef, type Tx } from "@/lib/db/store";
import { DIVISION_SIZE } from "./leagues";
import { RANKED_DAILY_CAP, applyRankedXp, scoreDocId } from "./record";

/**
 * In-memory stand-in for the surrounding session transaction. Writes land in a
 * map keyed by doc path, exactly as `set(..., {merge:true})` would.
 */
function fakeTx() {
  const docs = new Map<string, Record<string, unknown>>();
  const tx: Tx = {
    get: async (ref: DocRef) => new DocSnap(ref, docs.get(ref.path)),
    set: (ref: DocRef, data: object, opts?: { merge?: boolean }) => {
      const prev = opts?.merge ? (docs.get(ref.path) ?? {}) : {};
      docs.set(ref.path, { ...prev, ...(data as Record<string, unknown>) });
    },
    update: (ref: DocRef, data: object) => {
      docs.set(ref.path, { ...(docs.get(ref.path) ?? {}), ...(data as Record<string, unknown>) });
    },
    delete: (ref: DocRef) => void docs.delete(ref.path),
    claim: async (ref: DocRef, data: object) => {
      if (docs.has(ref.path)) return false;
      docs.set(ref.path, { ...(data as Record<string, unknown>) });
      return true;
    },
  };
  return { tx, docs };
}

const SEASON = "w2026-08-17";
const BASE = {
  uid: "u1",
  displayName: "Aziz Karimov",
  tier: "bronze",
  seasonId: SEASON,
  today: "2026-08-19",
  nowIso: "2026-08-19T09:00:00.000Z",
};

const scorePath = `leaderboard_scores/${scoreDocId(SEASON, "u1")}`;
const cursorPath = `leaderboard_divisions/${SEASON}__bronze`;

describe("applyRankedXp", () => {
  let ctx: ReturnType<typeof fakeTx>;
  beforeEach(() => {
    ctx = fakeTx();
  });

  it("opens a score doc and claims a division on the first session", async () => {
    const res = await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 120 });

    expect(res).toEqual({ ranked_xp: 120, division_id: "bronze-1", season_xp: 120 });
    const doc = ctx.docs.get(scorePath)!;
    expect(doc.xp).toBe(120);
    expect(doc.days).toEqual({ "2026-08-19": 120 });
    expect(doc.division_id).toBe("bronze-1");
    expect(doc.sessions).toBe(1);
    expect(doc.first_at).toBe(BASE.nowIso);
    expect(ctx.docs.get(cursorPath)).toMatchObject({ index: 1, filled: 1 });
  });

  it("accumulates across sessions and days", async () => {
    await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 120 });
    await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 60 });
    const res = await applyRankedXp(ctx.tx, {
      ...BASE,
      today: "2026-08-20",
      nowIso: "2026-08-20T09:00:00.000Z",
      xpEarned: 200,
    });

    expect(res.season_xp).toBe(380);
    const doc = ctx.docs.get(scorePath)!;
    expect(doc.days).toEqual({ "2026-08-19": 180, "2026-08-20": 200 });
    expect(doc.sessions).toBe(3);
  });

  it("caps a single day and lets the next day start fresh", async () => {
    const first = await applyRankedXp(ctx.tx, { ...BASE, xpEarned: RANKED_DAILY_CAP });
    expect(first.ranked_xp).toBe(RANKED_DAILY_CAP);

    const over = await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 200 });
    expect(over.ranked_xp).toBe(0);
    expect(over.season_xp).toBe(RANKED_DAILY_CAP);
    // The session still counts even when it earned no rank.
    expect(ctx.docs.get(scorePath)!.sessions).toBe(2);

    const tomorrow = await applyRankedXp(ctx.tx, {
      ...BASE,
      today: "2026-08-20",
      xpEarned: 90,
    });
    expect(tomorrow.ranked_xp).toBe(90);
  });

  it("credits only the room left in the day, not the whole award", async () => {
    await applyRankedXp(ctx.tx, { ...BASE, xpEarned: RANKED_DAILY_CAP - 50 });
    const res = await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 200 });
    expect(res.ranked_xp).toBe(50);
    expect(res.season_xp).toBe(RANKED_DAILY_CAP);
  });

  it("never moves a learner between divisions mid-season", async () => {
    await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 40 });
    // Even if the profile tier changed underneath us, the season is already
    // in progress — the board you woke up in is the board you compete in.
    const res = await applyRankedXp(ctx.tx, { ...BASE, tier: "gold", xpEarned: 40 });
    expect(res.division_id).toBe("bronze-1");
    expect(ctx.docs.get(cursorPath)).toMatchObject({ filled: 1 });
  });

  it("preserves first_at so rank ties keep breaking on arrival order", async () => {
    await applyRankedXp(ctx.tx, { ...BASE, xpEarned: 40 });
    await applyRankedXp(ctx.tx, { ...BASE, nowIso: "2026-08-19T18:00:00.000Z", xpEarned: 40 });
    expect(ctx.docs.get(scorePath)!.first_at).toBe(BASE.nowIso);
    expect(ctx.docs.get(scorePath)!.updated_at).toBe("2026-08-19T18:00:00.000Z");
  });

  it("opens a second division once the first is full", async () => {
    for (let i = 0; i < DIVISION_SIZE; i++) {
      const res = await applyRankedXp(ctx.tx, { ...BASE, uid: `u${i}`, xpEarned: 10 });
      expect(res.division_id).toBe("bronze-1");
    }
    const overflow = await applyRankedXp(ctx.tx, { ...BASE, uid: "spill", xpEarned: 10 });
    expect(overflow.division_id).toBe("bronze-2");
    expect(ctx.docs.get(cursorPath)).toMatchObject({ index: 2, filled: 1 });
  });

  it("falls back to the lowest tier for an unknown tier string", async () => {
    const res = await applyRankedXp(ctx.tx, { ...BASE, tier: "platinum", xpEarned: 10 });
    expect(res.division_id).toBe("bronze-1");
  });

  it("ignores a negative or non-finite award", async () => {
    const res = await applyRankedXp(ctx.tx, { ...BASE, xpEarned: -50 });
    expect(res.ranked_xp).toBe(0);
    expect(ctx.docs.get(scorePath)!.xp).toBe(0);
    expect(ctx.docs.get(scorePath)!.days).toEqual({});
  });

  it("truncates a very long display name", async () => {
    await applyRankedXp(ctx.tx, { ...BASE, displayName: "x".repeat(200), xpEarned: 10 });
    expect(String(ctx.docs.get(scorePath)!.name)).toHaveLength(60);
  });
});
