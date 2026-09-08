"use client";

// UI sounds — Web Audio only (no assets). Tuned after Brilliant's palette:
// pitched and soft rather than dry and clicky. Every voice is a short tone
// with a ~3ms attack, a whisper of noise for the transient, and a shared
// warmth bus that rolls off the brittle top end.
// Profile → Preferences lets the user pick a tone; ClickSound plays it globally.

const ENABLED_KEY = "imora.sound";
const TONE_KEY = "imora.sound.tone";

type Tap = {
  id: string;
  label: string;
  /** Noise shape — the transient only; the body carries the sound. */
  filter: BiquadFilterType;
  cutoff: number;
  q: number;
  decay: number; // seconds — keep short for a "tick"
  gain: number;
  /** How much of `gain` the noise gets. Low = soft/pitched, high = clicky. */
  noiseMix?: number;
  /** Low sine "body" (Hz) — this is what the ear actually hears */
  body?: number;
  bodyGain?: number; // relative to noise gain
  bodyDecay?: number;
  /** Oscillator type for body */
  bodyType?: OscillatorType;
  /** Pitch jitter on noise (± ratio) */
  jitter?: number;
};

// Selectable taps — soft, pitched UI blips. Ids are persisted in localStorage,
// so they must not be renamed.
export const CLICK_TONES: { id: string; label: string }[] = [];
const TAPS: Tap[] = [
  {
    id: "crisp",
    label: "Crisp",
    filter: "bandpass",
    cutoff: 3000,
    q: 0.8,
    decay: 0.014,
    gain: 0.12,
    noiseMix: 0.28,
    body: 660,
    bodyGain: 1,
    bodyDecay: 0.062,
    bodyType: "sine",
    jitter: 0.02,
  },
  {
    id: "pop",
    label: "Pop",
    filter: "bandpass",
    cutoff: 900,
    q: 1.2,
    decay: 0.03,
    gain: 0.14,
    noiseMix: 0.3,
    body: 440,
    bodyGain: 1.05,
    bodyDecay: 0.088,
    bodyType: "sine",
    jitter: 0.02,
  },
  {
    id: "thock",
    label: "Thock",
    filter: "lowpass",
    cutoff: 600,
    q: 0.7,
    decay: 0.04,
    gain: 0.16,
    noiseMix: 0.35,
    body: 142,
    bodyGain: 1,
    bodyDecay: 0.095,
    bodyType: "triangle",
    jitter: 0.015,
  },
  {
    id: "glass",
    label: "Glass",
    filter: "bandpass",
    cutoff: 4200,
    q: 2,
    decay: 0.02,
    gain: 0.09,
    noiseMix: 0.25,
    body: 1320,
    bodyGain: 0.85,
    bodyDecay: 0.105,
    bodyType: "sine",
    jitter: 0.03,
  },
  {
    id: "clack",
    label: "Clack",
    filter: "bandpass",
    cutoff: 1700,
    q: 1.1,
    decay: 0.02,
    gain: 0.14,
    noiseMix: 0.4,
    body: 240,
    bodyGain: 0.95,
    bodyDecay: 0.052,
    bodyType: "triangle",
    jitter: 0.025,
  },
];
for (const t of TAPS) CLICK_TONES.push({ id: t.id, label: t.label });

const DEFAULT_TONE = "crisp";

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
let toneId = DEFAULT_TONE;
let loaded = false;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = window.localStorage.getItem(ENABLED_KEY) === "on";
    const t = window.localStorage.getItem(TONE_KEY);
    // Fall back to default if stored id was from the old set.
    if (t && TAPS.some((x) => x.id === t)) toneId = t;
    else toneId = DEFAULT_TONE;
  } catch {}
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/**
 * Shared output bus. The lowpass shaves the glassy 8k+ that makes synthesised
 * blips read as "computer beep"; the shelf keeps a little air so they don't go
 * muddy. Every voice connects here, never straight to the destination.
 */
function getBus(ac: AudioContext): AudioNode {
  if (!bus || bus.context !== ac) {
    const g = ac.createGain();
    g.gain.value = 0.92;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 7000;
    lp.Q.value = 0.5;
    g.connect(lp).connect(ac.destination);
    bus = g;
  }
  return bus;
}

function getNoise(ac: AudioContext): AudioBuffer {
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
    const len = Math.floor(ac.sampleRate * 0.2);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
  }
  return noiseBuf;
}

type ToneOpts = {
  decay: number;
  gain: number;
  type?: OscillatorType;
  /** Quiet octave partial for shine, as a ratio of `gain`. 0 = pure. */
  partial?: number;
  /** Glide target as a ratio of the fundamental. 1 = no glide. */
  glide?: number;
  /** Attack in seconds — 3ms+ keeps it a "pip", not a "click". */
  attack?: number;
  /** Lowpass over this voice only, in Hz. */
  tame?: number;
};

/**
 * One pitched voice: soft attack, exponential tail, optional octave partial.
 * This is the whole instrument — taps, bells and the error cue are all just
 * different settings of it.
 */
