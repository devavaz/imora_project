# Listening quality pass — continue here (2026-09-26)

Every listening script is being rewritten to the current rules, then re-voiced
on Fish from the admin console. Work lives in **Imoraweb**; the admin TTS console
is **ImoraAdmin** (`GET9_REPO_DIR` points here).

## Why

Scripts said every answer **3×** (state → echo → confirm): easy averaged 3.0×
(target 2), medium 2.7× (target 1). The prompts said "spoken TWICE" and asked for
"read-backs"; the validator only flagged 5+. Under `validate.mjs --strict`,
455 of 506 scripts failed.

## Step 1 — rewrite scripts (no audio, live drills untouched)

```bash
node scripts/tts/batch-quality.mjs --plan          # queue: first card of every type, then second…
node scripts/tts/batch-quality.mjs --workers=3     # resumable; author = codex (--cli=agy → Sonnet 4.6)
node scripts/tts/batch-quality.mjs --retry-failed
```

- Each drill: `rewrite.mjs <id> --quality` — same id/topic/difficulty, length kept
  within ±12% — except drills under 3:00 (lengthened to ~3:30) and over 6:00 (trimmed), must pass `validate.mjs --strict`, `rev` bumped, original restored
  if all 6 attempts fail. Unparseable author replies land in `.tmp/quality-pass/raw/`.
- State `.tmp/quality-pass/state.json` · per-drill logs `.tmp/quality-pass/logs/`.
- The live episode is **not** changed. Students keep the old matched script +
  audio until step 2. Admin shows "new script · old version live".
- `s3-cognitive-psychology*` (four scripts, one recording) is skipped on purpose.

## Step 2 — audio (admin console)

Filter **Generate** → Generate (Fish) on a row. That renders, runs the whisper
audit, uploads, and wires the new questions + audio together.

Fish render changes (`synth.mjs`): WAV turns (no double MP3 encode),
`quality-guard`, lead/tail padding trimmed so `gapAfterMs` is the real gap,
two-pass per-turn loudness (short replies were 2–3 dB quiet), optional per-turn
`tone` → `[uncertain]` S2 tag, postcodes/refs spelled for the voice
(`ME14 8RX` → "M, E, 14, 8, R, X"). Local listening test:

```bash
node scripts/tts/synth.mjs --script=<id> --provider=fish --local   # no upload, no episode write
node scripts/tts/audit-audio.mjs <id> --mp3=/tmp/tts/<id>/fish/<id>.mp3
```

## Checks

```bash
node scripts/tts/validate.mjs --strict           # rewrite standard
node scripts/tts/audit-audio.mjs <id>            # live audio vs live questions (whisper, free)
```

Admin **Unheard** filter = live renders where whisper could not hear an answer.

## List order (app)

`src/data/drills/list.ts` ranks each type as a progression: easy → medium → hard,
S1 → S4, newest rev first within a step. Which drill is free is unchanged.
