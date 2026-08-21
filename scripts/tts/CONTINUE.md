# Listening rewrite — continue here

**LENGTH PASS DONE 2026-08-18** — `npm run tts:rewrite:length` finished **29/29 OK, 0 failed**. Re-count: **0 still short**.

Work lives in **get9** (`/Users/avazbek/Desktop/get9`). Admin TTS console is **get9admin**.

---

## Snapshot (2026-08-18)

| | Count |
|---|---|
| Scripts (non-polly) | **438** |
| ≥700 words | **438 (100%)** |
| Still under 700 words | **0** |
| This resume | **29 rewritten, 0 failed** (~35 min) |
| Avg words (all scripts) | **~800** |

This resume rewrote the leftover shorts (S1 near-misses, late S4, odd ids) plus `s3-agricultural-study` and `s4-seed-bank-testing` (under 5 min even if words were close). Audio purged; each row is `needsAudio`.

State file: `scripts/tts/batch-rewrite-length.state.json`  
Log: `scripts/tts/batch-rewrite-length.log`

Do **not** start another full A→Z length rewrite. It will no-op.

---

## Next (audio)

1. Spot-check a few S1 notes for last-four-digit phones (not triple spell).
2. Generate **3–4** drills on Kokoro + Fish and listen.
3. Bulk Generate from admin for `needsAudio` rows.

**Do not** click “Rewrite all → Gemini” (that synths immediately).

```bash
# already ran after this pass — re-run if a later rewrite regresses
node scripts/tts/fix-spell-echo.mjs
```

Fixed on 2026-08-18 (last-four, not full re-read): `s1-fitness-class-enrollment`, `s1-library-card`, `s1-transport-survey`.

---

## TTS when you generate audio

| Role | Engine |
|---|---|
| Preview | Kokoro British (`bm_*` / `bf_*`) — free |
| Publish | **Fish S2 Pro** British library voices |
| Also in admin | **Amazon Polly** Neural en-GB (Brian / Amy / Emma / Arthur) |
| Also in admin | **ElevenLabs** British library |
| S2/S4 only | Gemini 2.5 **Pro** TTS — Flash flakes on phones |

From admin: filter **Generate** → Generate on a row → **Set live**.

---

## Product default (every question type)

| | Rule |
|---|---|
| Shape | Real Cambridge: narrator, write-pauses, real form/table/map UI, UK English |
| Length | **easy** ~3 min (320–420 words) · **medium** 5–6 min (700–950 words) |
| Difficulty | **easy** = IELTS beginner S1 · **medium** = real exam · never pad easy to exam length |
| Phones / refs | One digit dictation, then **last 4–5 digits** only |
| Postcodes | Full code once, then **inward half** only (`8RX?`) |
| Names | Spell **once** (comma-space letters) · confirm last letters or spoken name |

Authoring: `scripts/tts/AGENT.md` and `.agents/skills/gen-drill/SKILL.md`.

Count remaining anytime:

```bash
cd /Users/avazbek/Desktop/get9
node --input-type=module -e '
import { readdirSync, readFileSync } from "node:fs";
import { nonNarrWords } from "./scripts/tts/script-length.mjs";
const p="src/data/tts/scripts";
let n=0;
for (const f of readdirSync(p).filter(x=>x.endsWith(".json")&&!x.startsWith("polly-"))) {
  const s=JSON.parse(readFileSync(p+"/"+f,"utf8"));
  const w=nonNarrWords(s);
  if (w<700) { n++; console.log(w+"\t"+f.replace(".json","")); }
}
console.error(n+" still short");
'
```
