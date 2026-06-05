import { adminDb } from "@/lib/firebase/admin";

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
  initial: string;
  color: string;
}

let cache: { data: CachedEntry[]; expiresAt: number } | null = null;
const TTL = 30 * 60 * 1000; // 30 minutes

export async function getCachedLeaderboard(currentUid: string) {
  const now = Date.now();
  if (cache && now < cache.expiresAt) {
    return cache.data.map(e => ({ ...e, isYou: e.id === currentUid }));
  }

  const snapshot = await adminDb
    .collection("profiles")
    .orderBy("xp", "desc")
    .limit(10)
    .get();

  const data: CachedEntry[] = snapshot.docs.map((doc, i) => {
    const d = doc.data();
    return {
      id: doc.id,
      name: (d.displayName || "Student").split(" ")[0],
      xp: Number(d.xp) || 0,
      rank: i + 1,
      initial: (d.displayName || "S").charAt(0).toUpperCase(),
      color: COLORS[i % 10],
    };
  });

  cache = { data, expiresAt: now + TTL };
  return data.map(e => ({ ...e, isYou: e.id === currentUid }));
}

/** Returns user's rank from cache without a DB read. null if cache is cold. */
export function getUserRankFromCache(uid: string): number | null {
  if (!cache) return null;
  return cache.data.find(e => e.id === uid)?.rank ?? null;
}
