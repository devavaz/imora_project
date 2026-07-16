# Get 9 Listening Drills — Script Generation Protocol

You write one IELTS Listening script as a JSON file. The TTS pipeline renders it
into audio; the app plays it alongside the question UI. Your job: write a script
that **sounds like a genuine recorded IELTS test** and produces question JSON
that **renders correctly and looks like the real exam on screen**.

Read this whole file before writing anything. Pay special attention to the
**per-type UI guide** — the wrong JSON structure will break rendering silently.

---

## Output

One file: `src/data/tts/scripts/<id>.json`  
`<id>` = kebab-case section prefix + topic slug, e.g. `s1-gym-membership`,
`s2-museum-talk`, `s3-history-project`, `s4-coral-reefs`. Max 40 chars.

---

## Section profiles (Cambridge 18 & 19 patterns — follow exactly)

### Section 1 — everyday transaction, 2 speakers

**Register:** Completely mundane. Phone calls, enquiry forms, club sign-ups, job
induction, course booking, equipment hire, visiting a site.  
**Speakers:** caller/applicant + receptionist/coordinator/interviewer.  
**Difficulty:** Easy — challenge is attention, not vocabulary.

**Structure — almost always two question groups:**

| Group | Questions | Type | Word limit |
|---|---|---|---|
| 1 | Q1–5 or Q1–6 | `note_completion` / `form_completion` | `ONE WORD AND/OR A NUMBER` |
| 2 | Q6–10 or Q7–10 | `table_completion` | `ONE WORD AND/OR A NUMBER` or `ONE WORD ONLY` |

Use `"group": {...}` (singular) — one question type per drill. The app's `Drill`
type does not support `"groups": [...]` (plural array); writing it causes a
prerender crash (`Cannot read properties of undefined (reading 'range')`).
To cover both note_completion and table_completion for one audio, author two
separate script files sharing the same `audioUrl` (e.g. `s1-<topic>-form` +
`s1-<topic>-table`). See the full JSON schema below for the single-group format.

**Drill `title` (card list — must be unique and specific):**
- Short topic name students will recognise in the drill list.
- ✓ `"The Origins of the Crossword Puzzle"` · `"Swimming Lesson Booking"` · `"Community Orchard Guided Tour"`
- ✗ `"A university lecture on…"` · `"Section 4 — a university lecture on…"` · same prefix for every S4 drill
- Episode `title` and `drill.title` should match this short form (no “· Get9 Kokoro”).

**Listening `context` (scenario line / exam banner):**
- Prefer the **same short title** for note_completion S4, or a one-line unique scenario.
- ✗ Do not start every lecture with `"Section 4 — a university lecture on…"` — cards used to strip only “Section 4 —” and left identical openers.

**Context title style for completion forms (short, document-like — not a sentence):**
- `"Guitar Group"` ✓ &nbsp; `"Transport survey"` ✓ &nbsp; `"Wayside Camera Club membership form"` ✓
- `"A phone conversation about joining a guitar group"` ✗

**Topic ideas:** transport survey, club membership, job application, course
booking, equipment hire, first day at work, guitar/art/language group sign-up,
community centre booking, park visit.

---

### Section 2 — everyday monologue, 1 speaker

**Register:** Warm, public-facing. Talk, tour guide script, radio feature,
announcement about a community organisation, facility, or local event.  
**Topics:** voluntary org, housing development, mushroom picking, museum,
lifeboat volunteering, children's book festival, running club, local park.  
**Difficulty:** Easy–medium.

**Structure — always 2–3 mixed groups:**

Common real-exam patterns (from Cambridge 18 & 19):
- `multiple_choice` (Q11–14/16) + `matching_features` (Q15/17–20)
- `multiple_choice_multi` ×2 (Q11–14) + `map_labeling` (Q15–20)
- `matching_features` (Q11–16) + `multiple_choice_multi` ×2 (Q17–20)

Never a single completion type for all 10 S2 questions — that is S4.

---

### Section 3 — academic discussion, 2–4 speakers

**Register:** Students (uncertain, building ideas) + tutor (guiding, probing).  
**Topics:** Assignment feedback, experiment design, a talk they attended, a
research project, a reading, documentary analysis.  
**Difficulty:** Prefer **easy**. Students may disagree, but the correct answer is
stated clearly and usually confirmed. Avoid position-tracking puzzles unless the
user asked for medium/hard.

**Structure — always 2–3 mixed groups. Never 10 plain MC questions.**

Common real-exam patterns:
- `multiple_choice` (Q21–24/26) + `multiple_choice_multi` ×1 (Q27–28) + `multiple_choice_multi` ×1 (Q29–30)
- `multiple_choice_multi` ×2 (Q21–24) + `matching_features` (Q25–30)
- `multiple_choice` (Q21–24) + `matching_features` (Q25–30)

---

### Section 4 — academic lecture, 1 speaker

**Register:** Academic but spoken — signpost phrases, term definitions in passing.  
**Topics:** Niche and specific. "Pockets in European clothing", "tardigrades",
"Céide Fields", "space traffic management", "elephant translocation". Avoid
obvious topics (climate change, social media). The more surprising, the better.  
**Difficulty:** Prefer **easy / easy-medium**. Clear signposting, accessible
vocabulary, answers follow the note structure and are easy to catch. Niche
topics are fine — difficulty comes from attention, not dense academic lexis.

**Structure:** Always a single `note_completion` group. Range is Q1–N where N is 5, 6, or 7.

