"use client";

// UI tap sounds — Web Audio only (no assets). Dry, short, percussive clicks.
// Profile → Preferences lets the user pick a tone; ClickSound plays it globally.

const ENABLED_KEY = "imora.sound";
const TONE_KEY = "imora.sound.tone";

type Tap = {
  id: string;
  label: string;
  /** Noise shape */
  filter: BiquadFilterType;
  cutoff: number;
  q: number;
  decay: number; // seconds — keep short for a "tick"
  gain: number;
  /** Optional low sine "body" (Hz) for weight */
  body?: number;
  bodyGain?: number; // relative to noise gain
  bodyDecay?: number;
  /** Oscillator type for body */
  bodyType?: OscillatorType;
  /** Pitch jitter on noise (± ratio) */
  jitter?: number;
};

// Selectable taps — distinct, modern UI clicks (replaces Keyboard/Telegram/etc.).
export const CLICK_TONES: { id: string; label: string }[] = [];
const TAPS: Tap[] = [
  {
    id: "crisp",
    label: "Crisp",
    filter: "highpass",
    cutoff: 2600,
    q: 0.55,
    decay: 0.018,
    gain: 0.16,
    body: 380,
    bodyGain: 0.28,
    bodyDecay: 0.028,
    bodyType: "sine",
    jitter: 0.04,
  },
  {
    id: "pop",
    label: "Pop",
    filter: "bandpass",
    cutoff: 780,
    q: 1.6,
    decay: 0.042,
    gain: 0.2,
    body: 520,
    bodyGain: 0.55,
    bodyDecay: 0.06,
    bodyType: "sine",
    jitter: 0.03,
  },
  {
    id: "thock",
    label: "Thock",
    filter: "lowpass",
    cutoff: 720,
    q: 0.85,
    decay: 0.048,
    gain: 0.22,
    body: 88,
    bodyGain: 0.7,
    bodyDecay: 0.07,
    bodyType: "triangle",
    jitter: 0.02,
  },
  {
    id: "glass",
    label: "Glass",
    filter: "bandpass",
    cutoff: 4800,
    q: 2.4,
    decay: 0.032,
    gain: 0.1,
    body: 1240,
    bodyGain: 0.35,
    bodyDecay: 0.09,
    bodyType: "sine",
    jitter: 0.05,
  },
  {
    id: "clack",
    label: "Clack",
    filter: "bandpass",
    cutoff: 1950,
    q: 1.15,
    decay: 0.024,
    gain: 0.19,
    body: 165,
    bodyGain: 0.4,
    bodyDecay: 0.035,
    bodyType: "triangle",
    jitter: 0.035,
  },
];
for (const t of TAPS) CLICK_TONES.push({ id: t.id, label: t.label });

const DEFAULT_TONE = "crisp";

let ctx: AudioContext | null = null;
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

function scheduleTap(ac: AudioContext, t: Tap, start: number): void {
  const jitter = t.jitter ?? 0.03;
  const src = ac.createBufferSource();
  src.buffer = getNoise(ac);
  src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;

  const filt = ac.createBiquadFilter();
  filt.type = t.filter;
  filt.frequency.value = t.cutoff;
  filt.Q.value = t.q;

  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(t.gain, start + 0.0007);
  g.gain.exponentialRampToValueAtTime(0.0001, start + t.decay);

  src.connect(filt).connect(g).connect(ac.destination);
  src.start(start);
  src.stop(start + t.decay + 0.03);

  if (t.body) {
    const o = ac.createOscillator();
    o.type = t.bodyType ?? "sine";
    o.frequency.setValueAtTime(t.body, start);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, t.body * 0.55), start + (t.bodyDecay ?? 0.05));

    const bg = ac.createGain();
    const peak = t.gain * (t.bodyGain ?? 0.45);
    bg.gain.setValueAtTime(0.0001, start);
    bg.gain.exponentialRampToValueAtTime(peak, start + 0.0015);
    bg.gain.exponentialRampToValueAtTime(0.0001, start + (t.bodyDecay ?? 0.05));

    o.connect(bg).connect(ac.destination);
    o.start(start);
    o.stop(start + (t.bodyDecay ?? 0.05) + 0.02);
  }
}

// Pitched bell — a triangle fundamental plus a quiet octave partial for shine.
// Used for celebratory cues where a dry tap alone reads as "click", not "reward".
function scheduleBell(ac: AudioContext, freq: number, start: number, decay: number, gain = 0.11): void {
  const o = ac.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(freq, start);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  o.connect(g).connect(ac.destination);
  o.start(start);
  o.stop(start + decay + 0.02);

  const p = ac.createOscillator();
  p.type = "sine";
  p.frequency.setValueAtTime(freq * 2, start);
  const pg = ac.createGain();
  pg.gain.setValueAtTime(0.0001, start);
  pg.gain.exponentialRampToValueAtTime(gain * 0.3, start + 0.006);
  pg.gain.exponentialRampToValueAtTime(0.0001, start + decay * 0.7);
  p.connect(pg).connect(ac.destination);
  p.start(start);
  p.stop(start + decay + 0.02);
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
    scheduleBell(ac, f, now + i * 0.055, last ? 0.42 : 0.2, last ? 0.13 : 0.09);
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
  scheduleTap(ac, currentTap(), now);
  const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 · G#5 · B5 · E6
  notes.forEach((f, i) => {
    const last = i === notes.length - 1;
    scheduleBell(ac, f, now + 0.02 + i * 0.072, last ? 0.55 : 0.24, last ? 0.13 : 0.1);
  });
}

/** Bright major-third ding — correct quiz pick. */
export function playCorrect(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  scheduleTap(ac, currentTap(), now);
  scheduleBell(ac, 523.25, now + 0.012, 0.18, 0.1); // C5
  scheduleBell(ac, 659.25, now + 0.07, 0.28, 0.12); // E5
}

/** Low falling thud — wrong quiz pick. */
export function playWrong(): void {
  load();
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  scheduleTap(ac, currentTap(), now);

  const o = ac.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(196, now);
  o.frequency.exponentialRampToValueAtTime(110, now + 0.16);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.12, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  o.connect(g).connect(ac.destination);
  o.start(now);
  o.stop(now + 0.22);
}
