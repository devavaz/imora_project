/**
 * Did the reader speak *when* the model spoke?
 *
 * The shadowing drill could already say which words came back — it compares
 * the recogniser's transcript against the script. What it could not say is
 * anything about timing, and timing is the entire skill. A reader who says
 * every word two seconds late scores 100% on the transcript and has not
 * shadowed anything; they have listened and then repeated, which is a
 * different and much easier exercise.
 *
 * So this matches two timelines instead of two word lists:
 *
 * - **the model's**, from `speechSynthesis` word-boundary events — the drill
 *   already listens to them to drive its karaoke highlight, so the model's
 *   word onsets are free and exact.
 * - **the reader's**, sampled off an `AnalyserNode` on the live microphone
 *   while the clip records. Not the transcript: whether a voice was *making
 *   sound* at a given instant is a question the recogniser cannot answer and
 *   an envelope answers trivially.
 *
 * **What can honestly be measured here is narrower than it first looks**, and
 * the first version of this file got it wrong. It swept an offset looking for
 * the alignment that best matched the two timelines — a cross-correlation on
 * the word grid. That cannot work, for a reason particular to this drill: the
 * model is speech synthesis, and it speaks *continuously*. Its timeline has
 * no internal gaps for the reader's gaps to lock onto, so every offset inside
 * the overlap scores identically and the "estimate" is whatever the tie-break
 * happens to return. The sweep produced a confident number from a flat
 * objective, which is the most expensive kind of wrong.
 *
 * Two things are genuinely observable, and both are the things a shadower
 * actually gets wrong:
 *
 * - **When you joined in.** The model's first word and the reader's first
 *   sound are both exact, so the delay between them is a measurement. It also
 *   catches the commonest failure: listening to a phrase and then repeating
 *   it, which is a different and much easier exercise than shadowing.
 * - **Where you dropped out.** Whether the reader was making sound around
 *   each model word — with a tolerance either side, since being half a beat
 *   off is the drill working, not failing. A reader who goes quiet for three
 *   seconds while the model keeps talking shows up as a run of pale words no
 *   tolerance can excuse.
 *
 * Pure. No DOM, no imports.
 */

export interface LevelSample {
  /** Seconds since the shadow run began. */
  t: number;
  /** Loudness, 0–1. Whatever scale the caller sampled in; only relative values matter. */
  v: number;
}

/** When the model started saying its nth word. */
export interface WordMark {
  index: number;
  t: number;
}

export interface ShadowMatch {
  /**
   * Seconds between the model's first word and the reader's first sound, or
   * `null` when the reader never spoke.
   */
  startLag: number | null;
  /** Of the model's words, the share the reader was voicing through. 0–1. */
  coverage: number;
  /** Per model word, in order: was the reader making sound around it. */
  words: boolean[];
  /** Not enough signal — no boundary events, or a silent clip. */
  thin: boolean;
}

export interface ShadowOptions {
  /**
   * How far either side of a model word the reader's voice still counts.
   *
   * Shadowing is *meant* to trail: the reader hears a word and starts saying
   * it while the model is already on the next. A zero-tolerance comparison
   * would mark a textbook-perfect shadow as a miss on every word. This is the
   * window inside which "you were saying this" is true.
   */
  tolerance?: number;
  /** Share of the window the reader must be audible through to count. */
  minVoiced?: number;
}

const DEFAULTS = {
  tolerance: 0.35,
  minVoiced: 0.35,
} satisfies Required<ShadowOptions>;

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[i]!;
}

/**
 * Which samples were a voice.
 *
 * Adaptive, for the same reason the fluency VAD is: a phone at the chin and a
 * laptop across the desk put the same person's speech 30dB apart, and a fixed
 * threshold calls one of them silent.
 */
