/**
 * League tiers, divisions and the promotion / relegation zones.
 *
 * A division holds at most DIVISION_SIZE learners of one tier. Ranking against
 * ~30 people you can actually catch is the whole point — a global list sorted
 * by lifetime XP is a hall of fame, not a race, and everyone outside the top
 * ten has no relationship to it.
 *
 * The zone sizes scale with how full a division actually is, so the ladder
 * still reads correctly at low volume: a division of 9 promotes 3 and relegates
 * nobody, rather than promoting 7 of 9 and looking broken.
 *
 * Pure module: no I/O. Unit-tested in leagues.test.ts.
 */

export const DIVISION_SIZE = 30;

export interface Tier {
  key: string;
  name: string;
  /** Crest colour. Values are taken from the app palette in globals.css. */
  hex: string;
  /** Tailwind text class for glyphs/numerals in this tier. */
  tint: string;
}

/**
 * Ordered low → high. Names avoid the metal-only ladder (bronze/silver/gold
 * three times over) so the upper tiers still feel like somewhere to get to.
 */
export const TIERS: Tier[] = [
  { key: "bronze",   name: "Bronze",   hex: "#b08a3e", tint: "text-gold" },
  { key: "silver",   name: "Silver",   hex: "#94a3b8", tint: "text-slate-400" },
  { key: "gold",     name: "Gold",     hex: "#eab308", tint: "text-yellow-500" },
  { key: "sapphire", name: "Sapphire", hex: "#4a90d9", tint: "text-blue" },
  { key: "emerald",  name: "Emerald",  hex: "#10b981", tint: "text-emerald-500" },
  { key: "amethyst", name: "Amethyst", hex: "#8b5cf6", tint: "text-violet-500" },
  { key: "obsidian", name: "Obsidian", hex: "#25344c", tint: "text-navy" },
];

export const DEFAULT_TIER = TIERS[0].key;

export function tierByKey(key: string | null | undefined): Tier {
  return TIERS.find((t) => t.key === key) ?? TIERS[0];
}

export function tierIndex(key: string | null | undefined): number {
  const i = TIERS.findIndex((t) => t.key === key);
  return i === -1 ? 0 : i;
}

export function isTopTier(key: string): boolean {
  return tierIndex(key) === TIERS.length - 1;
}

export function isBottomTier(key: string): boolean {
  return tierIndex(key) === 0;
}

/** One tier up (or the same tier if already at the top). */
export function promotedTier(key: string): string {
  return TIERS[Math.min(TIERS.length - 1, tierIndex(key) + 1)].key;
}

/** One tier down (or the same tier if already at the bottom). */
export function relegatedTier(key: string): string {
  return TIERS[Math.max(0, tierIndex(key) - 1)].key;
}

export function divisionId(tier: string, index: number): string {
  return `${tier}-${Math.max(1, Math.floor(index))}`;
}

export function parseDivisionId(id: string): { tier: string; index: number } {
  const at = id.lastIndexOf("-");
  if (at === -1) return { tier: DEFAULT_TIER, index: 1 };
  const index = Number(id.slice(at + 1));
  return {
    tier: tierByKey(id.slice(0, at)).key,
    index: Number.isFinite(index) && index > 0 ? index : 1,
  };
}

export interface Zones {
  /** Ranks 1..promote move up a tier next season (0 = nobody). */
  promote: number;
  /** The last `relegate` ranks move down (0 = nobody). */
  relegate: number;
}

/**
 * Zone sizes for a division of `size` in `tier`.
 *
 * - A quarter of the division promotes, capped at 7 — enough that the goal
 *   feels reachable on Monday, few enough that it still means something.
 * - Relegation only switches on once a division is big enough that dropping
 *   isn't just "you were one of the four people here" (>= 12), and the top
 *   tier never promotes / the bottom tier never relegates.
 */
export function zonesFor(size: number, tier: string): Zones {
  const n = Math.max(0, Math.floor(size));
  const promote = isTopTier(tier) || n < 4 ? 0 : Math.min(7, Math.max(1, Math.ceil(n / 4)));
  const relegate = isBottomTier(tier) || n < 12 ? 0 : Math.min(5, Math.floor(n / 6));
  // Never let the two zones meet — there must be a safe middle to sit in.
  if (promote + relegate >= n) return { promote, relegate: Math.max(0, n - promote - 1) };
  return { promote, relegate };
}

export type ZoneName = "promotion" | "relegation" | "safe";

export function zoneOf(rank: number, size: number, zones: Zones): ZoneName {
  if (zones.promote > 0 && rank <= zones.promote) return "promotion";
  if (zones.relegate > 0 && rank > size - zones.relegate) return "relegation";
  return "safe";
}