**Word limit: ALWAYS `ONE WORD ONLY`** — all 8 Cambridge 18+19 S4 tests.
Never `ONE WORD AND/OR A NUMBER` in Section 4.

**Context title:** one or two words only — `"Tardigrades"`, `"Pockets"`,
`"Elephant translocation"`. Never a sentence.

---

## Per-type UI guide — what the student sees

This is the most important section. Write your JSON for how the renderer works.

---

### `note_completion` / `form_completion` / `table_completion`

**What the student sees:**  
The `context` string is rendered as prose or a structured form. Every `N_____`
placeholder (the digit glued to 5 underscores) becomes an inline text-input box.
The box shows the question number as grey placeholder text until the student types.
After submit: green border = correct, red border = wrong, correct answer shown
inline next to the box.

**Context format rules:**  
- Placeholder format is exactly `N_____` — digit(s) glued to 5 underscores.
  `1_____`, `10_____`. No space between number and underscores.
- The context renders line-breaks as-is. Use `\n` to break lines.
- Items not mentioned in the context (by number) get rendered as standalone
  QShell cards below — avoid this by ensuring every question number appears in
  the context as a `N_____` placeholder.
- The context title (first line) renders as a bold header if it contains no blanks.

**`note_completion` context example:**
```
"context": "Transport survey\n\nName: 1_____\nDate of journey: 2_____\nBus route number: 3_____\nReason for using bus: 4_____\nDestination: 5_____"
```

**`table_completion` context — MUST use pipe `|` separators** (the renderer only shows a real table when `|` chars are present; without them it falls back to flat prose):
```
"context": "Office Furniture Rental Options\n\nItem Type | Model Name | Monthly Rent\nChair | Ergo-Comfort | £1_____\nDesk | 2_____ | £45\nBookcase | Tall-Stack | £3_____\nFiling cabinet | 4_____ | £25\nLamp | Desk-Lite | £5_____"
```

Rules:
- Title line (no `|`) on line 1, blank line, then **header row with `|`**, then **data rows with `|`**
- Blanks as `N_____` inline within a cell — never on a separate line
- **Never** use space/tab column alignment — it will NOT render as a table

❌ These formats are broken (will render as flat prose, not a table):
```
"context": "Photography competitions\n\nTitle: 6_____\nScene: 7_____"  ← note_completion style, no pipes
"context": "Time        Responsibility\n7.00   6_____\n9.00   7_____"  ← space alignment, no pipes
```

**JSON structure:**
```json
{
  "range": [1, 5],
  "type": "note_completion",
  "instructions": "Complete the form below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
  "wordLimit": "ONE WORD AND/OR A NUMBER",
  "context": "Transport survey\n\nName: 1_____\nPostcode: 2_____\nDate of journey: 3_____\nBus route: 4_____\nReason: 5_____",
  "items": [
    { "number": 1, "prompt": "Passenger name" },
    { "number": 2, "prompt": "Postcode" },
    { "number": 3, "prompt": "Date of journey" },
    { "number": 4, "prompt": "Bus route number" },
    { "number": 5, "prompt": "Reason for using bus" }
  ]
}
```

---

### `sentence_completion`

**What the student sees:**  
Each item is a sentence with a gap. The gap can be:
1. **Inline** — the `_____` marker is inside the `prompt` text itself:
   `"Radio was first demonstrated in a _____."`  
   → The `_____` is replaced by an inline text box mid-sentence.
2. **Appended** — no marker in the prompt; the text box is added after the text:
   `"Marconi's transatlantic transmission took place in"`
   → Input box appears at the end.

Use inline gaps (option 1) wherever the blank falls naturally mid-sentence.
The placeholder inside the box is the question number.

**JSON structure:**
```json
{
  "range": [1, 10],
  "type": "sentence_completion",
  "instructions": "Complete the sentences below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
  "wordLimit": "ONE WORD AND/OR A NUMBER",
  "items": [
    { "number": 1, "prompt": "James Clerk Maxwell proposed electromagnetic waves in the _____." },
    { "number": 2, "prompt": "Heinrich Hertz first demonstrated these waves in a _____." },
    { "number": 3, "prompt": "Marconi's transatlantic transmission took place in _____." }
  ]
}
```
No `context` field needed — the prompt IS the sentence.

---

### `multiple_choice`

**What the student sees:**  
Each item has its own numbered card. The question prompt appears above the
options. Options are radio buttons: `● A  option text`. The question number
appears in a red-bordered badge on the left.

Options live on **the item itself** (`item.options`), not on `group.choices`.
If `item.options` is empty, it falls back to `group.choices` — but prefer
per-item options so the structure is unambiguous.

**JSON structure:**
```json
{
  "range": [21, 24],
  "type": "multiple_choice",
  "instructions": "Choose the correct letter, A, B or C.",
  "items": [
    {
      "number": 21,
      "prompt": "What problem did the student have at the start of the talk?",
      "options": [
        { "label": "A", "text": "Her view of the speaker was blocked." },
        { "label": "B", "text": "She was unable to find an empty seat." },
        { "label": "C", "text": "She arrived late and missed the introduction." }
      ]
    }
  ]
}
```
`answers[21]` = `"A"`, `"B"`, or `"C"` (a single letter string).

---

### `multiple_choice_multi`

**What the student sees:**  
ONE shared block for the entire range. The range badge shows `21–22`. Above:
"Select **2** answers. (0/2 chosen)". Options are checkboxes. After submit,
it shows per-slot results: `Q21: OK`, `Q22: B/D`.

