/**
 * What the silences say about an answer.
 *
 * `vad.ts` finds where the speaking stopped; this turns that into the four
 * measures IELTS Fluency is actually about, and one sentence of coaching.
 *
 * The choice of measures is the whole design, so it is worth saying why these
 * four and not the obvious ones:
 *
 * - **Talking time**, not clip length. The cue card drill already reports that
 *   the reader filled 1:52 of their two minutes. It does not report that 40
 *   seconds of it was silence, which is the difference between an answer that
 *   ran to time and one that ran out of things to say at ninety seconds.
 * - **Longest run.** The Band 6 descriptor is "willing to speak at length";
 *   the single number that means "at length" is the longest stretch you
 *   managed without stopping. It is also the most encouraging number here —
 *   it goes up as you improve, where every other one goes down.
 * - **Words per run** — mean length of run, the measure L2 fluency research
 *   leans on hardest. Words between pauses, so it rises both when you pause
 *   less and when you say more between pauses.
 * - **Where the long pauses fell**, drawn rather than counted. A count says
 *   "seven pauses"; the map says "you were fine until 1:10 and then stopped
 *   three times in twenty seconds", which is a thing you can go and fix.
 *
 * Deliberately *not* here: any claim about which pauses were "for grammar"
 * versus "for content". That is the distinction the band descriptors turn on
 * and it needs word-level alignment the Web Speech API does not give us —
 * guessing it from a proportional split of the transcript would produce a
 * confident label that is wrong a third of the time. Repetition is reported
 * instead, because adjacent repeats *can* be read straight off the text.
 *
 * Pure, no imports beyond the segment type.
 */

import type { SpeechSegment } from "./vad";

/** Below this a gap is breathing, not hesitation. Also `vad.ts`'s floor. */
export const PAUSE_MIN = 0.25;
/** At this length a listener notices the silence. */
export const PAUSE_COUNTED = 0.6;
/** At this length the examiner is waiting, and it is audible on the recording. */
export const PAUSE_LONG = 1.5;

export interface FluencyPause {
  start: number;
  end: number;
  seconds: number;
  long: boolean;
}

export interface FluencyReport {
  duration: number;
  speakingSeconds: number;
  /** Share of the recording spent actually talking, 0–1. */
  speechRatio: number;
  /** Unbroken stretches of speech. */
  runs: number;
  longestRunSeconds: number;
  /** Pauses at or over `PAUSE_COUNTED`. */
  pauses: FluencyPause[];
  longestPauseSeconds: number;
  /** Mean length of run, in words. `null` when there is no usable transcript. */
  wordsPerRun: number | null;
  /** Adjacent repeats — "the the", "I think I think" — read off the transcript. */
  repeats: string[];
  /** Too little signal to say anything honest about. */
  thin: boolean;
}

export function analyseFluency(
  segments: readonly SpeechSegment[],
  duration: number,
  transcript = "",
): FluencyReport {
  const speech = segments.filter((s) => s.speech);
  const speakingSeconds = speech.reduce((n, s) => n + (s.end - s.start), 0);
  const longestRunSeconds = speech.reduce((n, s) => Math.max(n, s.end - s.start), 0);

  const pauses: FluencyPause[] = segments
    .filter((s) => !s.speech && s.end - s.start >= PAUSE_COUNTED)
    // A trailing silence is the reader having finished and not yet pressed
    // stop. Counting it as hesitation would punish someone for the half
    // second it takes to reach the button.
    .filter((s) => s.end < duration - 0.05)
    .map((s) => ({
      start: s.start,
      end: s.end,
      seconds: s.end - s.start,
      long: s.end - s.start >= PAUSE_LONG,
    }));

  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return {
    duration,
    speakingSeconds,
    speechRatio: duration > 0 ? speakingSeconds / duration : 0,
    runs: speech.length,
    longestRunSeconds,
    pauses,
    longestPauseSeconds: pauses.reduce((n, p) => Math.max(n, p.seconds), 0),
    wordsPerRun: words > 0 && speech.length > 0 ? words / speech.length : null,
    repeats: findRepeats(transcript),
    thin: speakingSeconds < 5,
  };
}

