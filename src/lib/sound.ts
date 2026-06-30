"use client";

// UI tap sounds, synthesized with the Web Audio API — no assets, instant,
// offline. These are dry, percussive *taps* (filtered noise + a tiny low
// "thock"), like a keyboard key or Telegram's tap — NOT musical tones.
// A chosen tap plays on clicks; reward/level-up reuse it as quick multi-taps.

const ENABLED_KEY = "get9.sound";
const TONE_KEY = "get9.sound.tone";

type Tap = {
  id: string;
  label: string;
  filter: BiquadFilterType; // shapes the noise burst
  cutoff: number;
  q: number;
  decay: number; // how fast it dies (seconds) — keep tiny for a "tick"
  gain: number; // peak level of the noise click
  body?: number; // optional low sine "thock" (Hz) for a weightier key press
};

// Selectable taps shown in Settings. Tuned to feel like real key/tap clicks.
export const CLICK_TONES: { id: string; label: string }[] = [];
const TAPS: Tap[] = [
  { id: "keyboard", label: "Keyboard", filter: "bandpass", cutoff: 2200, q: 0.8, decay: 0.028, gain: 0.22, body: 180 },
  { id: "telegram", label: "Telegram", filter: "lowpass", cutoff: 1500, q: 0.7, decay: 0.022, gain: 0.17, body: 240 },
  { id: "type", label: "Typewriter", filter: "bandpass", cutoff: 3200, q: 1.0, decay: 0.04, gain: 0.2, body: 140 },
  { id: "tap", label: "Soft tap", filter: "lowpass", cutoff: 900, q: 0.5, decay: 0.018, gain: 0.13 },
];
for (const t of TAPS) CLICK_TONES.push({ id: t.id, label: t.label });

const DEFAULT_TONE = "telegram";

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
let toneId = DEFAULT_TONE;
let loaded = false;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = window.localStorage.getItem(ENABLED_KEY) !== "off";
    const t = window.localStorage.getItem(TONE_KEY);
    if (t && TAPS.some((x) => x.id === t)) toneId = t;
  } catch {}
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume(); // a click gesture unlocks it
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

// Schedule one tap at absolute time `start`.
function scheduleTap(ac: AudioContext, t: Tap, start: number): void {
  // noise click — the "tick"
  const src = ac.createBufferSource();
  src.buffer = getNoise(ac);
  src.playbackRate.value = 1 + (Math.random() * 0.06 - 0.03); // micro-variation so repeats don't machine-gun
  const filt = ac.createBiquadFilter();
  filt.type = t.filter;
  filt.frequency.value = t.cutoff;
  filt.Q.value = t.q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(t.gain, start + 0.0008); // near-instant attack
  g.gain.exponentialRampToValueAtTime(0.0001, start + t.decay);
  src.connect(filt).connect(g).connect(ac.destination);
  src.start(start);
  src.stop(start + t.decay + 0.03);

  // optional low "thock" — gives a key-press its weight
  if (t.body) {
    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(t.body, start);
    o.frequency.exponentialRampToValueAtTime(t.body * 0.6, start + 0.04);
    const bg = ac.createGain();
    bg.gain.setValueAtTime(0.0001, start);
    bg.gain.exponentialRampToValueAtTime(t.gain * 0.45, start + 0.002);
    bg.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
    o.connect(bg).connect(ac.destination);
    o.start(start);
    o.stop(start + 0.06);
  }
}

function currentTap(): Tap {
  return TAPS.find((t) => t.id === toneId) ?? TAPS[0];
}

// Play the current tap N times at the given offsets (seconds).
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
  if (enabled) playClick(); // preview
}

export function playClick(): void {
  load();
  if (!enabled) return;
  taps([0]);
}

// ── Event sounds — same dry tap, just doubled/tripled (no melody) ──

/** Quick double-tap — a soft "got it". */
export function playSuccess(): void {
  load();
  if (!enabled) return;
  taps([0, 0.06]);
}

/** A little triple-tap roll for levelling up. */
export function playLevelUp(): void {
  load();
  if (!enabled) return;
  taps([0, 0.07, 0.14]);
}

/** Double-tap for XP / reward moments. */
export function playReward(): void {
  load();
  if (!enabled) return;
  taps([0, 0.08]);
}
