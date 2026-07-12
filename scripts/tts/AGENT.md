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

Use a `groups` array (not a single `group`). Single-group S1 is acceptable only
when the entire form is homogeneous (e.g. a transport survey with no table).

**Context title style (short, document-like — not a sentence):**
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
**Difficulty:** Varies — not always hard. Aim for a mix:
- **Medium** (most drills): distractors are clear, correct answer is gettable with
  careful listening. Students disagree but one position is clearly stated.
- **Medium-hard** (some drills): answers require inference, paraphrase, or tracking
  a position that shifts mid-discussion. Use this for roughly 1 in 3 S3 drills.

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
**Difficulty:** Varies — not always hard:
- **Medium-hard** (most drills): signposting is clear, vocabulary is accessible,
  answers follow the structure of the notes. Use for roughly 2 in 3 S4 drills.
- **Hard** (some drills): denser vocabulary, less obvious signposting, answers
  require following a longer explanatory arc. Use for roughly 1 in 3 S4 drills.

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

**`table_completion` context example (use spaces/pipes to suggest columns):**
```
"context": "Photography competitions\n\nTitle: 6_____\nScene must show: 7_____\nDeadline: 8_____\nMaximum entries: 9_____\nEntry fee: £10_____"
```

For a true two-column table feel, structure context with aligned labels:
```
"context": "Location: Wivenhoe Street\nJob title: Breakfast supervisor\n\nTime        Responsibility\n7.00–9.00   Making sure 6_____ is clean\n9.00–11.00  7_____\n11.00–12.30 8_____"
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

### `map_labeling`

**What the student sees:**  
A placeholder map area (grey box with text "[Map image not available — refer
to the audio]" if no image URL). Below: a choices pool if provided, then one
input per item. With choices: a dropdown "— Select label —". Without choices:
a short text input (max 3 chars, placeholder "A–H").

For TTS drills the map image is not available at generation time — write the
script so the locations are described clearly enough in the audio that a student
can follow along with a pencil on a printed map. Leave `mapImageUrl` absent.

**JSON structure:**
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

### Two-group S1 (standard)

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
      "text": "Section one. You will hear a conversation between a man and a coordinator at the Wayside Camera Club. The man wants to join the club. First, you have some time to look at questions one to five.",
      "gapAfterMs": 900
    },
    { "speaker": "Coordinator", "text": "Good afternoon, Wayside Camera Club." },
    { "speaker": "Caller", "text": "Oh hello — I saw your leaflet and I'm keen to join." }
  ],
  "drill": {
    "groups": [
      {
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
      {
        "range": [6, 10],
        "type": "table_completion",
        "instructions": "Complete the table below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
        "wordLimit": "ONE WORD AND/OR A NUMBER",
        "context": "Photography competitions\n\nTitle: 6_____\nScene must show some: 7_____\nPhotos per entry: 8_____\nDeadline: 9_____\nEntry fee: £10_____",
        "items": [
          { "number": 6, "prompt": "Competition title" },
          { "number": 7, "prompt": "Required scene element" },
          { "number": 8, "prompt": "Photos per entry" },
          { "number": 9, "prompt": "Submission deadline" },
          { "number": 10, "prompt": "Entry fee (£)" }
        ]
      }
    ],
    "answers": {
      "1": "Hargreaves",
      "2": "friend",
      "3": "beginner",
      "4": "digital",
      "5": "07700 900421",
      "6": "Seasons",
      "7": "colour",
      "8": ["3", "three"],
      "9": "Friday",
      "10": ["5", "five"]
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
      "text": "Section four. You will hear part of a university lecture on the history of pockets. First, you have some time to look at questions one to ten.",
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

**Spelling sequences — natural, not robotic:**
- The listener must *ask* for the spelling first. Never have a speaker volunteer
  a spelling unprompted. Use natural phrases:
  "How do you spell that?", "Could you spell that for me?",
  "There are a few different spellings — could you go through it?"
- Write letters hyphen-separated: `"B-R-E-N-N-A-N."` Add `"gapAfterMs": 400` to
  the spelling turn — this inserts a beat before the listener responds, mimicking
  the natural pause while someone writes letters down.
- After the spelling, the listener echoes back the full name (not the letters) and
  confirms: `"Brennan — got it, thank you."` This makes the answer audible a second
  time without repeating the full spelling, exactly as real IELTS recordings do.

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

## Traps — 4–6 spread across the section

**Completion traps (S1, S2, S4):**
- Self-correction: "It starts at seven — sorry, half past seven." (answer = 7.30)
- Rejected distractor: "Tuesdays? No, that's full — it's Thursdays now."
- Spelled name: "It's Hargreaves — H-A-R-G-R-E-A-V-E-S."
- Confirmed number: "a hundred and eighty… so one-eight-oh pounds."
- Word-limit trap: natural phrase is longer than the limit; shorter form is the answer.
  e.g. said: "a Spanish-English dictionary" → limit ONE WORD → answer: `dictionary`

**MC / matching traps (S2, S3):**
- All options are *mentioned*; two explicitly ruled out before the right one confirmed.
- A speaker states a view then changes it; the final position is the answer.
- Paraphrase: correct option uses different words from what's spoken (no literal match).

---

## Answers — validator rules

- **5–7 keys** in `answers`, numbered 1–N matching the group range. Never 10.
- Completion: every answer spoken **verbatim** in a non-Narrator turn; obeys word limit.
- Use arrays for variants: `["7.30", "7:30"]`, `["50", "fifty"]`, `["Thursday", "Thursdays"]`.
- `multiple_choice` answers: a single letter (`"A"`, `"B"`, `"C"`).
- `multiple_choice_multi` answers: one letter per slot; two slots together select the pair.
- `matching_features` answers: one letter from `group.choices`.

---

## Difficulty coverage across the drill set

Every question type must have drills spanning **easy → medium → hard**, just like reading drills. Before writing a new script, check `src/data/tts/scripts/` to see what difficulty is already represented for the type. Fill the least-covered level first.

### Per-type difficulty table

| Type | Easy | Medium | Hard |
|---|---|---|---|
| `note_completion` / `form_completion` | Common vocabulary; answers stated directly; self-correction is obvious | Some paraphrase between audio and context label; one subtle distractor | Dense lexis; word-limit trap obscures the answer; must hold two pieces of info |
| `table_completion` | Column/row labels match spoken words closely; distractors clearly rejected | Labels require moderate inference; some rejected options in similar register | Multiple plausible values per slot; labels use different register from audio |
| `sentence_completion` | Sentence frame closely paraphrases audio; gap fills naturally | One inferential step; vocabulary mismatch between sentence and audio | Two steps of inference; answer is a nominalisation or reformulation |
| `multiple_choice` | Correct option directly paraphrases audio; wrong options not mentioned | Two options mentioned; correct confirmed after one explicit rejection | All options mentioned; correct stated in different vocabulary from the option text |
| `multiple_choice_multi` | Both correct options clearly confirmed; others clearly dismissed | One correct option stated indirectly; other confirmed after a distractor | Both require inference; all five options debated before pair emerges |
| `matching_features` | Choices closely match spoken words; 1–2 choices unused | Moderate inference needed; some items share similar spoken descriptions | All choices mentioned; 2+ items have near-identical clues before correct one is pinned |
| `map_labeling` / `diagram_labeling` | Positions stated using cardinal directions (north/south); each stated twice | Mix of relative and cardinal directions; one position self-corrected | Relative directions only ("behind", "facing", "just past"); each position stated once |
| `flow_chart_completion` | Steps clearly signposted ("first", "next", "finally"); answers verbatim | One step uses different vocabulary from the chart label | Two steps require inference; signposting is implicit ("at this point", "once complete") |

### Difficulty vs section baseline

| Section | Baseline | Allowed range |
|---|---|---|
| 1 | easy | easy → medium (no hard S1 — always accessible) |
| 2 | easy–medium | easy → medium (avoid hard) |
| 3 | medium | medium → hard |
| 4 | medium-hard | medium → hard |

---

## Self-check before saving

1. Section profile: correct speaker count, register, and group structure.
2. S1: uses `groups` array; two groups with different types.
3. S4: `wordLimit` = `"ONE WORD ONLY"` — never `ONE WORD AND/OR A NUMBER`.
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

---

## Pipeline

```bash
node scripts/tts/validate.mjs <id>
.venv-tts/bin/python scripts/tts/synth-free.py --script=<id> --provider=kokoro --wire
node scripts/tts/upload-r2.mjs <id>-kokoro
```

Upload patches `episodes.json` with the R2 URL and **deletes local audio**
(`public/tts-free/<id>.mp3` and `/tmp/tts-free/<id>*`). Pass `--keep-local` to retain them.