/**
 * Adjacent repetition — the one disfluency a transcript can prove.
 *
 * Both "the the" and "I think I think" count, because self-correction in
 * IELTS is scored on the repeated *phrase* as much as the repeated word. Two
 * words is the longest window worth checking: past that, a repeated clause is
 * usually rhetorical rather than a stumble.
 */
export function findRepeats(transcript: string): string[] {
  const words = transcript
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const found: string[] = [];
  for (let i = 1; i < words.length; i++) {
    if (words[i] === words[i - 1]) found.push(words[i]!);
  }
  for (let i = 2; i + 1 < words.length; i++) {
    if (words[i] === words[i - 2] && words[i + 1] === words[i - 1]) {
      found.push(`${words[i]} ${words[i + 1]}`);
    }
  }
  return [...new Set(found)];
}

export interface FluencyVerdict {
  title: string;
  note: string;
  tone: "good" | "warn" | "bad";
}

/**
 * One sentence, and only ever about the worst thing.
 *
 * A receipt that lists four faults is a receipt nobody acts on. The order
 * below is the order a candidate should fix them in: you cannot work on the
 * shape of your pauses until you are filling the time at all, and you cannot
 * work on length of run until you have stopped stalling.
 */
export function verdictFor(r: FluencyReport, targetSeconds?: number): FluencyVerdict {
  if (r.thin) {
    return {
      title: "Too little to measure",
      note: "There is under five seconds of speech in this clip. Record again and talk until the clock stops you.",
      tone: "bad",
    };
  }

  const longPauses = r.pauses.filter((p) => p.long);
  const silent = r.duration - r.speakingSeconds;

  if (targetSeconds && r.speakingSeconds < targetSeconds * 0.6) {
    return {
      title: "More silence than speech",
      note: `You talked for ${fmt(r.speakingSeconds)} of ${fmt(r.duration)}. The clock running out is not the same as filling the time — say the next sentence before you have finished planning it.`,
      tone: "bad",
    };
  }

  if (longPauses.length >= 3) {
    // The longest one, and where *it* was. Reading `longestPauseSeconds`
    // beside `longPauses[0].start` put the duration of one pause next to the
    // timestamp of another and sent the reader to the wrong second.
    const worst = longPauses.reduce((a, b) => (b.seconds > a.seconds ? b : a));
    return {
      title: `${longPauses.length} long silences`,
      note: `Your longest was ${worst.seconds.toFixed(1)}s at ${at(worst.start)}. A silence over a second and a half reads as running out; a filler word costs less, and a shorter sentence costs nothing.`,
      tone: "warn",
    };
  }

  if (r.longestRunSeconds < 8) {
    return {
      title: "Short bursts",
      note: `Your longest unbroken stretch was ${r.longestRunSeconds.toFixed(1)}s. “Speaks at length” means finishing a thought before you stop — add “because” to the end of a sentence and keep going.`,
      tone: "warn",
    };
  }

  if (r.repeats.length >= 3) {
    return {
      title: "Repeating yourself",
      note: `You repeated ${r.repeats.slice(0, 3).map((w) => `“${w}”`).join(", ")}. Repetition buys thinking time and the examiner hears it as hesitation. A pause is quieter.`,
      tone: "warn",
    };
  }

  if (silent < r.duration * 0.25 && r.longestRunSeconds >= 12) {
    return {
      title: "Fluent all the way through",
      note: `${fmt(r.speakingSeconds)} of talking with a longest run of ${r.longestRunSeconds.toFixed(0)}s. That is the rhythm the band descriptors call speaking at length.`,
      tone: "good",
    };
  }

  return {
    title: "Steady",
    note: `${fmt(r.speakingSeconds)} of talking, longest run ${r.longestRunSeconds.toFixed(0)}s. Next take, try to join two of those runs into one.`,
    tone: "good",
  };
}

/**
 * A length of time — "40s", "1:52".
 *
 * Distinct from `at` on purpose. A duration under a minute reads naturally as
 * seconds, but a *position* in the recording never does: "at 20s" makes the
 * reader convert, where "at 0:20" is the number already printed on the map's
 * axis and on the player they are about to scrub.
 */
function fmt(seconds: number): string {
  const s = Math.round(seconds);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}s`;
}

/** A position in the recording, always as a clock. */
export function at(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
