/**
 * Ranked-XP write, folded into the practice-session transaction.
 *
 * Profile XP and *ranked* XP are deliberately different numbers. Profile XP is
 * a private counter and can stay generous; ranked XP is a public claim about
 * effort, so it is capped per day and only credited for work that actually
 * happened. Without that split, the leaderboard's own existence is the reason
 * to farm it.
 *
 * One doc per (season, learner) — `leaderboard_scores/{seasonId}__{uid}` —
 * carrying a `days` map of ymd → ranked XP. That single field does three jobs:
 * the season total, the daily cap, and the seven-dot week strip on the board,
 * with no extra reads.
 */

import { db, type Tx } from "@/lib/db";
import { txGetOrCreate } from "@/lib/db/store";
import { DEFAULT_TIER, DIVISION_SIZE, divisionId, tierByKey } from "./leagues";

export const SCORES_COLLECTION = "leaderboard_scores";
export const DIVISION_CURSOR_COLLECTION = "leaderboard_divisions";

/**
 * Most ranked XP one day can contribute. Roughly two full server-scored papers
 * — beyond that a day is grinding, not progress, and the extra shouldn't buy
 * rank. Profile XP is unaffected.
 */
export const RANKED_DAILY_CAP = 400;

export function scoreDocId(seasonId: string, uid: string): string {
  return `${seasonId}__${uid}`;
}

/**
 * The learner's score doc for a season. Exported so the session transaction
 * can fetch it in the same round trip as its own reads; `applyRankedXp` then
 * finds it in the transaction cache.
 */
export function scoreRef(seasonId: string, uid: string) {
  return db.collection(SCORES_COLLECTION).doc(scoreDocId(seasonId, uid));
}

export interface RankedXpInput {
  uid: string;
  displayName: string;
  /** Tier carried on the profile; season close is what moves it. */
  tier: string;
  seasonId: string;
  /** XP the session awarded (profile XP) — the ceiling for the ranked award. */
  xpEarned: number;
  /** Learner-local calendar day (YYYY-MM-DD). */
  today: string;
  nowIso: string;
}

export interface RankedXpResult {
  ranked_xp: number;
  division_id: string;
  season_xp: number;
}

/**
 * Credits ranked XP inside an open transaction. Reads before writes, and reads
 * only docs nothing else in the session transaction touches.
 *
 * Returns the amount actually credited — 0 when the day is already at cap.
 */
export async function applyRankedXp(tx: Tx, input: RankedXpInput): Promise<RankedXpResult> {
  const tier = tierByKey(input.tier).key;
  const ref = scoreRef(input.seasonId, input.uid);
  const scoreSnap = await tx.get(ref);
  const prev = scoreSnap.exists ? scoreSnap.data() : null;

  const days: Record<string, number> = {};
  if (prev && prev.days && typeof prev.days === "object") {
    for (const [ymd, value] of Object.entries(prev.days as Record<string, unknown>)) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) days[ymd] = Math.floor(n);
    }
  }

  const earnedToday = days[input.today] ?? 0;
  const room = Math.max(0, RANKED_DAILY_CAP - earnedToday);
  const credit = Math.min(Math.max(0, Math.floor(input.xpEarned)), room);

  // Division is assigned once, on the learner's first credited session of the
  // season, and never moves mid-season — the board you woke up in is the board
  // you compete in.
  let division = typeof prev?.division_id === "string" ? prev.division_id : null;
  if (!division) {
    division = await claimDivisionSlot(tx, input.seasonId, tier);
  }

  const seasonXp = (Number(prev?.xp) || 0) + credit;

  if (credit > 0) days[input.today] = earnedToday + credit;

  tx.set(
    ref,
    {
      season_id: input.seasonId,
      user_id: input.uid,
      division_id: division,
      tier,
      xp: seasonXp,
      days,
      name: input.displayName.slice(0, 60),
      sessions: (Number(prev?.sessions) || 0) + 1,
      // Rank ties break on who got there first, so this must not be rewritten.
      first_at: typeof prev?.first_at === "string" ? prev.first_at : input.nowIso,
      updated_at: input.nowIso,
    },
    { merge: true },
  );

  return { ranked_xp: credit, division_id: division, season_xp: seasonXp };
}

/**
 * Places a learner in the tier's currently-filling division, opening a new one
 * once the current is full. The cursor doc is row-locked by the surrounding
 * transaction (`SELECT … FOR UPDATE`), so two learners joining at once cannot
 * both claim the last slot.
 */
async function claimDivisionSlot(tx: Tx, seasonId: string, tier: string): Promise<string> {
  const cursorRef = db.collection(DIVISION_CURSOR_COLLECTION).doc(`${seasonId}__${tier}`);
  // `FOR UPDATE` locks nothing while the cursor does not exist yet, so the
  // first two learners of a tier's season both read "empty", both wrote
  // `filled: 1`, and the division silently took one more than DIVISION_SIZE.
  // Creating it through the unique key first gives every joiner a row to wait on.
  // `txGetOrCreate` is that claim and the locking read in one round trip.
  const snap = await txGetOrCreate(tx, cursorRef, { season_id: seasonId, tier, index: 1, filled: 0 });
  const data = snap.exists ? snap.data() : null;

  let index = Math.max(1, Number(data?.index) || 1);
  let filled = Math.max(0, Number(data?.filled) || 0);
  if (filled >= DIVISION_SIZE) {
    index += 1;
    filled = 0;
  }

  tx.set(
    cursorRef,
    { season_id: seasonId, tier, index, filled: filled + 1 },
    { merge: true },
  );

  return divisionId(tier, index);
}

/** The division a learner would land in before they have practised this season. */
export function provisionalDivision(tier: string): string {
  return divisionId(tierByKey(tier || DEFAULT_TIER).key, 1);
}
