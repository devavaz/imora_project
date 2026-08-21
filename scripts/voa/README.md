# VOA Learning English → IELTS listening drills

Brings **public-domain** VOA Learning English audio onto the platform as
IELTS-style listening drills. Best-fit show for IELTS: **Science & Technology**
(zone 1579) — topic monologues that mirror IELTS Listening Section 4 and the
science/tech themes common in Reading.

## Licensing (important)
VOA-**produced** Learning English audio + transcripts are **public domain** and
may be reused commercially **with credit to "Voice of America"** (their Terms of
Use, Copyright Statement §1). Caveat: don't reuse third-party material (AP/Reuters
photos, licensed clips) — for the audio programmes this isn't an issue, but skip
the article photos. Every manifest entry carries `"credit": "Voice of America"`;
surface it in the UI.

## Pipeline

```
import.mjs   feed → download MP3 → upload to PUBLIC R2 → write episodes.json   (no Gemini)
gen-drill.mjs  per episode: Gemini transcribe → Gemini make IELTS questions      (Gemini)
```

Audio is public domain, so it's served from the **public** R2 domain
(`NEXT_PUBLIC_R2_PUBLIC_URL`) — no gated route like Cambridge.

### 1. Import audio (no Gemini)
```bash
node scripts/voa/import.mjs --zone=1579 --limit=5 --sort=short
# zones: 1579 science-technology · 955 health-lifestyle · 986 arts-culture
#        1581 american-stories · 3521 as-it-is · 1689 learning-english-podcast
```
Writes `src/data/voa/<show>/episodes.json` and uploads each MP3 to
`r2://imora-assets/voa/<show>/<date>-<id>.mp3`.

### 2. Generate transcripts + drills (Gemini)
```bash
node scripts/voa/gen-drill.mjs --show=science-technology
```
Fills `transcript` and `drill` (a listening `QuestionGroup` set + answers
conforming to `src/data/cambridge/types.ts`) into each episode. Resumable —
re-running skips episodes already done.

## Output shape
`episodes.json` is an array of:
```jsonc
{
  "id": "7916528",
  "title": "Scientists Show Baby Mammoth Preserved for 50,000 Years",
  "show": "science-technology",
  "date": "2024-12-30",
  "durationSec": 134,
  "audioUrl": "https://pub-….r2.dev/voa/science-technology/2024-12-30-7916528.mp3",
  "credit": "Voice of America",
  "transcript": "…",          // null until gen-drill.mjs
  "drill": { … }              // null until gen-drill.mjs (Drill-shaped)
}
```
