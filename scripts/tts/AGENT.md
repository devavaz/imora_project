# Listening drill generation protocol (IELTS — all 4 sections)

You generate **one complete IELTS Listening script** as a JSON file. A separate
TTS pipeline (`npm run tts:synth`) turns it into realistic multi-voice audio and
wires it into the app — so your only job is the script + the drill, written so it
**sounds like a genuine recorded IELTS test** for the section you're asked for.

A full IELTS Listening test is **4 sections × 10 questions = 40 questions**. Each
script you write is **one section** (10 questions), self-contained. The caller
tells you which section; default to **Section 1** if unspecified.

## Output

Write exactly one file: `src/data/tts/scripts/<id>.json`.
- `<id>` = kebab-case, prefixed with the section, e.g. `s1-gym-membership`,
  `s2-museum-talk`, `s3-history-project`, `s4-coral-reefs`.
- The id becomes the audio filename and the drill id — keep it unique/descriptive.
- Output **only** the JSON file. No prose, no markdown fences inside the file.

Do **not** touch `episodes.json` or run anything — `npm run tts:synth -- --script=<id>`
does the audio render, R2 upload, and manifest wiring automatically.
(`npm run tts:gen` does authoring + validation + synth in one step.)

## Section profiles — match the one you're writing

Real IELTS sections differ in **who speaks, the register, and the question type**.
Get this right or it won't sound like the real exam.

| Section | Speakers | Register / scenario | Typical question types | Difficulty |
|---|---|---|---|---|
| **1** | **2** (e.g. caller + receptionist) | Everyday **transactional** conversation: enquiry, booking, registration, complaint, lost property, joining a club, hiring equipment | `note_completion`, `form_completion`, `table_completion` | easy |
| **2** | **1** (a presenter/guide/announcer) | Everyday **monologue**: a talk, tour intro, announcement, radio feature about a place/event/facility | `multiple_choice`, `matching`, `map_labeling`, `note_completion`, `sentence_completion` | easy–medium |
| **3** | **2–4** (students + a tutor) | **Academic discussion**: tutorial about an assignment, project, experiment or reading | `multiple_choice`, `multiple_choice_multi`, `matching`, `sentence_completion` | medium–hard |
| **4** | **1** (a lecturer) | **Academic lecture** monologue on a single topic | `note_completion`, `sentence_completion`, `summary_completion`, `table_completion` | hard |

Rules that follow from the profile:
- **Sections 1 & 3 are conversations** (2+ speakers, turn-taking). **Sections 2 & 4
  are monologues** (one speaker after the Narrator intro — many turns, same speaker).
- Vocabulary climbs by section: Section 1 everyday → Section 4 academic. Section 1/2
  challenge is *attention*; Section 3/4 add *concept* difficulty, but the answer
  words must still be clearly hearable.
- **Map/plan labelling** (`map_labeling`) belongs to Section 2 (and sometimes 3):
  the synth step needs a `mapImageUrl` later — only use it if a map exists; otherwise
  prefer `matching` or completion.

## The schema (fill every field)

