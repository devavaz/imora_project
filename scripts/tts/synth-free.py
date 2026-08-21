#!/usr/bin/env python3
"""
Free TTS synth for IELTS listening scripts: Edge TTS and/or Kokoro-ONNX.

  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=edge
  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=kokoro
  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=both

Writes:
  /tmp/tts-free/<scriptId>-<provider>.mp3   (work dir only — provider name not public)
  public/drills/audio/<scriptId>.mp3        (product path — no tts / no kokoro)
  --wire → episodes.json with drill.id=<scriptId>, source=listening/<scriptId>
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

# Spelling / digit dictation pacing.
# Per-letter synth clips sound laboured (start/stop overhead). Instead we synth
# the whole letter run as ONE utterance with period separators so Kokoro
# inserts light beats without dragging. Dialogue stays at speed 1.0.
SPELL_UTTERANCE_SPEED = 0.92
DIGIT_UTTERANCE_SPEED = 0.94
# Delivery rate by difficulty. "easy" drills are Band 5-6 material, so they are
# spoken a touch slower to give the listener time to locate the answer. Kokoro
# and Edge both resample at synthesis time (no post-hoc time-stretch), so the
# voice keeps its pitch and fidelity. Override with TTS_EASY_SPEED / TTS_SPEED.
EASY_SPEED = float(os.environ.get("TTS_EASY_SPEED") or 0.92)
BASE_SPEED = 1.0  # set per script in render()


def base_speed_for(difficulty: str) -> float:
    forced = os.environ.get("TTS_SPEED")
    if forced:
        return float(forced)
    return EASY_SPEED if str(difficulty or "").lower() == "easy" else 1.0
# Tiny breath only before the letter run starts (ms).
SPELL_PREFIX_GAP_MS = 50

# F, A, I, R, C, H, I, L, D  or  F, A, I, R, C, H, I, L, D.
_COMMA_SPELL_RE = re.compile(r"\b(?:[A-Z],\s*){2,}[A-Z]\b\.?")
# legacy hyphen form still expanded if present
_HYPHEN_SPELL_RE = re.compile(r"\b(?:[A-Z]-){2,}[A-Z]\b\.?")
_DIGIT_WORDS = (
    "zero|oh|nought|one|two|three|four|five|six|seven|eight|nine"
)
_COMMA_DIGIT_RE = re.compile(
    rf"\b(?:(?:{_DIGIT_WORDS}),\s*){{2,}}(?:{_DIGIT_WORDS})\b\.?",
    re.I,
)

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "src" / "data" / "tts" / "scripts"
MANIFEST = ROOT / "src" / "data" / "tts" / "episodes.json"
OUT_DIR = Path("/tmp/tts-free")
# Product-facing audio path — do NOT use public/tts-free or *-kokoro in URLs/ids.
PUBLIC_DIR = ROOT / "public" / "drills" / "audio"
# Legacy dir still read by upload-r2 for older local files
LEGACY_PUBLIC_DIR = ROOT / "public" / "tts-free"
KOKORO_DIR = ROOT / ".venv-tts" / "kokoro-models"

# Edge Neural British voices
EDGE_VOICES = {
    "Narrator": "en-GB-RyanNeural",
    "male": "en-GB-ThomasNeural",
    "female": "en-GB-SoniaNeural",
    "female2": "en-GB-LibbyNeural",
    "male2": "en-GB-RyanNeural",
}
# Kokoro British voices (bm_ = British male, bf_ = British female)
KOKORO_VOICES = {
    "Narrator": "bm_george",
    "male": "bm_daniel",
    "female": "bf_emma",
    "female2": "bf_isabella",
    "male2": "bm_lewis",
}

FEMALE_HINTS = (
    "receptionist", "guide", "coordinator", "librarian", "tutor", "lecturer", "speaker",
    # common female first names
    "mia", "lina", "sara", "helen", "priya", "anna", "emma", "laura", "sophie", "kate",
    "amy", "claire", "lucy", "emily", "alice", "lily", "sarah", "jessica", "hannah",
    "charlotte", "isabelle", "isabella", "kore", "aoede", "zephyr", "leda",
)
MALE_HINTS = (
    "caller", "student1",
    # common male first names
    "james", "omar", "daniel", "dan", "jack", "tom", "david", "mike", "chris", "ryan",
    "oliver", "harry", "george", "lewis", "adam", "sam", "ben", "will", "alex",
    "puck", "fenrir", "orus", "charon", "narrator",
)


def assign_roles(speakers: list[str], table: dict, pool: list[str] | None = None) -> dict[str, str]:
    """Map speaker roles to distinct provider voice ids (prefer British male/female)."""
    out = {}
    female_i = 0
    male_i = 0
    females = [table["female"], table["female2"]]
    males = [table["male"], table["male2"]]
    # Extra pool for 3+ speakers of same gender (Kokoro has more British voices)
    if pool:
        extra_f = [v for v in pool if v.startswith("bf_") or v.startswith("af_")]
        extra_m = [v for v in pool if v.startswith("bm_") or v.startswith("am_")]
        females = list(dict.fromkeys(females + extra_f))
        males = list(dict.fromkeys(males + extra_m))
    used = set()

    def take(seq: list[str], i: int) -> tuple[str, int]:
        # pick next unused voice in sequence
        for _ in range(len(seq)):
            v = seq[i % len(seq)]
            i += 1
            if v not in used:
                used.add(v)
                return v, i
        v = seq[i % len(seq)]
        i += 1
        used.add(v)
        return v, i

    for sp in speakers:
        low = sp.lower()
        if sp == "Narrator" or "narrator" in low:
            out[sp] = table["Narrator"]
            used.add(table["Narrator"])
        elif any(h in low for h in FEMALE_HINTS) and not any(h in low for h in MALE_HINTS):
            out[sp], female_i = take(females, female_i)
        elif any(h in low for h in MALE_HINTS):
            out[sp], male_i = take(males, male_i)
        else:
            if female_i <= male_i:
                out[sp], female_i = take(females, female_i)
            else:
                out[sp], male_i = take(males, male_i)
    return out

def silence_wav(path: Path, ms: int, rate: int = 24000):
    n = int(rate * ms / 1000)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x00\x00" * n)


def run_ffmpeg(args: list[str]):
    subprocess.run(["ffmpeg", "-y", *args], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def stitch(parts: list[tuple[Path, int]], out_mp3: Path, work: Path):
    """parts = [(wav_path, gap_after_ms), ...]"""
    list_file = work / "concat.txt"
    seq = []
    lead = work / "sil-lead.wav"
    silence_wav(lead, 250)
    seq.append(lead)
    for i, (wav, gap) in enumerate(parts):
        # normalize each clip to 24k mono
        norm = work / f"n{i:03d}.wav"
        run_ffmpeg(["-i", str(wav), "-ar", "24000", "-ac", "1", str(norm)])
        seq.append(norm)
        sil = work / f"sil-{gap}-{i}.wav"
        if not sil.exists():
            silence_wav(sil, gap)
        seq.append(sil)
    tail = work / "sil-tail.wav"
    silence_wav(tail, 400)
    seq.append(tail)
    list_file.write_text("\n".join(f"file '{p}'" for p in seq))
    run_ffmpeg(["-f", "concat", "-safe", "0", "-i", str(list_file), "-ar", "44100", "-b:a", "128k", str(out_mp3)])
    # duration
    dur = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out_mp3)],
        text=True,
    ).strip()
    return int(round(float(dur)))


def _letters_from_spell_match(raw: str) -> list[str]:
    """'F, A, I, R.' or 'F-A-I-R' → ['F','A','I','R']"""
    body = raw.rstrip(".")
    if "-" in body and "," not in body:
        return [p.strip() for p in body.split("-") if p.strip()]
    return [p.strip() for p in body.split(",") if p.strip()]


def split_paced_segments(text: str) -> list[tuple[str, int, float]]:
    """
    Split a turn into (utterance, gap_after_ms, speed) pieces so letter/digit
    dictation can be synthesised one unit at a time with real silence between.

    Non-spelling turns return a single segment (full text, gap 0, speed 1.0).
    """
    # Prefer the first spelling or digit-dictation span in the turn.
    candidates: list[tuple[int, int, str, str]] = []  # start, end, kind, match
    for m in _COMMA_SPELL_RE.finditer(text):
        candidates.append((m.start(), m.end(), "spell", m.group(0)))
    for m in _HYPHEN_SPELL_RE.finditer(text):
        candidates.append((m.start(), m.end(), "spell", m.group(0)))
    for m in _COMMA_DIGIT_RE.finditer(text):
        candidates.append((m.start(), m.end(), "digit", m.group(0)))
    if not candidates:
        return [(text, 0, 1.0)]

    # Expand the earliest paced span (typical: one spelling per turn).
    candidates.sort(key=lambda c: c[0])
    start, end, kind, match = candidates[0]
    prefix = text[:start].rstrip(" —–-\t")
    suffix = text[end:].lstrip(" —–-\t")
    # Drop a trailing connector left on the prefix ("that's", "Sure —")
    segments: list[tuple[str, int, float]] = []

    if prefix:
        # Short breath before letters start (not a full stop-and-wait).
        pre = prefix if prefix[-1] in ".!?…" else prefix + "."
        segments.append((pre, SPELL_PREFIX_GAP_MS, 1.0))

    if kind == "spell":
        letters = _letters_from_spell_match(match)
        # One utterance: "F. A. I. R. C. H. I. L. D." — clear letter names,
        # natural micro-pauses, no per-letter clip overhead.
        utt = ". ".join(letters) + "."
        segments.append((utt, 40, SPELL_UTTERANCE_SPEED))
    else:
        digits = [p.strip() for p in match.rstrip(".").split(",") if p.strip()]
        utt = ". ".join(digits) + "."
        segments.append((utt, 40, DIGIT_UTTERANCE_SPEED))

    if suffix:
        # Avoid double full-stops if suffix already starts with punctuation.
        suf = suffix if suffix[0].isupper() or suffix[0] in "\"'" else suffix
        segments.append((suf, 0, 1.0))

    return segments or [(text, 0, 1.0)]


def concat_wav_segments(pieces: list[tuple[Path, int]], out: Path, work: Path, tag: str):
    """pieces = [(wav, gap_after_ms), ...] → single mono 24k wav at out."""
    seq: list[Path] = []
    for j, (wav, gap) in enumerate(pieces):
        norm = work / f"{tag}-n{j:02d}.wav"
        run_ffmpeg(["-i", str(wav), "-ar", "24000", "-ac", "1", str(norm)])
        seq.append(norm)
        if gap and gap > 0:
            sil = work / f"{tag}-sil-{gap}-{j}.wav"
            if not sil.exists():
                silence_wav(sil, gap)
            seq.append(sil)
    list_file = work / f"{tag}-concat.txt"
    list_file.write_text("\n".join(f"file '{p}'" for p in seq))
    run_ffmpeg(
        ["-f", "concat", "-safe", "0", "-i", str(list_file), "-ar", "24000", "-ac", "1", str(out)]
    )


async def synth_edge_turn(text: str, voice: str, out: Path, speed: float = 1.0):
    import edge_tts

    # Edge rate: "+0%" default; map speed 0.82 → about -18%
    rate_pct = int(round((speed - 1.0) * 100))
    rate = f"{rate_pct:+d}%"
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    # edge saves mp3; convert to wav for concat
    mp3 = out.with_suffix(".mp3")
    await communicate.save(str(mp3))
    run_ffmpeg(["-i", str(mp3), "-ar", "24000", "-ac", "1", str(out)])


def synth_kokoro_turn(kokoro, text: str, voice: str, out: Path, speed: float = 1.0):
    import soundfile as sf

    samples, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-gb")
    sf.write(str(out), samples, sr)


async def synth_turn_paced(
    *,
    provider: str,
    kokoro,
    text: str,
    voice: str,
    out: Path,
    work: Path,
    turn_i: int,
):
    """Synth one dialogue turn; letter/digit dictation is split with real pauses."""
    segments = split_paced_segments(text)
    # Spelling/digit runs are already slowed; take the lower of the two rather
    # than stacking both, which drags.
    def rate(seg_speed: float) -> float:
        return round(min(seg_speed, BASE_SPEED), 3)

    if len(segments) == 1:
        utt, _, speed = segments[0]
        if provider == "edge":
            await synth_edge_turn(utt, voice, out, speed=rate(speed))
        else:
            synth_kokoro_turn(kokoro, utt, voice, out, speed=rate(speed))
        return "flat"

    pieces: list[tuple[Path, int]] = []
    for j, (utt, gap_ms, speed) in enumerate(segments):
        part = work / f"{turn_i:03d}-seg{j:02d}.wav"
        if provider == "edge":
            await synth_edge_turn(utt, voice, part, speed=rate(speed))
        else:
            synth_kokoro_turn(kokoro, utt, voice, part, speed=rate(speed))
        pieces.append((part, gap_ms))
    concat_wav_segments(pieces, out, work, tag=f"{turn_i:03d}")
    n_letters = sum(1 for u, _, s in segments if s < 1.0)
    return f"paced×{len(segments)} (~{n_letters} units)"


async def render(script_id: str, provider: str, wire: bool, overwrite: bool = False):
    script_path = SCRIPTS / f"{script_id}.json"
    if not script_path.exists():
        raise SystemExit(f"✗ No script at {script_path}")
    script = json.loads(script_path.read_text())
    turns = script["turns"]
    global BASE_SPEED
    BASE_SPEED = base_speed_for(script.get("difficulty"))
    if not 0.7 <= BASE_SPEED <= 1.2:
        raise SystemExit(f"✗ speed {BASE_SPEED} out of range (0.7-1.2)")
    speakers = list(dict.fromkeys(t["speaker"] for t in turns))

    kokoro = None
    pool = None
    if provider == "kokoro":
        from kokoro_onnx import Kokoro

        model = KOKORO_DIR / "kokoro-v1.0.onnx"
        voices_path = KOKORO_DIR / "voices-v1.0.bin"
        if not model.exists() or not voices_path.exists():
            raise SystemExit(f"✗ Kokoro models missing under {KOKORO_DIR}")
        kokoro = Kokoro(str(model), str(voices_path))
        pool = list(kokoro.get_voices())

    # Use voices declared in the script if they are valid for this provider,
    # otherwise fall back to the role-based heuristic.
    declared = script.get("voices", {})
    valid_declared = (
        {sp: v for sp, v in declared.items() if v in pool}
        if provider == "kokoro" and pool
        else {}
    )
    if valid_declared and set(valid_declared) == set(speakers):
        voice_map = valid_declared
    else:
        voice_map = assign_roles(
            speakers,
            EDGE_VOICES if provider == "edge" else KOKORO_VOICES,
            pool=pool,
        )
        # Overlay any individually valid declared voices (partial override)
        if valid_declared:
            voice_map.update(valid_declared)

    print(f"▸ {provider}: {script_id}")
    print("  voices:", voice_map)
    if BASE_SPEED != 1.0:
        print(f"  pace: {script.get('difficulty')} → {round(BASE_SPEED * 100)}% rate")

    work = OUT_DIR / f"{script_id}-{provider}"
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    parts = []
    for i, turn in enumerate(turns):
        sp = turn["speaker"]
        text = turn["text"]
        voice = voice_map[sp]
        wav = work / f"{i:03d}.wav"
        gap = int(turn.get("gapAfterMs") or (700 if sp == "Narrator" else 350))
        mode = await synth_turn_paced(
            provider=provider,
            kokoro=kokoro,
            text=text,
            voice=voice,
            out=wav,
            work=work,
            turn_i=i,
        )
        if provider == "edge":
            await asyncio.sleep(0.15)
        parts.append((wav, gap))
        flag = f" [{mode}]" if mode != "flat" else ""
        print(f"  ✓ {i+1}/{len(turns)}  {sp} ({voice}): {text[:48]}…{flag}")

    # Keep provider in the work-file name only (never in product id/URL).
    work_mp3 = OUT_DIR / f"{script_id}-{provider}.mp3"
    dur = stitch(parts, work_mp3, work)
    print(f"\nStitched → {work_mp3} ({dur//60}:{dur%60:02d})")

    # Product-facing file: /drills/audio/<scriptId>.mp3 (no tts / no kokoro in path)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    public_mp3 = PUBLIC_DIR / f"{script_id}.mp3"
    shutil.copy2(work_mp3, public_mp3)
    audio_url = f"/drills/audio/{script_id}.mp3"
    print(f"Public → {public_mp3}")

    if wire:
        # Clean product ids: never prefix tts- or suffix -kokoro/-edge
        entry_id = script_id
        credit = "Get9 · original IELTS listening practice"
        # Product "Matching" = matching_information; "Matching Features" = matching_features
        type_aliases = {"form_completion": "note_completion", "matching": "matching_information"}
        
        if "group" in script["drill"]:
            raw_type = script["drill"]["group"]["type"]
            qtype = type_aliases.get(raw_type, raw_type)
            group = {**script["drill"]["group"], "type": qtype}
            drill_payload = {"group": group}
        elif "groups" in script["drill"]:
            groups = []
            for g in script["drill"]["groups"]:
                raw_type = g["type"]
                qtype = type_aliases.get(raw_type, raw_type)
                groups.append({**g, "type": qtype})
            qtype = groups[0]["type"]
            drill_payload = {"groups": groups}
        else:
            raise KeyError("Drill script must contain 'group' or 'groups'")

        entry = {
            "id": entry_id,
            "title": script["title"],
            "section": script.get("section"),
            "durationSec": dur,
            "audioUrl": audio_url,
            "credit": credit,
            "ttsProvider": provider,
            "drill": {
                "id": entry_id,
                "skill": "listening",
                "questionType": qtype,
                "source": f"listening/{entry_id}",
                "difficulty": script.get("difficulty") or "medium",
                # Authoring revision — drill rows surface higher revs first.
                **({"rev": script["rev"]} if isinstance(script.get("rev"), int) else {}),
                "listening": {
                    "audioUrl": audio_url,
                    "transcript": "\n".join(f"{t['speaker']}: {t['text']}" for t in turns),
                    "context": script.get("context"),
                    **(
                        {"mapImageUrl": script["mapImageUrl"]}
                        if script.get("mapImageUrl")
                        else {}
                    ),
                    **(
                        {"imagePrompt": script["imagePrompt"]}
                        if script.get("imagePrompt")
                        else {}
                    ),
                },
                "answers": script["drill"]["answers"],
                **drill_payload,
            },
        }
        manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
        # Prefer clean id; also replace legacy tts-…-kokoro rows for same script
        legacy_ids = {
            entry_id,
            f"{script_id}-kokoro",
            f"{script_id}-edge",
            f"tts-{script_id}",
            f"tts-{script_id}-kokoro",
            f"tts-{script_id}-edge",
        }
        idx = next(
            (
                i
                for i, e in enumerate(manifest)
                if e.get("id") in legacy_ids
                or e.get("drill", {}).get("id") in legacy_ids
            ),
            -1,
        )
        if idx >= 0 and not overwrite:
            raise SystemExit(
                f"✗ episodes.json already has an entry for '{entry_id}'.\n"
                f"  Wiring would clobber the existing published drill.\n"
                f"  Pass --overwrite for a deliberate re-render, "
                f"or choose a fresh id/topic for a new drill."
            )
        if idx >= 0:
            manifest[idx] = entry
        else:
            manifest.append(entry)
        MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
        print(f"Wrote manifest entry → {entry_id} (drill id / source without tts|kokoro)")

    return work_mp3, dur


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", default="", help="Script id, or omit with --all")
    ap.add_argument("--all", action="store_true", help="Render every script under src/data/tts/scripts/")
    ap.add_argument("--provider", choices=["edge", "kokoro", "both"], default="kokoro")
    ap.add_argument(
        "--wire",
        action="store_true",
        help="Write episodes.json + public/drills/audio/<id>.mp3 (clean product ids)",
    )
    ap.add_argument("--skip-existing", action="store_true", help="Skip if public mp3 already exists")
    ap.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow --wire to replace an existing episodes.json entry (deliberate re-render)",
    )
    args = ap.parse_args()

    if args.all:
        ids = sorted(p.stem for p in SCRIPTS.glob("*.json"))
    elif args.script:
        ids = [args.script]
    else:
        raise SystemExit("✗ pass --script=<id> or --all")

    providers = ["edge", "kokoro"] if args.provider == "both" else [args.provider]
    for script_id in ids:
        for p in providers:
            public = PUBLIC_DIR / f"{script_id}.mp3"
            if args.skip_existing and public.exists() and public.stat().st_size > 1000:
                print(f"skip {script_id} (exists)")
                continue
            await render(script_id, p, wire=args.wire, overwrite=args.overwrite)
            print()


if __name__ == "__main__":
    asyncio.run(main())
