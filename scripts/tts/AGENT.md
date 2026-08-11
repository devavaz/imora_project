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
**Difficulty:** easy or medium (per the mix). On easy the correct answer is stated
clearly and confirmed; easy S3 stays short and cooperative (see Difficulty contract).
Full position-tracking and multi-hop disagreement are **medium/hard only**.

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
**Difficulty:** easy or medium (per the mix). Clear signposting, everyday academic
vocabulary, answers follow the note structure. Niche topics are fine — difficulty
comes from attention, not dense lexis. Easy S4: **5 blanks max**, short lecture
body (see Difficulty contract).

**Structure:** Always a single `note_completion` group. Range is Q1–N where N is
**4–5 for easy**, 5–6 for medium, 6–7 for hard.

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

**Rich form design (mandatory for S1/S2 forms):**

A bare flat list of `Label: N_____` lines looks nothing like a real IELTS form. Always add structure:

1. **Section headers** — group related fields under a bold-like header ending in `:` or nothing (e.g., `Personal Details:`, `Course Information:`). A 5-field form needs at least one section break; a 6+ field form needs two.
2. **Bullet points** — prefix every field line with `• `.
3. **Pre-filled fields** — include 1–2 fields whose answer is already printed (no blank): `• Phone number: 07700 900831`. These add realism and show the student the form's shape without adding questions.
4. **Partial fill-ins** — embed a blank mid-line when possible: `• Location: 4_____ Community Centre`, `• Full name: Daniel 1_____`. Never all blanks at the end of a line if context can wrap around them.

**`note_completion` context example (PREFERRED — use this structure):**
```
"context": "Pottery Class Booking Form\n\nCustomer Details\n• Surname: 1_____\n• Contact number: 07700 900831\n\nCourse Details\n• Level: 2_____\n• Class day: 3_____\n• Location: 4_____ Community Centre\n• Deposit required: £5_____"
```

**Flat-list example (AVOID — this is the pattern to replace):**
```
"context": "Transport survey\n\nName: 1_____\nDate of journey: 2_____\nBus route number: 3_____\nReason for using bus: 4_____\nDestination: 5_____"
```

**`table_completion` context — MUST use pipe `|` separators** (the renderer only shows a real table when `|` chars are present; without them it falls back to flat prose).

**Rotate table layouts** (classifier in `scripts/lib/context-layout.mjs`):
`options-3col` · `schedule` · `comparison-2col` · `feature-matrix` · `timeline` · `scattered-blanks`.
Do not always ship the same 3-column hire grid — inventory peers and pick a thin shape.

```
"context": "Office Furniture Rental Options\n\nItem Type | Model Name | Monthly Rent\nChair | Ergo-Comfort | £1_____\nDesk | 2_____ | £45\nBookcase | Tall-Stack | £3_____\nFiling cabinet | 4_____ | £25\nLamp | Desk-Lite | £5_____"
```

Other shapes (sketch):
- **schedule:** `Day | Class | Age` with blanks in day/class/age cells
- **comparison-2col:** `Advantages | Disadvantages`
- **feature-matrix:** `Feature | EntityA | EntityB`
- **timeline:** `Year | Pioneer | Contribution`

Rules:
- Title line (no `|`) on line 1, blank line, then **header row with `|`**, then **data rows with `|`**
- Blanks as `N_____` inline within a cell — never on a separate line
- Include 1–2 **pre-filled cells**; scatter blank columns when possible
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
  "context": "Transport Survey\n\nPassenger Details\n• Name: 1_____\n• Postcode: 2_____\n\nJourney Details\n• Date of journey: 3_____\n• Bus route number: 4_____\n• Reason for using bus: 5_____",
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

**Sentence quality rules:**
- Every sentence must be a complete, grammatical IELTS sentence — not a label or a fragment.
- Prefer inline blanks (`_____` mid-sentence) over appended blanks (blank at the end). Only use appended when the sentence genuinely ends on the answer.
- Sentences should be independent — each one tests a single fact from the audio without requiring the others.

