# Listening drill generation protocol (IELTS Section 1)

You generate **one complete IELTS Listening script** as a JSON file. A separate
TTS pipeline (`npm run tts:synth`) turns it into realistic multi-voice audio and
wires it into the app — so your only job is the script + the drill, written so it
**sounds like a genuine recorded IELTS Section 1 test**.

## Output

Write exactly one file: `src/data/tts/scripts/<id>.json`.
- `<id>` = kebab-case, prefixed `s1-`, e.g. `s1-gym-membership`, `s1-car-hire`.
- The id becomes the audio filename and the drill id — keep it unique and descriptive.
- Output **only** the JSON file. No prose, no markdown fences inside the file.

Do **not** touch `episodes.json` or run anything — `npm run tts:synth -- --script=<id>`
does the audio render, R2 upload, and manifest wiring automatically.

## The schema (fill every field)

```json
{
  "title": "Gym Membership Enquiry",
  "section": 1,
  "difficulty": "medium",
  "context": "Section 1 — a phone enquiry about gym membership",
  "voices": { "Narrator": "Daniel", "Receptionist": "Lily", "Caller": "George" },
  "turns": [
    { "speaker": "Narrator", "text": "Section one. You will hear …. First, you have some time to look at questions one to ten.", "gapAfterMs": 900 },
    { "speaker": "Receptionist", "text": "…" },
    { "speaker": "Caller", "text": "…" }
  ],
  "drill": {
    "group": {
      "range": [1, 10],
      "type": "note_completion",
      "instructions": "Complete the form below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
      "wordLimit": "ONE WORD AND/OR A NUMBER",
      "context": "Gym Membership Form\n\n• Membership type: 1_____\n• … 2_____\n…",
      "items": [ { "number": 1, "prompt": "Membership type" } ]
    },
    "answers": { "1": "premium", "2": ["6.30", "6:30"] }
  }
}
```

### Field rules
- **voices** — maps each speaker role to a voice. Audio is rendered with **Gemini
  2.5 TTS**; the British accent is forced by the synth step, not the voice name.
  Use a clearly male + female pair for the two callers so they're easy to tell
  apart, and a distinct voice for the Narrator. Two ways to name a voice:
  - **Gemini voices (preferred):** `Charon` (informative male — good Narrator),
    `Puck`/`Orus`/`Enceladus` (male), `Kore`/`Aoede`/`Leda`/`Zephyr` (female),
    and the rest of the 30 prebuilt names. Never invent a name.
  - **Legacy aliases (still work):** `Daniel`→Charon, `George`→Puck, `Lily`→Kore,
    `Alice`→Aoede. Existing scripts using these keep rendering unchanged.
  - Recommended default: `{ "Narrator": "Charon", "<role A>": "Kore", "<role B>": "Puck" }`.
- **styles** *(optional)* — `{ "<speaker>": "<delivery hint>" }` to steer tone,
  e.g. `{ "Caller": "slightly unsure and hesitant" }`. The Narrator defaults to a
  calm exam-announcer tone; other speakers default to warm + conversational.
- **turns** — the spoken script, in order. `speaker` must be one of the keys in
  `voices`. Only the Narrator intro carries `"gapAfterMs": 900`; omit `gapAfterMs`
  on all dialogue turns.
- **difficulty** — `"easy"` or `"medium"`. Use `"medium"` when you lean into the
  traps below.

## Length & shape (this is the main upgrade — make it fuller)

- **10 questions** (`range: [1, 10]`), not 8.
- **Transcript ~500–650 words**, roughly **28–36 turns** — a real Section 1 runs
  ~4–5 minutes. Don't pad with filler; add genuine conversational content
  (small talk, clarifications, a follow-up question or two).
- Single continuous Section 1 — one Narrator intro covering questions 1–10. No
  halfway pause.
- **Answers are revealed in order**: the answer to Q1 is spoken before Q2, etc.
  (a hard IELTS rule).

## Make it VERY realistic — this is the priority

The recording must feel like two real people on a real phone call / front desk,
not a robotic Q&A. Do all of this:

- **Natural transactional scenario**: enquiry, booking, registration, complaint,
  lost property, ordering a service, joining a club, hiring equipment. Everyday,
  concrete, British.
