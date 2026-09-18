// Where a level's badge lives.
//
// `lib/levels.ts` is pure: a threshold table, a title table and the arithmetic
// between them, imported by the leaderboard, by three exam surfaces and by its
// own test. It has no assets in it and should not gain any — a module that
// answers "what level is 3,600 XP" has no business carrying image paths.
//
// The badges themselves are SVGs drawn by `scripts/levels/` and written to
// `public/levels/<n>.svg`, one file per level, served straight from `/public`
// the way `public/mascot/` is. There is no registry to keep in step and no
// build output to record: the whole ladder is generated from the same table
// this module bounds itself by, so a path either names a level that exists or
// it does not.
//
// A file that 404s anyway — someone edited the ladder and forgot to re-run the
// build — falls back to the numeral chip inside `LevelBadge`, so the failure
// costs decoration and never layout.

import { MAX_LEVEL } from "@/lib/levels";

/** The badge for a level, or `null` for a level outside the ladder. */
export function levelBadgeSrc(level: number): string | null {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return null;
  return `/levels/${level}.svg`;
}