**Critical structure rules:**
- Options go on **`group.choices`** (the shared pool), NOT on individual items.
- All items share the same prompt ("Which TWO...?"). The UI only shows
  `items[0].prompt` — so repeat it across items.
- Range size = number of answers to select (range [21,22] → select 2).
- `answers[N]` for each slot holds **one letter** (the correct answer for that slot).
  The UI stores the full selection array on all slots, then checks each slot
  individually against its own `correctAnswers[N]`.

**JSON structure (Q21–22, "Which TWO opinions..."):**
```json
{
  "range": [21, 22],
  "type": "multiple_choice_multi",
  "instructions": "Choose TWO letters, A–E.\nWhich TWO opinions about the Luddites do the students express?",
  "choices": [
    { "label": "A", "text": "Their actions were ineffective." },
    { "label": "B", "text": "They are still influential today." },
    { "label": "C", "text": "Their cause was widely misunderstood." },
    { "label": "D", "text": "They showed great creativity." },
    { "label": "E", "text": "Their legacy has been exaggerated." }
  ],
  "items": [
    { "number": 21, "prompt": "Which TWO opinions about the Luddites do the students express?" },
    { "number": 22, "prompt": "Which TWO opinions about the Luddites do the students express?" }
  ]
}
```
`answers[21]` = `"A"`, `answers[22]` = `"C"` (one letter each; the two together = the selected pair).

All 5 options must be mentioned in the script — 3 ruled out, 2 confirmed.

---

### `matching_features`

**What the student sees:**  
A "List of Options" pool above (the `choices` array rendered as labelled cards).
Then a full-width table: item names in the left column, one column per choice
letter, radio buttons in cells. The student clicks the radio in the correct
column for each row.

`group.choices` is required — without it the table has no columns.
Pool size is typically 5–7 options (A–E, A–F, A–G).

**JSON structure (S2 matching, Q16–20):**
```json
{
  "range": [16, 20],
  "type": "matching_features",
  "instructions": "What does the speaker say would be helpful for each of the following areas?\nWrite the correct letter, A–F, next to Questions 16–20.",
  "choices": [
    { "label": "A", "text": "previous experience of working outdoors" },
    { "label": "B", "text": "knowledge of local history" },
    { "label": "C", "text": "ability to use social media" },
    { "label": "D", "text": "good organisational skills" },
    { "label": "E", "text": "a driving licence" },
    { "label": "F", "text": "willingness to work irregular hours" }
  ],
  "items": [
    { "number": 16, "prompt": "Fundraising" },
    { "number": 17, "prompt": "Litter collection" },
    { "number": 18, "prompt": "Website management" },
    { "number": 19, "prompt": "Events coordination" },
    { "number": 20, "prompt": "Conservation work" }
  ]
}
```
`answers[16]` = `"D"` (single letter from the choices pool).

Items are short names (a person, a place, an activity). Choices are descriptors.
All choices should be plausible; 1–2 are distractors not used as answers.

---

### `matching_information` (reading-only — avoid in listening drills)

Selects a paragraph letter (A, B, C…) per item. Only used in reading passages.
Omit from listening drill scripts.

---

### `map_labeling` / `diagram_labeling`

**What the student sees:**  
A map/diagram image (or grey placeholder if `mapImageUrl` is missing) with
**letter labels only** (A, B, C…). Questions list **place names** (or short
descriptions). Student picks a **letter** for each question.

**Every new generation must be different** (topic + layout + `imagePrompt`):
- Do **not** clone orchard / botanical garden / park / harbour / lighthouse /
  watermill if that venue already exists under `src/data/tts/scripts/` or
  `episodes.json`. Pick a **new venue type** and a **new path geometry**.
- Vary: entrance position, path shape (straight / Y-junction / loop / river-split),
  letter set (A–F vs A–H), 6–8 distinct place names, speaker role, and title.
- **`imagePrompt` must be freshly written** for that venue — never paste a prior
  prompt and only rename the place. Validator rejects near-duplicate prompts.

**Venue bank (prefer unused):** marina boardwalk · city farm · museum floor ·
zoo walk · campus library wing · sports stadium concourse · ferry terminal ·
nature reserve · art gallery rooms · market hall · adventure playground ·
science centre · castle grounds · allotment site · wildlife park · pier ·
ski resort base · bus station · hospital wing · university labs corridor.

**Must require listening (anti-cheat):**
- Map drawing: **letters only** next to features — do **not** print place names.
- No “Labels” word bank of `A beehives / B pond` on the student page.
- `group.choices` may store letter→name for authors; UI shows letters only.
- Audio must place each feature (cardinals / left-right from a clear start).

**Required top-level field — `imagePrompt`:**  
Admin-only AI image description. Leave `mapImageUrl` empty until art is uploaded.

`imagePrompt` rules:
- Name a **unique proper venue** in the first sentence (not a generic “garden”).
- Transparent PNG alpha (no solid paper fill).
- Print ONLY circled letters; placement key: `Placement (do not write these words…): A = …`
- Describe this layout’s geometry explicitly (so prompts diverge across drills).
- Black line work, high contrast, no people/logos.