- **Real spoken English**: contractions, back-channels ("right", "lovely",
  "okay then", "let me see"), short hesitations ("erm", "let me just check that"),
  and the speaker **echoing/confirming** key details ("So that's Thursday, six
  thirty?") — which is also how real IELTS makes answers hearable.
- **Two distinct personalities**: e.g. a brisk-but-friendly receptionist and a
  slightly unsure caller. Let them interrupt politely, thank each other, ring off
  naturally ("Thanks so much — bye now").
- **Authentic real-world detail**: plausible prices (£), times, dates, opening
  hours, phone numbers, addresses, surnames. Nothing absurd.
- **Clear audio logic**: even with disfluency, each answer is said clearly and
  usually confirmed once. Section 1 is the *easiest* section — keep vocabulary
  everyday and the delivery clean; the challenge is attention, not comprehension.

DON'T: write stiff one-line exchanges, reveal all answers in a single monologue,
use abstract/academic vocabulary, or have the caller magically know everything.

## Make it tricky — but Section-1 tricky

Bake in **4–6** of these classic listening traps (spread across the 10 questions):

- **Spelled-out surname / place**: "It's Hargreaves — H-A-R-G-R-E-A-V-E-S."
- **Self-correction**: "It starts at seven… sorry, half past seven." (answer = 7.30)
- **Rejected distractor**: "Tuesdays? No, that class is full — it's Thursdays now."
- **Number/price said then confirmed differently**: "a hundred and eighty… so
  that's one-eight-oh pounds."
- **Word-limit trap**: the natural phrase is 3+ words but the answer fits the limit
  (e.g. they say "a Spanish-English dictionary" → answer is `dictionary`).
- **Postcodes / phone numbers / dates** read aloud in chunks.
- **Plural vs singular** (accept both as variants).

A trap means the *first* thing said is not the answer, or the answer needs the
listener to catch a correction — never that the audio is unclear.

## The form (`drill.group.context`) and answers

- The `context` is the on-screen form/notes with a numbered blank per question.
  Use the exact placeholder `N_____` — the **digit glued to exactly five
  underscores** (e.g. `1_____`, `10_____`), one per line, blanks numbered 1→10 in
  the order they're heard.
- Give surrounding labels so the form reads naturally
  (`• Start time: 4_____ pm`, `• Caller's surname: 7_____`).
- `items`: one `{ "number": N, "prompt": "…" }` per blank; `prompt` is a short
  label (what the gap is asking for).
- **answers**: keyed by question number. Every answer **must be spoken verbatim**
  in the transcript and **obey the word limit**. Use an array for every acceptable
  variant:
  - spelling/plural: `["Thursday", "Thursdays"]`
  - time formats: `["6.30", "6:30", "half past six"]` → only include forms a
    candidate could reasonably write; keep it within the word limit
  - numbers as digit or word: `["10", "ten"]`
- Keep answers short, common-spelling, unambiguous. No answer should depend on a
  word the listener can't clearly hear.

## Self-check before you save

1. Exactly 10 questions; `range` is `[1, 10]`; 10 `items`; 10 keys in `answers`.
2. Every answer string appears verbatim in some `turns[].text`.
3. Answers are revealed in ascending order.
4. Every answer obeys the stated word limit.
5. 4–6 traps present; transcript ~500–650 words; ~28–36 turns.
6. `voices` uses valid Gemini voices (or legacy aliases); a distinct Narrator +
   a male/female caller pair.
7. Only the Narrator intro has `gapAfterMs`.
8. `context` placeholders are `N_____` (glued), numbered 1→10.

## Then (the human runs this)

```bash
node scripts/tts/validate.mjs <id>     # gate: 10 Qs, answers spoken verbatim & in order, word limits, traps
npm run tts:synth -- --script=<id>     # renders audio, uploads to R2, writes episodes.json
```

`tts:synth` runs the validator automatically and aborts on any ERROR (override
with `--skip-validate`). Fix every ERROR before rendering — a wrong answer key
marks a real learner wrong. Warnings (thin transcript, <10 questions, no traps
detected) won't block but should be cleared for genuine exam quality.

**Provider** (default Gemini): add `--provider=elevenlabs` (or set `TTS_PROVIDER`)
to render with ElevenLabs instead.
- **Gemini 2.5 TTS** — `gemini-2.5-flash-preview-tts` by default; set
  `GEMINI_TTS_MODEL=gemini-2.5-pro-preview-tts` for the highest-prosody render.
  Needs `GEMINI_API_KEY`. Free tier has a low daily/per-minute quota; for bulk
  renders enable billing or use the ElevenLabs provider.
- **ElevenLabs** — `--provider=elevenlabs`, needs `ELEVENLABS_API_KEY`. British
  accent comes from the voice itself. Script voice names are mapped automatically
  (e.g. Charon→Daniel, Kore→Lily, Puck→George, Orus→Brian).

Both need `ffmpeg` and the R2 keys.
