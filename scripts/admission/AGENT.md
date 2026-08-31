# Admission package generator — agy / Gemini CLI pipeline

Generate **admission package lessons** (evidence-grounded, Uzbek, block JSON)
with **`agy`** (antigravity-cli) by default, from one research dossier per
lesson. Goal: **a school leaver can make the university decision on official
data instead of an agent's pitch — and can check every figure themselves.**

This is a sibling of `scripts/courses/`, not a flag on it. It shares only
`courses/cli.mjs` (so `COURSES_CLI=gemini` switches both) and `lesson-clean.mjs`.

**Live packages:**
- `foundation` — *Tanlashdan oldin*, 15 lessons on **how to choose a
  university**, at `/admission/packages/foundation`.
- `italy` — *Italiyada o’qish*, 10 lessons on **how to apply to Italy**, at
  `/admission/packages/italy`. The template for the five remaining country
  tracks.

A country track is not the primer with a flag on it. Foundation teaches the
decision; a country track teaches an application system — four bodies that do
not talk to each other (university, region, consulate, questura) and a calendar
that does not move. `plan.premise` is what carries that difference into the
prompts; without it the writer is told to teach "how to choose" while holding a
dossier about the permesso di soggiorno, and writes neither.

---

## Why this is not the courses pipeline

| | courses | admission |
|---|---|---|
| body format | MDX → Neon `lessons` | block JSON → static import |
| catalogue | `curriculum.json` → Neon | `packages.tsx` (ships with the build) |
| publish step | `npm run courses:publish` | none — a build is the publish |
| dossier is about | a study and its replication record | **where the number lives** |
| ships with | a knowledge check | note pad (no quiz surface) |

An admission lesson has no Neon row and no MDX. It is
`AdmissionLessonBlock[]` — a closed union rendered by a total switch in
`components/admission/LessonBody.tsx`. That is why the pipeline ends at
`admission:index` and not at a seed.

---

## The pipeline (in order)

```bash
# 1. Research one dossier per lesson (web-grounded, resumable, shardable)
npm run admission:dossiers                      # all 15
npm run admission:dossiers -- foundation --shard=1/5
npm run admission:dossiers -- foundation --only=country-tradeoffs --force

# 2. Write the lesson bodies (resumable, shardable)
npm run admission:gen -- foundation --shard=1/5

# 3. Lift each lesson's citations out of its dossier
npm run admission:sources -- foundation

# 4. Fold the per-lesson JSON into the typed barrel packages.tsx imports
npm run admission:index -- foundation

# 5. Check what shipped
npm run admission:validate -- foundation        # structure, language, sources
npm run admission:numbers -- foundation         # figures traced to the dossier
```

Steps 1 and 2 run five shards concurrently without contention: one lesson is one
file. The whole 15-lesson package researches in ~8 minutes and writes in ~4.

**Step 3 is the exception — run it single-threaded.** Every lesson's citations
land in one `sources/<pkg>.json`, so two concurrent runs each read the file at
startup and each write back only their own slice; the second to finish silently
discards the first's work. It takes about five minutes sequentially.

`npm run admission:build` runs 4 + 5 together — the two steps that must not be
forgotten, because the barrel is what the app reads.

Timeouts: `ADMISSION_DOSSIER_TIMEOUT_MS` (default 900s — research browses a dozen
government portals first), `ADMISSION_TIMEOUT_MS` (600s),
`ADMISSION_SOURCES_TIMEOUT_MS` (300s).

---

## Files

| File | Role |
|---|---|
| `plan/<pkg>.json` | **The spine** — lesson order, slugs, titles, summaries, minutes, each lesson's `shape` / `domain` / `must`, and the package's `premise` |
| `briefs/<pkg>/_contract.md` | The package's teaching + honesty contract, injected into every prompt |
| `briefs/<pkg>/<slug>.md` | One lesson's evidence dossier |
| `plan.mjs` | Shared plumbing — plan loading, sharding, `BLOCK_KINDS` |
| `gen-dossiers.mjs` | Researches one dossier per lesson (web-grounded) |
| `gen-lessons.mjs` | Writes the block JSON from the dossier, with a re-ask gate |
| `lesson-check.mjs` | `checkBlocks` — the one structural contract, used by generation *and* validation |
| `gen-sources.mjs` | Lifts citations out of each dossier, verified back against it |
| `build-index.mjs` | Per-lesson JSON → `src/data/admission/lessons/<pkg>.ts` |
| `validate.mjs` | Static check over everything on disk |
| `check-numbers.mjs` | Flags figures a lesson attaches to a source its dossier does not support |

The plan is the **only** source of slug, title, summary and minutes. The JSON
files hold blocks and nothing else, so a title is never declared twice.

---

## How accuracy is enforced

The risk in AI admission content is not staleness — it is **a confident wrong
number that costs a reader a year of their life**. A fabricated visa rule or an
invented minimum-funds figure is not a typo. Four layers:

1. **The dossier is the only permitted source.** `gen-lessons.mjs` hands the
   model one dossier and forbids everything else, including its own recollection.
   Anything the dossier lists under UNVERIFIED may not appear at all.
2. **The dossier's own contract.** Section 9 lists every number with its source
   and reference year; a figure absent from section 9 must not appear anywhere in
   the dossier. Without that rule an unsourced percentage drifts into a prose
   section and the writer, quite reasonably, teaches it as fact.