Example (one venue — invent a different one next time):
```json
{
  "id": "s2-penfield-harbour-map",
  "title": "Penfield Harbour Visitor Map",
  "imagePrompt": "IELTS listening map, clean black line plan, transparent background (PNG alpha), no paper texture or solid white fill. Penfield Harbour top-down. North arrow. Water basin centre, north and south quays, footbridge east. Draw generic buildings/slipway only. Print ONLY circled letters A–H — do NOT print place names or any other words on the map. Placement (do not write these words on the image): A = lifeboat station west entrance; B = open market mid-north quay; C = chandlery NE quay; D = glass info centre south quay; E = slipway ramp; F = boat sheds by slipway; G = harbourmaster office SE with flagpole; H = café by east wall.",
  "mapImageUrl": null
}
```

**Group JSON structure:**
```json
{
  "range": [15, 20],
  "type": "map_labeling",
  "instructions": "Label the map below.\nWrite the correct letter, A–I, next to Questions 15–20.",
  "choices": [
    { "label": "A", "text": "car park" },
    { "label": "B", "text": "sports centre" },
    { "label": "C", "text": "school" },
    { "label": "D", "text": "pharmacy" },
    { "label": "E", "text": "community hall" }
  ],
  "items": [
    { "number": 15, "prompt": "School" },
    { "number": 16, "prompt": "Sports centre" }
  ]
}
```
`choices[].text` is for authors/scoring only; students only pick letters.
Items are the place names from the audio — **not** “Location A / Location B”.

---

### `flow_chart_completion`

**What the student sees:**  
A flowchart parsed from `group.context` — each `→` or `↓`-separated step becomes
a box with arrows between them. Blanks inside each step text become inline
inputs. If `group.choices` exists, a sticky letter bank appears beside the chart.

Complex to author correctly — only use if the topic naturally describes a process
or a sequence of steps (e.g. a scientific method, a production pipeline).

**Context format:** Steps are separated by `\n→ ` or `\n↓ `. Each step is a
short phrase; blanks use `N_____` format.

---

## Full JSON schema

### S1 note_completion (single group — the only safe format)

> **WARNING:** Never use `"groups": [...]` (plural). It writes `drill.groups` into
> `episodes.json` and the app crashes at build time with:
> `TypeError: Cannot read properties of undefined (reading 'range')`.
> Always use `"group": {...}` (singular). For a two-part S1 (form + table), author
> two separate scripts (`s1-<topic>-form` + `s1-<topic>-table`) sharing the same audio.

```json
{
  "id": "s1-camera-club",
  "title": "Camera Club Membership",
  "section": 1,
  "difficulty": "easy",
  "context": "Section 1 — a phone call about joining the Wayside Camera Club",
  "voices": {
    "Narrator": "bm_george",
    "Coordinator": "bf_emma",
    "Caller": "bm_fable"
  },
  "styles": {
    "Coordinator": "patient and organised",
    "Caller": "friendly and slightly nervous"
  },
  "turns": [
    {
      "speaker": "Narrator",
      "text": "Get9 note completion practice. You will hear a conversation between a man and a coordinator at the Wayside Camera Club. The man wants to join the club. First, you have some time to look at questions one to five.",
      "gapAfterMs": 900
    },
    { "speaker": "Coordinator", "text": "Good afternoon, Wayside Camera Club." },
    { "speaker": "Caller", "text": "Oh hello — I saw your leaflet and I'm keen to join." }
  ],
  "drill": {
    "group": {
      "range": [1, 5],
      "type": "note_completion",
      "instructions": "Complete the form below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
      "wordLimit": "ONE WORD AND/OR A NUMBER",
      "context": "Wayside Camera Club membership form\n\nSurname: 1_____\nHow heard about club: from a 2_____\nExperience level: 3_____\nCamera type: 4_____\nPhone number: 5_____",
      "items": [
        { "number": 1, "prompt": "Surname" },
        { "number": 2, "prompt": "How they heard about the club" },
        { "number": 3, "prompt": "Experience level" },
        { "number": 4, "prompt": "Camera type" },
        { "number": 5, "prompt": "Phone number" }
      ]
    },
    "answers": {
      "1": "Hargreaves",
      "2": "friend",
      "3": "beginner",
      "4": "digital",
      "5": "07700 900421"
    }
  }
}
```

### S4 note_completion (single group)

```json
{
  "id": "s4-history-of-pockets",
  "title": "Lecture: The History of Pockets",
  "section": 4,
  "difficulty": "hard",
  "context": "Section 4 — a university lecture on the history of pockets in clothing",
  "voices": { "Narrator": "bm_george", "Lecturer": "bf_alice" },
  "styles": { "Lecturer": "measured and academic, signposting each point" },
  "turns": [
    {
      "speaker": "Narrator",
      "text": "Get9 note completion practice. You will hear part of a university lecture on the history of pockets. First, you have some time to look at questions one to ten.",
      "gapAfterMs": 900
    },
    { "speaker": "Lecturer", "text": "Good morning." }
  ],
  "drill": {
    "group": {
      "range": [1, 10],
      "type": "note_completion",
      "instructions": "Complete the notes below.\nWrite ONE WORD ONLY for each answer.",
      "wordLimit": "ONE WORD ONLY",
      "context": "Pockets\n\nOrigins:\n• First pockets: separate 1_____ tied under clothing\n• Appeared in: 2_____ century\n• Women's pockets: sewn 3_____ around 1800\n\nMaterial changes:\n• 18th century: 4_____ became dominant material\n• Industrial revolution → mass 5_____\n\nDesign:\n• Men's suits: 6_____ pockets first added\n• Jeans: rivets added to prevent 7_____\n• Women's fashion: pockets often made 8_____ deliberately\n\nModern use:\n• Phone era → demand for 9_____ pockets\n• Average pocket: too small for a 10_____",
      "items": [
        { "number": 1, "prompt": "Type of first pocket" },
        { "number": 2, "prompt": "Century pockets appeared" },
        { "number": 3, "prompt": "How women's pockets were attached" },
        { "number": 4, "prompt": "Dominant material from 18th century" },
        { "number": 5, "prompt": "Industrial revolution effect" },
        { "number": 6, "prompt": "First suit pocket position" },
        { "number": 7, "prompt": "Problem rivets solved" },
        { "number": 8, "prompt": "How women's fashion pockets were made" },
        { "number": 9, "prompt": "Modern pocket demand" },
        { "number": 10, "prompt": "Item too large for average pocket" }
      ]
    },
    "answers": {
      "1": "pouches",
      "2": ["17th", "seventeenth"],
      "3": "inside",
      "4": "cotton",
      "5": "production",
      "6": "chest",
      "7": "tearing",
      "8": "smaller",
      "9": "deeper",
      "10": "phone"
    }
  }
}
```

