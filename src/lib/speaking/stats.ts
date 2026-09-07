/**
 * What can be said about a spoken answer from its transcript and its length,
 * with no model in the loop.
 *
 * The browser's speech recogniser hands the speaking drills a transcript for
 * free, and a transcript plus a duration is enough to grade the things that
 * *are* countable — pace, fillers, whether the cue card's four bullets were
 * reached, how much of a shadowed script came back. Pronunciation and
 * coherence are not countable and are left to the AI grade on the full task.
 *
 * Zero imports: this is measurement, not I/O.
 */

export const FILLERS: readonly string[] = [
  "um",
  "uh",
  "er",
  "erm",
  "hmm",
  "like",
  "you know",
  "i mean",
  "basically",
  "actually",
  "sort of",
  "kind of",
];

/** Markers a developed Part 3 answer is built from. */
export const DISCOURSE_MARKERS: readonly { label: string; forms: readonly string[] }[] = [
  { label: "reason", forms: ["because", "since", "as a result", "the reason is", "that's why", "due to"] },
  { label: "example", forms: ["for example", "for instance", "such as", "in my experience", "when i", "like when"] },
  { label: "contrast", forms: ["however", "on the other hand", "but", "although", "whereas", "that said", "having said that"] },
  { label: "opinion", forms: ["i think", "i believe", "in my opinion", "i'd say", "i would say", "personally", "to me"] },
];

const STOP = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "for", "with", "is", "are", "was",
  "were", "be", "it", "this", "that", "you", "your", "i", "my", "me", "we", "our", "they", "their",
  "he", "she", "his", "her", "do", "did", "does", "have", "has", "had", "what", "which", "who", "how",
  "why", "when", "where", "about", "say", "should", "would", "could", "can", "will", "not", "no", "so",
  "if", "as", "by", "from", "very", "really", "there", "here", "then", "than", "also", "some", "any",
]);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function wordCount(text: string): number {
  return words(text).length;
}

/** Words per minute over the recorded duration. 0 for an empty clip. */
export function wordsPerMinute(text: string, durationSec: number): number {
  if (durationSec <= 0) return 0;
  return Math.round((wordCount(text) / durationSec) * 60);
}

/**
 * The band-ish pace judgement. Native conversational English sits around
 * 140–160 wpm; an IELTS 7+ answer is comfortably 110+; below 80 the examiner
 * hears hesitation. Under 20 words the number means nothing, so it says so.
 */
export function paceLabel(wpm: number, count: number): "too short" | "slow" | "steady" | "natural" | "rushed" {
  if (count < 20) return "too short";
  if (wpm < 85) return "slow";
  if (wpm < 115) return "steady";
  if (wpm <= 175) return "natural";
  return "rushed";
}

export function countFillers(text: string): { total: number; found: Record<string, number> } {
  const lower = ` ${words(text).join(" ")} `;
  const found: Record<string, number> = {};
  let total = 0;
  for (const f of FILLERS) {
    const n = lower.split(` ${f} `).length - 1;
    if (n > 0) {
      found[f] = n;
      total += n;
    }
  }
  return { total, found };
}

export function findMarkers(text: string): { label: string; hit: string | null }[] {
  const lower = ` ${words(text).join(" ")} `;
  return DISCOURSE_MARKERS.map((m) => ({
    label: m.label,
    hit: m.forms.find((f) => lower.includes(` ${f} `)) ?? null,
  }));
}

/**
 * Content words of a cue-card bullet — what has to show up in the answer for
 * the bullet to count as reached. "why it was memorable" reduces to
 * ["memorable"]; the reader who said "I'll never forget it" gets no credit
 * from a keyword check, which is why the panel shows the words it looked for.
 */
export function bulletKeywords(bullet: string): string[] {
  return Array.from(new Set(words(bullet).filter((w) => w.length > 2 && !STOP.has(w))));
}

export interface CueBullet {
  text: string;
  /**
   * Words that typically answer this bullet, authored with the card. A
   * bullet's own content words are too thin to grade on: "where it was" has
   * none, and "who you were with" is answered with "my cousin", not "who".
   */
  cues?: readonly string[];
}

export interface BulletHit {
  bullet: string;
  /** Every word the check looked for — shown, so a miss is arguable. */
  keywords: string[];
  matched: string[];
  covered: boolean;
}

/**
 * A bullet counts as covered when at least one of its keywords — or a light
 * stem of one ("memor" for "memorable") — appears in the transcript. The
 * keywords are the bullet's own content words plus the authored cues.
 */
export function bulletCoverage(transcript: string, bullets: readonly CueBullet[]): BulletHit[] {
  const said = words(transcript);
  const saidText = ` ${said.join(" ")} `;
  return bullets.map((bullet) => {
    const keywords = Array.from(new Set([...bulletKeywords(bullet.text), ...(bullet.cues ?? []).map((c) => c.toLowerCase())]));
    const matched = keywords.filter((k) => {
      if (k.includes(" ")) return saidText.includes(` ${k} `);
      const stem = k.length > 5 ? k.slice(0, 5) : k;
      return said.some((w) => w === k || (stem.length >= 4 && w.startsWith(stem)));
    });
    return { bullet: bullet.text, keywords, matched, covered: matched.length > 0 };
  });
}

/**
 * How much of a shadowed script came back, in order. A longest-common-
 * subsequence over words, so a skipped phrase costs those words and nothing
 * else — a plain set intersection would credit the reader for words said in
 * the wrong place.
 */
export function scriptOverlap(script: string, transcript: string): { matched: number; total: number; ratio: number } {
  const a = words(script);
  const b = words(transcript);
  const total = a.length;
  if (total === 0) return { matched: 0, total: 0, ratio: 0 };
  if (b.length === 0) return { matched: 0, total, ratio: 0 };
  const prev = new Array<number>(b.length + 1).fill(0);
  const cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j]!;
  }
  const matched = prev[b.length]!;
  return { matched, total, ratio: matched / total };
}

/** Distinct content words — a rough measure of how much was actually said. */
export function contentWords(text: string): number {
  return new Set(words(text).filter((w) => w.length > 2 && !STOP.has(w))).size;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
