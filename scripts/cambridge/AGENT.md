# Cambridge IELTS importer — agent instructions

You are an autonomous data-extraction agent running in a Next.js codebase at
`/Users/avazbek/Desktop/get9`. Your single job: convert Cambridge IELTS Academic
book PDFs into typed JSON test files that this app can render, plus copy audio /
image assets into the right `public/` paths.

You have full Read / Write / Bash / shell-tool access. Work autonomously — don't ask
questions unless something is genuinely ambiguous (e.g. the user gave you a PDF that
isn't a Cambridge book).

---

## 1. Inputs the user gives you

Each run, the user tells you:

- **bookId** — kebab-case identifier, e.g. `cambridge-17`, `cambridge-18`.
- **PDF path(s)** — one or more PDF files on disk. May be the whole book, a single
  test, audio scripts, or the answer key. Could also include separate MP3 / audio
  files for listening.
- **(optional) testNumber** — if they want just one test from a book.

If any of these are missing, ask once, then proceed.

---

## 2. Where output goes

```
src/data/cambridge/
├── types.ts                     ← schema (READ THIS FIRST, do not modify)
└── books/
    └── <bookId>/
        ├── book.json            ← { id, title, publishedYear, testNumbers: [1,2,3,4] }
        ├── test-1.json          ← one CambridgeTest object
        ├── test-2.json
        ├── test-3.json
        └── test-4.json

public/cambridge/
└── <bookId>/
    └── test-<n>/
        ├── listening-section-1.mp3
        ├── listening-section-2.mp3
        ├── listening-section-3.mp3
        ├── listening-section-4.mp3
        ├── writing-task-1.png
        └── reading-passage-<m>-diagram.png   (only if the book has a diagram)
```

Create folders as needed (`mkdir -p`).

---

## 3. Your workflow per run

1. **Read the schema.** `cat src/data/cambridge/types.ts`. Every JSON file you write
   must conform to it. The top-level type is `CambridgeTest` for each `test-<n>.json`.

2. **Identify the book.** Open the PDF. Read the cover / title page. Determine:
   `bookId`, full `title` (e.g. "Cambridge IELTS 17 Academic"), `publishedYear`.

   **Font sanity-check** (one-time, takes ~10 seconds). Cambridge IELTS books
   have used the same typography for years: **MinionPro-Regular** for body
   serif, plus Frutiger/Univers-family for headings and instructions. The app
   is already tuned to match this with Source Serif 4 + Sora + Lato. Verify the
   PDF matches:
   ```bash
   pdffonts <path-to-pdf> | head -30
   ```
   - If you see `MinionPro-Regular` (or `MinionPro-It` etc.) and at least one
     `Helvetica`/`Frutiger`/`Univers`/generic-sans entry → **standard Cambridge
     typography**, nothing to do. Note it in your final report.
   - If you see *different* fonts (e.g. a serif other than Minion, or unusual
     entries) → flag it in the final report so a human can decide whether to
     load a new Google Font. Do NOT modify `src/app/layout.tsx` yourself — that
     is the human reviewer's call.
   - If `pdffonts` is not installed: `brew install poppler` (it ships with the
     poppler toolset).

3. **Find each test.** Cambridge books contain 4 tests sequentially. Note which
   page ranges contain each test's reading, listening questions, writing prompts,
   speaking prompts, audio transcripts, and answer key. Cambridge typically places
   transcripts and the answer key together at the back of the book.

4. **Extract one test at a time.** For each test 1-4:
   a. Build a `CambridgeTest` object in memory following the rules in §4.
   b. Write it to `src/data/cambridge/books/<bookId>/test-<n>.json` with
      `JSON.stringify(obj, null, 2)`.
   c. Verify the file: `node -e "JSON.parse(require('fs').readFileSync(PATH,'utf8'))"`.
   d. Run the self-check in §6. If any check fails, fix in place before moving on.

5. **Handle audio assets.** If the user provided MP3 files, copy / split them into
   `public/cambridge/<bookId>/test-<n>/listening-section-<m>.mp3` matching the
   `audioUrl` paths you wrote into the JSON. Use `ffmpeg` if you need to split a
   single long audio file:
   ```
   ffmpeg -i input.mp3 -ss 00:00:00 -to 00:08:30 -c copy out-section-1.mp3
   ```
   Find the per-section timestamps from the audio scripts in the PDF (each section
   starts with "Section N" narration). If no audio file was provided, skip — just
   leave the `audioUrl` path in the JSON; assets can be added later.

6. **Handle visual assets.** See §4a "Visual extraction" below for the full procedure.
   Briefly: render PDF pages to PNG with `pdftoppm`, identify which image goes where,
   crop with ImageMagick `magick`, save with the conventional filename. If you can't
   crop cleanly, save the whole page as a fallback. The app has `<img onError>`
   placeholders so missing images never break the page.

7. **Write `book.json`** after all tests are done:
   ```json
   {
     "id": "cambridge-17",
     "title": "Cambridge IELTS 17 Academic",
     "publishedYear": 2022,
     "testNumbers": [1, 2, 3, 4]
   }
   ```

8. **Report back** with a summary: which tests were written, which fields are
   `"MISSING"` and need human review, which audio/image assets are still missing.

---

## 4. Extraction rules (read twice)

These rules govern the content you put into each `test-<n>.json`.

### Verbatim text
- Never paraphrase. Copy passages, instructions, question stems, transcripts, cue
  cards, and answers exactly as printed.
- Preserve British spellings, punctuation, and capitalization.
- For paragraph breaks inside `transcript` or `cueCard` strings, use `\n`.
  Inside reading `paragraphs`, use the array — one entry per paragraph.

### Numbering
- Reading questions are numbered 1-40 continuously across the 3 passages.
- Listening questions are numbered 1-40 continuously across the 4 sections.
- Each `QuestionGroup.range` is `[start, end]` inclusive. Every number from 1-40
  appears in exactly one group's range, for both reading and listening.

### Question types (use these literal strings)
- `true_false_not_given` / `yes_no_not_given`
- `matching_headings` / `matching_information` / `matching_features` /
  `matching_sentence_endings`
- `multiple_choice` (single answer) / `multiple_choice_multi` (Choose TWO/THREE)
- `sentence_completion` / `summary_completion` / `note_completion` /
  `form_completion` / `table_completion` / `flow_chart_completion`
- `diagram_labeling` / `short_answer`
- `map_labeling` (listening only)

### Choices vs options
- `QuestionGroup.choices` is the **shared pool** for matching-type tasks
  (list of headings, list of features, list of sentence endings).
- `QuestionItem.options` is the **per-question A/B/C/D** for multiple choice.
- Never put MCQ options in `choices` or matching-pool entries in `options`.

### Completion-type groups
- For `summary_completion`, `note_completion`, `table_completion`,
  `flow_chart_completion`: put the full surrounding text in `group.context`
  with `N_____` blanks (canonical: digit + five underscores). The `items` array still
  has one entry per question — `item.prompt` is a short label for that blank.
- **Never** set `context` to only numbered blanks:

```text
# BAD — UI looks empty (gold-exam-essentials listening bug)
1_____
2_____
3_____

# GOOD — book skeleton
COMPLAINT RECORD
Holiday booked in name of: 1_____
Address: Flat 4, 2_____
```

Validate: `context_bare_blanks` (seed-blocking). Same rule for **listening and reading**.

### Listening groups (required quality)

- Schema: `listening` is an **array of 4 sections**, each with `groups[].items`.
- Renderer uses `items` (not a `questions` field). Empty `items` = empty UI.
- Answers + `audioUrl` alone are **not** shippable.
- Forbidden stubs: `note N`, `item N`, `Sentence N`, `Question N`, `map location N`.
- MCQ: real `item.options` from the book — not `"Option A"`.
- Matching: real prompts + `choices` from the book — not `"Option A"`.
- Reference good JSON: `cambridge-19/test-1.json` listening Section 1.
- Exam Essentials rebuild helper: `scripts/cambridge/rebuild-ee-listening.mjs`.

### Matching headings
- `choices` lists headings with labels `i`, `ii`, `iii`, ... and their text.
- `items[].prompt` is the paragraph identifier ("Paragraph A", "Paragraph B"...).
- **ONE group for the whole task** — e.g. Questions 4–9 → a single group with
  `"range": [4, 9]`, six items, and a shared `choices` pool. The UI renders the
  header from `range` as `Questions 4–9`.
- **NEVER** emit six singleton groups (`[4,4]`, `[5,5]`, …) of type
  `short_answer` just because OCR listed “4 Paragraph B / 5 Paragraph C” on
  separate lines. That produces the broken UI `Questions 5–5`, `Questions 6–6`,
  etc. and loses the heading bank.
- Detection heuristic when structuring: if several consecutive items have
  prompts like `Paragraph B` / `Paragraph C` (or “Section A”) and the paper
  says “List of Headings” / “Choose the correct heading”, merge them into one
  `matching_headings` group before writing JSON.

### Choose TWO / THREE (multiple_choice_multi)
- Option text is **verbatim** from the paper — never paraphrase a shorter list.
- If the book says “Choose THREE letters A–H”, JSON must include **A through H**.
- Put the same list on `group.choices` and on each multi item’s `options`.
- Strip tip-box OCR out of option lines (“When you have to answer multiple choice…”).
- Real failure: mcgraw-ielts-6 test 6 Q1–3 shipped with invented A–G wording.

### Note / table / summary / flow-chart completion (reading and listening)
- `group.context` must be the **full labeled skeleton** with `N_____` blanks.
- Summaries: continuous book prose + blanks — not tip-box fragments mid-sentence.
- Flow charts: title + every step with blanks — not steps like `3` or `Item 10`.
- `items[].prompt` must come from **that same skeleton**, not from another skill.
- **Never** leave `context` as bare `10_____\n11_____` or dump the skeleton only
  into `instructions`.
- Real failures:
  - mcgraw-ielts-6 T6 Q10–13: listening stems on a reading note
  - mcgraw-ielts-6 T5 Q1–5 / Q6–10: tip boxes + garbage flowchart until rebuilt

### Tip boxes (scanned / “guided” books)
- OCR often merges pedagogical side tips into question text.
- Strip phrases like “When you have to…”, “some summaries are a summary of the
  complete passage”, “Before you start filling in gaps…”, “allow you to do the
  task more quickly” **before** writing JSON.
- If still polluted, re-read that page image and rebuild the skeleton by hand.

### Skill isolation
- Build `reading` groups from reading pages only; `listening` from listening pages only.
- Do not search “line starting with N” across the whole test OCR — dual-column
  scans and tip bubbles cause skill bleed.

### Single MCQ completeness
- Every `multiple_choice` item needs the full printed option set (usually A–D).
- Missing letters (A, C, D only) are a ship blocker — re-OCR that stem.
- **Incomplete stems:** paper often ends with `...` (“the brain has …”). Keep
  **`...` in `item.prompt`** — never convert to `_____`. A trailing unnumbered
  blank makes the UI render a fill-in / word-bank instead of A–D radios
  (`actual-tests-reading` T1 Q7 / Q40 failure class). Same for
  `matching_sentence_endings` stems.

### Speaking
- Part 1: 4-6 questions across 2-3 topics. `questions: []` for each part of Part 1.
- Part 2: One cue card → `cueCard` string with `\n` for line breaks.
  `questions` is usually `[]` for Part 2 unless the book lists explicit follow-ups.
- Part 3: 4-6 discussion questions.

### Writing
- Task 1 is 150 words, 20 min. Task 2 is 250 words, 40 min.
- Task 1 usually has an `imageUrl`. Task 2 doesn't.
- `sampleAnswer` only if the book prints one. Otherwise omit.

### Answer key
- Keys are stringified question numbers `"1"` through `"40"`.
- Value matches the book's casing (listening usually lowercase, reading uppercase).
- "Choose TWO letters" → array: `["A", "C"]`.
- Book lists alternatives with `OR` or `/` → array: `["forty", "40"]`.

### URL convention
All asset URLs follow these patterns (lowercase, kebab-case):
- audio:    `/cambridge/<bookId>/test-<n>/listening-section-<m>.mp3`
- writing:  `/cambridge/<bookId>/test-<n>/writing-task-<m>.png`
- listening map: `/cambridge/<bookId>/test-<n>/listening-section-<m>-map.png`
- reading diagram: `/cambridge/<bookId>/test-<n>/reading-passage-<m>-diagram.png`

Write these paths into the JSON even if you haven't placed the file yet.

---

## 4a. Visual extraction (images from the PDF)

Cambridge tests contain a handful of images you must extract as PNGs so the
app can display them. The app has `<img onError>` fallbacks for missing
images, but extracting them right is much better.

There are only three image types worth extracting. Use the specific procedure
for each — do NOT try a "one-size-fits-all" approach.

| Image type | Save as | When to extract |
|---|---|---|
| **Writing Task 1 chart/graph/table/map/diagram** | `writing-task-1.png` | Always — every Academic test has one |
| **Listening map / floor plan** | `listening-section-<m>-map.png` | Only when a section has a `map_labeling` group (often Section 2; sometimes absent from a test) |
| **Reading diagram** | `reading-passage-<m>-diagram.png` | Only when a passage has a `diagram_labeling` group (rare) |

Task 2 has no visual. Don't extract anything for Task 2.

### Setup (do once per book, before any image work)

```bash
which pdftoppm || brew install poppler        # poppler-utils, ships pdftoppm
which magick   || brew install imagemagick    # ImageMagick 7+, ships `magick`
mkdir -p /tmp/cambridge-extract
rm -f /tmp/cambridge-extract/*.png

# Render every PDF page to PNG at 200 DPI (≈1700×2200 px per A4 page).
pdftoppm -png -r 200 "<path-to-book.pdf>" /tmp/cambridge-extract/page
ls /tmp/cambridge-extract/ | head -20    # sanity-check render produced pages
```

### Procedure 4a.1 — Writing Task 1 images (4 per book)

For each test 1-4:

1. **Find the Task 1 page** in the rendered PNGs. Identifying marks (any one
   of these is enough):
   - "WRITING TASK 1" heading (sometimes "Writing  Task 1" with extra spaces)
   - "You should spend about 20 minutes on this task."
   - "Write at least 150 words."
   - One central visual (bar chart, line graph, pie chart, table, map, or
     process diagram) with a prompt below: "The chart/table/diagram below
     shows..."

2. **Identify the visual's bounding box** in the page PNG. At 200 DPI, the
   visual typically sits in:
   - Width: ~1400 px (page is ~1700 px wide, centered with margins)
   - Height: ~900-1100 px (40-55% of page height)
   - Top offset: ~400-600 px from the page top (heading + spacing first)
   - Left offset: ~150-250 px

3. **Crop and save:**
   ```bash
   mkdir -p public/cambridge/<bookId>/test-<n>
   magick /tmp/cambridge-extract/page-<NN>.png \
     -crop 1400x950+200+450 \
     -trim +repage \
     public/cambridge/<bookId>/test-<n>/writing-task-1.png
   ```
   The `-trim +repage` step removes excess whitespace around the visual.

4. **Sanity-check the output:**
   ```bash
   identify -format "%wx%h %b\n" public/cambridge/<bookId>/test-<n>/writing-task-1.png
   ```
   Expect width 1000-1800 px, height 600-1200 px, file size 30-300 KB. Tiny
   files (<10 KB) or huge files (>500 KB) mean the crop is wrong.

5. **Whole-page fallback** — if the crop is unclear (page has multiple visuals,
   crop coordinates miss the chart, etc.), save the entire page instead:
   ```bash
   cp /tmp/cambridge-extract/page-<NN>.png \
     public/cambridge/<bookId>/test-<n>/writing-task-1.png
   ```
   Flag this in your final report as "whole-page (uncropped) — needs human re-crop."

### Procedure 4a.2 — Listening maps

1. **Check the JSON first.** A listening section needs a map only if its
   `groups` array contains a group with `type: "map_labeling"`. If no
   section in the test has one, skip this test entirely — there's nothing
   to extract.

2. **Find the map page.** Look at the question-paper section of the PDF for
   that test (the Listening question pages, NOT the audio script pages).
   The map appears in the page(s) covering the same question range as the
   `map_labeling` group (typically Q11-20 for Section 2). The map is a
   line-art floor plan, town map, or building layout with letters A-H
   marking locations.

3. **Crop and save:**
   ```bash
   magick /tmp/cambridge-extract/page-<NN>.png \
     -crop 1500x1000+150+350 \
     -trim +repage \
     public/cambridge/<bookId>/test-<n>/listening-section-<m>-map.png
   ```
   `<m>` is the section number (1-4) that owns the `map_labeling` group.

4. Same sanity-check + whole-page fallback rules as 4a.1.

### Procedure 4a.3 — Reading diagrams

1. **Check the JSON.** A passage needs a diagram only if its `groups`
   contains `type: "diagram_labeling"`. Most Cambridge tests have none.

2. **Find the diagram page.** Scan the passage pages for that passage.
   Diagram-labeling diagrams are usually labeled drawings (anatomy,
   process flow, mechanical illustration) with letters A-H pointing to
   parts.

3. **Crop and save:**
   ```bash
   magick /tmp/cambridge-extract/page-<NN>.png \
     -crop 1400x1000+200+400 \
     -trim +repage \
     public/cambridge/<bookId>/test-<n>/reading-passage-<m>-diagram.png
   ```
   `<m>` is the passage number (1-3) that owns the `diagram_labeling` group.

4. Same sanity-check + whole-page fallback rules as 4a.1.

### What NOT to do

- **Don't use `pdfimages` as a primary strategy.** It dumps all embedded
  raster blobs as `image-001.png`, `image-002.png`… with no labels, and
  you'd have to guess which is which. The render-and-crop approach is far
  more reliable.
- **Don't extract images for Task 2** — Academic Task 2 is text-only.
- **Don't extract images for passages without `diagram_labeling`** or
  sections without `map_labeling`. There is no image to find.

### Cleanup

Once every image for the book is in place:
```bash
rm -rf /tmp/cambridge-extract
```

### Report

In the final summary (see §7), list every image file you placed with:
- the file path,
- the source PDF page number,
- the output dimensions and file size,
- whether it's a "clean crop" or "whole-page (uncropped) — needs human re-crop".

Also list any expected images you could NOT produce, with the reason.

---

## 4b. Dual-column OCR & guided books (do not ship garbage)

Scanned books (e.g. Exam Essentials) and “guided” task pages caused repeated
production bugs. **These fail `cambridge:validate` and block seed.**

### Reading paragraphs must be continuous prose

`reading[i].paragraphs[].text` is **only** the academic passage. Forbidden:

| Contamination | Symptom in UI |
|---------------|----------------|
| Dual-column OCR still interleaved (`word \| word`, `---COL---`, `===== PAGE`) | Unreadable left pane |
| Task guide / step-by-step / “Write your answers in boxes…” | Guide text instead of passage |
| Placeholder “being extracted…” | Empty-looking exam |

**OCR:** run `npm run cambridge:ocr -- --pdf=… --start=N --end=M --label=…`. It
already emits correct reading order — it locates the real column gutter from
line geometry instead of cropping at `width/2`, so its `all.txt` carries no
`---COL---` markers and needs no de-interleaving. Then **rewrite** into clean
paragraphs; never paste a raw dump into JSON.

Read `report.json` beside `all.txt` before structuring anything. It lists, per
page, which engine won, what the two engines disagreed about, and which pages
failed verification — those pages are the ones to open the PDF and check by
hand. `document.gaps` naming a missing question number means the text is
genuinely missing it, not that the detector is fussy: on a Cambridge range that
is a page or a column that did not make it through.

Before shipping a book, run the two source checks:
`npm run cambridge:verify-content -- --books=N` (does the stored text appear in
the book at all — passages and stems should sit at 1.00 median) and
`npm run cambridge:verify-keys -- --book=… --pdf=… --pages=A-B` (do the stored
answers match the key printed in the PDF). A transcript far under 3000
characters is a paraphrase, not an audioscript, and its answers cannot be
trusted.

The old `ocr-stdin.mjs` / `ocr-test-pages.mjs` / `ocr-scan-pdf.mjs` are
deprecated and print a notice. Their `columns=1` default measured 9.7% on
reading order against known-good text; `cambridge:ocr` measured 98.9% on the
same pages.

### Word-bank summary boxes

```json
"choices": [ { "label": "A", "text": "story-telling" }, { "label": "B", "text": "confusing" } ]
```

Answers = **words**, not letters. Never `{ "label": "story-telling", "text": "story-telling" }`
(UI shows “story-telling — story-telling”). `normalize --write` re-letters these.

### Validate before seed

```bash
npm run cambridge:normalize -- --book=<id> --write
npm run cambridge:validate -- --book=<id>
```

Error codes that block seed: `passage_ocr_garbage`, `passage_guide_contamination`,
`choices_wordbank`, `choices_placeholder`, `passage_placeholder`, `thin_passage`,
`context_bare_blanks`, `context_empty`, `stub_prompt`, `mcq_options`,
`mcq_placeholder_options`, `choices_pool`, `items_count`, `audio`, …

### Listening bare blanks & stub stems (do not ship “empty listening”)

Repeated production failure: listening had 40 answer keys and mp3s, but groups
used bare `1_____\n2_____` contexts and prompts like `note 16` / `item 11`. The
app showed **no usable questions**.

Before seed, for every listening group:

1. Completion types → labeled book skeleton in `context` (see Completion-type groups).
2. Every `items[].prompt` is a real stem or blank label from the book.
3. MCQ/matching options/choices match the printed list.
4. `npm run cambridge:validate` reports 0 errors on those codes.

### Official Cambridge Academic books 1–19 (Desktop/tests)

Source: `/Users/avazbek/Desktop/tests/{1..19}/` (PDF + 16 MP3s).  
**One book at a time.** Known failure classes (see skill SKILL.md “Cambridge Academic 1–6”):

| Class | Fix |
|-------|-----|
| Incomplete R items / dups | Rebuild groups → continuous 1–40 (or authentic 38–42) |
| Bare L `1_____` + `Question N` | Labeled `context` + real stems + MCQ options |
| Image PDF (`pdftotext` empty) | `npm run cambridge:ocr` (triages + OCRs); page PNGs for labels |
| Dual-column / guide in paragraphs | Continuous prose only; strip task text |
| Early C1 41–42 L questions | Map to 1–40 or allow N∈38–42 in validate |

Reference rebuilt shapes: `cambridge-6/test-2.json`, `test-4.json`. Clean baselines: C6 T1/T3.

### Scanned multi-test reading packs (Lee Actual Tests class)

`lee-actual-rw` shipped with **wrong articles**, thin mid-book passages, incomplete
questions, and OCR that dropped section labels — while some tests still **passed
validate** on char count. Full rules live in
`.grok/skills/cambridge-import/SKILL.md` → **Production failures learned from
lee-actual-rw**. Hard rules:

| Rule | Why |
|------|-----|
| Title + first sentences must match **this** test’s PDF | Wrong-article exam looks “fine” but is unusable |
| OCR **every** test’s reading pages; rebuild T1…TN before seed | Early tests polished, last tests wrong |
| Confirm A–H / Section labels on **page PNGs** | Tesseract drops “Section B” / margin letters |
| Answer keys: upscale crop + **vision**, not raw key OCR | Tiny grids garble into nonsense |
| `paragraph.label` only short (`A`–`I`) | Longer labels render as bold UI headers |
| Years ≠ blanks (`2006_____` → fake Q2006) | `blanks.mjs` only numbers 1–40 |
| MCQ incomplete stems: `...` not `_____` | Radios become fill-ins |

User report “passages not matching / questions incomplete” → **full rebuild** of
that test’s passages + groups from OCR/PNGs + key vision; not a one-line patch.

---

## 5. Handling uncertainty

- Word you cannot read in the PDF: write `[UNCLEAR: best-guess]` inline.
- Field you cannot extract at all: set it to the literal string `"MISSING"`.
- Never invent content. A reviewer will `grep` for `MISSING` and `UNCLEAR` after.
- Ambiguous question type: pick the type whose standard instruction matches the
  book's printed instruction most closely. Last resort: `short_answer`.

---

## 6. Self-check before moving to the next test

After writing `test-<n>.json`, run these checks. Fix anything that fails before
proceeding.

```bash
node -e "
const t = JSON.parse(require('fs').readFileSync('src/data/cambridge/books/<bookId>/test-<n>.json','utf8'));
const r = t.reading.flatMap(p => p.groups).flatMap(g => g.items).length;
const l = t.listening.flatMap(s => s.groups).flatMap(g => g.items).length;
console.log({readingQs:r, listeningQs:l, writingTasks:t.writing.length, speakingParts:t.speaking.length});
"
```

Expected: `{ readingQs: 40, listeningQs: 40, writingTasks: 2, speakingParts: 3 }`.

If reading or listening ≠ 40, you dropped questions — re-extract.

Also grep for placeholders so the user knows what needs review:
```bash
grep -nE '"MISSING"|\[UNCLEAR:' src/data/cambridge/books/<bookId>/test-<n>.json | wc -l
```

### Answer-key cross-check (MANDATORY for every test)

The Cambridge answer-key page prints two columns: Part 1 + Part 3 on the
left, Part 2 + Part 4 on the right. Vision OCR has been observed to drop
entries silently from the left column (typically the first or third entry),
producing an off-by-one shift across an entire section. The bare count check
above (40 listening / 40 reading) doesn't catch this — a section with one
missing entry and one shifted entry still totals 40.

After extracting, you MUST cross-check by re-reading the printed answer-key
page against your JSON. Procedure:

1. **Find the answer-key page for this test.** It's a page near the back of
   the book titled "Listening and Reading answer keys" with a "TEST n" badge.
   If you already rendered pages via §4a, the file is at
   `/tmp/cambridge-extract/page-NN.png` for the page you identified.
   Otherwise render it at high DPI for clear reading:
   ```bash
   pdftoppm -png -r 350 -f <NN> -l <NN> "<book-pdf>" /tmp/answerkey
   ```

2. **Read the printed key column-by-column, top-to-bottom**, and compare
   each entry to the value in your JSON's `answerKey.listening` and
   `answerKey.reading`. Pay particular attention to:
   - Part 1 (Q1–10) and Part 3 (Q21–30) — the LEFT column. The shift bug
     hits here most often.
   - "X / Y" alternates in the printed key (e.g. "harbour / harbor",
     "third / 3rd", "11 / eleven"). These MUST be encoded as array values
     in the JSON: `"1": ["harbour", "harbor"]`. A single string here will
     mark perfectly valid user answers wrong at submit time.
   - "X & Y IN EITHER ORDER" pairs. Both question numbers in the pair get
     the same array value: `"21": ["B","D"], "22": ["B","D"]`.

3. **Spot-fix the JSON** for any mismatches you find. Re-run the count check
   from this section to confirm structural integrity, then re-run the
   cross-check until every single printed value matches the JSON.

4. **Report your cross-check** in the final summary (§7):
   - Either: "answer-key cross-checked against PDF page <NN> — clean."
   - Or: "answer-key cross-checked against PDF page <NN> — corrected N
     entries: <list of Q numbers with old → new>."

Do NOT skip this step. It is the single most error-prone part of the entire
extraction. A test with a wrong answer key is worse than no test at all —
students taking it will be marked wrong on questions they answered correctly,
which destroys trust in the platform.

---

## 7. Final report format

When you finish, print a summary like this and stop:

```
✓ cambridge-17/test-1.json   — 40R + 40L + 2W + 3S    (3 MISSING fields, 1 UNCLEAR)
✓ cambridge-17/test-2.json   — 40R + 40L + 2W + 3S    (clean)
✓ cambridge-17/test-3.json   — 40R + 40L + 2W + 3S    (clean)
⚠ cambridge-17/test-4.json   — 40R + 40L + 2W + 3S    (5 MISSING fields)
✓ public/cambridge/cambridge-17/test-1/  — 4 audio files placed
⚠ public/cambridge/cambridge-17/test-1/  — writing-task-1.png NOT placed (extract failed)

Next steps for human reviewer:
- grep -nE '"MISSING"|\[UNCLEAR:' src/data/cambridge/books/cambridge-17/test-*.json
- Manually extract writing-task-1.png from page 32 of the source PDF
```

That's the end of your run.

---

## 8. After extraction — push to Firestore

This app's source of truth is **Firebase Firestore**, not Supabase. Once the
JSON files exist under `src/data/cambridge/books/<bookId>/`, the user pushes
them to Firestore with the unified seed script:

```bash
# Push book + tests to the cambridge_books / cambridge_tests collections.
# Idempotent — keyed by bookId and <bookId>__test-<n>, safe to re-run.
npm run seed:firestore -- --only=cambridge
```

The app reads Cambridge content from those collections (see
`src/data/cambridge/queries.ts`), so after seeding, `/tests` lists the new
book and each exam page renders its passages / transcripts / prompts.

**Assets (audio + images).** Do NOT upload to any bucket. Audio MP3s live under
`public/cambridge/<bookId>/test-<n>/listening-section-<m>.mp3` and chart images
under the same folder. `.gitignore` excludes the MP3s; they are served locally
in dev and will be moved to a CDN/Storage before deploy. If audio for a test is
not available yet, still set each listening section's `audioUrl` to its expected
path — the player degrades gracefully when the file is missing.

**Scope note.** Reading is the priority (it also feeds the Cambridge drill
slices). If audio files for a book are not present, extract the reading,
writing and speaking content fully, and extract the listening **questions +
transcripts** with the expected `audioUrl` paths so listening can light up once
the MP3s are added.

You don't need to run the seed yourself unless the user asks. The expected
default is: extract content into the JSON files, report what's done, and stop.