---

## Voices — Kokoro British palette

| Voice | Gender | Feel | Best for |
|---|---|---|---|
| `bm_george` | M | Deep, formal | **Narrator only** — always |
| `bf_alice` | F | Warm, mid-register | Tutors, lecturers, interviewers |
| `bf_emma` | F | Clear, authoritative | Receptionists, advisors, supervisors |
| `bf_isabella` | F | Younger, energetic | Students, tour guides, callers |
| `bf_lily` | F | Soft, thoughtful | Researchers, librarians, coordinators |
| `bm_daniel` | M | Neutral, calm | Students, professionals |
| `bm_fable` | M | Casual, friendly | Callers, everyday transactions |
| `bm_lewis` | M | Confident, measured | Senior students, researchers |

Rules: no two speakers share a voice; S3 (3–4 people) must mix genders;
rotate — don't reuse the same voice in back-to-back drills.

---

## Length & shape

- **5–7 questions per drill** (range covers 1–N where N is 5, 6, or 7). These are drills,
  not full exam sections — fewer questions keeps sessions focused and less intimidating than
  a real 10-question test. Default to 6; use 5 for very tight topics, 7 when the dialogue
  naturally supports it. Answers numbered 1–N in ascending order.
- **~750–1000 words transcript**, **~40–55 turns** (target **4–6 minutes** of audio).
- Monologues (S2/S4): split into short turns — one idea per turn. Never one long paragraph.
- S1/S3 conversations: each answer arrives naturally in dialogue flow. Use more back-and-forth —
  follow-up questions, brief tangents, natural filler — to reach the word target without
  padding answers artificially.

---

## Realism (the top priority)

**Conversations (S1 & S3):**
- Real spoken English: contractions, back-channels ("right", "lovely", "okay then",
  "I see"), confirmation echoes ("So that's Thursday, half past seven?").
  Echoing is how IELTS makes answers audible without sounding unnatural.
- Distinct personalities. Flustered caller, patient receptionist, uncertain student,
  probing tutor. Natural open ("Good afternoon, Millbrook Centre") and close ("Bye now").
- S3: students disagree and build on each other — the disagreement is where answers
  and distractors live. Tutor guides, questions, and corrects.

**Letter spelling (names / places) — do NOT re-spell letters every time:**

Hyphen chains (`W-H-I-T-F-I-E-L-D`) make Kokoro race through letters. When you *do*
spell letters, use **comma-space** only (`"F, A, I, R, C, H, I, L, D."`) with
`"gapAfterMs": 600`. Never hyphens.

**Default for surnames / place names — no letter re-spell loop:**

1. Speaker says the name clearly once: `"It's Fairchild."`
2. Listener may echo the **spoken name** (not letters): `"Fairchild — got it."`
3. **Do not** routinely ask “spell that” + re-ask last 2–3 letters. That pattern
   felt repetitive across drills — **skip letter re-confirmation by default**.

**When letter spelling is useful (optional, once only):**

- Uncommon / ambiguous names only (e.g. *Wivenhoe*, *Braithwaite*).
- Max **one** full letter spell per drill for a name answer.
- Pattern: listener asks → speaker spells **once** → listener closes with the
  **full spoken name** (no second letter chain).

```json
{ "speaker": "Receptionist", "text": "Could you spell that for me?" },
{ "speaker": "Caller", "text": "Sure — F, A, I, R, C, H, I, L, D.", "gapAfterMs": 600 },
{ "speaker": "Receptionist", "text": "Fairchild — thank you." }
```

✗ Avoid by default:
- `"last three letters again?"` + `"I, L, D."` re-spell on every S1 form
- Two full letter-spells of the same name
- Spelling out ordinary words that are clear when spoken

Long names (9+ letters): if spelling, may split across two turns — still **no**
extra 2–3 letter re-confirm after.

**Digit-by-digit numbers (phone, postcodes with digits, reference codes) — OK to repeat:**

Numbers *should* be confirmed — this is different from letter spelling.

- Comma-space between spoken digits:
  `"zero, seven, seven, zero, zero, nine, zero, zero, four, two, one."`
- `"gapAfterMs": 500` on the number turn.
- Receiver reads back in natural groups; speaker confirms:
  `"So that's zero seven seven zero zero — nine zero zero — four two one?"`
  → `"Yes, that's right."`

**Confirmed spoken numbers (prices, distances, ages):**
- Echo with digit dictation is fine: `"a hundred and eighty — so one, eight, zero."`
  with `"gapAfterMs": 400`.