function scheduleTone(ac: AudioContext, freq: number, start: number, o: ToneOpts): void {
  const out = getBus(ac);
  const attack = o.attack ?? 0.004;
  const type = o.type ?? "sine";

  const dest: AudioNode = (() => {
    if (!o.tame) return out;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = o.tame;
    lp.Q.value = 0.6;
    lp.connect(out);
    return lp;
  })();

  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (o.glide && o.glide !== 1) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * o.glide), start + o.decay);
  }

  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(o.gain, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + o.decay);

  osc.connect(g).connect(dest);
  osc.start(start);
  osc.stop(start + o.decay + 0.03);

  if (o.partial) {
    const p = ac.createOscillator();
    p.type = "sine";
    p.frequency.setValueAtTime(freq * 2, start);
    const pg = ac.createGain();
    pg.gain.setValueAtTime(0.0001, start);
    pg.gain.exponentialRampToValueAtTime(o.gain * o.partial, start + attack + 0.002);
    pg.gain.exponentialRampToValueAtTime(0.0001, start + o.decay * 0.7);
    p.connect(pg).connect(dest);
    p.start(start);
    p.stop(start + o.decay + 0.03);
  }
}

function scheduleTap(ac: AudioContext, t: Tap, start: number, level = 1): void {
  const out = getBus(ac);
  const jitter = t.jitter ?? 0.02;

  // Transient: a sliver of filtered noise, well under the body in level.
  const src = ac.createBufferSource();
  src.buffer = getNoise(ac);
  src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;

  const filt = ac.createBiquadFilter();
  filt.type = t.filter;
  filt.frequency.value = t.cutoff;
  filt.Q.value = t.q;

  const g = ac.createGain();
  const noisePeak = t.gain * (t.noiseMix ?? 0.35) * level;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(noisePeak, start + 0.0025);
  g.gain.exponentialRampToValueAtTime(0.0001, start + t.decay);

  src.connect(filt).connect(g).connect(out);
  src.start(start);
  src.stop(start + t.decay + 0.03);

  // Body: the pitched pip the ear actually registers. Barely glides, so it
  // lands as a note rather than a synthetic "dweep".
  if (t.body) {
    scheduleTone(ac, t.body, start, {
      decay: t.bodyDecay ?? 0.06,
      gain: t.gain * (t.bodyGain ?? 1) * level,
      type: t.bodyType ?? "sine",
      glide: 0.86,
      attack: 0.003,
    });
  }
}

/** Warm mallet note — celebratory cues, where a dry tap would read as "click". */
function scheduleBell(ac: AudioContext, freq: number, start: number, decay: number, gain = 0.1): void {
  scheduleTone(ac, freq, start, {
    decay,
    gain,
    type: "triangle",
    partial: 0.22,
    attack: 0.009,
  });
}

function currentTap(): Tap {
  return TAPS.find((t) => t.id === toneId) ?? TAPS[0];
}

function taps(offsets: number[]): void {
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const t = currentTap();
  for (const off of offsets) scheduleTap(ac, t, now + off);
}

export function isSoundEnabled(): boolean {
  load();
  return enabled;
}

export function setSoundEnabled(on: boolean): void {
  load();
  enabled = on;
  try {
    window.localStorage.setItem(ENABLED_KEY, on ? "on" : "off");
  } catch {}
  if (on) playClick();
}

export function getClickTone(): string {
  load();
  return toneId;
}

export function setClickTone(id: string): void {
  load();
  if (!TAPS.some((t) => t.id === id)) return;
  toneId = id;
  try {
    window.localStorage.setItem(TONE_KEY, id);
  } catch {}
  if (enabled) playClick();
}

export function playClick(): void {
  load();
  if (!enabled) return;
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  } catch {
    /* ignore */
  }
  taps([0]);
}

/** Soft double-tap — confirmations. */
export function playSuccess(): void {
  load();
  if (!enabled) return;
  taps([0, 0.055]);
}

/** Triple-tap roll for level-ups. */
export function playLevelUp(): void {
  load();
  if (!enabled) return;
  taps([0, 0.065, 0.13]);
}

/** Coin-sparkle arpeggio — XP granted / reward collected. */
export function playReward(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const notes = [783.99, 1046.5, 1318.51]; // G5 · C6 · E6
  notes.forEach((f, i) => {
    const last = i === notes.length - 1;
    scheduleBell(ac, f, now + i * 0.055, last ? 0.42 : 0.2, last ? 0.12 : 0.085);
  });
}

/**
 * Rising major arpeggio landing an octave up — daily reward claimed / streak
 * advanced. The tap gives the attack, the bells give the "you earned this".
 */
export function playStreakUp(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  scheduleTap(ac, currentTap(), now, 0.7);
  const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 · G#5 · B5 · E6
  notes.forEach((f, i) => {
    const last = i === notes.length - 1;
    scheduleBell(ac, f, now + 0.02 + i * 0.072, last ? 0.55 : 0.24, last ? 0.12 : 0.095);
  });
}

/**
 * Rising fifth, mallet-soft — correct answer. Two notes, no noise transient:
 * the reward is in the interval, not in the impact.
 */
export function playCorrect(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  scheduleTone(ac, 587.33, now, { decay: 0.2, gain: 0.085, type: "triangle", partial: 0.2, attack: 0.008 }); // D5
  scheduleTone(ac, 880, now + 0.078, { decay: 0.46, gain: 0.1, type: "triangle", partial: 0.25, attack: 0.01 }); // A5
}

/**
 * Falling minor third, muted and quiet — wrong answer. Deliberately gentle:
 * a low buzz punishes, this just says "not that one" and gets out of the way.
 */
export function playWrong(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  scheduleTone(ac, 392, now, {
    decay: 0.15,
    gain: 0.075,
    type: "sine",
    attack: 0.007,
    tame: 1400,
  }); // G4
  scheduleTone(ac, 311.13, now + 0.085, {
    decay: 0.34,
    gain: 0.085,
    type: "sine",
    partial: 0.12,
    attack: 0.01,
    tame: 1100,
  }); // E♭4
}
