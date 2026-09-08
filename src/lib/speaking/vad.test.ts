import { describe, expect, it } from "vitest";
import { detectSpeech } from "./vad";
import { analyseFluency, findRepeats, PAUSE_COUNTED, verdictFor } from "./fluency";

const RATE = 16_000;

/**
 * A synthetic recording: a script of `{ seconds, amplitude }` runs.
 *
 * Speech is band-limited noise rather than a sine, because a pure tone has a
 * constant RMS and would let a detector pass that could never survive a real
 * voice. `0` amplitude still carries a small hiss — a truly digital-silent
 * gap is not something a microphone produces, and a detector tuned on one
 * would fall over on the first real clip.
 */
function synth(script: readonly { seconds: number; amp: number }[]): Float32Array {
  const total = script.reduce((n, s) => n + s.seconds, 0);
  const out = new Float32Array(Math.round(total * RATE));
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff - 0.5;
  };
  let i = 0;
  for (const part of script) {
    const n = Math.round(part.seconds * RATE);
    for (let k = 0; k < n && i < out.length; k++, i++) {
      // Amplitude-modulated noise, so a "speech" run has syllable-rate
      // structure the way a voice does.
      const mod = part.amp > 0.02 ? 0.55 + 0.45 * Math.sin((2 * Math.PI * 4 * k) / RATE) : 1;
      out[i] = rand() * 2 * part.amp * mod + rand() * 2 * 0.0008;
    }
  }
  return out;
}

const speech = (seconds: number) => ({ seconds, amp: 0.25 });
const silence = (seconds: number) => ({ seconds, amp: 0 });

function runsOf(samples: Float32Array) {
  return detectSpeech(samples, RATE).segments.filter((s) => s.speech);
}

describe("detectSpeech", () => {
  it("finds two runs either side of a one-second pause", () => {
    const { segments } = detectSpeech(synth([speech(2), silence(1), speech(2)]), RATE);
    const talk = segments.filter((s) => s.speech);
    const gaps = segments.filter((s) => !s.speech);
    expect(talk).toHaveLength(2);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.end - gaps[0]!.start).toBeCloseTo(1, 1);
  });

  // The trap this whole module is built around: English stop consonants are a
  // closed mouth, and a closed mouth is 50–120ms of silence in the middle of a
  // word. A detector that reports those turns a fluent sentence into confetti.
  it("does not split a word at a stop-consonant closure", () => {
    const withClosures = synth([
      speech(0.6), silence(0.08), speech(0.5), silence(0.1), speech(0.7),
    ]);
    expect(runsOf(withClosures)).toHaveLength(1);
  });

  it("still splits when the gap is a real pause", () => {
    expect(runsOf(synth([speech(1), silence(0.4), speech(1)]))).toHaveLength(2);
  });

  it("ignores a click too short to be speech", () => {
    expect(runsOf(synth([silence(1), speech(0.05), silence(1)]))).toHaveLength(0);
  });

  // Two people can record the same answer 30dB apart — a phone at the chin
  // and a laptop across the desk — and the segmentation must not change.
  it("finds the same structure at any recording level", () => {
    const shape = [speech(1.5), silence(0.8), speech(1.5)] as const;
    const loud = detectSpeech(synth([...shape]), RATE);
    const quiet = detectSpeech(
      synth(shape.map((s) => ({ ...s, amp: s.amp * 0.05 }))),
      RATE,
    );
    expect(quiet.segments.map((s) => s.speech)).toEqual(loud.segments.map((s) => s.speech));
  });

  it("covers the whole recording with no gaps or overlaps", () => {
    const { segments, duration } = detectSpeech(synth([speech(1), silence(0.7), speech(1.3)]), RATE);
    expect(segments[0]!.start).toBe(0);
    expect(segments.at(-1)!.end).toBeCloseTo(duration, 5);
    for (let i = 1; i < segments.length; i++) {
      expect(segments[i]!.start).toBeCloseTo(segments[i - 1]!.end, 5);
      expect(segments[i]!.speech).not.toBe(segments[i - 1]!.speech);
    }
  });

  it("reports silence as silence rather than inventing structure in it", () => {
    const r = detectSpeech(synth([silence(3)]), RATE);
    expect(r.flat).toBe(true);
    expect(r.segments.some((s) => s.speech)).toBe(false);
  });

  it("survives an empty buffer", () => {
    const r = detectSpeech(new Float32Array(0), RATE);
    expect(r.segments).toEqual([]);
    expect(r.duration).toBe(0);
  });
});