**JSON structure (5 items — use [1,5] or [1,6], never [1,10]):**
```json
{
  "range": [1, 5],
  "type": "sentence_completion",
  "instructions": "Complete the sentences below.\nWrite ONE WORD AND/OR A NUMBER for each answer.",
  "wordLimit": "ONE WORD AND/OR A NUMBER",
  "items": [
    { "number": 1, "prompt": "James Clerk Maxwell proposed electromagnetic waves in the _____." },
    { "number": 2, "prompt": "Heinrich Hertz first demonstrated these waves in a _____." },
    { "number": 3, "prompt": "Marconi's transatlantic transmission took place in _____." },
    { "number": 4, "prompt": "The first commercial radio broadcast was made in _____." },
    { "number": 5, "prompt": "By 1930, there were over _____ licensed radio stations in the US." }
  ]
}
```
No `context` field — the prompt IS the sentence.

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

### `matching_information` (listening product label: **Matching**)

In the app’s listening hub this is the type labelled **“Matching”** (slug
`matching-information`). **Do generate these** for listening — they are distinct
from `matching_features` (“Matching Features”).

**What the student sees:** same table UI as matching_features (option pool +
letter columns). Difference is **content shape**:

| | **Matching** (`matching_information`) | **Matching Features** (`matching_features`) |
|---|---|---|
| **Items (rows)** | Full **statements / details** heard in the talk | Short **names** (person, place, role, area) |
| **Choices (pool)** | Short **labels** for what is being matched (events, facilities, speakers, topics) | Longer **descriptors / opinions / requirements** |
| **Typical section** | S2 monologue (tour, announcement, facility talk) | S2/S3 (roles, people, project parts) |
| **Example item** | “Must be booked online; limited to sixteen places” | “Fundraising” |
| **Example choice** | “Teen coding club” | “good organisational skills” |

**JSON structure (S2 Matching, Q1–6):**
```json
{
  "range": [1, 6],
  "type": "matching_information",
  "instructions": "Which facility or service is described in each statement?\nWrite the correct letter, A–H, next to Questions 1–6.\nNB You may use any letter only once.",
  "choices": [
    { "label": "A", "text": "Story time for under-fives" },
    { "label": "B", "text": "Teen coding club" },
    { "label": "C", "text": "Adult book group" },
    { "label": "D", "text": "Local history talks" },
    { "label": "E", "text": "Silent study zone" },
    { "label": "F", "text": "Printing desk" },
    { "label": "G", "text": "Exhibition space" },
    { "label": "H", "text": "Café" }
  ],
  "items": [
    { "number": 1, "prompt": "Held every Tuesday morning for a limited age group" },
    { "number": 2, "prompt": "Must be booked online; limited to sixteen places" },
    { "number": 3, "prompt": "Meets on the first Wednesday of each month" },
    { "number": 4, "prompt": "Saturday afternoons; free with optional tea donations" },
    { "number": 5, "prompt": "On the second floor; phone calls are not allowed" },
    { "number": 6, "prompt": "Colour copies now cost sixty pence per page" }
  ]
}
```
`answers[1]` = `"A"` (single letter from the choices pool).

**Authoring rules:**
- `group.choices` **required** (same as matching_features).
- Items = distinctive **heard details** (paraphrase OK on medium); each maps to one choice.
- Pool usually larger than item count (A–H for 5–6 questions) so 1–2 letters unused.
- Do **not** use this type for reading-style “which paragraph” without a choice pool.
- Narrator label: **“matching”** (see branding table) — not “matching features”.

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

**Group JSON structure (5 questions, letters A–F with 1 distractor):**
```json
{
  “range”: [1, 5],
  “type”: “map_labeling”,
  “instructions”: “Label the map below.\nWrite the correct letter, A–F, next to Questions 1–5.”,
  “choices”: [
    { “label”: “A”, “text”: “car park” },
    { “label”: “B”, “text”: “sports centre” },
    { “label”: “C”, “text”: “school” },
    { “label”: “D”, “text”: “pharmacy” },
    { “label”: “E”, “text”: “community hall” },
    { “label”: “F”, “text”: “café” }
  ],
  “items”: [
    { “number”: 1, “prompt”: “School” },
    { “number”: 2, “prompt”: “Sports centre” },
    { “number”: 3, “prompt”: “Car park” },
    { “number”: 4, “prompt”: “Pharmacy” },
    { “number”: 5, “prompt”: “Community hall” }
  ]
}
```

**Critical rules:**
- `range` size **must equal** the number of `items`. If range is `[1, 5]`, there must be exactly 5 items.
- `choices` has **one more letter than items** (the extra is a distractor the student must rule out).
- `choices[].text` is the actual place name at each letter position on the map — for authors/scoring only; students only see letters.
- Items are the place names from the questions — **not** “Location A / Location B”.
- Start range at 1 for single-group drills. Multi-group drills number questions continuously (e.g., [6,11] for a second group).