**General pacing rules for realism:**
- Use `"gapAfterMs": 500–700` after any turn where the listener is clearly writing
  something down (form fields, table cells, a reference number).
- Use `"gapAfterMs": 300–400` after self-corrections so the corrected answer has
  time to register before the next line.
- Default gap for normal dialogue turns is 350 ms (set by the synthesiser). Only
  override `gapAfterMs` when extra time is genuinely needed for realism or writing.

**Monologues (S2 & S4):**
- S2: warm, audience-facing. "Good morning everyone…", "If you look ahead you'll see…",
  "Now, moving on to the second area…"
- S4: academic but spoken. "Today I want to look at…", "Let me start by…",
  "interestingly…", "what this means in practice is…". Define terms casually.

**All sections:**
- Concrete UK detail: real prices (£8.50, £95), times (half past seven),
  UK place names (Wivenhoe, Fordham, Northsea), spelled surnames.
- Plausible, slightly ordinary scenarios. Real IELTS S1 is boring on purpose.
- Real IELTS S4 topics are surprisingly niche — find the unexpected angle.

---

## Question quality rules — follow these for every drill

### multiple_choice

**Options structure (mandatory):**
- All three options must have the **same grammatical form** (all noun phrases, all infinitive phrases, all that-clauses — whatever fits the question). Mixing forms (“A noun phrase / B a verb phrase / C because-clause”) is wrong.
- Each option: **8–15 words**, similar length, parallel phrasing.
- Do NOT start all options with the same word — vary the openings.

**Option content (mandatory):**
- **All three options must reference real audio content** — never invent an option out of thin air. Each distractor is either something explicitly said but belonging to a different question, something said then corrected/rejected, or a plausible exaggeration of what was said.
- **Correct option: must paraphrase** — change at least 2 key words from the audio phrase. Never copy exact words from the relevant passage of the transcript.
- **Distractor types** (pick 2 from this list per question):
  - *Reversed fact* — correct concept, wrong detail (day/amount/direction flipped)
  - *Rejected option* — speaker floats this then explicitly dismisses it (“No, actually…”)
  - *Premature conclusion* — what it seemed like before the full explanation
  - *Misattributed* — correct fact but assigned to the wrong person, place, or time
  - *Overstatement* — exaggerates something that WAS said (“all” instead of “some”)

