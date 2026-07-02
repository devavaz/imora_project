# Dictation Section Pipeline — Agent Guide

How to add a new dictation section (20 topics). Follow exactly in order.

---

## 1. Source files

| File | Contents |
|---|---|
| `public/dictation/topics/topic-NN.mp3` | Individual topic audio, one per topic |
| `src/data/dictation/sectionN.json` | Topic data: title, sentences, answers, audioFile |
| `src/app/drills/drills-client.tsx` | Dictation section cards in the UI |

Raw audio lives at:
```
/Users/avazbek/Desktop/Perfect Listening DIct V 2/SECTION 1_01-20.mp3
/Users/avazbek/Desktop/Perfect Listening DIct V 2/SECTION 1_21-40.mp3
/Users/avazbek/Desktop/Perfect Listening DIct V 2/SECTION 1_41-60.mp3
```
Topic texts come from: `Perfect IELTS Listening Dictation.pdf` (same folder).  
Answers come from the answer key pages (scanned images supplied by the user).

---

## 2. Find topic boundaries in the raw MP3

Run silence detection to find all short silences (= topic boundaries):

```bash
ffmpeg -i "SECTION 1_XX-YY.mp3" \
  -af "silencedetect=noise=-35dB:d=3.5" -f null - 2>&1 | \
  awk '/silence_end/{
    split($0,a,"|"); split(a[2],b,": "); dur=b[2]+0;
    split($0,c,"silence_end: "); split(c[2],d," "); end=d[1]+0;
    if(dur<6.3) print "SHORT " end "s  dur=" dur "s"
  }'
```

**Expected output**: exactly 20 SHORT silences = 20 topic boundaries.

### Known anomaly — SECTION 1_21-40.mp3

This file has Topic 21 recorded **twice** at the start. The first topic boundary
(at ~130s) is NOT a real topic change — it's the gap between two identical
recordings of Topic 21.

**Detection**: Run the same silence scan on `topic-21.mp3` and `topic-22.mp3`
after extraction — if their silence-duration fingerprints are identical
(bit-for-bit same pattern of 7.3s, 7.5s, 7.46s…), they are duplicates.

**Fix applied**:
- `topic-22.mp3` is the duplicate → skip it in `section2.json`
- Section 2 audio mapping:
  - Topic 1  → `topic-21.mp3`
  - Topic 2  → `topic-23.mp3` (skip 22)
  - Topics 3–19 → `topic-24.mp3` … `topic-40.mp3`
  - Topic 20 → `topic-41.mp3` (extracted from start of SECTION 1_41-60.mp3, 0→130.887s)

**SECTION 1_41-60.mp3 is clean** — no duplicate. Its first segment (0→130.887s)
is already Topic 40 (Eco-farm), extracted as `topic-41.mp3`.

---

## 3. Extract individual MP3s with ffmpeg

```bash
INPUT="SECTION 1_41-60.mp3"
OUT="public/dictation/topics"

# Use silence_end timestamps as start/stop boundaries
# First topic starts at 0 (or after the previous section's last boundary)
# Each subsequent topic: start = previous silence_end, stop = current silence_end
# Last topic: start = last silence_end, stop = end of file (omit -to)

ffmpeg -i "$INPUT" -ss 130.887 -to 266.135 -c copy "$OUT/topic-42.mp3" -y
# ... repeat for each boundary pair ...
ffmpeg -i "$INPUT" -ss 2738.57 -c copy "$OUT/topic-61.mp3" -y
```

Run in parallel with `&` + `wait` for speed. `-c copy` avoids re-encoding.

### Numbering convention

| Section | Topics (book) | Audio files |
|---|---|---|
| 1 | 1–20  | `topic-01.mp3` … `topic-20.mp3` |
| 2 | 21–40 | `topic-21.mp3`, `topic-23.mp3` … `topic-41.mp3` (skip 22, see above) |
| 3 | 41–60 | `topic-42.mp3` … `topic-61.mp3` |
| 4 | 61–80 | `topic-62.mp3` … `topic-81.mp3` (extract from next raw file) |

---

## 4. Create sectionN.json

Location: `src/data/dictation/sectionN.json`

Structure:
```json
{
  "section": N,
  "topics": [
    {
      "id": 1,
      "title": "Topic title from book",
      "audioFile": "/dictation/topics/topic-XX.mp3",
      "sentences": [
        {
          "id": 1,
          "text": "Sentence with [BLANK] placeholder.",
          "answers": ["answer"]
        }
      ]
    }
  ]
}
```

Rules:
- `id` resets to 1–20 within each section file (not the book's global 41–60)
- `audioFile` uses the absolute R2 path starting with `/dictation/topics/`
- Each `[BLANK]` in `text` must have exactly one entry in `answers`
- Multi-blank sentences: `"text": "... [BLANK] and [BLANK] ..."`, `"answers": ["word1", "word2"]`
- Sentences with no known answer yet: `"answers": [""]` (empty string placeholder)

**Sentence texts**: read from PDF pages 54–73 (section 3), 74–93 (section 4), etc.  
**Answers**: supplied by user as scanned answer key images.

---

## 5. Update UI card in drills-client.tsx

File: `src/app/drills/drills-client.tsx`  
Find the dictation section array (around line 234) and add the new entry:

```tsx
{ section: 3, label: "Section 3", range: "Topics 41–60" },
// add next one here:
{ section: 4, label: "Section 4", range: "Topics 61–80" },
```

---

## 6. Upload audio to R2

```bash
node scripts/upload-dictation-to-r2.mjs --skip-existing
```

Uploads only new files. Bucket: `imora-assets`. Key prefix: `dictation/topics/`.

---

## 7. Seed Firestore

```bash
node scripts/seed-firestore.mjs --only=dictation
```

Reads all `src/data/dictation/section*.json` files.  
Writes to collection `dictation_topics`, doc IDs: `section{N}__topic-{id}`.  
This is a full re-seed (idempotent — safe to run multiple times).

---

## 8. Verify

After seeding, check:
- `/drills/listening/dictation` shows the new section card
- `/drills/listening/dictation/3` lists 20 topics
- `/drills/listening/dictation/3/1` plays audio and shows sentences
- Audio for each topic plays the correct recording (listen to first 5s)

---

## State at each section boundary

| Boundary | `silence_end` timestamp | Notes |
|---|---|---|
| 41→42 | 130.887s in `SECTION 1_41-60.mp3` | First boundary; 0→130.887s = Eco-farm (topic-41) |
| 42→43 | 266.135s | |
| 43→44 | 396.39s | |
| 44→45 | 531.915s | |
| 45→46 | 664.443s | |
| 46→47 | 807.537s | |
| 47→48 | 940.178s | |
| 48→49 | 1074.56s | |
| 49→50 | 1205.61s | |
| 50→51 | 1353.6s | |
| 51→52 | 1499.64s | |
| 52→53 | 1639.16s | |
| 53→54 | 1773.64s | |
| 54→55 | 1907.47s | |
| 55→56 | 2038.09s | |
| 56→57 | 2179.12s | |
| 57→58 | 2313.31s | |
| 58→59 | 2456.74s | |
| 59→60 | 2600.82s | |
| 60→end | 2738.57s | Last boundary; everything after = topic-61 (next section's first topic) |