---

### `flow_chart_completion`

**What the student sees:**  
A flowchart parsed from `group.context`. The renderer supports **six UI layouts**
— rotate them so students meet different exam handouts (not the same vertical
chain every time). Classifier + variety gate: `scripts/lib/context-layout.mjs`.

| Layout | Trigger |
|---|---|
| `vertical-linear` | Steps split by a line with only `↓`; short phrases; no `Label:` keys |
| `vertical-staged` | `Label:` / `Label\n detail` on ≥ half the steps |
| `horizontal` | `→` / `->` chain only (no `↓`) |
| `branched` | Content line with `left \| right` side-by-side boxes |
| `sectioned` | ALL-CAPS / bare section headers mid-chart + `↓` steps |
| `word-bank` | Any geometry + `group.choices` (answers = letters) |

**Before authoring:** inventory peer flow-chart layouts in `src/data/tts/scripts/`
and pick the underrepresented shape. Validator **errors** when one shape is ≥3
ahead of the thinnest allowed shape.

**Context format rules:**
- Title line (first line, no blank) → bold header.
- Include **1–2 pre-filled steps** (no blank) — real IELTS charts mix known + gap steps.
- Blanks use `N_____` mid-step. Every question number must appear in context.
- Only use when the topic is a natural process/sequence.

**`vertical-staged` example:**
```json
{
  "range": [1, 5],
  "type": "flow_chart_completion",
  "instructions": "Complete the flow chart below.\nWrite ONE WORD ONLY for each answer.",
  "wordLimit": "ONE WORD ONLY",
  "context": "How Cheese Is Made\n\nHeating: Fresh milk is warmed and a starter culture is added\n↓\nSetting: Rennet makes the milk form a soft solid called 1_____\n↓\nCutting: The solid is cut to release a watery liquid called 2_____\n↓\nPressing: The curds are pressed in a mould to give the cheese its 3_____\n↓\nSalting: 4_____ is added for flavour and to preserve the cheese\n↓\nRipening: The cheese is matured in a cool 5_____",
  "items": [
    { "number": 1, "prompt": "Soft solid formed when rennet is added" },
    { "number": 2, "prompt": "Liquid released when the solid is cut" },
    { "number": 3, "prompt": "What pressing in a mould gives the cheese" },
    { "number": 4, "prompt": "Added for flavour and preservation" },
    { "number": 5, "prompt": "Where the cheese is matured" }
  ]
}
```

**`horizontal` sketch:** `"Collect sample → Record 1_____ → Test pH → Store in 2_____"`

**`branched` sketch:**
```
Supervisor reviews form
↓
Approved: book a 1_____ | Rejected: fix the 2_____
↓
Begin under 3_____
```

No `choices` for fill-in charts — add `choices` only for the **word-bank** variant
(instructions: "Choose the correct letter…"; answers are A/B/C…).

---

### `summary_completion`

**What the student sees:**  
A prose paragraph (or short paragraphs with a header) with inline text-input boxes at each blank. Looks like a gapped summary of the lecture/talk.

Best for S4 lectures where the content is dense and naturally summarised; also works for S2 monologues.

**Context format rules:**
- Write 1–3 short prose paragraphs, with a title line (no blank) as the first line.
- Blanks embedded **inside sentences** — not all at the end of a line.
- **Prefer `sectioned-prose`:** 3–4 short sub-headers (no blank) between paragraphs (e.g. `\n\nMilitary Adoption\n\n…`). A single wall of text is overused — inventory with `node scripts/lib/layout-inventory.mjs summary`.
- Optional **word-bank** variant: add `group.choices` and letter answers.
- Each blank should test a key content word (noun, adjective) — not function words.

