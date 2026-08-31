import { db } from "@/lib/db";
import { cached } from "@/lib/content-cache";

const COLORS = [
  "bg-blue-500", "bg-primary", "bg-purple-500",
  "bg-emerald-500", "bg-rose-500", "bg-amber-500",
  "bg-teal-500", "bg-indigo-500", "bg-pink-500", "bg-orange-500",
];

interface CachedEntry {
  id: string;
  name: string;
  xp: number;
  rank: number;
  /** Current daily streak — the x-axis of the leaderboard field chart. */
  streak: number;
  /** Auth avatar URL, "" when the account has none (field falls back to a doodle). */
  photo: string;
  initial: string;
  color: string;
}

let cache: { data: CachedEntry[]; expiresAt: number } | null = null;
const TTL = 30 * 60 * 1000; // 30 minutes

export async function getCachedLeaderboard(currentUid: string) {
  // The top-60 read goes through the shared two-layer cache so it survives cold
  // starts and is shared across instances (the module-level `cache` below is
  // kept only so getUserRankFromCache stays a sync, zero-read lookup).
  const data = await cached<CachedEntry[]>(
    "leaderboard:top60-v1",
    async () => {
      const snapshot = await db
        .collection("profiles")
        .orderBy("xp", "desc")
        .limit(60)
        .get();
      return snapshot.docs.map((doc, i) => {
        const d = doc.data();
        return {
          id: doc.id,
          name: (d.displayName || "Student").split(" ")[0],
          xp: Number(d.xp) || 0,
          rank: i + 1,
          streak: Number(d.streak) || 0,
          photo: typeof d.photoURL === "string" ? d.photoURL : "",
          initial: (d.displayName || "S").charAt(0).toUpperCase(),
          color: COLORS[i % 10],
        };
      });
    },
    TTL,
  );

  cache = { data, expiresAt: Date.now() + TTL };
  return data.map(e => ({ ...e, isYou: e.id === currentUid }));
}

/** Returns user's rank from cache without a DB read. null if cache is cold. */
export function getUserRankFromCache(uid: string): number | null {
  if (!cache) return null;
  return cache.data.find(e => e.id === uid)?.rank ?? null;
}