3. **`checkBlocks` gates generation**, and re-asks once with the specific
   complaint before failing the lesson. Nothing broken is written to disk.
4. **`check-numbers.mjs` traces figures in context.** For each sentence naming a
   source the dossier knows, every number in that sentence must appear near that
   source's mention. Checking whether a number appears *anywhere* in a 3,000-word
   dossier is worthless — such a dossier contains nearly every two- and
   four-digit number by accident.

### Teach the lookup, not just the number

Every figure in this package rots: tuition changes each intake, visa rules change
mid-year, scholarship counts change annually. So the dossier's most valuable
section is **(2) WHERE THE NUMBER LIVES** — the register, the URL, and what the
field is *called* on that page. A lesson that only states a number leaves the
reader helpless the day it changes.

This is also why `LessonSource.url` exists and why the admission provenance modal
renders it as a link: the reader is meant to open the register and check whether
the figure has already expired.

### Four guards that were wrong on the first run

Each of these rejected — or accused — correct work, and each fix is why the
current numbers can be trusted.

- **The guarantee check matched its own cure.** A regex for any form of
  *kafolat* near *qabul* / *viza* rejected four correct lessons, because the
  sentence the contract most wants is *"hech kim qabulni kafolatlay olmaydi"*.
  It now matches first-person promise constructions only, and skips reported
  speech — the red-flags lesson has to be able to quote an agent's
  "100% qabul kafolatlaymiz" verbatim, since spotting it is the lesson.
- **One word floor for every lesson.** A 13-minute lesson and a 15-minute one
  are not the same length, and holding both to the longer number rejects the
  short one for being correctly short. Bounds now derive from each lesson's
  `minutes` via the plan's `wordsPerMinute` band (100–135 words per declared
  minute, measured across this package), and the re-ask names the deficit and
  tells the model to add substance from the dossier rather than pad.
- **`check-numbers` treated any capitalised word as a source.** "Oliy",
  "Davlat", "Continuation" and every currency code became anchors, each one
  vouching for — or falsely accusing — every figure in its sentence: 34 flags,
  almost all noise. Anchors are now multi-word names or non-currency acronyms.
- **It also checked only the first name a source goes by.** A dossier states
  HESA's figures next to "HESA" while the lesson writes "Higher Education
  Statistics Agency (HESA)"; matching whichever sorted first searched the wrong
  half of the dossier. All names in a sentence are now checked. Together the two
  fixes took the run from 34 flags to 4, and all 4 verified correct by hand.

- **The word floor is a coin flip at the boundary.** Writing Italy's ten
  lessons, five passed at 104–135 words per declared minute and five failed at
  96–99 — same prompts, same package, split right on the 100 floor. Four of the
  five cleared it on a re-run. Two never did: `how-isee-fees-work` and
  `entry-requirements-and-documents` landed at ~1,350 words across four attempts
  each, because their dossiers are dense but narrow and the re-ask forbids
  padding. The fix there is the declared `minutes`, not the prose — both were
  cut to 13, which is what 1,350 Uzbek words actually reads as. Lower the
  estimate; never inflate the lesson to meet it.

### What the tracer actually caught

Once the noise was gone, three real defects surfaced, all of the same family —
**a fabricated citation, not a fabricated fact**: an invented decree number
(*"Vazirlar Mahkamasining 620-sonli qarori"* — the dossier names the regulation
but not a number), and an illustrative comparison table whose made-up salaries
were attributed to Discover Uni. Rules 10a and 10b in `gen-lessons.mjs` exist
for exactly these: never invent the number of a law, and never attach an
invented figure to a real source's name. A hypothetical must be labelled one and
credited to nobody.

---

## Blocks (and only these)

Lessons render through `components/admission/LessonBody.tsx`. The union lives in
`src/data/admission/packages.tsx`:

`heading` · `paragraph` · `list` · `checklist` · `callout` · `table` · `stats` ·
`compare` · `task` · `quote`

Adding one means editing **three** places: the union, the renderer's switch, and
`BLOCK_KINDS` in `plan.mjs`. The bodies are `.json` cast on import, so tsc cannot
see inside them — a kind the union knows and the renderer does not renders as
nothing at all, silently. `admission:validate` is what stands in for the
compiler; `admission.test.ts` pins the three lists together.

Every lesson must carry at least one `task` block, and at least two of
`table` / `stats` / `compare` / `task`. That requirement is the difference
between a package a student finishes and one they abandon in lesson three.

---

## Rules

- **No visible citations in the prose.** A "Manbalar" footer breaks the reading
  voice, and a model writing references inline is precisely how fabricated ones
  appear. The citations sit beside the prose in the provenance modal
  (`LessonProvenance`, `variant="official"`), keyed by
  `src/data/admission/sources/<pkg>.json`.
- **Never name an agency, consultancy or private service.** Registers and
  official portals only.
- **Resumable** — a dossier over 1KB and a lesson JSON over 800 bytes are
  skipped. `--force` overwrites; `--only=a,b` scopes; `--shard=i/n` parallelises.
- **Re-running `--force` over a dossier can legitimately change its facts** (a
  second research pass may find a newer release with different figures). The
  lesson written against the old one is then wrong. Regenerate the lesson too, or
  do not force the dossier.
- **Slugs are permanent.** Lesson progress and notes are keyed by
  `<package>/<slug>` in localStorage (`lib/admission/lesson-notes`), so renaming
  a slug silently resets a reader's progress. Rewrite a lesson in place instead.
