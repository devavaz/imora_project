# IELTS course generator — agy / Gemini CLI pipeline

Generate IELTS Academic **courses** (15-lesson structures) and **lesson bodies**
(800–1000-word MDX) with **`agy`** (antigravity-cli) by default, grounded in a
pinned facts contract and fact-checked by a verification pass. Goal: **detailed,
genuinely useful, factually correct lessons in a warm-coach teacher voice — no
hallucination, no filler, and not formulaic.**

The files under `src/data/courses/` are the authoring source of truth. **Neon is
what the app reads** (`curriculum/ielts` + `lessons/<skill>__<course>__<lesson>`),
so nothing ships until step 5 below; the Firestore copies the generators write
are a fallback only.

**Pilot course:** `start` / `ielts-101` (**IELTS 101**) — whole-exam beginner
path under the Start here skill. Do not mass-regenerate the other ~270 lessons
unless asked.

**Uzbek courses:**
- `start` / `til-organish-metodikasi` (**Til o'rganish fani**) — the evidence-based
  science of language learning, grounded in `briefs/til-organish-metodikasi.md`.
- `start` / `eng-yaxshi-kitoblar` (**Eng yaxshi kitoblar: til va o'rganish**) —
  20 lessons, one famous book each (Adler, Krashen, Nation, Make It Stick, Peak,
  Atomic Habits…), grounded in the per-lesson dossiers under
  `briefs/eng-yaxshi-kitoblar/`.
- `start` / `aniq-fikrlash` (**Aniq fikrlash: dalilga asoslangan fikrlash**) —
  20 lessons, one reasoning mechanism each (base rates, anchoring, regression to
  the mean, survivorship, forecasting…), grounded in the per-lesson dossiers
  under `briefs/aniq-fikrlash/`. Every lesson must carry the effect's
  **replication status**, not just its famous experiment — that requirement is
  what separates it from a bias listicle, and it is enforced by the contract.
- `start` / `tafakkur-tarzi` (**Tafakkur tarzi: o'zgarish ilmi**) — 20 lessons,
  one mechanism of personal change each (personality plasticity, growth mindset,
  self-efficacy, implementation intentions, habits, ego depletion, deliberate
  practice, self-compassion, grit, belonging, meaning…), grounded in the
  per-lesson dossiers under `briefs/tafakkur-tarzi/`. Like `aniq-fikrlash` it
  requires the **replication status** in every lesson — this literature is the
  one the replication crisis hit hardest (ego depletion d = 0.04 in Hagger's RRR,
  grit ≈ conscientiousness in Credé, growth mindset down to d ≈ 0.1 in Yeager's
  NSLM), so a lesson that teaches the bestseller version is simply wrong. It also
  carries its own 20-shape bank in `lesson-style.mjs`.

  `courses:numbers` over this course reports ~16 false positives: it reads
  capitalised IELTS vocabulary (Writing, Task, Band, Reading, Academic, Compare)
  as researcher names, so study-plan minutes and Task 2 word counts near those
  words look like unsourced study figures. Read the flagged sentence before
  changing anything — on the first run only two of eighteen were real.

**Non-IELTS subject course:**
- `software` / `software-engineering` (**Software Engineering: amaliy kurs**) — 20 lessons, a
  university software-engineering syllabus in Uzbek, grounded in the per-lesson dossiers under
  `briefs/software-engineering/`. It is the first course with `"subject"` set, and the first
  section marked `"internal"`. See *Subject courses* and *Internal sections* below.

See *Non-English courses* below before touching either.

---

## The pipeline (in order)

```bash
# 1. Design one new 15-lesson course for a skill (web-grounded, de-duped)
npm run courses:add -- <start|listening|reading|writing|speaking> ["theme hint"]

# Example — IELTS 101 under Start here:
npm run courses:add -- start "IELTS 101 — beginner whole-exam overview; slug ielts-101; title exactly IELTS 101"

# 1b. Research the per-lesson dossiers of a directory-brief course (resumable)
npm run courses:dossiers -- start aniq-fikrlash
npm run courses:dossiers -- start aniq-fikrlash --only=bazaviy-daraja --force

# 2. Write the MDX body for every lesson missing one (resumable)
npm run courses:gen

# Optional: only one skill/course
npm run courses:gen -- start ielts-101

# 2b. Turn a FINISHED English course into Uzbek (see "Localizing a finished course")
node scripts/courses/localize-lessons.mjs listening
node scripts/courses/localize-lessons.mjs reading academic-reading-accelerator
node scripts/courses/localize-lessons.mjs --shard=1/4     # one of four concurrent shards
node scripts/courses/localize-lessons.mjs --dry-run

# 3. Fact-check every lesson, auto-fixing factual errors (report to verify-report.json)
npm run courses:verify -- start ielts-101
# or  npm run courses:verify:dry

# 4. Static-check the MDX (unclosed tags, unknown components, braces, LaTeX)
npm run courses:validate -- start ielts-101

# 4b. Brief-grounded courses: every study-attached number must trace to a dossier
npm run courses:numbers -- start aniq-fikrlash

# 4c. Author each lesson's knowledge check from its own finished body (resumable)
npm run courses:quizzes -- start aniq-fikrlash
npm run courses:quizzes -- --merge-only        # re-fold quizzes/*.json → curriculum.json

# 5. Publish to Neon — what the app actually reads
npm run courses:publish            # curriculum + every changed lesson body
npm run seed:curriculum -- --dry-run
```

**Steps 4 and 5 are not optional.** `pushCurriculum` / `pushLesson` inside the
generators write the *Firestore* copy, which is fallback only: `/courses` reads
`curriculum/ielts` and each lesson body from **Neon** via `src/lib/db`. A course
that is generated but never published simply does not exist in the app.

Default CLI is **`agy`** (`COURSES_CLI=agy`). To use Gemini instead:

```bash
COURSES_CLI=gemini npm run courses:add -- writing "some theme"
```

`agy` runs as `agy -p "…" --dangerously-skip-permissions`. Gemini runs as
`gemini -y --skip-trust -p "…"`. No `GEMINI_API_KEY` for generation (that key is
only for runtime AI grading).

---

## Files

| File | Role |
|---|---|
| `scripts/courses/add-course.mjs` | Designs one course → `curriculum.json` + Firestore `curriculum/ielts` |
| `scripts/courses/gen-lessons.mjs` | Writes lesson MDX → `src/data/courses/lessons/<skill>/<course>/<lesson>.mdx` + Firestore `lessons` |
| `scripts/courses/verify-lessons.mjs` | Fact-checks + auto-fixes lessons; writes `verify-report.json` |
| `scripts/courses/cli.mjs` | Shared `runCoursesCli` — `agy` (default) or `gemini` via `COURSES_CLI` |
| `scripts/courses/ielts-facts.mjs` | **Ground truth** — `IELTS_FACTS` + `ACCURACY_RULES`, injected into every prompt |
| `scripts/courses/lesson-style.mjs` | `VOICE` + `LESSON_SHAPES` (14) + `EXAMPLE_DOMAINS` + `VARIETY_RULES` |
| `scripts/courses/course-lang.mjs` | Per-course `lang` + research-`brief` grounding blocks |
| `scripts/courses/subjects.mjs` | Per-course `subject` — swaps the whole factual contract off IELTS |
| `scripts/courses/localize-lessons.mjs` | Translates a FINISHED English course into Uzbek (see below) |
| `scripts/courses/uz-transfer.mjs` | Uzbek-L1 → English transfer errors, scoped per skill |
| `scripts/courses/proof-uz-lessons.mjs` | Uzbek orthography-only pass, gated against rewrites |
| `scripts/courses/briefs/*.md` | Research briefs — a course's own evidence contract |
| `scripts/courses/briefs/<course>/` | Per-lesson brief directory: `_contract.md` + one dossier per lesson slug |
| `scripts/courses/gen-dossiers.mjs` | Researches one dossier per lesson into a brief directory (web-grounded, resumable) |
| `scripts/courses/check-numbers.mjs` | Flags numbers a lesson attaches to a study that its dossier does not support |
| `scripts/courses/gen-quizzes.mjs` | Authors each lesson's knowledge check → `src/data/courses/quizzes/` + `curriculum.json` |
| `scripts/courses/gen-sources.mjs` | Lifts each lesson's citations out of its dossier → `src/data/courses/sources/` |
| `scripts/courses/lesson-clean.mjs` | `cleanLessonBody` — strips generator commentary **and** LaTeX |
| `scripts/courses/validate-lessons.mjs` | Static MDX check (run before publishing) |
| `scripts/courses/seed-curriculum.mjs` | curriculum.json → Neon `curriculum/ielts` |
| `scripts/courses/seed-lessons.mjs` | lesson MDX → Neon `lessons` |

---

## How accuracy is enforced (anti-hallucination)

The real risk in AI IELTS content isn't *staleness* — it's **confident
fabrication** (wrong timings, invented band thresholds, fake "examiners always…"
rules, made-up stats, sample answers passed off as official). Three layers guard
against it:

1. **Pinned facts contract** (`IELTS_FACTS`) — the settled IELTS Academic facts
   (format, timings, /40 scoring, word counts, the four criteria per skill, 0–9
   in half-bands) are handed to the model as ground truth in every prompt. It must
   *use* them, not recall them.
2. **Fabrication bans** (`ACCURACY_RULES`) — no invented stats, no fake quotes,
   no exact raw→band tables (those aren't a fixed public table — never state
   "30/40 = Band 7" as a rule), no guarantees; separate fact from advice; label
   sample answers as illustrative; omit anything unverifiable; British spelling;
   plus a final self-check pass inside the generation prompt.
3. **Verification pass** (`verify-lessons.mjs`) — re-reads each finished lesson
   as a skeptical examiner and **corrects only factual errors**, preserving
   wording/structure/length so it doesn't flatten the variety.

**Editing the facts:** `ielts-facts.mjs` is the one place to fix or update IELTS
facts — it propagates to generation *and* verification. Keep it accurate and
conservative; an error there infects every lesson.

---

## Non-English courses + research briefs

A course object in `curriculum.json` may carry two extra fields:

```json
{ "slug": "til-organish-metodikasi", "lang": "uz", "brief": "til-organish-metodikasi.md" }
```

- **`lang`** — the whole course (titles, summaries, every lesson body) is written
  in that language. Directives live in `course-lang.mjs`; `uz` is Uzbek Latin.
  Slugs stay ASCII kebab-case, and researcher/exam names keep their spelling.
- **`brief`** — a file **or a directory** under `scripts/courses/briefs/`. This is
  the course's own ground truth *in addition to* `IELTS_FACTS`: a compiled evidence
  base plus a teaching contract for that course. The generator must teach from it,
  name the researcher and year, and present anything marked CONTESTED as contested.
- **`words`** — per-lesson word range for `gen-lessons.mjs` (default `800-1000`).
  A book-per-lesson course needs more room; `eng-yaxshi-kitoblar` uses `1100-1400`.

### File brief vs. directory brief

A **file** brief is one evidence base shared by every lesson — right when the whole
course teaches one body of research.

A **directory** brief splits it:

```
briefs/eng-yaxshi-kitoblar/
  _contract.md              # course-wide: what the course is, the honesty rules, the lesson↔book map
  krashen-tushunarli-input.md   # ONE lesson's dossier, named for its lesson slug
  nation-tort-strand.md
  …
```

Dossiers are written either by hand (as `eng-yaxshi-kitoblar`'s were) or by
`npm run courses:dossiers -- <skill> <course>`, which runs one web-grounded
research pass per lesson into `<slug>.md`. Its output contract is deliberately
strict in two places: a **section 9** listing every number with its source and a
**section 10** of UNVERIFIED claims and folklore. Any figure absent from section
9 must not appear anywhere in the dossier — without that rule an unsourced
percentage drifts into a prose section and the writer, quite reasonably, teaches
it as fact. Budget with `COURSES_DOSSIER_TIMEOUT_MS` (default 600s; research
browses before it drafts).

A generated lesson does not usually invent a study — it sharpens a number inside
a real one (a sample of 144 written as 120, a range of -0.33..-0.44 narrowed to
-0.38..-0.42). Prose reads identically either way, so `courses:numbers` checks
figures **in context**: for each researcher named in a lesson sentence, every
number in that sentence must appear near that study in the dossier, anchored on
the cited year where there is one. Checking whether a number appears *anywhere*
in the dossier is worthless — a 2,000-word dossier contains nearly every
two-digit number by accident.

Re-running `--force` over an existing dossier can legitimately change its facts:
a second research pass may cite a different paper by the same author in the same
year, with a different sample and different results. Neither dossier is wrong,
but a lesson written against the old one is. Regenerate the lesson too, or do not
force the dossier.

`briefBlock()` reads `_contract.md`; `lessonBriefBlock(brief, lessonSlug)` adds
`<lesson-slug>.md`. Both generation and verification get the pair, so the
fact-checker sees the same evidence the writer did — otherwise it "corrects"
correct book facts back towards its own recollection.

Why split at all: twenty book dossiers is ~300KB. Pushed through every prompt the
model reads all of it to write 1,200 words, blows the CLI timeout, and blurs the
books together because they all sit in the same context. A lesson missing its
dossier file is not an error — it just falls back to the contract alone.

Both are set once, at design time, and are then read automatically by
`gen-lessons.mjs` and `verify-lessons.mjs` — so a regeneration or a fact-check
never silently drifts back into English:

```bash
npm run courses:add -- start "theme…" \
  --slug=til-organish-metodikasi --title="Til o'rganish metodikasi" \
  --lang=uz --brief=til-organish-metodikasi.md
COURSES_TIMEOUT_MS=420000 npm run courses:gen -- start til-organish-metodikasi

# 20 lessons, longer bodies, per-lesson dossiers:
npm run courses:add -- start "theme…" --slug=eng-yaxshi-kitoblar \
  --lessons=20 --words=1100-1400 --lang=uz --brief=eng-yaxshi-kitoblar
COURSES_TIMEOUT_MS=540000 npm run courses:gen -- start eng-yaxshi-kitoblar
```

`--lessons` accepts 8–20 (default 15).

`COURSES_TIMEOUT_MS` raises the per-lesson CLI budget (default 180s) — a lesson
grounded in a 25KB brief needs it.

### Localizing a course that is already written

Setting `lang: "uz"` and re-running `courses:gen` does **nothing** to a finished
course: the generator skips any `.mdx` over 300 bytes. Deleting the bodies first
does work, but it re-rolls the lesson rather than translating it, and it throws
away content that has already been through `courses:verify`. Measured on the five
`writing` courses that were converted that way, the Uzbek bodies came back at
**68–101%** of the English character count (mean ~86%) — the worst case lost a
third of its teaching.

`scripts/courses/localize-lessons.mjs` translates instead. It hands the model the
finished English lesson and asks for the same lesson in Uzbek, holding three
things that regeneration does not:

- **The English stays English.** Model paragraphs, sample answers, audio
  transcripts, option texts and band-descriptor wording are what the candidate
  actually reads on exam day; translating a model Task 2 paragraph destroys the
  only thing it was for. Uzbek carries the teaching *around* the English.
- **It may not shrink.** A character-count floor (`COURSES_LENGTH_FLOOR`, default
  0.92), re-asked once when missed. Over the 195-lesson run every lesson grew:
  min 114%, median 129%, max 151%.
- **It teaches an Uzbek-L1 contrast** where the topic admits one — see
  `uz-transfer.mjs`. Roughly half of lessons carry one; the prompt forbids
  forcing an irrelevant contrast in, which is why it is not all of them.

Resumable (already-Uzbek bodies are skipped) and shardable via `--shard=i/n` —
one lesson is one file, so shards never contend.

Four gates re-ask the model once, then fail the lesson and leave the English in
place rather than shipping something broken: a surviving code fence, Cyrillic, a
body under the length floor, and output that still scores as English. Two more
were added after the first pilot produced them:

- **`<Flow>` / `<Step>` left in English.** These are instructions to the reader,
  not exam material, so they belong in Uzbek — the model over-applies the
  "keep exam material English" rule to them. Parenthesised glosses are stripped
  before the check, or `"Dastlabki langar (The Anchor)"` trips it.
- **Renaming the exam.** The pilot rewrote the source's "Part 2 or Part 3" into
  "Section 2 yoki Section 3" — a factual regression invented by the translation.
  IELTS Listening has four *Parts* (`IELTS_FACTS`), so the output may not
  introduce "Section N" where the source never used it.

Language detection is an absolute Uzbek-function-word count, not a ratio. Over
the 342-lesson corpus the populations do not overlap: every English body scores
**exactly 0**, every Uzbek body scores **≥25**. A ratio test misfiled seven real
Uzbek lessons as English purely because they carry long English model paragraphs
— precisely the shape this script produces.

`--force` re-localizes, but it reads the source from disk, so over an
already-Uzbek lesson it would translate a translation. It refuses, and tells you
to restore the English body (`git checkout -- <file>`) first.

### Proofreading Uzbek prose

`scripts/courses/proof-uz-lessons.mjs` fixes Uzbek **spelling only** — no
spellchecker here ships an Uzbek Latin dictionary, so it is a model pass, and a
model asked to "improve" a lesson rewrites the teaching. The contract is
therefore inverted: the prompt lists what may change (misspelled words, `o'`/`g'`
apostrophes, stray Cyrillic) and forbids all else, and the output is gated on
evidence rather than trust — length drift over `PROOF_MAX_DRIFT` (default 2%),
any change to heading/component/table/list counts or `<Figure src>`, any altered
English span, or introduced Cyrillic leaves the original untouched.

```bash
node scripts/courses/proof-uz-lessons.mjs --diff-only   # print fixes, write nothing
node scripts/courses/proof-uz-lessons.mjs --shard=1/4
```

**The English-span guard cannot assume ASCII means English.** Uzbek Latin is
written in the same ASCII letters, so a "run of ASCII words" test matched 45
spans in one lesson, nearly all Uzbek — a guard like that rejects every genuine
fix, because the misspelled word always sits inside one of its own protected
spans. A span counts as English only when it carries at least two English
function words and none of Uzbek's; the `o'`/`g'` digraphs settle most cases
alone, since no English word contains them. On that same lesson the corrected
guard protects 7 spans, all real exam material.

**Quizzes must be re-authored afterwards.** `gen-quizzes.mjs` writes each quiz
from its lesson body alone, so a quiz authored against the English body both
reads as English and tests text the lesson no longer contains:
`npm run courses:quizzes -- <skill> <course> --force`.

### LaTeX is a hard failure, not a typo

Briefs are academic markdown, so a model will happily copy `$d = 0.50\text{--}0.80$`
into a lesson. MDX parses `{` as the start of a JS expression, so that one span
throws at render time and the lesson 500s. `cleanLessonBody` flattens maths on
every write path (generate, verify, seed) and `courses:validate` fails the build
if any survives. Keep briefs LaTeX-free too.

## Knowledge checks

Every lesson closes with a four-question knowledge check, rendered in the
lesson's right-hand pane and **required to finish the lesson** — `LessonShell`
disables the complete button until the reader answers it. It is authored *after*
the body, by `gen-quizzes.mjs`, from that lesson's finished MDX and nothing else:
the body is the only source the prompt is allowed to test, so a quiz cannot
introduce a fact the lesson never taught.

The bar is not "four questions about this topic" — it is **a reader who skipped
the body cannot pass**. A question a competent IELTS candidate answers cold
trains nothing and quietly makes the gate meaningless, so the prompt pushes
towards the lesson's own distinctions, traps and cited studies, with the
lesson's own named mistakes as distractors.

Three things the generator enforces that a prompt alone does not:

- **Language follows the course.** An Uzbek course gets an Uzbek quiz. A model
  handed an Uzbek body still drifts into English on the JSON tail, so a `uz`
  course whose quiz does not read as Uzbek is rejected and re-asked.
- **The correct option is shuffled.** Models park the answer in slot A far more
  often than chance, and a reader spots that long before they spot the teaching.
  Each quiz is permuted on a seed derived from `skill/course/lesson`, so the
  shuffle is stable — a re-merge must never reshuffle answers under a reader
  mid-course.
- **No meta-references.** "According to the lesson…" tests whether someone
  remembers a document, not whether they understood the mechanism. Rejected.

**Why quizzes live in two places.** Each is written to
`src/data/courses/quizzes/<skill>/<course>/<lesson>.json` and *also* folded into
`curriculum.json`, which is what ships to Neon and what the page reads as
`lesson.quiz`. The per-lesson file is what makes the job shardable: 342 lessons
at ~1 CLI minute each is a working day sequentially, and shards that each wrote
`curriculum.json` directly would have the last one to finish silently drop
everything the others authored. Every run re-merges the whole directory at the
end, and `src/data/courses/quizzes.test.ts` fails if the two copies drift —
only the `curriculum.json` copy is ever served, so drift is invisible in the app.

## Voice + variety

- **`VOICE`** — warm coach: direct, slightly opinionated, trap nicknames OK, no
  emoji/hype, British spelling.
- **Shapes + domains** — `gen-lessons.mjs` rotates structural blueprints and 12
  example domains so consecutive lessons don't feel stamped. Shapes rotate
  **within** a course, so a course whose bank is at least as long as its lesson
  list uses each shape exactly once.
- **Per-course shape banks** — `COURSE_SHAPES` in `lesson-style.mjs`, keyed by
  course slug. The default `LESSON_SHAPES` are written for exam-technique courses
  ("descriptor-backwards", "examiner's eye"); a course on another subject has to
  bend every one of them, and bent shapes converge — which is how twenty lessons
  end up reading like one lesson twenty times. `eng-yaxshi-kitoblar` and
  `aniq-fikrlash` each ship their own bank of 20.
- Verification must **not** rewrite for style.

---

## Lesson components (and only these)

Lessons render through `src/components/lesson/blocks.tsx`. Generators may use
ONLY: `<Callout type="tip|note|warning|example">`, `<Flow steps="A|B|C" />`,
`<Steps><Step>…</Step></Steps>`, `<Compare><Do>…</Do><Dont>…</Dont></Compare>`,
`<BandScale band="7" />`, `<KeyTerm>…</KeyTerm>`,
`<Figure src="…" alt="…" caption="…" />` (self-closing; original teaching images
under `public/courses/…`, matched via `public/courses/writing/task-1/manifest.json`).
Always closed; no other HTML; **no code fences anywhere** (models like to draw ASCII
boxes — use a table or `<Flow>` instead); `<Step>`/`<Do>`/`<Dont>`/`<Callout>` hold a
single one-line paragraph, never a bullet list; avoid stray `<`/`>` outside components.
`courses:validate` fails on all of these.

---

## Rules

- **No visible citations** — grounding/verification happen during generation, but
  lessons ship clean (no "Sources" footer). For brief-grounded courses the
  citations are shown *beside* the prose instead: `npm run courses:sources --
  <skill> <course>` lifts them out of each dossier into
  `src/data/courses/sources/<skill>__<course>.json`, and the lesson shell renders
  them in a provenance modal (`LessonProvenance.tsx`) behind a "Manbalar" button.
  **The generator writes the JSON but does not wire it up.** `src/data/courses/sources.ts`
  is a hand-maintained map of static imports; a course missing from it resolves to
  an empty list, `LessonShell` hides the button behind `sources.length > 0`, and
  every lesson of that course ships with no provenance at all — silently, since
  nothing fails. Add the import and the `REGISTRY` entry by hand after generating.
  Being a *build-time* import, it also differs from the lesson bodies: the button
  does not appear on the live site until the web app is redeployed, even though
  `courses:publish` has already made the prose live from Neon.
  Two traps, both hit in the first run: a source title the model *paraphrases* is
  a fabricated reference, so any title not present in the dossier is recovered
  from it or dropped — and a dossier frequently cites a study by author and year
  with **no** title, so requiring one silently discards most of the list.
- **Resumable** — `gen-lessons.mjs` skips lessons whose `.mdx` already exists
  (>300 bytes). `verify-lessons.mjs` is idempotent (a clean lesson is left
  byte-for-byte unchanged).
- **Do NOT mass-regenerate** the existing skill courses unless asked. New courses
  (including IELTS 101) get the full treatment automatically.
- **Scope a verify/gen run** with `npm run courses:gen -- <skill> [courseSlug]` or
  `npm run courses:verify -- <skill> [courseSlug]`.
- Everything syncs to Firestore on write; no separate seed step for courses.


---

## Subject courses (non-IELTS)

Every prompt in this pipeline used to open with `IELTS_FACTS` + `ACCURACY_RULES`, because every
course was an IELTS course. A course may now declare a subject:

```json
{ "slug": "software-engineering", "subject": "software-engineering", "lang": "uz",
  "brief": "software-engineering", "words": "1000-1300" }
```

`scripts/courses/subjects.mjs` holds one entry per subject, and that entry **replaces** — not
supplements — five things: the writer persona, the pinned ground truth, the grounding
instruction, the fabrication bans, and the teacher voice. It also supplies the dossier section
list for `courses:dossiers`, the fact-checker's persona for `courses:verify`, and the quiz
author's persona for `courses:quizzes`. All four scripts read it; a course with no `subject`
takes the IELTS path and nothing about it changes.

**Why a swap rather than an addition.** Handing a software-engineering lesson the IELTS band
descriptors does not merely waste context, it bends the lesson: the pilot run, before this
file existed, produced a UML lesson that closed with a paragraph on describing a class diagram
in Speaking Part 2. `<BandScale>` is also withheld from a subject course for the same reason —
it is an IELTS component and a model handed it will find an excuse to use it.

**The ground truth is where the value is.** A model gets software-engineering history *nearly*
right from memory, which is the dangerous kind of wrong: Royce cited as the inventor of
waterfall (his 1970 paper called the single-pass model "risky and invites failure"), Conway's
law quoted with no source, Brooks' law stated as if adding people always slows a project, the
pre-2020 Scrum Guide taught as current. `SOFTWARE_FACTS` pins those, and pinning them costs one
paragraph per prompt against a class of error that a fact-checker sharing the same memory will
not catch.

The dossier section list is swapped for the same reason. The default asks for a landmark
experiment, effect sizes and replication status — the evidence shape of a psychology topic. An
architecture practice has a different one: an origin paper, real systems that use it, documented
incidents, whatever empirical work exists (this field has far less than it claims), and the live
practitioner disagreement.

---

## Internal sections (unpublished courses)

A skill in `curriculum.json` may carry `"internal": true`. `seed-curriculum.mjs` then splits on
it: internal sections go to the Neon doc **`curriculum/internal`**, everything else to
**`curriculum/ielts`** as before.

That split *is* the access control. `curriculum/ielts` is what the public
`/api/curriculum` reads, so a section held back cannot leak through it by somebody
forgetting one `if`. The only reader of
the second document is `getViewerSections()` / `getViewerCurriculumIndex()` in
`src/data/courses/ielts-curriculum.server.ts`, which merge it in for an **admin session only**
(`isAdminUser`, the custom claim — see `src/lib/admin.ts`).

Consequences worth knowing before marking a section internal:

- Every `/courses` route and curriculum API must call the `getViewer*` loaders, not
  `getSections` / `getCurriculumIndex`. The plain ones are the cached content reads and are
  deliberately not auth-aware — a cache keyed on content must not vary by viewer.
- `/api/curriculum` sends `private, no-store` when the caller is an admin. Without that the
  CDN would cache one admin response and hand the unpublished course to everyone.
- The skill and course pages become `force-dynamic`, since they now read the session cookie.
- An internal course is not in the free-course set (that set is built from the *published*
  curriculum), so `canAccessCourse` has an admin branch — otherwise an admin previewing their
  own draft hits the Pro paywall on it.
- The `/courses` tab for an internal section is derived from the sections the server actually
  served (`s.internal && !SKILL_ORDER.includes(s.key)`), not from a second admin check. The
  section's presence in the payload *is* the permission.
- Sitemap and SEO need nothing: `src/app/sitemap.ts` lists skills by hand, and an internal
  lesson `notFound()`s for an anonymous crawler.

To publish one for real: delete the `"internal": true` line, add the skill to `SKILL_ORDER` and
to the sitemap list, run `npm run courses:publish`, and delete the now-stale
`curriculum/internal` document.


---

## Three things that make `agy` look like it hung (all measured on this course)

`runCoursesCli` discards the CLI's stderr, so a prompt that sends `agy` into an
unbounded loop looks exactly like a slow one: the node timeout fires, the lesson
is logged `FAILED: ETIMEDOUT`, and nothing says why. All three causes below were
found by dumping the exact prompt (`COURSES_DOSSIER_DUMP=<dir>`) and running it
by hand.

**0. It answers and then never exits.** This is the big one, and it is not a
hang at all. On some prompts agy streams a complete answer and simply does not
terminate. Under `execFileSync` that is indistinguishable from a wedge: the
timeout fires, the child is killed, and the finished answer is discarded with
it. It cost seven of this course's twenty dossiers, each "failing" three times
against budgets of up to 25 minutes while having produced a perfect 16KB dossier
inside the first minute — the evidence was a hung process whose redirected
stdout file was already complete. `runCoursesCli` therefore judges completion on
the **output** rather than the process: agy runs in the background writing to a
file, and once that file has stopped growing for `COURSES_CLI_SETTLE_S` (default
20) the child is killed and the text returned. Silence at zero bytes never
counts — that is the browsing phase, which legitimately runs for minutes.

**1. `--add-dir` on this repo.** It used to be passed unconditionally. `agy`
indexes the directory before answering, and on a tree with `node_modules`,
`.next` and 13MB of Cambridge JSON it does not finish: the same dossier prompt
returned in 49s without it and timed out at 5m30 with it, on 17 of 20 lessons.
Nothing in this pipeline needs the workspace — every prompt already carries its
brief, dossier and lesson body inline — so `runCoursesCli` now defaults
`workspace: false` and only adds the flag when a caller asks for it.

**2. The opening line is a browsing budget.** The default dossier prompt opens by
enumerating six kinds of source to visit ("Wikipedia for orientation, then the
primary sources — the original papers, the journals, meta-analyses, replication
reports, the researchers' own pages, reputable encyclopaedias"). `agy` reads that
as a list of things to actually go and fetch. Replacing it with two sentences
("Research assistant task: compile an evidence dossier. Browse the web and verify
everything; prefer primary sources.") returned a **longer** dossier in 27 to 60
seconds, reproducibly, with the rest of the prompt byte-identical. Careful
rewrites that kept the enumerated shape — or that said "verify every fact" — kept
timing out, also reproducibly. `subjects.mjs` therefore owns this line per
subject (`research`).

Neither of these is fully deterministic across topics: research time still varies
with the subject, from 27s for requirements engineering to over nine minutes for
the security lesson, which browses OWASP, STRIDE, Heartbleed and Equifax. Budget
`COURSES_DOSSIER_TIMEOUT_MS` generously and lean on the fact that the script is
resumable — repeated passes over the same course cost nothing for the dossiers
already on disk.
