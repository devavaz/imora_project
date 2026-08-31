/**
 * What each game has already asked, so the next round can ask something else.
 *
 * Without this a round is a fresh random sample every time, and random
 * sampling repeats: over the 38 words a free account can open, ten drawn at
 * random will hand back four or five of the same words next round, and a
 * learner with five met words saw those five every single time. Remembering
 * the last few rounds turns sampling into rotation — the whole pool comes
 * round before anything comes round twice.
 *
 * Kept per game on purpose. Meeting "mitigate" in Match does not spoil its
 * collocations or the meaning Memory hides behind a tile; they ask different
 * things about the same word, so they keep separate logs.
 *
 * localStorage, like the daily allowance in ./daily — this paces variety, it
 * does not gate anything paid, so a cleared browser costs the learner one
 * repeated round and nothing else. Cross-device rotation would mean a write
 * per round, which is not worth it for this.
 */

import { wordKey } from "./srs";

export type VocabGame =
  | "match"
  | "collocations"
  | "speed"
  | "true-false"
  | "memory";

/**
 * Words remembered per game — six rounds of ten.
 *
 * The number is the rotation period, so it is a balance: too short and the
 * same words come back inside a sitting, too long and words the learner has
 * actually met stop coming round at all on a big Pro corpus, because the
 * 1,100 they have never seen are all "fresh". Six rounds brings a met word
 * back about every six.
 */
export const SEEN_CAP = 60;

function keyFor(game: VocabGame): string {
  return `imora:vocab_seen_v1:${game}`;
}

/** Word keys this game asked, most recent first. */
export function readSeen(game: VocabGame): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(keyFor(game));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((k): k is string => typeof k === "string").slice(0, SEEN_CAP);
  } catch {
    return [];
  }
}

/**
 * Record the words a round actually asked. Pass the words that were *dealt*,
 * not the candidates picked — Collocations and True or False drop the ones
 * they cannot build a question from, and burning a word the learner never saw
 * would take it out of rotation for nothing.
 */
export function markSeen(game: VocabGame, words: ReadonlyArray<string>): string[] {
  const fresh = words.map(wordKey);
  const next = [...fresh, ...readSeen(game).filter((k) => !fresh.includes(k))].slice(
    0,
    SEEN_CAP,
  );
  if (typeof window === "undefined") return next;
  try {
    localStorage.setItem(keyFor(game), JSON.stringify(next));
  } catch {
    // quota / private mode — variety degrades, nothing breaks
  }
  return next;
}
