/**
 * Where the speaking stopped and started, from the recording alone.
 *
 * This is the measurement behind the fluency map. IELTS Fluency is graded on
 * *hesitation* — Band 8 hesitates "usually content-related", Band 5 hesitates
 * to find words and grammar — and none of that is visible in a transcript.
 * The recorder already keeps the audio; this reads the silences out of it.
 *
 * **Energy, not a neural net, and that is a decision rather than a shortcut.**
 * Silero VAD is the better detector in a noisy room, but it means shipping
 * onnxruntime-web plus a model into a drill route, and this codebase has been
 * burned repeatedly by exactly that (`pools.ts`, Excalidraw, `packages.tsx`).
 * For one speaker, close to their own microphone, deciding whether a gap is
 * longer than a quarter of a second, an adaptive-threshold energy detector is
 * enough — and it costs nothing to download, runs everywhere, and works with
 * no network. The place it degrades is a loud café, where the floor rises and
 * short pauses get swallowed; the metrics move toward "more fluent", never
 * toward a false accusation, which is the right direction to fail in.
 *
 * Pure: `Float32Array` in, segments out. No DOM, no imports — the same shape
 * as `stats.ts`.
 */

export interface SpeechSegment {
  /** Seconds from the start of the recording. */
  start: number;
  end: number;
  speech: boolean;
}

export interface VadResult {
  duration: number;
  /** Seconds per envelope sample. */
  hopSec: number;
  /** Loudness per frame, 0–1, normalised between the noise floor and the peak. For drawing. */
  envelope: number[];
  /** Speech and silence, alternating, covering the whole recording. */
  segments: SpeechSegment[];
  /** True when the clip has no usable dynamic range — all silence, or all noise. */
  flat: boolean;
}

export interface VadOptions {
  hopMs?: number;
  windowMs?: number;
  /**
   * Speech shorter than this is a click, a chair, a breath on the mic.
   */
  minSpeechMs?: number;
  /**
   * The single most important number here. English stop consonants are made
   * by closing the mouth, and that closure is 50–120ms of near-silence in the
   * *middle* of a word — the gap before the /p/ in "apart" is not hesitation.
   * A detector that reports every one of them makes even a fluent answer look
   * shredded, which is how a naive implementation of this feature produces a
   * confident, beautiful, completely wrong picture. 250ms is the threshold
   * the L2 fluency literature conventionally uses for a real pause, and it
   * sits comfortably above the longest closure.
   */
  minPauseMs?: number;
}

const DEFAULTS = {
  hopMs: 10,
  windowMs: 25,
  minSpeechMs: 120,
  minPauseMs: 250,
} satisfies Required<VadOptions>;

/** dBFS of a linear amplitude, floored so log(0) cannot reach the maths. */
function db(x: number): number {
  return 20 * Math.log10(Math.max(x, 1e-10));
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[i]!;
}

export function detectSpeech(
  samples: Float32Array,
  sampleRate: number,
  options: VadOptions = {},
): VadResult {
  const { hopMs, windowMs, minSpeechMs, minPauseMs } = { ...DEFAULTS, ...options };
  const hop = Math.max(1, Math.round((hopMs / 1000) * sampleRate));
  const win = Math.max(hop, Math.round((windowMs / 1000) * sampleRate));
  const hopSec = hop / sampleRate;
  const duration = samples.length / sampleRate;

  if (samples.length === 0 || duration <= 0) {
    return { duration: 0, hopSec, envelope: [], segments: [], flat: true };
  }

  // --- 1. RMS per frame, in dB.
  const frames: number[] = [];
  for (let i = 0; i + win <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + win; j++) {
      const v = samples[j]!;
      sum += v * v;
    }
    frames.push(db(Math.sqrt(sum / win)));
  }
  if (frames.length === 0) {
    return { duration, hopSec, envelope: [], segments: [{ start: 0, end: duration, speech: false }], flat: true };
  }

  // --- 2. The noise floor, measured rather than assumed.
  // A fixed threshold is wrong for every recording: a phone held at the chin
  // and a laptop across the desk are 30dB apart, and either can be the same
  // person speaking perfectly well.
  const sorted = [...frames].sort((a, b) => a - b);
  const floor = percentile(sorted, 0.1);
  const peak = percentile(sorted, 0.95);
  const range = peak - floor;

  // No dynamic range means there is nothing to segment. Either the clip is
  // silence (nothing to say about it) or it is unbroken sound at one level,
  // which is a fan or a road and not an answer. Calling the whole thing
  // speech is the honest reading of the second case: we cannot find pauses,
  // so we must not invent them.
  if (range < 8) {
    const allSpeech = peak > -45;
    return {
      duration,
      hopSec,
      envelope: frames.map(() => (allSpeech ? 0.6 : 0)),
      segments: [{ start: 0, end: duration, speech: allSpeech }],
      flat: true,
    };
  }

  // --- 3. Hysteresis. One threshold flickers on every syllable boundary that
  // happens to sit near it; two means a run has to be clearly quiet to end.
  const open = floor + Math.max(6, range * 0.35);
  const close = floor + Math.max(3, range * 0.2);

  const mask: boolean[] = new Array(frames.length);
  let on = false;
  for (let i = 0; i < frames.length; i++) {
    const v = frames[i]!;
    if (on ? v < close : v > open) on = !on;
    mask[i] = on;
  }

  // --- 4. Smooth, in this order: kill blips first so that removing one does
  // not leave two pauses where there was one, then fill the closures.
  const minSpeech = Math.max(1, Math.round(minSpeechMs / hopMs));
  const minPause = Math.max(1, Math.round(minPauseMs / hopMs));
  fill(mask, true, minSpeech, false);
  fill(mask, false, minPause, true);

  // --- 5. Runs to segments.
  const segments: SpeechSegment[] = [];
  let runStart = 0;
  for (let i = 1; i <= mask.length; i++) {
    if (i === mask.length || mask[i] !== mask[runStart]) {
      segments.push({
        start: runStart * hopSec,
        // The last segment runs to the true end of the audio: the framing
        // loop drops a partial final window, and a map that stops short of
        // the recording is a map with a lie at the end of it.
        end: i === mask.length ? duration : i * hopSec,
        speech: mask[runStart]!,
      });
      runStart = i;
    }
  }

  const envelope = frames.map((v) => Math.min(1, Math.max(0, (v - floor) / range)));
  return { duration, hopSec, envelope, segments, flat: false };
}

/** Replace runs of `value` shorter than `min` frames with `to`. */
function fill(mask: boolean[], value: boolean, min: number, to: boolean): void {
  let i = 0;
  while (i < mask.length) {
    if (mask[i] !== value) {
      i++;
      continue;
    }
    let j = i;
    while (j < mask.length && mask[j] === value) j++;
    if (j - i < min) for (let k = i; k < j; k++) mask[k] = to;
    i = j;
  }
}
