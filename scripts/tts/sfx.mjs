/**
 * Scene sound for listening drills — synthesized, never sampled.
 *
 * Two thirds of our Section 1 pool is a phone call, and every one of them
 * currently opens the same way: the narrator stops, four seconds of absolutely
 * nothing, then a receptionist is mid-greeting. A real Cambridge recording puts
 * a ring in that hole. So do we now.
 *
 * Everything here is built from ffmpeg's own oscillators and noise sources at
 * render time. That is deliberate — a sampled ringtone is someone else's
 * recording with someone else's licence attached, and we ship this audio
 * publicly on the strength of owning all of it. A UK ring is two sine waves and
 * a duty cycle; there is nothing to buy.
 *
 * **One ring across ninety drills would be its own tell.** A student working
 * through the Section 1 pool would hear the identical four seconds every time
 * and learn the sound of our renderer rather than the sound of a phone. So
 * `phone_ring` is not one clip: it is a small family, and which member a drill
 * gets is derived from the drill's own id. That keeps it *varied* across the
 * pool and *stable* for any one drill — the same script always renders the same
 * ring, so a re-render or a resumed synth cannot silently change a published
 * recording.
 *
 * Clips are cached by variant (not by drill) in the same tmp dir as the turn
 * wavs, so ninety drills share a couple of dozen files.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const ff = (args) => execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "ignore" });

/** FNV-1a — a stable hash so a drill id maps to the same variant on every host. */
function hashSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < String(s).length; i++) {
    h ^= String(s).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Ringback tone pairs. All Commonwealth-plausible: an IELTS Section 1 is a
 * British scene, and a North American 440+480 single-burst would sound wrong
 * under an "Oakfield Leisure Centre" no matter how much variety it bought.
 */
const TONE_PAIRS = [
  { id: "bt", f1: 400, f2: 450, lo: 300, hi: 3400 }, // BT / UK standard
  { id: "au", f1: 400, f2: 425, lo: 300, hi: 3400 }, // Telstra / AU–NZ
  { id: "old", f1: 400, f2: 450, lo: 350, hi: 2800 }, // narrower band, older exchange
];

/**
 * How the line is answered. A call centre on a headset has no handset to lift,
 * so "none" is a real option rather than a degraded one.
 */
const PICKUPS = ["thud", "click", "none"];

/** How many double-bursts before someone picks up. Real calls vary; ours should. */
const BURSTS = [1, 2];

const GAINS = [0.24, 0.28, 0.32];

/**
 * The UK cadence is 400ms on, 200ms off, 400ms on, then a 2s rest — a 3.0s
 * period. We use 2.6s, shortening only the rest.
 *
 * That is the same compression AGENT.md already applies to the preparation
 * pause (a real paper gives 30–45s to read the questions; a drill gives 4).
 * Two full-length bursts would put 4s of ringing on top of that 4s pause before
 * a word is spoken, which is accurate and tedious. The bursts themselves — the
 * part the ear identifies — are untouched.
 */
const PERIOD = 2.6;

function ringTone(tmp, { tone, bursts, gain }) {
  const t = TONE_PAIRS.find((x) => x.id === tone) ?? TONE_PAIRS[0];
  const f = join(tmp, `sfx-ring-${t.id}-${bursts}-${gain}.wav`);
  if (existsSync(f)) return f;
  // End the clip exactly at the close of the last burst — a ring left to fade
  // into its own rest sounds like nobody picked up.
  const dur = +((bursts - 1) * PERIOD + 1.0).toFixed(3);
  const duty = `if(lt(mod(t,${PERIOD}),0.4),1,if(between(mod(t,${PERIOD}),0.6,1.0),1,0))`;
  ff([
    "-f", "lavfi", "-i", `sine=frequency=${t.f1}:sample_rate=44100:duration=${dur + 1}`,
    "-f", "lavfi", "-i", `sine=frequency=${t.f2}:sample_rate=44100:duration=${dur + 1}`,
    // One filter_complex only — ffmpeg rejects -af alongside it, so the
    // pickup-cut fade rides at the end of this same chain.
    "-filter_complex",
    `[0][1]amix=inputs=2:normalize=0,volume=0.5,lowpass=f=${t.hi},highpass=f=${t.lo},` +
      `volume='${duty}':eval=frame,afade=t=in:st=0:d=0.01,volume=${gain},` +
      `atrim=0:${dur},asetpts=N/SR/TB,afade=t=out:st=${Math.max(0, dur - 0.07).toFixed(3)}:d=0.07,` +
      `aformat=channel_layouts=mono,aresample=44100[a]`,
    "-map", "[a]",
    f,
  ]);
  return f;
}

/** Handset off the cradle (thud) or a line-connect relay (click). */
function pickup(tmp, kind) {
  if (kind === "none") return null;
  const f = join(tmp, `sfx-pickup-${kind}.wav`);
  if (existsSync(f)) return f;
  const spec = kind === "thud"
    ? { dur: 0.05, lo: 120, hi: 900, fade: 0.006, gain: 0.10 }
    : { dur: 0.03, lo: 600, hi: 2600, fade: 0.003, gain: 0.07 };
  ff([
    "-f", "lavfi", "-i", `anoisesrc=color=white:sample_rate=44100:duration=${spec.dur}:amplitude=0.5`,
    "-af", `lowpass=f=${spec.hi},highpass=f=${spec.lo},afade=t=out:st=${spec.fade}:d=${spec.dur - spec.fade},volume=${spec.gain},aformat=channel_layouts=mono`,
    f,
  ]);
  return f;
}

function concat(tmp, name, files) {
  const parts = files.filter(Boolean);
  if (parts.length === 1) return parts[0];
  const out = join(tmp, `sfx-${name}.wav`);
  if (existsSync(out)) return out;
  const inputs = parts.flatMap((f) => ["-i", f]);
  ff([...inputs, "-filter_complex", `${parts.map((_, i) => `[${i}]`).join("")}concat=n=${parts.length}:v=0:a=1[a]`, "-map", "[a]", out]);
  return out;
}

function build(tmp, { tone, bursts, gain, pick }) {
  const name = `${tone}-${bursts}-${gain}-${pick}`;
  return concat(tmp, `ring-${name}`, [ringTone(tmp, { tone, bursts, gain }), pickup(tmp, pick)]);
}

/**
 * Pick a variant from the drill id. Separate bit-slices per axis, so two ids
 * that collide on burst count still differ elsewhere.
 */
function variantFor(seed) {
  const h = hashSeed(seed || "get9");
  return {
    tone: TONE_PAIRS[h % TONE_PAIRS.length].id,
    bursts: BURSTS[(h >>> 4) % BURSTS.length],
    gain: GAINS[(h >>> 8) % GAINS.length],
    pick: PICKUPS[(h >>> 12) % PICKUPS.length],
  };
}

/** Named scene cues a script may attach to a turn via `sfxAfter`. */
const CUES = {
  /** The workhorse — varies by drill id. Every S1 phone call wants this. */
  phone_ring: (tmp, seed) => build(tmp, variantFor(seed)),
  /** Pinned: answered on the first double-ring. For a returned call. */
  phone_ring_short: (tmp, seed) => build(tmp, { ...variantFor(seed), bursts: 1 }),
  /** Pinned: two double-rings before anyone gets to the phone. */
  phone_ring_long: (tmp, seed) => build(tmp, { ...variantFor(seed), bursts: 2 }),
};

export const SFX_CUES = Object.keys(CUES);

/**
 * Resolve a cue to a wav path, or null if the script named one we don't have.
 * Null rather than throw: an unknown cue should cost the drill its sound
 * effect, not its whole render — the audio is still a valid drill without it.
 *
 * `seed` is the drill id. Omitting it is allowed but gives every caller the
 * same variant, which is the thing this module exists to avoid.
 */
export function sfxClip(tmp, cue, seed = "") {
  const make = CUES[cue];
  if (!make) return null;
  return make(tmp, seed);
}

/** Which variant a drill will get — for reporting, without rendering it. */
export function describeCue(cue, seed) {
  if (!CUES[cue]) return null;
  const v = variantFor(seed);
  if (cue === "phone_ring_short") v.bursts = 1;
  if (cue === "phone_ring_long") v.bursts = 2;
  return v;
}

/**
 * Room tone — the quietest and most important thing in this file.
 *
 * `anullsrc` gaps are digital zero, and nothing on earth is that quiet. Between
 * turns the floor drops to true silence and then a voice arrives out of nowhere,
 * which is the single loudest "this was assembled by a machine" signal in the
 * whole render. Brown noise, low-passed and set around -46 dBFS, sits under the
 * entire track so the floor never disappears. You will not hear it. You hear its
 * absence.
 *
 * Returns an ffmpeg filter_complex fragment that mixes the bed under [dry].
 */
export function roomToneMix({ gain = 0.010 } = {}) {
  return (
    `anoisesrc=color=brown:sample_rate=44100:amplitude=1[rt];` +
    `[rt]lowpass=f=1600,highpass=f=60,volume=${gain},aformat=channel_layouts=mono[bed];` +
    `[dry][bed]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[out]`
  );
}
