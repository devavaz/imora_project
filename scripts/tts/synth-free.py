#!/usr/bin/env python3
"""
Free TTS synth for IELTS listening scripts: Edge TTS and/or Kokoro-ONNX.

  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=edge
  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=kokoro
  .venv-tts/bin/python scripts/tts/synth-free.py --script=s3-group-project-multi --provider=both

Writes:
  /tmp/tts-free/<scriptId>-<provider>.mp3
  optional --wire → append/update src/data/tts/episodes.json (local audio URL under /tts-free/)
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "src" / "data" / "tts" / "scripts"
MANIFEST = ROOT / "src" / "data" / "tts" / "episodes.json"
OUT_DIR = Path("/tmp/tts-free")
PUBLIC_DIR = ROOT / "public" / "tts-free"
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


async def synth_edge_turn(text: str, voice: str, out: Path):
    import edge_tts

    communicate = edge_tts.Communicate(text, voice)
    # edge saves mp3; convert to wav for concat
    mp3 = out.with_suffix(".mp3")
    await communicate.save(str(mp3))
    run_ffmpeg(["-i", str(mp3), "-ar", "24000", "-ac", "1", str(out)])


def synth_kokoro_turn(kokoro, text: str, voice: str, out: Path):
    import soundfile as sf

    samples, sr = kokoro.create(text, voice=voice, speed=1.0, lang="en-gb")
    sf.write(str(out), samples, sr)


async def render(script_id: str, provider: str, wire: bool):
    script_path = SCRIPTS / f"{script_id}.json"
    if not script_path.exists():
        raise SystemExit(f"✗ No script at {script_path}")
    script = json.loads(script_path.read_text())
    turns = script["turns"]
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
        if provider == "edge":
            await synth_edge_turn(text, voice, wav)
            # small politeness delay
            await asyncio.sleep(0.15)
        else:
            synth_kokoro_turn(kokoro, text, voice, wav)
        parts.append((wav, gap))
        print(f"  ✓ {i+1}/{len(turns)}  {sp} ({voice}): {text[:48]}…")

    out_mp3 = OUT_DIR / f"{script_id}-{provider}.mp3"
    dur = stitch(parts, out_mp3, work)
    print(f"\nStitched → {out_mp3} ({dur//60}:{dur%60:02d})")

    # copy into public for local serving
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    public_mp3 = PUBLIC_DIR / f"{script_id}-{provider}.mp3"
    shutil.copy2(out_mp3, public_mp3)
    audio_url = f"/tts-free/{script_id}-{provider}.mp3"
    print(f"Public → {public_mp3}")

    if wire:
        entry_id = f"{script_id}-{provider}"
        if provider == "edge":
            credit = "Get9 · Edge TTS (Microsoft Neural) — original IELTS listening script"
            title_suffix = " · Get9 Edge"
        else:
            credit = "Get9 · Kokoro — original IELTS listening script"
            title_suffix = " · Get9 Kokoro"
        type_aliases = {"form_completion": "note_completion", "matching": "matching_features"}
        raw_type = script["drill"]["group"]["type"]
        qtype = type_aliases.get(raw_type, raw_type)
        group = {**script["drill"]["group"], "type": qtype}
        entry = {
            "id": entry_id,
            "title": f"{script['title']}{title_suffix}",
            "section": script.get("section"),
            "durationSec": dur,
            "audioUrl": audio_url,
            "credit": credit,
            "drill": {
                "id": f"tts-{entry_id}",
                "skill": "listening",
                "questionType": qtype,
                "source": f"tts/{entry_id}",
                "difficulty": script.get("difficulty") or "medium",
                "listening": {
                    "audioUrl": audio_url,
                    "transcript": "\n".join(f"{t['speaker']}: {t['text']}" for t in turns),
                    "context": script.get("context"),
                },
                "group": group,
                "answers": script["drill"]["answers"],
            },
        }
        manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
        idx = next((i for i, e in enumerate(manifest) if e.get("id") == entry_id), -1)
        if idx >= 0:
            manifest[idx] = entry
        else:
            manifest.append(entry)
        MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
        print(f"Wrote manifest entry → {entry_id}")

    return out_mp3, dur


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", default="", help="Script id, or omit with --all")
    ap.add_argument("--all", action="store_true", help="Render every script under src/data/tts/scripts/")
    ap.add_argument("--provider", choices=["edge", "kokoro", "both"], default="kokoro")
    ap.add_argument("--wire", action="store_true", help="Write episodes.json + public/tts-free")
    ap.add_argument("--skip-existing", action="store_true", help="Skip if public mp3 already exists")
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
            out = OUT_DIR / f"{script_id}-{p}.mp3"
            public = PUBLIC_DIR / f"{script_id}-{p}.mp3"
            if args.skip_existing and public.exists() and public.stat().st_size > 1000:
                print(f"skip {script_id}-{p} (exists)")
                continue
            await render(script_id, p, wire=args.wire)
            print()


if __name__ == "__main__":
    asyncio.run(main())