**JSON structure:**
```json
{
  "range": [1, 6],
  "type": "summary_completion",
  "instructions": "Complete the summary below.\nWrite ONE WORD ONLY for each answer.",
  "wordLimit": "ONE WORD ONLY",
  "context": "Coral reefs under pressure\n\nCoral is an 1_____, not a plant, formed by polyps that build hard skeletons. Reefs support about a 2_____ of marine species and help protect 3_____ from storm waves.\n\nRising temperatures cause 4_____, when corals expel algae. 5_____ of the ocean slows skeleton growth. Local threats include overfishing and 6_____ from construction sites.",
  "items": [
    { "number": 1, "prompt": "Coral is an …" },
    { "number": 2, "prompt": "Reefs support about a … of marine species" },
    { "number": 3, "prompt": "Reefs help protect …" },
    { "number": 4, "prompt": "What rising temperatures cause" },
    { "number": 5, "prompt": "What slows skeleton growth" },
    { "number": 6, "prompt": "Local threat alongside overfishing" }
  ]
}
```

---

### `short_answer`

**What the student sees:**  
Each item is a direct question. The student types a short answer (1–3 words) in a text box. No `context` field — the question prompt IS the item.

Typical for S1 (factual enquiries) or S2 (factual tour/talk). Rarely used in S3/S4.

**Rules:**
- No `context` field on the group.
- Questions must be clear, specific, and answerable from a single spoken detail.
- Range **must be 5–7** (same as all other types). Never [1, 10].
- `wordLimit`: use `"TWO WORDS AND/OR A NUMBER"` for S1 (names, dates, prices); `"ONE WORD ONLY"` only if every answer is a single word.
- Each question should feel like a distinct fact — avoid asking the same type of thing (e.g., five consecutive price questions).