describe("analyseFluency", () => {
  const report = (script: readonly { seconds: number; amp: number }[], transcript = "") => {
    const samples = synth([...script]);
    const { segments, duration } = detectSpeech(samples, RATE);
    return analyseFluency(segments, duration, transcript);
  };

  it("measures talking time apart from clip length", () => {
    const r = report([speech(2), silence(2), speech(2)]);
    expect(r.duration).toBeCloseTo(6, 1);
    expect(r.speakingSeconds).toBeCloseTo(4, 0);
    expect(r.speechRatio).toBeCloseTo(4 / 6, 1);
  });

  it("reports the longest unbroken run, not the average", () => {
    const r = report([speech(1), silence(0.8), speech(4), silence(0.8), speech(1)]);
    expect(r.longestRunSeconds).toBeCloseTo(4, 0);
    expect(r.runs).toBe(3);
  });

  // Pressing stop is not hesitation.
  it("does not count the silence before the reader reached the stop button", () => {
    const r = report([speech(2), silence(3)]);
    expect(r.pauses).toHaveLength(0);
  });

  it("counts a pause only once it is long enough to hear", () => {
    const short = report([speech(1), silence(PAUSE_COUNTED / 2), speech(1)]);
    const real = report([speech(1), silence(1.2), speech(1)]);
    expect(short.pauses).toHaveLength(0);
    expect(real.pauses).toHaveLength(1);
    expect(real.pauses[0]!.long).toBe(false);
    expect(report([speech(1), silence(2), speech(1)]).pauses[0]!.long).toBe(true);
  });

  it("gives words per run only when there is a transcript", () => {
    const script = [speech(2), silence(0.8), speech(2)] as const;
    expect(report(script).wordsPerRun).toBeNull();
    expect(report(script, "one two three four five six")!.wordsPerRun).toBeCloseTo(3, 5);
  });
});

describe("findRepeats", () => {
  it("catches a repeated word and a repeated pair", () => {
    expect(findRepeats("I went to the the park")).toContain("the");
    expect(findRepeats("I think I think it is fine")).toContain("i think");
  });

  it("does not flag a word that merely appears twice", () => {
    expect(findRepeats("the park near the river")).toEqual([]);
  });
});

describe("verdictFor", () => {
  const base = {
    duration: 120,
    speakingSeconds: 100,
    speechRatio: 100 / 120,
    runs: 8,
    longestRunSeconds: 20,
    pauses: [],
    longestPauseSeconds: 0,
    wordsPerRun: 20,
    repeats: [],
    thin: false,
  };

  it("says so plainly when there is nothing to measure", () => {
    expect(verdictFor({ ...base, thin: true }).tone).toBe("bad");
  });

  // The order matters: there is no point coaching someone's run length while
  // they are still leaving half the slot empty.
  it("raises an empty slot before anything else", () => {
    const v = verdictFor({ ...base, speakingSeconds: 40, longestRunSeconds: 3, repeats: ["um", "the", "a"] }, 110);
    expect(v.title).toBe("More silence than speech");
  });

  it("praises a clip with few pauses and long runs", () => {
    expect(verdictFor(base, 110).tone).toBe("good");
  });

  it("names the first long pause it found", () => {
    const pauses = [2.4, 1.8, 1.6].map((seconds, i) => ({
      start: 20 + i * 20,
      end: 20 + i * 20 + seconds,
      seconds,
      long: true,
    }));
    const v = verdictFor({ ...base, pauses, longestPauseSeconds: 2.4 }, 110);
    expect(v.title).toContain("3 long silences");
    expect(v.note).toContain("0:20");
  });
});