```json
{
  "title": "Gym Membership Enquiry",
  "section": 1,
  "difficulty": "medium",
  "context": "Section 1 — a phone enquiry about gym membership",
  "voices": { "Narrator": "Charon", "Receptionist": "Kore", "Caller": "Puck" },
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
  Give each speaker a distinct voice and use a male/female mix so they're easy to
  tell apart (vital in Sections 1 and 3 with multiple speakers).
  - **Gemini voices (preferred):** `Charon` (informative male — good Narrator/lecturer),
    `Puck`/`Orus`/`Enceladus`/`Fenrir` (male), `Kore`/`Aoede`/`Leda`/`Zephyr` (female),
    and the rest of the 30 prebuilt names. Never invent a name.
  - **Legacy aliases (still work):** `Daniel`→Charon, `George`→Puck, `Lily`→Kore,
    `Alice`→Aoede.
  - Defaults: S1/S3 `{ "Narrator": "Charon", "<role A>": "Kore", "<role B>": "Puck", "<role C>": "Aoede" }`;
    S2/S4 `{ "Narrator": "Charon", "<speaker>": "Kore" }` (or a different lead voice
    from the Narrator so the intro and the talk don't sound identical).
- **styles** *(optional)* — `{ "<speaker>": "<delivery hint>" }`, e.g.
  `{ "Caller": "slightly unsure and hesitant" }`, `{ "Lecturer": "measured, academic" }`.
  Narrator defaults to a calm exam-announcer tone.
- **turns** — the spoken script, in order. `speaker` must be a key in `voices`.
  **Only the Narrator intro carries `"gapAfterMs": 900`**; omit it on all other turns.
  The Narrator intro must name the section and the scenario, and say "First, you have
  some time to look at questions one to ten."
- **difficulty** — `"easy"`, `"medium"` or `"hard"` (see the section profile).

## Length & shape

- **10 questions** (`range: [1, 10]`), one continuous section, one Narrator intro
  covering questions 1–10. No halfway pause.
- **Transcript ~500–650 words**, roughly **28–36 turns** — a real section runs
  ~4–5 minutes. Monologues (S2/S4) still split into many short turns (one idea each)
  so the synth can pace them naturally; don't write one giant paragraph.
- **Answers are revealed in order**: the answer to Q1 is spoken before Q2, etc.
  (a hard IELTS rule the validator enforces).

## Make it VERY realistic — this is the priority

**Conversations (Sections 1 & 3):** two/three real people, not a robotic Q&A.
- Real spoken English: contractions, back-channels ("right", "lovely", "okay then",
  "let me see"), short hesitations ("erm", "let me just check"), and speakers
  **echoing/confirming** key details ("So that's Thursday, six thirty?") — which is
  also how IELTS makes answers hearable.
- Distinct personalities; polite interruption; natural open/close ("Thanks so much —
  bye now"). In Section 3, the tutor guides and the students disagree/build on each
  other — that disagreement is where the answers and distractors live.

**Monologues (Sections 2 & 4):** one fluent speaker with signposting.
- Section 2: warm, audience-facing ("Good morning everyone, welcome to…",
  "you'll find on your left…", "now, moving on…").
- Section 4: academic but spoken — "Today I want to look at…", "the first point is…",
  "interestingly…", "this brings me to…". Define terms in passing.

**All sections:** authentic concrete detail (plausible £ prices, times, dates,
opening hours, surnames, place names — nothing absurd). Each answer is said clearly
and (in S1/S2) usually confirmed once. Keep audio logic clean even with disfluency.

DON'T: write stiff one-line exchanges, reveal all answers in one monologue burst,
have a caller magically know everything, or use abstract vocabulary in Section 1.

## Make it tricky — section-appropriately

Bake in **4–6 traps** spread across the 10 questions. The *first* thing said is
often not the answer; the listener must catch a correction or rejected option —
never that the audio is unclear.

**Completion / form traps (S1, and S2/S4 notes):**
- **Spelled-out surname / place**: "It's Hargreaves — H-A-R-G-R-E-A-V-E-S."
- **Self-correction**: "It starts at seven… sorry, half past seven." (answer = 7.30)
- **Rejected distractor**: "Tuesdays? No, that class is full — it's Thursdays now."
- **Number/price said then re-confirmed**: "a hundred and eighty… so one-eight-oh pounds."
- **Word-limit trap**: natural phrase is 3+ words but the answer fits the limit
  (they say "a Spanish-English dictionary" → answer is `dictionary`).
- **Postcodes / phone numbers / dates** read aloud in chunks; **plural vs singular**
  (accept both as variants).

**Multiple-choice / matching traps (S2, S3):**
- All options are *mentioned*, but two are explicitly ruled out before the right one.
- A speaker states a view then changes it; the agreed/final position is the answer.
- Paraphrase: the correct option uses different words from what's spoken (don't let
  the answer be a literal word-match to an option label).

## Question payloads by type

**Completion** (`note_completion`, `form_completion`, `table_completion`,
`sentence_completion`, `summary_completion`):
- `context` is the on-screen form/notes with a numbered blank per question. Use the
  exact placeholder `N_____` — the **digit glued to exactly five underscores**
  (e.g. `1_____`, `10_____`), one per line, blanks numbered 1→10 in the order heard.
- Give surrounding labels so it reads naturally (`• Start time: 4_____ pm`).
- `items`: one `{ "number": N, "prompt": "…" }` per blank; `prompt` is a short label.
- `wordLimit` + `instructions` must match (e.g. "Write NO MORE THAN TWO WORDS").

**Multiple choice** (`multiple_choice`):
- Each item carries its own options:
  `{ "number": N, "prompt": "…", "options": [ {"label":"A","text":"…"}, {"label":"B","text":"…"}, {"label":"C","text":"…"} ] }`.
- `answers[N]` is the **letter** (`"A"`/`"B"`/`"C"`) and must match an option label.
- `instructions`: "Choose the correct letter, A, B or C."

**Multi-select** (`multiple_choice_multi`):
- Shared options on the group: `group.choices: [ {"label":"A","text":"…"}, … ]`.
- `answers[N]` is an **array of ≥2 letters**, e.g. `["B","D"]`.

**Matching** (`matching`):
- `group.choices` lists the options (A, B, C…); each `item` is what's being matched;
  `answers[N]` is the chosen letter.

## Answers — the rules the validator enforces

- Keyed by question number, **1→10**, exactly 10 keys, 10 `items`, `range` `[1,10]`.
- For completion/short-answer/map/diagram: **every answer must be spoken verbatim**
  in a non-Narrator turn, and obey the word limit. Use an **array for every
  acceptable variant**:
  - spelling/plural: `["Thursday", "Thursdays"]`
  - time formats: `["6.30", "6:30", "half past six"]` (only forms within the limit)
  - numbers as digit or word: `["10", "ten"]`
- For multiple_choice/matching: the answer letter must exist in the item/group options.
- Keep answers short, common-spelling, unambiguous. No answer may depend on a word
  the listener can't clearly hear.

## Self-check before you save

1. Section profile matched: right speaker count, register, and question type.
2. Exactly 10 questions; `range` `[1,10]`; 10 `items`; 10 keys in `answers`.
3. Every completion answer appears **verbatim** in some non-Narrator `turns[].text`.
4. Answers are revealed in **ascending order**.
5. Every answer obeys the stated word limit.
6. 4–6 section-appropriate traps; transcript ~500–650 words; ~28–36 turns.
7. `voices` are valid Gemini names (or legacy aliases); distinct Narrator + a
   male/female mix for multi-speaker sections.
8. Only the Narrator intro has `gapAfterMs`.
9. Completion `context` placeholders are `N_____` (glued), numbered 1→10.

## Then (or just use `npm run tts:gen`)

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
  Needs `GEMINI_API_KEY`.
- **ElevenLabs** — `--provider=elevenlabs`, needs `ELEVENLABS_API_KEY`. British
  accent comes from the voice itself; script voice names are mapped automatically.

Both need `ffmpeg` and the R2 keys.