export function voicedMask(levels: readonly LevelSample[]): boolean[] {
  if (levels.length === 0) return [];
  const sorted = levels.map((s) => s.v).sort((a, b) => a - b);
  const floor = percentile(sorted, 0.1);
  const peak = percentile(sorted, 0.95);
  const range = peak - floor;
  // Nothing but room tone. Calling it all speech would score a silent run as
  // a perfect one, which is the single worst thing this file could do.
  //
  // The test is *relative* to the peak, and that matters: an absolute
  // threshold on a 0–1 scale throws away a perfectly clear recording made at
  // a low input gain — the same voice, the same structure, one twentieth the
  // amplitude — which is exactly the phone-versus-laptop case the adaptive
  // floor exists to survive. What marks room tone is that the floor and the
  // peak are close *to each other*, not that either is small.
  if (peak < 1e-4 || range < peak * 0.35) return levels.map(() => false);
  const gate = floor + range * 0.3;
  return levels.map((s) => s.v > gate);
}

export function matchShadow(
  words: readonly WordMark[],
  levels: readonly LevelSample[],
  endT: number,
  options: ShadowOptions = {},
): ShadowMatch {
  const { tolerance, minVoiced } = { ...DEFAULTS, ...options };
  const empty: ShadowMatch = { startLag: null, coverage: 0, words: [], thin: true };

  // Firefox ships no `onboundary`, so the model's timeline can simply not
  // exist. Three marks is the floor for a windowed comparison to mean
  // anything; below it the drill shows nothing rather than something wrong.
  if (words.length < 3 || levels.length < 8 || endT <= 0) return empty;

  const voiced = voicedMask(levels);
  const firstVoiced = voiced.findIndex(Boolean);
  if (firstVoiced < 0) {
    return { startLag: null, coverage: 0, words: words.map(() => false), thin: false };
  }

  const startLag = Math.max(0, Math.round((levels[firstVoiced]!.t - words[0]!.t) * 100) / 100);

  // Each word owns the time until the next one starts, widened by the
  // tolerance at both ends.
  const marks = words.map((w, i) => {
    const from = w.t - tolerance;
    const to = (i + 1 < words.length ? words[i + 1]!.t : endT) + tolerance;
    let inWindow = 0;
    let loud = 0;
    for (let k = 0; k < levels.length; k++) {
      const t = levels[k]!.t;
      if (t < from) continue;
      if (t >= to) break;
      inWindow++;
      if (voiced[k]) loud++;
    }
    return inWindow > 0 && loud / inWindow >= minVoiced;
  });

  return {
    startLag,
    coverage: marks.reduce((n, m) => n + (m ? 1 : 0), 0) / words.length,
    words: marks,
    thin: false,
  };
}

export interface ShadowVerdict {
  title: string;
  note: string;
  tone: "good" | "warn" | "bad";
}

export function shadowVerdict(m: ShadowMatch): ShadowVerdict {
  if (m.thin) {
    return {
      title: "No timing to compare",
      note: "This browser did not report where the model was in the script, so only the words could be checked.",
      tone: "warn",
    };
  }
  const pct = Math.round(m.coverage * 100);
  if (m.coverage < 0.35) {
    return {
      title: "Mostly listening",
      note: `You were speaking through ${pct}% of the model's words. Shadowing means talking over the voice, not after it — start the moment it does, even if you only catch every other word.`,
      tone: "bad",
    };
  }
  // Checked after coverage: a reader who barely spoke has no start worth
  // coaching, and "you joined in late" would be the wrong note to leave them.
  if (m.startLag !== null && m.startLag >= 1) {
    return {
      title: `Joined in ${m.startLag.toFixed(1)}s late`,
      note: "Waiting for the phrase and then saying it back is repetition, not shadowing — and it is the easier exercise. Start on the model's first word, even if the first one you produce is a guess.",
      tone: "warn",
    };
  }
  if (m.coverage < 0.7) {
    return {
      title: `Kept up through ${pct}%`,
      note: "The pale words are where you went quiet while the voice kept going. Play it once more and say only those phrases with it.",
      tone: "warn",
    };
  }
  return {
    title: `In step — ${pct}% of the script`,
    note: "You were making sound with the voice nearly all the way through. Run it again at full speed and try to hold the same shape.",
    tone: "good",
  };
}