**Trap recipe for easy MC (default):**
1. Speaker A raises option A → Speaker B rejects it or qualifies it away
2. Speaker B raises option B → speaker A says “not quite, because…”
3. Together they land on option C → confirmed with a clear signal (“exactly”, “that's right”, “yes, precisely”)
4. Answer = C. Student must listen through the arc, not just grab the first thing said.

**Question prompt rules:**
- Begin with “According to the speakers, …” / “What does the speaker say about …” / “Why did …” — avoid vague stems like “What is true about…?”
- Question targets ONE specific fact, not a vague overall impression.
- The question word determines option form: “Why did X?” → all options are reasons; “What was the main problem?” → all options are problems.

---

### multiple_choice_multi

**All five options must be grounded in the audio:**
- 2 correct: confirmed clearly, ideally spoken by different people or at different points in the conversation
- 1 distractor: explicitly dismissed by a speaker (“I don't think that's right”, “No, that's not the case”)
- 1 distractor: mentioned in passing but for a different context (easy to misattribute)
- 1 distractor: plausible but never mentioned — student can rule it out by absence

**Do not** confirm both correct options back-to-back. Spread them across the dialogue so students can't grab the first two things mentioned.

**Instructions template (mandatory):** “Which TWO [things/opinions/reasons/problems] does the speaker mention?” — always “TWO”, always the same shared prompt across both items.

---

### matching_features

**Choices must paraphrase the audio** — never lift a phrase verbatim from the transcript into a choice. Change at least one content word per choice.

**All choices must be plausible** for at least two of the items — if one choice is obviously only possible for one item, it gives the answer away. Good choices describe qualities that COULD apply to more than one item but only match one.

**1–2 unused choices (distractors):** pick content that sounds relevant to the topic but contradicts the audio or is simply absent. Don't leave distractors so obvious that students can eliminate them without listening.

**Items should be specific named entities:** a person, a place, a time period, an activity — not vague labels like “Item 1”.

---

### S3 conversation dynamics (mandatory for every S3 script)

Real IELTS Section 3 is NOT a progress report. It is an academic discussion where **ideas develop, positions shift, and the tutor probes gaps in thinking**.

**Required elements in every S3 script:**
1. **At least one position change** — a student says “I thought X, but actually Y” or “We assumed X would be the main factor, but the data suggested Y”. The MC question targets the FINAL revised position.
2. **At least one genuine disagreement** — students differ on interpretation or approach before one is convinced. Disagreement is where distractors live.
3. **Tutor probing, not confirming** — tutor should ask “How do you know that?” / “What makes you say…?” / “Is there another explanation?” — not just validate every student statement.
4. **Academic hedging language** — “It seems to suggest…”, “We think it might be…”, “I'm not entirely sure, but…” — students should sound like they're working things out, not reporting facts.

**What S3 must NOT be:**
- A status update (who did what, what comes next) — that's a project meeting, not academic discussion
- Both students agreeing throughout — agreement without intellectual tension produces no useful MC distractors
- The tutor summarising every point the students just said — it sounds like a narrator

**MC question stem for S3 — targets the resolved position:**
- “What do the students agree is the main reason for…?”
- “What does Callum/Yasmin conclude about…?”
- “Why do the students decide to change their approach to…?”
- NOT: “What did the students find out?” (too vague, invites guessing)

---

## Traps — 4–6 spread across the section

**Completion traps (S1, S2, S4) — keep gentle for easier drills:**
- Self-correction: “It starts at seven — sorry, half past seven.” (answer = 7.30)
- Rejected distractor: “Tuesdays? No, that's full — it's Thursdays now.”
- Name: say clearly + spoken echo (letter-spell once only if uncommon — no re-spell)
- Confirmed number: “a hundred and eighty… so one, eight, zero pounds.”
- Prefer **2–4** traps. Skip word-limit hide-and-seek unless `difficulty=hard`.

**MC / matching traps (S2, S3) — easier bias:**
- Correct option is a paraphrase of what is finally confirmed (not the first thing mentioned).
- Both distractors reference real audio content — never invent.
- Avoid “all options equally mentioned” puzzles unless user asked for hard.
- Easy default: one distractor explicitly dismissed, one distractor premature/corrected.

---

## Answers — validator rules

- **5–7 keys** in `answers`, numbered 1–N matching the group range. Never 10.
- Completion: every answer spoken **verbatim** in a non-Narrator turn; obeys word limit.
- Use arrays for variants: `["7.30", "7:30"]`, `["50", "fifty"]`, `["Thursday", "Thursdays"]`.
- `multiple_choice` answers: a single letter (`"A"`, `"B"`, `"C"`).
- `multiple_choice_multi` answers: one letter per slot; two slots together select the pair.
- `matching_features` answers: one letter from `group.choices`.

---

## Difficulty — **a bit easier for every type** (Get9 product default)

Drills are **practice tools**, slightly easier than Cambridge. Prefer **easy /
easy-medium** for **every** question type. Never write `hard` unless the user
explicitly requests it. Never auto-fill inventory with hard drills.

### Product bias (always apply)

1. Default `difficulty` field: **`"easy"`** when the user does not pass `difficulty=`.
2. Every answer spoken **clearly**, ideally **twice** (direct + echo / confirmation).
3. Labels, gaps, and chart words use **the same wording as the audio** (minimal paraphrase).
4. Everyday vocabulary; short turns; one idea per turn.
5. Traps: **2–4**, obvious self-corrections / rejected days — not buried inference.
6. Avoid by default: word-limit hide-and-seek, all-options-mentioned MC, near-identical matching clues, relative-only maps.

### Per-type “make it easier” checklist

| Type | Easy (default for new drills) | Medium (only if requested) | Hard (only if user asks) |
|---|---|---|---|
| `note_completion` / `form_completion` | Everyday vocab; answer twice; label = speech; obvious self-correction | Mild paraphrase; one soft distractor; answer once clearly | Dense lexis; word-limit trap; hold two facts |
| `table_completion` | Headers ≈ speech; wrong values dismissed; answers twice | Moderate inference; similar rejected options | Multiple plausible slots; different register |
| `sentence_completion` | Gap = exact word heard (or very close) | One small inference | Nominalisation / reformulation |
| `summary_completion` | Order follows talk; clear content words | Light paraphrase | Dense lecture paraphrase |
| `multiple_choice` | Correct near-verbatim; wrong options absent or killed fast | Two options mentioned; one rejection | All options; paraphrase-only key |
| `multiple_choice_multi` | Both correct confirmed; distractors dismissed briefly | One indirect correct | All five debated |
| `matching_features` | Keyword ≈ choice text; 1–2 choices unused | Moderate inference | Near-identical clues for 2+ items |
| `matching_information` | Distinctive detail per item | Some overlap | Highly similar clues |
| `map_labeling` / `diagram_labeling` | Cardinals; each place **twice**; clear start | Mix relative + cardinal | Relative only; once each |
| `flow_chart_completion` | First/then/finally; verbatim answer | One soft synonym step | Implicit signposting |
| `short_answer` | Clear question word; short answer repeated | Mild paraphrase | Dense paraphrase + limit trap |

### Section baseline (easier than full exam)

| Section | Default | Without explicit user ask |
|---|---|---|
| 1 | easy | easy only |
| 2 | easy | easy (medium only if requested) |
| 3 | easy | easy → easy-medium |
| 4 | easy / easy-medium | medium only if requested; hard only if asked |

### Inventory note

You may still grow easy → medium coverage over time, but **new gen-drill runs
default to easy**. Do not pick hard to “balance the set.”

---


## IELTS audio structure — follow this exactly

Despite the Get9 branding opener, every drill must follow the structural conventions of a real Cambridge IELTS recording. The narrator's tone is always **formal, measured, and unhurried** — no warmth, no hedging, no conversational filler.

### Turn sequence

**Opening (narrator):**
```
"Get9 [type label] practice. You will hear [brief scene description]. [One sentence of setup if needed.] First, you have some time to look at questions one to [N]."
```
Add `"gapAfterMs": 4000` — this is the preparation pause where the student reads the questions. Real IELTS gives 30–45 seconds; we compress to 4 s for a drill.

**Between groups (narrator, multi-group drills only):**
When group 1 ends and group 2 begins, insert a narrator turn:
```
"Now look at questions [X] to [Y]."
```
Add `"gapAfterMs": 2500` — a shorter prep pause (student is mid-listen; questions are fewer).

**Closing (narrator, end of all turns):**
```
"That is the end of this practice drill."
```
Add `"gapAfterMs": 800`.

### Example full S1 narrator sequence
```json
{ "speaker": "Narrator", "text": "Get9 note completion and table completion practice. You will hear a phone call between a man and a coordinator at the Wayside Camera Club. First, you have some time to look at questions one to five.", "gapAfterMs": 4000 },
... (group 1 dialogue) ...
{ "speaker": "Narrator", "text": "Now look at questions six to ten.", "gapAfterMs": 2500 },
... (group 2 dialogue) ...
{ "speaker": "Narrator", "text": "That is the end of this practice drill.", "gapAfterMs": 800 }
```

### Narrator tone rules
- No contractions, no hedging ("um", "so", "okay") — the narrator never sounds casual.
- Always use full ordinals: "questions one to five", "question six", not "Q1–5".
- Sentence structure mirrors Cambridge: "You will hear…", "First, you have some time to look at…", "Now look at…", "That is the end of…"
- The narrator's voice is `bm_george`. Do not add any `styles` entry for Narrator.

---

## Narrator intro — branding rule

**Never say "Section one / two / three / four" in the narrator's opening turn.**

The narrator must open with **"Get9 [type label] practice."** where `[type label]` is the human-readable name of the question type(s) in the drill:

| JSON type | Spoken label |
|---|---|
| `note_completion` / `form_completion` | note completion |
| `table_completion` | table completion |
| `sentence_completion` | sentence completion |
| `multiple_choice` | multiple choice |
| `multiple_choice_multi` | multiple choice |
| `matching_features` | matching features |
| `map_labeling` | map labelling |
| `flow_chart_completion` | flow chart completion |

For **single-group drills**: use that group's type label.
For **multi-group drills**: name both types — "Get9 note completion and table completion practice."

After the branding line, continue with the usual description ("You will hear…") and look-at instruction.

**Examples:**
```
"Get9 note completion practice. You will hear a phone call about joining a camera club. First, you have some time to look at questions one to five."

"Get9 note completion and table completion practice. You will hear a conversation between a man and a coordinator at the Wayside Camera Club. First, you have some time to look at questions one to five."

"Get9 multiple choice practice. You will hear two students discussing their research project. First, you have some time to look at questions one to six."

"Get9 matching features practice. You will hear part of a talk about a community orchard. First, you have some time to look at questions one to six."
```

**Wrong:**
```
"Section one. You will hear a conversation…"   ← never do this
"Get9 question type practice. …"               ← too generic, never do this
```

The word "Section" must not appear in any Narrator turn.

---

## Self-check before saving

**Structure:**
1. Section profile: correct speaker count, register, and group structure.
2. S1: uses `groups` array; two groups with different types.
3. S4: `wordLimit` = `”ONE WORD ONLY”` — never `ONE WORD AND/OR A NUMBER`.
4. S3: at least 2 groups of different types.
5. Context titles: short and document-like (not a full sentence).
6. Every `N_____` placeholder in context uses the exact format (digit + 5 underscores).
7. `multiple_choice_multi`: `group.choices` (not item options); all items same prompt.
8. `matching_features`: `group.choices` required; items are short names.
9. `sentence_completion`: blank (`_____`) is inside the item `prompt` text.
10. 5–7 questions total; range is [1, N] where N ∈ {5,6,7}; answers has exactly N keys.
11. Every completion answer spoken verbatim in a non-Narrator turn.
12. Answers in ascending order.
13. 3–5 traps (scaled to question count); ~750–1000 words; ~40–55 turns; 4–6 min audio.
14. `voices`: all Kokoro British; Narrator = `bm_george`; no two speakers share a voice.
15. Only the Narrator intro has `gapAfterMs: 900`.
16. Letter spelling is optional (uncommon names only): comma-space letters, **once**, no “last three again” re-spell; default = spoken name + spoken echo.
17. Digit-by-digit number turns: comma-space digits, `gapAfterMs: 500`, and read-back confirmation is encouraged.
18. Opening narrator turn has `gapAfterMs: 4000` (prep pause).
19. Multi-group drills have a “Now look at questions X to Y.” narrator turn with `gapAfterMs: 2500` between groups.
20. Final narrator turn is “That is the end of this practice drill.” with `gapAfterMs: 800`.

**Question quality (MC / matching):**
21. Every MC option references real audio content — no invented distractors.
22. Correct MC option paraphrases the audio — does NOT copy exact keywords.
23. Both MC distractors are grounded: one rejected/corrected in audio, one premature/misattributed.
24. All MC options same grammatical form (all noun phrases, all verb phrases, etc.).
25. `multiple_choice_multi`: all 5 choices grounded in audio; 2 confirmed, 1 explicitly dismissed, 2 traps.
26. `matching_features` choices paraphrase audio — no verbatim lifts.
27. S3 scripts: at least one position change (“I thought X, but actually Y”) and one genuine disagreement.
28. S3 MC question stems target the final resolved position, not intermediate views.

---

## Pipeline

```bash
node scripts/tts/validate.mjs <id>
.venv-tts/bin/python scripts/tts/synth-free.py --script=<id> --provider=kokoro --wire
# Product drill.id = <id>, source = listening/<id>, audio /drills/audio/<id>.mp3
# Never put tts or kokoro in drill id / source / title / app URL
node scripts/tts/upload-r2.mjs <id>

```

Upload patches `episodes.json` with the R2 URL (`audio/<id>.mp3` — no tts/kokoro
in the key) and **deletes local audio** (`public/drills/audio/<id>.mp3` and
`/tmp/tts-free/*`). Pass `--keep-local` to retain them.