**JSON structure:**
```json
{
  "range": [1, 5],
  "type": "short_answer",
  "instructions": "Answer the questions below.\nWrite NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
  "wordLimit": "TWO WORDS AND/OR A NUMBER",
  "items": [
    { "number": 1, "prompt": "How many hours can a bicycle be hired for?" },
    { "number": 2, "prompt": "Which item of safety equipment is provided free?" },
    { "number": 3, "prompt": "What document must customers show to verify their address?" },
    { "number": 4, "prompt": "What is the deposit for hiring an electric bike?" },
    { "number": 5, "prompt": "In which month is the cycle scheme closed for maintenance?" }
  ]
}
```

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
      "context": "Wayside Camera Club — Membership Form\n\nPersonal Details\n• Surname: 1_____\n• Contact number: 07700 900421\n\nMembership Details\n• How heard about club: from a 2_____\n• Experience level: 3_____\n• Camera type: 4_____\n• Monthly fee: £5_____",
      "items": [
        { "number": 1, "prompt": "Surname" },
        { "number": 2, "prompt": "How they heard about the club" },
        { "number": 3, "prompt": "Experience level" },
        { "number": 4, "prompt": "Camera type" },
        { "number": 5, "prompt": "Monthly membership fee" }
      ]
    },
    "answers": {
      "1": "Hargreaves",
      "2": "friend",
      "3": "beginner",
      "4": "digital",
      "5": ["18", "eighteen"]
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

**Letter spelling (names / places) — spell ONCE; never re-spell the letter chain:**

Hyphen chains (`W-H-I-T-F-I-E-L-D`) make Kokoro race through letters. When you *do*
spell letters, use **comma-space** only (`"F, A, I, R, C, H, I, L, D."`) with
`"gapAfterMs": 600`. Never hyphens.

**HARD RULE (validator ERROR):** after anyone spells 4+ letters, the next speaker
must **not** repeat that letter chain. Confirm with the **spoken name/word only**
(`"Fairchild — thank you."`). Re-spelling letters (Caller spells → Receptionist
re-spells the same letters) makes the blank too easy. Digit read-backs for phones
are still OK — that rule is for **letters**, not numbers.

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
- Two full letter-spells of the same name (including confirm-turn re-spells)
- Spelling out ordinary words that are clear when spoken

Long names (9+ letters): if spelling, may split across two turns **by the same
speaker** — still **no** other-speaker letter re-confirm after.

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

Difficulty **overrides** the medium defaults below. When `difficulty` is `easy`
(or unset), use the **Easy** column in the Difficulty contract — do **not** apply
full Cambridge MC craft to easy drills.

### multiple_choice

**Options structure (all difficulties):**
- All three options must have the **same grammatical form** (all noun phrases, all infinitive phrases, all that-clauses — whatever fits the question). Mixing forms is wrong.
- Similar length, parallel phrasing. Do NOT start all options with the same word.

**Medium / hard option content:**
- Each option: **8–15 words**.
- **All three options reference real audio content** — never invent a distractor out of thin air.
- **Correct option: paraphrase** — change at least 2 key words from the audio. Never a verbatim lift.
- **Distractor types** (pick 2): reversed fact · rejected option · premature conclusion · misattributed · overstatement.

**Easy MC (default) — short arc, high hit-rate, still fun:**
- Each option: **6–12 words**, plain language.
- Correct option: **near-speech** (one synonym OK). Student who caught the line should lock it.
- Distractor 1: **explicitly rejected** (“No, actually…”) or clearly wrong.
- Distractor 2: **never said**, or a soft premature idea killed in the same breath.
- **Do not** require a full A→B→C debate. One wrong idea → clear correct → brief confirm is enough.
- Avoid “all three options equally tempting until the last second.”

**Medium MC trap arc:**
1. Speaker raises a wrong option → rejected or qualified away
2. Another wrong or premature idea floats
3. Speakers land on the correct option → clear signal (“exactly”, “that's right”)

**Question prompt rules:**
- Begin with “According to the speakers, …” / “What does the speaker say about …” / “Why did …” — avoid vague stems like “What is true about…?”
- Question targets ONE specific fact.
- The question word determines option form: “Why did X?” → all options are reasons.

---

### multiple_choice_multi

**Medium / hard:**
- All five options grounded in the audio.
- 2 correct: confirmed clearly, ideally at different points (not back-to-back).
- 1 distractor dismissed; 1 misattributed; 1 plausible-but-absent.

**Easy:**
- Both correct options **explicitly confirmed** with a clear phrase.
- 1 distractor briefly dismissed; the other two can be absent (student rules out by absence).
- Confirmations may sit a few turns apart — no multi-hop inference.
- Keep the dialogue short; two clean “yes, that” moments beat five debated options.

**Instructions template (mandatory):** “Which TWO [things/opinions/reasons/problems] does the speaker mention?” — always “TWO”, always the same shared prompt across both items.

---

### matching_features

**Medium / hard:** choices paraphrase the audio (change ≥1 content word); all choices plausible for ≥2 items; 1–2 unused distractors.

**Easy:** choice text **close to** the spoken keyword (light paraphrase OK); distinctive clue per item; 1 unused distractor is enough; no near-identical clues.

**Items:** specific named entities (person, place, activity) — not “Item 1”.

---

### S3 conversation dynamics

Real IELTS Section 3 is academic discussion — but **Get9 easy drills are short practice**, not full tutorial simulations.

**Easy S3 (default):**
- Warm, cooperative students + helpful tutor.
- One light “I thought X, but it’s Y” **optional** (max one).
- Final answers stated **clearly**, preferably **twice**.
- Topics: poster layout, survey logistics, lab booking, presentation slides — concrete campus life.
- **Not** multi-hop “who believes what now” tracking.

**Medium / hard S3 (only if requested):**
1. **Position change** — “I thought X, but actually Y”; MC targets the FINAL position.
2. **Genuine disagreement** that resolves.
3. **Tutor probes** — “How do you know that?” / “Is there another explanation?”
4. Academic hedging — “It seems to suggest…”, “I'm not entirely sure, but…”

**What S3 must NOT be (any difficulty):**
- Pure status update with zero content facts
- Tutor only repeating students as a narrator

**MC stems (medium/hard):** target the resolved position.  
**MC stems (easy):** target one concrete fact just confirmed.

---

## Traps — by difficulty

| Difficulty | Trap count | Style |
|---|---|---|
| **easy** | **1–2** | Fun, obvious — self-correction or rejected day. Signal words: “sorry”, “no, actually”, “I mean”. |
| **medium** | 2–4 | Mix of reject + confirm + one soft misdirect. |
| **hard** | 4–6 | Buried inference, word-limit traps, late corrections OK. |

**Completion trap recipes (all levels — scale count by difficulty):**
- Self-correction: “It starts at seven — sorry, half past seven.” (answer = 7.30)
- Rejected distractor: “Tuesdays? No, that's full — it's Thursdays now.”
- Name: say clearly + spoken echo (letter-spell once only if uncommon)
- Confirmed number: “a hundred and eighty… so one, eight, zero pounds.”

**Easy MC traps:** one reject, correct near-speech, no triple-threat options.  
**Medium+ MC traps:** paraphrase key; both distractors grounded in audio.

---

## Answers — validator rules

- Keys in `answers` numbered 1–N matching the group range.
  - **easy:** 4–5 keys (2 for `multiple_choice_multi` “Which TWO”)
  - **medium:** 5–6 · **hard:** 6–8 · never 10 in a single drill
- Completion: every answer spoken **verbatim** in a non-Narrator turn; obeys word limit.
- **easy completion:** each answer spoken **twice** (direct + echo / confirm).
- Use arrays for variants: `["7.30", "7:30"]`, `["50", "fifty"]`, `["Thursday", "Thursdays"]`.
- `multiple_choice` answers: a single letter (`"A"`, `"B"`, `"C"`).
- `multiple_choice_multi` answers: one letter per slot; two slots together select the pair.
- `matching_features` answers: one letter from `group.choices`.

---

## Difficulty contract — real IELTS categories (Get9 product default)

Drills are **mini practice**, not full mocks — but language and task craft must feel like
**real Cambridge IELTS Listening**, not graded ESL readers. **Easy** ≈ clearer
S1–S2 style. **Medium** ≈ full authentic craft. Never write `hard` unless the user asks.

### Product bias (always)

1. Default `difficulty` when unset: **easy/medium mix** (~50/50 — see gen-drill SKILL.md “Difficulty mix”).
2. **Never write `hard`** unless the user explicitly asks.
3. Medium is a first-class default — apply the full medium craft, not easy-plus-words.
4. Easy = **short but fun** — not sterile. Keep UK detail, names, a flustered moment, one gentle joke — just don’t bury the answers.
5. **Register = real IELTS** for every question type — never baby-talk or oversimplified A2 text.

### Language & IELTS level (mandatory — every question type)

**Always write real IELTS English** (natural British speech, correct register for the section).
Difficulty changes *how hard the task is* (paraphrase, traps, inference, how clearly answers land) —
**not** whether speakers sound like a children’s coursebook.

| Get9 level | Real IELTS analogue | Register / lexis | How answers land |
|---|---|---|---|
| **easy** (default) | **Section 1–2** style | Natural IELTS S1–S2 English — everyday but authentic (*membership, enrolment, reception, booking reference, exhibition*). | Near-speech; often repeated; labels match audio; 1–2 obvious traps |
| **medium** | **Section 2–3** style | Same real IELTS range; more paraphrase; campus/academic talk when S3 | Grounded distractors; answer once OK; moderate inference |
| **hard** | **Section 3–4** pressure | Denser academic turns, nominalisation — **only if user asks** | Buried cues, multi-hop, harder paraphrase |

**What “easy” is (real IELTS):**
- Sounds like a **real Cambridge S1 booking** or **S2 tour** — not simplified for A2 learners.
- Normal IELTS vocabulary is fine: *appointment, membership, deposit, exhibition, volunteer, campus, seminar, available, enquire*.
- Challenge = **attention + note-taking + light traps**, not decoding unknown words.
- Answers are words candidates can reasonably spell from the audio (as in real S1).

**What “easy” is not:**
- ✗ Childish / A2 rewriting for every line
- ✗ Banning ordinary IELTS words like *purchase, enquire, reception, available*
- ✗ Fake-simple options no real paper would print
- ✗ Research-paper density on S1 (save denser academic for S3–S4 / medium+)

**Section still sets topic register** (as in the real test): S1 transactional · S2 social monologue · S3 campus academic · S4 lecture.

### Easy hard limits (mandatory — validator enforces)

When `difficulty` is `"easy"` or unset:

| Rule | Limit |
|---|---|
| Questions | **4–5** (maps 5; multi-select “Which TWO” = range size 2) |
| Non-narrator words | **320–390** target · **ERROR if > 420** (validator) |
| Completion answers | Spoken **verbatim twice** each |
| Traps | **1–2** max, signalled clearly |
| Turns (non-narrator) | Short — **one idea per turn**, ~≤20 words |
| Vocab / language | **Real IELTS S1–S2 register** (authentic, not dumbed down) |
| Fun factor | Specific venue or proper name; warm register; one light self-correction or rejected option — not a dry answer dump |

### What “fun” means (easy)

- A real mini-scene students enjoy (boat hire, sandwich history, craft market) — not a blank form read-aloud.
- Characters with a little personality (nervous caller, cheerful guide).
- One small twist (“Tuesday? No — Thursday”) that is **easy to catch**, not mean.
- Skip: dense lectures, 6+ blanks, multi-hop academic debate, 500+ word monologues.

### Per-type checklist

All levels use **real IELTS English**. Easy = clearer answer landing (S1–S2 craft), not simpler fake English.

| Type | Easy (default) | Medium | Hard |
|---|---|---|---|
| `note_completion` / `form_completion` | Real form English; label ≈ speech; answer twice; 1 fun self-correction | Mild paraphrase; answer once OK | Dense lexis; word-limit trap |
| `table_completion` | Headers ≈ speech; wrong value dismissed; answers twice | Moderate inference | Multiple plausible slots |
| `sentence_completion` | Gap = exact word heard (S1-style) | Small inference | Nominalisation |
| `summary_completion` | Order follows talk; clear content words | Light paraphrase | Dense paraphrase |
| `multiple_choice` | Near-speech correct; 1 reject; 1 absent/weak; 6–12 words; real option phrasing | Full grounded distractors; paraphrase key | All options debated; late resolve |
| `multiple_choice_multi` | Both confirmed clearly; short dialogue; authentic “Which TWO…?” | Spread confirmations; grounded distractors | All five debated |
| `matching_features` | Keyword-close choices; distinctive clues | Moderate inference | Near-identical clues |
| `map_labeling` / `diagram_labeling` | Real venue place names; cardinals; each place **twice** | Mix relative + cardinal | Relative only; once each |
| `flow_chart_completion` | First/then/finally; verbatim step word | Soft synonym | Implicit signposting |
| `short_answer` | Short answer repeated | Mild paraphrase | Dense + limit trap |

### Section baseline

| Section | Default | Without explicit ask |
|---|---|---|
| 1 | **easy/medium mix** | easy or medium |
| 2 | **easy/medium mix** | easy or medium |
| 3 | **easy/medium mix** | easy or medium |
| 4 | **easy/medium mix** | easy or medium (hard only if asked) |

### Inventory note

New gen-drill runs default to an **easy/medium mix** (alternating in batch mode). Do not
pick hard to “balance the set.” Longer authentic scripts should be tagged **medium**.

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
| `matching_information` | matching |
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
5b. `note_completion`/`form_completion` context: uses section headers, bullet points (•), at least 1 pre-filled field, and at least one partial fill-in mid-line. A flat label-per-line list with no sections is wrong.
6. Every `N_____` placeholder in context uses the exact format (digit + 5 underscores).
7. `multiple_choice_multi`: `group.choices` (not item options); all items same prompt.
8. `matching_features`: `group.choices` required; items are short names → descriptors.
8b. `matching_information` (product **Matching**): `group.choices` required; items are **statements**; choices are short labels — never skip this type in a batch in favour of only matching_features.
9. `sentence_completion`: blank (`_____`) is inside the item `prompt` text.
10. 5–7 questions total; range is [1, N] where N ∈ {5,6,7}; answers has exactly N keys.
11. Every completion answer spoken verbatim in a non-Narrator turn.
12. Answers in ascending order.
13. 3–5 traps (scaled to question count); ~750–1000 words; ~40–55 turns; 4–6 min audio.
14. `voices`: all Kokoro British; Narrator = `bm_george`; no two speakers share a voice.
15. Only the Narrator intro has `gapAfterMs: 900`.
16. Letter spelling is optional (uncommon names only): comma-space letters, **once**, then spoken-name echo only — **never** re-spell the letter chain on the confirm turn (validator ERROR).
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
29. `map_labeling`: `range` size equals number of `items`; `choices` has exactly one more entry (distractor).
30. `sentence_completion`: range is [1, 5] or [1, 6] — never [1, 10]; no `context` field.
31. `flow_chart_completion`: rotate layouts (`vertical-linear` / `vertical-staged` / `horizontal` / `branched` / `sectioned` / `word-bank`); separators `↓` or `→` or `|`; blanks mid-step; 1–2 pre-filled steps; inventory peers first (`scripts/lib/context-layout.mjs`).
31b. `table_completion`: rotate layouts (`options-3col` / `schedule` / `comparison-2col` / `feature-matrix` / `timeline` / `scattered-blanks`); pipe `|` required.
32. `summary_completion`: prose paragraphs with blanks embedded mid-sentence; section sub-headers allowed; no bare label-lists.
33. `short_answer`: no `context` field; range **5–7 max** (never 10); each item is a full direct question.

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

