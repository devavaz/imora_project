# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # start Next.js dev server (localhost:3000)
npm run build        # production build
npm run typecheck    # tsc --noEmit (run before every PR)
npm run lint         # eslint
npm run test         # vitest watch mode
npm run test:run     # vitest single run (CI)
npx vitest run src/lib/scoring.test.ts   # single test file
```

## Content architecture — read `content/README.md` first

**Every content type has one home, and content never enters a client
bundle.** Authored content (word decks, lesson bodies, exercise sets, test
papers) lives as data files under the top-level `content/` directory and is
opened by exactly one `server-only` loader in `src/lib/content/<type>.ts`,
which validates every file on load (`src/lib/content/validate.ts`).
Generated-at-scale or runtime-edited content (daily drills) lives in Neon
behind the same kind of loader. A client component receives content as props
from a server component or as JSON from an API route — never by `import`.
`src/lib/content/rules.test.ts` fails the build on a `"use client"` module
that imports content or a loader.

The vocabulary corpus is the reference implementation: `content/vocabulary/
decks/<id>.json` (22 files), `src/lib/content/vocabulary.ts` (registry of
static `import()`s — traced into each function automatically, no
`outputFileTracingIncludes` entry to forget — with `getVocabCorpus(isPro)`
and `getVocabStats()`), delivered to the browser by `GET /api/vocab/corpus`
(session-aware, Pro gate applied **on the server**, `private` cache) through
`useVocabCorpus()`. The wire shape is `src/lib/vocab/wire.ts`. Before this the
bodies were a 600KB TypeScript module that seven `"use client"` files
imported, so every deck, review and game route shipped the whole paid corpus
and gated it afterwards; the three hand-kept copies of the deck counts
(`total:`, `deck-stats.ts`, `deck-words.ts`) and their drift tests are gone —
counts come from `getVocabStats()`.

`src/app/vocabulary/data.ts` is the deck *catalogue* — titles, tints, icons —
and is safe to import anywhere. `word-pool.ts` lays the reader's saved words
beside the corpus and dedupes headwords; the review session plus all five
games (`match/`, `collocations/`, `speed/`, `true-false/`, `memory/`) draw
from it. Question builders are pure and live in `src/lib/vocab/games.ts`; the
shared chrome is `session-chrome.tsx` and `game-kit.tsx`, and a game's
rotation log is keyed by its `VocabGame` id in `src/lib/vocab/seen.ts`. **A
new game route needs adding to `VOCAB_GAME_PATHS` in `src/lib/sale.ts` as
well** — it is a second copy of the route list, and three games once shipped
full-bleed while the promo bar still hung 180px short of the left edge. Half
the corpus is multi-word phrases and example sentences run ~16 tokens; that
shape is what rules out letter-anagram and sentence-reordering games.

Three more places the same rule was applied in the same change, each a
client import that looked ordinary: the admission lesson page resolved its
citations in a `"use client"` file, which static-imported all 24 packages'
source lists (870KB) — `page.tsx` now passes `sources` as a prop beside
`blocks`; `GradePanel` imported `lib/grammar/tags.ts`, which imports the
whole grammar node list to build a title map — `lib/grade.ts` now joins the
titles on the server (`grammarLinks`) and `tags.ts` is `server-only`; and
`RoadmapRail` defaulted `lessons`/`chapters` to The Road's corpus, pinning it
into `/grammar`'s bundle where it was never read — both props are required.

Publish local content JSON to Firestore (the app reads the JSON directly — seed
only when content is ready to ship):
```bash
node scripts/courses/seed-lessons.mjs                   # lesson MDX → Neon (what the lesson page reads)
npm run seed:curriculum                         # curriculum.json → Neon (what /courses reads)
npm run courses:publish                         # both of the above
node scripts/courses/seed-lessons.mjs --dry-run         # show which lesson bodies drifted
```

Cambridge content pipeline (PDF → JSON):
```bash
npm run cambridge:validate           # validate all test JSON files
npm run cambridge:normalize          # normalize schema across books
npm run cambridge:scaffold           # scaffold a new book skeleton
npm run cambridge:ocr                # PDF → verified text (see below)
npm run cambridge:patch-reading      # patch reading passages from OCR output
```
See `scripts/cambridge/AGENT.md` for the full PDF extraction agent workflow.

**Getting text out of a book PDF: `npm run cambridge:ocr`.** It writes the same
`~/ocr-work/<label>/all.txt` with `===== PAGE n =====` markers that
`structure-from-ocr.mjs` and `patch-reading-from-ocr.mjs` already parse, plus
`report.json` and `pages.json` beside it.

```bash
npm run cambridge:ocr -- --pdf=~/Desktop/c19.pdf --start=98 --end=116 --label=c19-t3
npm run cambridge:ocr -- --pdf=… --label=… --verify=full --strict      # CI gate
npm run cambridge:ocr-benchmark -- --truth=…/all.txt --candidate=…/all.txt
```

Four things happen, and the order matters:

1. **Triage.** A page whose own text layer is complete and scores as language is
   read straight from the PDF — OCR can only lose information there. The
   decision is *verified*, not guessed: sampled native pages get OCRed anyway
   and the run escalates to full OCR if the OCR keeps finding text the layer
   lacks. Heuristics cannot tell a digital page from a scan carrying a caption
   layer (both measure ~0.12 text coverage); the sample can.
2. **Read.** Scanned pages go to **Apple Vision** (primary) and **Tesseract**
   (second opinion). Vision is a `swiftc`-compiled helper in `ocr/`, built on
   demand into the gitignored `ocr/bin/`. Both return line geometry.
3. **Layout.** One reading-order engine over that geometry. A column split has
   to be earned — a whitespace band only counts as a gutter when no line in the
   region crosses it *and* both sides run ≥8 lines that fill the band. A table's
   label/value gap passes the first test and fails the second, which is what
   keeps "Name" on the same line as its answer.
4. **Verify.** Cross-engine agreement, intrinsic text quality, a third
   differently-configured re-read to adjudicate anything flagged, a provenance
   guard, and document invariants (question numbers run 1..N once each). Pages
   that survive none of it are listed by number for a human.

**Do not use `ocr-stdin.mjs`, `ocr-test-pages.mjs` or `ocr-scan-pdf.mjs`.** They
print a deprecation notice now. Measured against known-good text on a degraded
scan, their defaults score **9.7%** on reading order versus **98.9%** for
`cambridge:ocr` — they crop every page at `width/2`, which duplicates and
interleaves single-column prose, and they OCR pages that already have a text
layer. Word accuracy alone hides this (86% vs 99%), which is why
`cambridge:ocr-benchmark` reports reading order separately.

**Checking content against the source: `cambridge:verify-keys` and
`cambridge:verify-content`.** The audit below finds text that *looks* wrong;
these two ask whether it *matches the book*.

```bash
npm run cambridge:verify-keys -- --book=cambridge-14 --pdf=~/…/Cambridge\ 14.pdf --pages=89-95
npm run cambridge:verify-content -- --books=10-19 --threshold=0.9
```

`verify-keys` compares every stored answer against the key printed in the PDF.
It pairs numbers to answers by *geometry*, not by parsing text, and requires two
independent readings (350 and 480 dpi) to agree before contradicting the stored
value — a single glyph is not evidence. It also refuses to report a reading
outside the question's own option set, and folds answer-key notation
(`(deer) antlers`, `car (-) sharing`, roman `l` for `i`). Anything it cannot
read twice is counted **unverified**, never as a mismatch. This is what found
the eight answers Cambridge 11's own errata page corrects and nobody applied.

Two traps it now handles, both of which produced convincing false findings
first: Academic books print the **General Training** keys in the same section
(a page with no `TEST` header used to inherit the previous page's context), and
some books number their tests 5-8 rather than 1-4 (`--test-offset`, inferred by
default).

`verify-content` scores how much of each stored passage, question stem and
transcript actually appears in the source OCR. On a clean import passages and
stems sit at 1.00 median. It is the check that caught cambridge-16 test 4's
**fabricated transcripts** — paraphrases short enough (1508 chars against a real
part's 3000-4500) to be summaries, which then "justified" wrong answers.

**Auditing what already shipped: `npm run cambridge:audit`.** Same scorer,
pointed at `src/data/cambridge/books/**` instead of at fresh OCR. It walks every
string in every test JSON, so passages, stems, choices and transcripts are all
covered without it knowing the schema.

`cambridge:validate` catches contamination it has seen before — its
`OCR_GARBAGE_RE` is a hand-kept list of specific misreadings (`Wiitteiy`,
`aadive`, `nptear`) that only grows after a human notices. The audit is general:
dictionary agreement over lower-case tokens (capitalised ones are proper nouns
no wordlist carries), repeated-character runs, mid-word case flips, literal
`\n` that ships as visible text, and two signals for damage where every
surviving word is real: fragmentation, for passages shredded and respliced out
of answer-sheet offcuts, and truncation, for text clipped at a page edge
("spend about 20 minutes on this t", "not enough of the we") where words are
simply missing rather than misread.

It reports two bands, because one cliff cannot separate these. Curated passages
run 0.82–0.98, held down by proper nouns and technical vocabulary; confirmed
damage runs below 0.80. `--fail-below` (default 0.80) drives the exit code; the
band above it is advisory. Scoring is skipped for anything with under 30
lower-case words — a form or a timetable is labels and blanks, and judging one
by an English dictionary flags every correct handout in the library.

Two known limits. **Run exactly one test's page range at a time.** Running heads
are found by looking for lines that repeat across pages, so a one-page run
cannot detect them; and question numbers restart at 1 in each test, so a range
spanning two tests reports every number as a duplicate. And the second engine is English-only by default: for a
non-English book pass `--langs` (Vision) *and* `--tess-lang` (needs
`brew install tesseract-lang`), or every page will be flagged.

Generate listening drills from VOA audio via Gemini CLI:
```bash
npm run voa:import -- --show=science-technology   # fetch episode manifests
npm run voa:gen -- --show=science-technology       # transcribe + gen drills
```

BBC content sync:
```bash
npm run bbc:sync              # fetch new BBC episodes → R2 audio + episodes.json
npm run bbc:align             # local Whisper karaoke timings (+ upload to R2 if env set)
npm run bbc:upload-timings    # upload src/data/bbc/timings/*.json → R2 bbc/timings/
```
Karaoke timings production source of truth is R2 (`bbc/timings/<id>.json`). Local files under `src/data/bbc/timings/` are an authoring cache for `next dev` and are gitignored — 38MB of them were committed once, which is a third of the pack for files nothing deploys.

**The episode catalogue is `content/podcast/episodes/<id>.json`, one file per episode**, written by `bbc:sync` / `bbc:backfill-transcripts` through `scripts/lib/podcast-episodes.mjs` and read by `src/lib/content/podcast.ts`: the hub takes the generated `episodes-index.json` (prebuild, pinned by test), an episode page `import()`s the one body it needs. It was a single 2.6MB `episodes.json` parsed whole on every cold start to serve one 5KB transcript, and read with `fs` — which is how the old `/api/podcast/episode` route shipped with no tracing entry and 404'd in production. Run `npm run bbc:gen-index` after a sync (prebuild does it too).

**The listening catalogue is `content/tts/episodes/<id>.json`, one file per
episode**, written by every `tts:*` script through `scripts/lib/tts-episodes.mjs`
and read by `src/lib/content/tts.ts`: lists take the generated
`episodes-index.json` (prebuild, pinned by test), and opening a drill
`import()`s the one episode it needs. It was a single 3.4MB
`src/data/tts/episodes.json` — 458 transcripts, question groups and answer keys
parsed whole on every cold start to serve one ~7KB drill, read with `fs`, and so
carried by a hand-kept `outputFileTracingIncludes` entry that is now gone. The
index row carries an explicit `episode` pointer rather than deriving the file
name from the drill id, because two legacy drills are `tts-` prefixed and a
naming rule with two exceptions 404s on exactly those. Run `npm run tts:gen-index`
after any script that adds or renames an episode (prebuild does it too).

TTS synthesis for listening drills:
```bash
npm run tts:validate   # check which drills need audio
npm run tts:synth      # synthesize audio via TTS
npm run tts:gen        # generate drill content + audio
node scripts/lib/layout-inventory.mjs flow_chart   # UI layout counts (flow/table/note)
```

**Drill UI layout variety (listening + reading):** completion types must rotate handout
shapes — not every flow chart is a vertical `↓` chain, not every table is a 3-col hire
grid. Before authoring `flow_chart_completion` / `table_completion` / `note_completion`,
run `node scripts/lib/layout-inventory.mjs <kind>` and pick an underused layout.
New drills that pile onto the dominant shape fail validate (`scripts/lib/context-layout.mjs`).
Layout banks live in `.grok/skills/gen-drill/SKILL.md` and `gen-reading-drill/SKILL.md`.

**Map / plan and diagram labelling need a picture, and it has to reach R2.**
Both types are defined by relating a description to a visual: "assesses the
ability to understand … a description of a place, and to relate this to a
visual representation … language expressing spatial relationships and
directions" (ielts.org). A drill of either type with no image is not a hard
drill, it is an unanswerable one — all 35 map drills shipped that way once.

The drawings are generated, not hand-drawn. Specs live in
`src/data/drill-maps/<id>.json` (plans, keyed to a listening episode) and
`src/data/drill-diagrams/<id>.json` (cross-sections, keyed to a reading drill);
`scripts/lib/plan-svg.mjs` renders them.

```bash
npm run drills:build-maps        # specs → public/drills/maps/*.svg + patch the episode files
npm run drills:build-diagrams    # specs → public/drills/diagrams/*.svg + patch reading drills
npm run drills:validate-visual   # enforce the task-type rules (see below)
npm run r2:upload:drills         # public/drills/** → R2 (required — see below)
```

The build derives the answer key *from the drawing*: a letter not on the plan
fails the build. That is deliberate — the old keys were written with no picture
to be consistent with, and eight drills ended up keyed A B C D E, scoreable
without playing the audio. `build-maps` also rewrites `group.choices` to bare
position letters; option text that repeats a question's place name is the
answer key sitting in the payload.

`validate-visual.mjs` encodes the published rules, each traceable to a source in
its header: an image that resolves, more lettered positions than questions
(the UCLES sample plan offers 9 for 5), a key that does not run in alphabetical
order, and audio that never names the letter.

**The same defect one level up: a corpus whose keys favour a letter.** A map
keyed A B C D E is scoreable without the audio; a *library* that answers B 45%
of the time is scoreable without it too, and that is what listening multiple
choice was — 120 of 267 three-option questions, worth 12 points above chance to
a student who never pressed play. Reading's four-option MC keyed D once in 23.

```bash
npm run drills:validate-keys                 # reading + listening, all types
npm run drills:validate-keys -- --json       # same, for a dashboard
npm run drills:rebalance-keys -- --dry-run   # show the reorderings
npm run drills:rebalance-keys -- --min-n=20  # write them
```

Buckets are **skill × question type × pool width** and the test is chi-square
against a flat key (α=0.01 fails, α=0.05 warns, under n=30 abstains), so a
finding survives being argued with and a small pool is never called biased for
having no H. Skill is part of the key because a student meets the two corpora
separately — pooled, a fix that flattens the total can leave either half as
skewed as it started. Roman-numbered headings are not a letter pool and are
excluded.

`rebalance-keys` reorders options; it never edits one. Before it writes, it
proves every item still offers the same option texts and that the key still
points at the same *text* — a run that cannot prove that writes nothing. It
touches only `multiple_choice` and `multiple_choice_multi`, and refuses:

- **map / diagram labelling** — those letters are drawn into the SVG by
  `build-maps`, which derives the key from the drawing. Reordering here would
  point the key at a different part of the picture.
- **option sets that carry their own order** — "4.00 pm / 5.00 pm / 5.30 pm"
  scrambled reads as a typo. Seven such items stay pinned, and their positions
  are booked against the quota before anything else moves.
- **the matching families** — the pool is prose whose order the author chose,
  and `validate-keys` shows them flat anyway.

`validate-reading-drill.mjs` carries the per-drill half of this, peer-aware the
same way the layout-variety check is: a new drill whose key tips its bucket into
skew is flagged on the draft being added, not discovered months later in a
corpus report. `scripts/lib/key-balance.test.mjs` fails the build if any shipped
listening bucket is beatable (reading needs the database, so it is
`drills:validate-keys`' job).

**The reading drills live in Neon and nowhere else.** A reading drill is
authored as a *draft* in `.tmp/reading-drills/<id>.json` (gitignored scratch)
by `cambridge:gen-reading`, checked by `cambridge:validate-reading` against
the **live** corpus, and published to the `drills` row by
`cambridge:seed-reading`, which then deletes the draft — from that moment the
row is the only copy. `validate-reading-drill --live <id>` re-audits a
published drill. `scripts/lib/drill-corpus.mjs` is the one loader; every
corpus tool (`validate-keys`, `rebalance-keys`, `layout-inventory`,
`validate-visual`, `build-diagrams`, `apply-not-given-evidence`) reads and
patches the rows through it.

There used to be 256 "authoring files" under `src/data/reading-drills/` beside
1,008 rows, and it went wrong three separate ways before they were removed:
measuring the files said `matching_sentence_endings` was flat while, live, its
last five options were the answer 9% of the time between them; 233 of the files
had gone stale behind admin edits to the rows; and — the one nobody noticed —
`seed-reading-drill` and `rebuild-drill-counts` were still writing to
**Firestore** through `firebase-admin` after the product store moved to Neon,
so every publish and every badge refresh since the migration reached nothing,
and eleven diagram drills whose SVGs `build-diagrams` had patched into the
files shipped live with no image at all. Judge a seed script by its import,
not its name.

**Yes/No/Not Given cannot be generated from Wikipedia.** The type asks whether a
statement matches *the writer's claims*, so it needs a passage that makes claims,
and neutral point of view is Wikipedia policy — the model correctly declines with
"passage is factual, not argumentative". That, not neglect, is why the library
had six YNGN drills against twenty TFNG. `ARGUMENT_TOPIC_BANK` in
`gen-reading-drill.mjs` feeds the type controversies instead ("nuclear power
debate", "wind farm opposition"), which is the corner of Wikipedia that does
carry attributed argument. Expect roughly one usable passage in three even so;
ask for more than you need.

**A failed generation still leaves its draft on disk.** Both `tts:gen` and
`gen-reading-drill` write the last attempt and exit non-zero so it can be
repaired by hand — so the presence of a file proves nothing. Run the validator
over a batch before treating any of it as content; eight of fourteen hard
listening scripts were failed drafts sitting beside six good ones.

**Two words the generator prompts must not collide on.** The item schema example
once read `"prompt":"statement"`, and a rule phrased in terms of "the statement"
was enough to make the model emit `statement` as the key instead of `prompt` —
every item in four drills, silently, until `validate-reading-drill` caught it.
Placeholders in the schema block are values, not vocabulary: keep them
descriptive ("the claim to judge") and name the required keys explicitly.

**A script declares its cast, not its voices.** Authoring used to write a
provider's voice ids into every script (`"Narrator": "bm_george"`), which meant
the generator picked the TTS provider — a script written for one could not be
rendered with another without editing every speaker first. New scripts carry
`speakers` instead: name, gender hint, role. `validate.mjs` accepts either, and
still checks the ids wherever the older `voices` form is present, so the 450-odd
existing scripts keep their guard. Voices are assigned when the audio is made.

**437 of 458 recordings say "Get9" out loud.** The narrator opener is spoken in
the audio, so rebranding those is a re-synthesis, not an edit. `scripts/tts/AGENT.md`
now says Imora, so everything generated from here on is right; the legacy audio
is a spend decision, not a code change.

**Listening review marks the answers in the transcript.** Reading review has
always highlighted the sentence that proves an answer; listening handed over a
six-minute transcript and a play button, which is a hunt, not a review. Nothing
is authored for it: 1,545 of the 2,488 answers in the TTS corpus are completion
answers, spoken verbatim, so `src/lib/listening/answer-locate.ts` finds the
words themselves — including the Section 1 answers that are *spelled out*
("LX482B" said "L, X, 4, 8, 2, B", "07700 900541" said as words, "7.30" said
"half past seven"). The remaining 942 are letter answers with nothing to search
for and fall back to authored `evidence`, exactly as reading does.

`AnswerTranscript` draws it, in the drill and in the full paper. Two things it
learned the hard way: the marks go *inside* the parsed turns (cutting the raw
text on the anchors' offsets put every highlight on its own block and broke the
sentence into three), and a section's anchors are scoped to its own question
range (one key map covers all forty, so Section 1's script would otherwise be
searched for Section 4's answers).

```bash
npm run tts:align -- --only=s2-repair-cafe     # one episode
npm run tts:align -- --section=1 --limit=20    # a slice
npm run tts:align                              # the corpus — an overnight run
```

**The replay button needs a real alignment; it cannot be estimated.** Text
position over duration looks reasonable and is not — measured against Whisper on
`s1-swimming-lesson-booking`, one answer came out 5s off and the next 104s off,
because IELTS scripts hold long pauses for reading time and every answer after
one is shifted by it. `scripts/tts/align-answers.ts` runs Whisper and then
*forced-aligns* our own script to what it heard: searching the ASR text for the
answer directly found three of six (Whisper writes a spelled-out phone number as
digits and mishears an unfamiliar surname), while an LCS match between the two
word sequences, interpolating across the gaps, finds all of them. Output is
`src/data/tts/timings/<id>.json`, returned by `POST /api/drills/submit` and
**listed in `outputFileTracingIncludes`** — it is read with `fs`, and a missing
one is silent (review simply loses its replay buttons). It is the only TTS path
still traced by hand; the episode bodies beside it are `import()`ed from
`content/tts/episodes/` and trace themselves.

**Not Given now explains itself.** A NOT GIVEN key has no sentence that proves
it, so the corpus left `evidence` off — and clicking "why?" on 39 questions did
nothing whatsoever. `evidence` on such an item is now the *near miss*: the line
the statement comes closest to, which still never states it, labelled as such by
the runner so it is never mistaken for proof. All 152 TFNG/YNGN items carry one.
`scripts/drills/apply-not-given-evidence.mjs` applies a patch of them and
refuses to write unless every excerpt is verbatim in its passage.

**Reading drills are timed; listening drills are not.** `src/lib/drill-pace.ts`
scores a set against the published allowance — 60 minutes for 40 questions, so
90 seconds a question — and the completion screen states a slow run as what it
costs on the real paper rather than as a scolding. Listening is deliberately
excluded: the recording sets the pace there and the drill already runs its own
ten-minute clock, so timing a student against a tape they cannot speed up is
feedback on nothing they control. Time is measured per drill from the moment it
is shown to the moment it is submitted (so reading the marked answers afterwards
is not counted), capped per drill so one abandoned tab cannot report a two-hour
set, and written to `time_spent_seconds` — which every drill session had been
storing as 0.

**The drills hub shows the learner their own numbers.** It used to list how many
drills exist and nothing about the person looking at it. Every drill submission
already writes `activity_type` (the question type) with its correct/total, and
`profiles/{uid}/aggregates/recent` already caches the last 50 sessions — so
`GET /api/drills/accuracy` is **one document read**, no query, no new column, no
write path. Fetched by the client after paint rather than awaited in the page,
so the hub still draws without a per-user read, and a signed-out visitor gets
the grid exactly as before. A type needs ten questions behind it before it is
given a verdict; pointing a learner at the type they got 1 of 2 on is worse than
pointing them nowhere.

**A word bank has to be drawn.** `cd-questions.tsx` renders the note / form /
summary / table branch itself, and it used to drop `group.choices` on the floor
— so "choose your answers from the box below and write the correct letter, A–K"
printed with no box, across 292 exam questions in 58 groups. The legacy
`CompletionView` had been drawing it the whole time; the CD branch now prints
the same `CdOptionsList` the matching types use. Two drills whose instructions
promised a box *and* "NO MORE THAN TWO WORDS from the passage" had that
contradiction removed rather than the box.

**Twelve drills whose audio reads the key aloud are staged, not live.** Their
rewritten narration sits in `src/data/tts/scripts-pending/<id>.json` and their
re-lettered plan in `src/data/drill-maps/<id>.pending.json`; `build-maps` skips
`.pending.json`, so the live audio, transcript and key stay consistent with each
other until someone chooses to spend the TTS credits. Promote one at a time:

```bash
npm run drills:apply-rewrite -- <id>          # staged files → live (refuses if a letter is still read aloud)
npm run tts:synth -- --script=<id> --provider=<the episode's ttsProvider>
npm run drills:build-maps -- <id>
npm run r2:upload:drills
npm run drills:validate-visual -- <id>
```

The order is not negotiable: `synth.mjs` reads the script and writes the episode
— transcript and drill included — into the manifest, so the staged script has to
be in place first.

`drills:relabel-plans` is what produced the `.pending.json` specs. It does not
shuffle: letters go on in reading order across the plan while the questions stay
in the order the recording visits them, and the key scrambles because those two
orders differ — the same mechanism that gives UCLES's library plan its H G D B F.
Where a recording happens to tour the site in reading order the two coincide, so
a spec can set `letterOrder: "clockwise"` to letter round from the entrance
instead.

**Checking a plan is a human job — use the console.** `drills:validate-visual`
proves a letter exists on the drawing; only a person can say whether the ticket
office is really in the south-west corner the recording describes. get9admin's
**Visuals** tab (`/visuals`) shows every map and diagram with its key and its
rule findings on one screen, reading this repo through `GET9_REPO_DIR`. It
imports `scripts/lib/visual-rules.mjs` directly, so the page and the CLI can
never disagree — add a rule there, not in the admin app.

**Upload after every build.** `resolveCambridgeAsset` rewrites every image path
onto the R2 public domain as soon as `NEXT_PUBLIC_R2_PUBLIC_URL` is set — which
it is in `.env.local` too — so the `public/` copy is the *upload source*, never
a runtime fallback. A drill image that exists only under `public/` 404s in dev
and in production alike. That is how two diagram drills pointed at JPGs nobody
could see.

**Writing Task 1 charts print real, cited statistics — and that is copied from
the exam, not invented as a differentiator.** `src/data/cambridge/books/**`
holds 125 real Task 1 prompts (Cambridge 1–19, Gold, Kaplan, McGraw, ZIM, the
Trainer), and read end to end they show a three-tier practice no published
guide states: a **macro** topic is a real published statistic, selected and
rounded (England & Wales housing tenure 1918–2011 is the census series; water
use by world region is FAO; four Asian countries urbanising to 2040 is UN
WUP); a **micro** topic is a plausible, unlookupable fiction (Burnaby Public
Library, Ashdown Museum, Islip, Norblton, Garlsdon); and a **process** is
real — not one invented process in 125 papers.

**Every map in the corpus is a place that does not exist**, and that is the
rule to copy: a candidate must not be able to *know* the answer, and a real
town's real redevelopment is checkable in a way national statistics are not.
So `task1-figures.test.ts` **forbids a `source` on a map** — a citation on an
invented town claims a provenance that does not exist.

**A process diagram's `layout` is a pedagogical field, not a decorative one.**
Every process drill once rendered as the same eight-box snake — six sets, six
identical pictures — and the shape is what the drill teaches: a ring is where
"at which point the cycle begins again" comes from, a branch where "part of the
mixture is diverted while the remainder …" comes from, a merge where "X, Y and
Z are combined" comes from. Seven layouts ship (`linear`, `snake`, `vertical`,
`cycle`, `branch`, `merge`, `panels`); the rules are in
`src/lib/writing/process-rules.ts`, read by the renderer, the test and the CLI
so the three cannot disagree, and `process-layouts.test.ts` caps any one shape
at 35% of the corpus.

```bash
npm run writing:fetch-figures                    # sources.mjs → task1-figures.json
npm run writing:fetch-figures -- --only=co2-per-capita --dry-run
npm run writing:layouts                          # process-diagram shape inventory
npm run writing:verify-sources                   # every cited URL still resolves
```

The split is the thing to preserve. `task-content.ts` is hand-authored — the
fictions a person owns. `task1-sourced.ts` holds the sets whose figures a
script fetched, and it must be written **against** `task1-figures.json`, never
before it: a number typed first and sourced afterwards is a number nobody
checked. `task1-figures.test.ts` fails if a printed figure is not in the
fetched file, which is how a hand-rounded 18.9 → 19 gets caught.

Two fetcher behaviours are load-bearing. A year with **no observation is an
error**, not a gap — the API answers `null` and a chart built on it prints a
hole. And a pie's shares must **close at 100**: `PieSvg` labels each slice as
its share of whatever the values total, so `residual` computes the publisher's
own unclassified remainder and `combine` merges slices too small to label,
both in the script, so the printed number is still one a machine wrote.

Six topics per Task 1 type is the floor, enforced by test. The topic reel is a
slot machine, and five of the seven types shipped with exactly one topic —
a machine with one symbol is a button that lies. There are 100 Task 1 sets now,
fourteen or fifteen per type.

R2 asset upload:
```bash
npm run r2:upload        # upload Cambridge audio/images to R2
npm run r2:upload:dry    # dry-run preview
```

## Architecture

### The product is in English; Uzbek is opt-in on two surfaces

**Author every page in English.** The two corpora that carry a researched
second language — the job answers under `/job` and the majors board — offer a
UZ/EN toggle, and nothing else does. That toggle defaults to **English**
(`src/lib/kasb/lang.ts`), because this reader is a student already spending an
hour a day inside English IELTS material and these answers name foreign
institutions, exams, job boards and salary bands whose English is the original.
Uzbek there is a reading they ask for, not a fallback the page degrades into;
`say()` still falls back per answer, so the ~790 jobs the research pipeline has
not reached read correctly under either setting.

This is written down because the code used to claim the reverse. `lang.ts` said
"the rest of the product is Uzbek and stays Uzbek" while 24 of 361 component
files carried any Uzbek at all and `/home` was English top to bottom. A stated
policy the code contradicts is worse than none: the next person writes a screen
to match the comment. Two consequences that are easy to get wrong:

- **Content is not chrome.** `/grammar` still picks its *lesson body and
  exercise* language from the reader's level (`LEVELS[...].lang`, Advanced is
  English) — that is the teaching material, and `nodes.test.ts` enforces it.
  The surrounding UI is English at every level, as it is everywhere.
- **Metadata on `/job/<field>/<job>` stays Uzbek.** It is written once on the
  server for search, where the audience is a person typing Uzbek into Google,
  and a `Bilingual` handed to a description field without `say()` prints
  `[object Object]`.

There is no i18n library and no locale module. A surface that needs two
languages uses a `COPY` dict keyed by `Lang`, the way `career-map.tsx` and the
majors board do.

### Tech stack
Next.js 16 (App Router) + React 19, TypeScript, Tailwind CSS v4, Firebase Auth (session cookie), **Neon Postgres** as the product document store (`src/lib/db` — Firestore-shaped wrapper over a `documents` table), Firebase Admin **only** as the Cambridge catalog fallback, Cloudflare R2 for media, LemonSqueezy + UzCard for payments, Telegram login + reminders, Vitest for unit tests.

**Icons are Phosphor, and only Phosphor.** `@phosphor-icons/react` in a client
component, `@phosphor-icons/react/dist/ssr` in a server one — the main entry
renders through a React context and cannot mount on the server. Nothing sets
`IconContext`, so the two entries are otherwise interchangeable and a `.ts`
data module that merely *holds* icon references (`rooms.ts`, `vocabulary/data.ts`)
takes the `ssr` one. Weight is the `weight` prop; `strokeWidth` does nothing
here, because Phosphor paths are filled rather than stroked.

`lucide-react` was the second icon set — 141 distinct icons across 58 files
against Phosphor's 114 — and it is gone. Two icon libraries is two visual
vocabularies, and the cost is not bundle bytes (both tree-shake per icon) but
that no two screens drawn by different people looked like the same product.

### Functions run where the database runs

`vercel.json` pins `regions: ["fra1"]`, and Neon is in `eu-central-1`. **The two
must name the same city.** They were split — Neon in Frankfurt, functions on
Vercel's `iad1` default in Washington — and the cost of that is not one round
trip, it is one *per query*: `writePracticeSession` (`src/lib/session-write.ts`)
is a single transaction holding nine sequential `SELECT … FOR UPDATE` reads and
nine writes, so a drill submit is ~19 round trips and an exam submit ~20. Across
the Atlantic that is about two seconds of pure network per submission; in-region
it is milliseconds.

Frankfurt rather than somewhere nearer the readers, who are in Uzbekistan,
because the two legs are not the same kind of cost. Browser → function is paid
**once** per request (~70–110ms from Tashkent, which is where Central Asian
transit lands: westward via Kazakhstan/Russia, or the Trans-Caspian route).
Function → database is paid **~20×** on a submit. Co-locating is worth roughly
fifty times more than shaving the user-facing leg, and Frankfurt is the closest
well-connected region Neon offers. Mumbai is nearer on a map and further on the
wire — there is no significant fiber corridor north out of India, so the traffic
routes via Europe or the Gulf anyway.

The lever for the user-facing leg is **fewer round trips**, not a nearer region.
Two seconds of transaction chatter costs every reader on every network, and no
region change can return it.

### Surviving real traffic

Five failure modes that development cannot produce, because they all need
concurrency, a cold Neon compute, or a mobile network. Each was live.

**A `Pool` with no `error` listener takes the whole instance down.** `Pool` is
an EventEmitter, and an EventEmitter that emits `error` with nothing listening
**rethrows** — so one connection Neon drops while it sat idle (autosuspend, a
compute restart, a scale event) becomes an uncaught exception that kills every
other request in flight on that instance. `src/lib/db/client.ts` listens. This
is the single highest-value line in that file and it looks like boilerplate,
which is how it went missing.

**Every wait is bounded, because the unbounded version fails invisibly.**
`connectionTimeoutMillis` unset is *infinite*: with all `DB_POOL_MAX` (3) slots
busy, requests queue silently until the platform kills the invocation, and the
reader gets a blank 504 the app never saw. `statement_timeout` and
`idle_in_transaction_session_timeout` go on with `SET LOCAL` **in the same round
trip as `BEGIN`** — a transaction holding `FOR UPDATE` row locks on a dead
socket blocks every other submit by that learner until something reaps it.

**The pool stays small on purpose.** Connections are per *instance* and the
platform decides how many instances there are: 3 × 200 warm instances is 600
sockets against a Neon compute granting ~112. Raising `DB_POOL_MAX` to "handle
load" is how a busy hour becomes `too_many_connections` for everyone at once.
Small pool, fail-fast acquisition, retry.

**Retry is bounded by what is provably idempotent, and the line is `COMMIT`.**
`withTransaction` retries the whole transaction on a serialization failure,
deadlock or dropped connection — but *only* when the attempt died before
`COMMIT` went on the wire. Past that the outcome is genuinely unknown (the
server may well have committed), so it is wrapped in `NonRetryableDbError` and
surfaced. On the untransacted HTTP path only **reads** retry: that path compiles
`FieldValue.increment` into `jsonb_set(… current + $n …)`, so a blind retry pays
a learner's XP twice. `src/lib/db/client.test.ts` pins all of it.

**Server reliability does not reach the reader.** `recordPracticeSession` is
fire-and-forget by contract, so before `postJsonWithRetry`
(`src/lib/net/retry-post.ts`) one rejected `fetch` on a Tashkent mobile
connection silently discarded a finished session, its XP and — if it was the
day's only practice — the streak. Retries are **opt-in per call site**, gated on
the write being keyed by a stable `submit_id`: `/api/sessions` and
`/api/exams/submit` both are, and both dedupe inside the transaction that
writes. A caller that cannot prove idempotence gets one attempt. 4xx is never
retried, **429 included** — that window is minutes wide, so a retry a second
later cannot succeed and only spends the reader's remaining budget.

**An error nobody can count is an error nobody fixes.** The two halves are
`onRequestError` in `src/instrumentation.ts` (uncaught throws — a server
component, `generateMetadata`, middleware) and `apiError` (everything a route
catches and turns into a 500, which is most of them). Both existed; both logged
a shape only a human reading the stream could use. They now emit **one line of
JSON each, in the same shape**, carrying a `fingerprint` — ids and digits masked
— so one fault recurring across different rows groups into a single countable
thing an alert can fire on, plus the `cause`, which is where `withTransaction`
parks the original driver error.

**That shape is built in one place, `src/lib/log/error-line.ts`, because
"matching" as an intention did not survive.** `apiError` was written with its
own inline object and shipped with no `fingerprint` at all — so the majority
half, 55 call sites across 42 of the 64 routes, was ungroupable while the two
smaller halves were fine, and nothing failed: both sides logged valid JSON, and
the only symptom was a dashboard that saw a fraction of the errors. All three
emitters (`onRequestError`, `unhandledRejection`, `apiError`) call `errorLine`
now, and `error-line.test.ts` pins the fields each must carry.

**Nothing drains these lines yet, and that is the remaining half.** They go to
the platform's runtime log, which has a retention window and no alerting, so
the `fingerprint` is a group key nothing is currently grouping by. Wiring a log
drain (or an error tracker) is an account decision, not a code change — the
shape is already what one wants.

`register()` covers what no request hook can see. It logs `unhandledRejection`
rather than letting Node kill an instance and every request in flight with it,
and it prints one degraded-config line at boot: a missing `UPSTASH_*` pair
leaves rate limits on a per-instance `Map`, which is indistinguishable from
working until there are several instances and every stated limit has quietly
been multiplied by their number.

### Real-user latency, not laptop latency

`navigationTimingProps` (`src/lib/analytics/events.ts`, pure) puts `ttfb_ms`,
`tcp_ms`, `tls_ms`, `dns_ms` and `nav_type` on the **first** `$pageview` of a
document — first only, because there is one navigation entry per document and a
soft navigation would re-send the same numbers, weighting a reader who visits
eight pages eight times against one who visits one. PostHog adds
`$geoip_country_code` server-side, so a per-country breakdown needs nothing
further from the browser.

It exists because the region question cannot be answered from a developer's
machine and looks answerable anyway. Measured from one: Frankfurt 277ms, Tokyo
70ms, Mumbai 166ms — a coherent-looking table that was pure fiction, because the
machine was in Seoul and its route to Frankfurt left via Los Angeles. `ttfb_ms`
from real readers is the only input that should ever move `regions`.

Read them together: slow `ttfb_ms` with slow `tcp_ms` beside it is distance,
slow with a fast one is our own server time. `response_ms` is bandwidth and is
the one to ignore when comparing regions.

### Data flow: content pipeline

The JSON under `src/data/cambridge/books/` is the **only** source of IELTS test content. `src/data/cambridge/queries.ts` reads those files straight off disk, so an edit — by hand or from the get9admin test editor — is live on the very next request. Production ships the files traced into each function that reads them; there is no database copy. (Firestore `cambridge_books` + `cambridge_tests` was a fallback for a function deployed without the books directory. Since `postbuild` fails any such build, the fallback — and the `seed:firestore` / `cambridge:seed` scripts that fed it — is gone. The collections can be deleted from the Firebase console.)

```
PDF → scripts/cambridge/AGENT.md ─┐
get9admin test editor ────────────┴→ src/data/cambridge/books/<bookId>/test-<n>.json
                                          ↓
                    src/data/cambridge/local-loader.ts
                              (fs, mtime-fresh)
                                          ↓
                    src/data/cambridge/queries.ts
                        (server only, TTL-cached)
                                          ↓
                          page.tsx (server component, force-dynamic)
                                          ↓
                                 exam client component
```

Exam pages are `export const dynamic = "force-dynamic"` (Next 16 + `cookies()` for Pro gating cannot be statically generated). Do not add `generateStaticParams` + `revalidate` back.

Fix content in the JSON; there is nothing to seed. Every query — catalog, book
index and single test — serves local JSON, so `/tests`, the exam pages and
Tier-1 drills all reflect an edit at once.

`local-loader.ts` reads with `fs`, not `require`: `require` memoises, so a file
rewritten by the editor would keep serving stale content until the dev server
restarts, and a dynamic `require` template bundles all ~13MB of books into every
serverless function. File text is cached keyed by (size, mtime) and derived
values (catalog, book index) are memoised on a signature of the whole directory,
so an untouched tree costs one stat sweep.

`CAMBRIDGE_BOOKS_DIR` overrides the books path. A missing directory is an
honest empty result plus an error in the log (`missingBooks`) — never a stale
copy from somewhere else. `CAMBRIDGE_SOURCE` no longer exists; there is one
source. `local-only.test.ts` makes any import of the Admin SDK from the
queries throw, so a second store cannot come back quietly.

**The /tests hub reads a generated index, not the corpus.**
`src/data/cambridge/catalog-index.json` (302KB) holds the titles, test numbers
and question ranges the hub needs. Building that live means parsing all 12.3MB
of test JSON — ~116ms of CPU that every cold serverless instance paid before it
could render. The index loads in ~1ms.

It is generated by `npm run cambridge:gen-index`, which also runs from
`prebuild`, so a forgotten manual step cannot ship a stale hub. It imports
`summariseTest` from the app rather than reimplementing it — there are already
two copies of that logic and a third would drift.
`catalog-index.test.ts` rebuilds it from the books and fails on any difference,
the same way `episodes-index.test.ts` pins the podcast index.

**Never used while content is being authored.** The index is skipped in dev,
because the get9admin editor writes these JSON files directly and a save must
be live on the next request — a pre-built index would keep serving the
previous titles and ranges.
`CAMBRIDGE_LIVE_INDEX=1` forces the live path unconditionally.
It is imported statically, so Next traces it into every bundle automatically and
it does **not** depend on `outputFileTracingIncludes`.

**Every content loader builds its path from `process.cwd()`, and NFT cannot
resolve that — so it traces the whole project root instead.** Measured before
`outputFileTracingExcludes` was added: `/tests` shipped 8,380 files and 121MB,
including `CLAUDE.md`, 1,553 markdown files, 122 `.test.ts` files and all
23.7MB of `scripts/kasb/briefs`, to serve a page that reads the Cambridge books
and nothing else. Eleven routes carried that, against Vercel's 250MB-per-function
ceiling — and it grew with every file added anywhere in the repo, research
dossiers no route reads included.

The excludes in `next.config.ts` are the counterweight, on two rules: nothing
under `scripts/`, `video/`, a test file or a `.md` is read at runtime by
anything; and a statically imported JSON file is compiled *into* the route's
chunk, so the copy under `src/data/**` is dead weight in the function — only
paths a route reads with `fs` have to survive. `/tests` is 37MB now.
`check-tracing.mjs` is the guard: cut a directory a route really reads and the
build fails. Adding that gate is what surfaced the missing
`/api/courses/**` include, which the whole-repo bail had been hiding.

**Adding a route that reads Cambridge content?** Add it to
`outputFileTracingIncludes` in `next.config.ts`. The books are read via `fs`, so
NFT cannot see them, and the include list is scoped per route — a global `/*`
key copied all 13MB into every serverless function, `/api/auth/session`
included. Missing an entry is not a breakage: that route silently falls back to
the Firestore path (slower, more reads). Only local dev hides the mistake, since
the books directory is always present there — verify against
`.next/server/**/*.nft.json` after a build. **Where there is no fallback the
miss is total and silent**: a since-deleted `/api/podcast/episode` route
read `episodes.json` with `fs` and no entry, and answered 404 for every id in
production while passing locally. This is why new content types use static
`import()` instead — see `content/README.md`, rule 5.

### Core data schema

`src/data/cambridge/types.ts` is the single source of truth for all IELTS question structures. **Read this file first** before touching any question rendering or extraction code. Key types:

- `ReadingPassage` — has `paragraphs: Paragraph[]` (one entry per paragraph, each with optional `label` like "A"/"B") and `groups: QuestionGroup[]`. The field is `groups`, not `questionGroups`.
- `QuestionGroup` — one block of questions sharing type/instructions/context. Has `range: [start, end]`, `type: QuestionType`, optional `context` (for completion types), `choices` (for matching pools), `items: QuestionItem[]`.
- `CambridgeTest` — full test: 3 `ReadingPassage`, 4 `ListeningSection`, 2 `WritingTask`, 3 `SpeakingPart`, `AnswerKey`.
- `Drill` — a single sliced question group from any source, with `skill`, `group`, `answers`, optional `passage` or `listening` context. Defined in `src/data/drills/types.ts`.

### Question rendering

`src/app/tests/(exam)/reading/reading-questions.tsx` is the **universal question renderer** shared by both the full exam and drills. It handles all 16 `QuestionType` values. `QuestionRenderer` is the main export; `isAnswerCorrect` and `scoreGroup` are re-exported from `src/lib/scoring.ts`.

Scoring lives in `src/lib/scoring.ts` — pure functions, unit-tested. `scoreGroup` handles `multiple_choice_multi` (intersection-based) separately from per-question grading.

**`CdQuestions` is memoised with a custom comparator** (`sameVisibleState` in
`cd-questions.tsx`). It re-renders only when something inside its own
`group.range` moves — a plain `memo` would never hit, because one keystroke
replaces the whole `answers` object and so breaks reference equality for every
group on screen. Two consequences when adding props:

- Anything the component reads must be addressed by question number **within
  `group.range`**, or add it to the comparator. `multiple_choice_multi` already
  relies on this (it stores under `group.range[0]`).
- Never pass a freshly-allocated prop (array/object/inline arrow). It defeats
  the memo silently — the UI still works, it just re-renders everything again.
  `paragraphLabels` is memoised per passage in `reading-exam.tsx` for this
  reason.

### Exam shells

There are two exam contexts, each with its own shell:

1. **Full test** (`src/app/tests/(exam)/listening/listening-exam.tsx` and `reading-exam.tsx`) — 40 questions, timer, section navigation, submit + results dialog. Pages at `/tests/listening/<book>/<test>` and `/tests/reading/<book>/<test>`. Routes are **force-dynamic** (Pro gate reads the session cookie). Exam answer keys and listening transcripts are **stripped from page payloads** and returned only by `POST /api/exams/submit` (server-side scoring).

2. **Drills** (`src/app/drills/[type]/`) — one question group at a time, orchestrated by `DrillTypeShell`. Two tiers:
   - **Tier 1**: sliced on-the-fly from the Cambridge catalog (local JSON, Firestore fallback — no `drills` doc, id derived from source coords).
   - **Tier 3 / "Daily drills"**: AI-generated docs in the Neon `drills` collection, with `difficulty: "easy"|"medium"|"hard"` and a stable id.

The exam layout (`src/app/tests/(exam)/layout.tsx`) escapes the global sidebar gutter with a negative margin so the exam fills the full viewport.

**Test-day chrome** — Reading, Listening and Writing render inside `CdExamShell`
(`src/components/exam/CdExamShell.tsx`), a *pixel reconstruction* of the Inspera
player used on test day. The measurements were taken off 2x screenshots of the real
player (page 1512 x 982 CSS px) and are listed in the file header; re-measure before
changing any of them:

| Element | Spec |
|---|---|
| header | 55px + 1px `#c1c1c1` rule; mark at x15, ID block at x140, icons 44px on a 12px gap |
| part banner | `#f1f2ed` on `#d5d5d5`, square corners, 16px page inset, 32px below the header |
| body copy | Arial 16px/22px — group titles 17px, the single biggest fidelity lever |
| answer box | 144 x 23px, square, 1px `#535353`, bold black, 2px `#568cc3` ring on focus |
| navigator | 53.5px, **no** top rule; inactive parts collapse to "x of 10", the active one expands into 21px cells (26px for two digits) with an answered-tick row above |
| tick block | 77 x 53.5 `#efefef`, flush right and bottom |
| arrows | 55px squares, r6, `#dddddd` + `#000`, parked at right 32 / bottom 144 |
| time critical | header goes `#f3d0d4` at <= 120s and the countdown takes over the status line |

Font size, typeface and module extras (reading/writing pane split, writing editor
mode) live in the header hamburger, not a settings dialog. Time warnings go to the
header bell as `CdNotice`s rather than an inline banner.

Speaking deliberately stays on the older `ExamChrome` — there is no computer-delivered
speaking screen to mirror, and its header carries a stepped primary action instead.

**The countdown must never live in exam component state.** Reading, Listening and
Writing drive it through `useExamClock` (`src/components/exam/exam-clock.ts`),
which keeps the seconds in a ref with a subscriber set. Only the header clock
subscribes, so the exam body does not re-render on a tick — which is what keeps
the `children` element identity stable and lets React skip the whole question
subtree. Putting `timeLeft` back into `useState` silently costs ~3,600 full-tree
renders per paper (measured: 32 renders per 8 idle seconds, versus 0).

Time warnings go through `onTick`, expiry auto-submit through `onExpire`; both
are read from refs, so callbacks may reference values defined later in the
component. Elapsed time is captured at submit (`totalTime - clock.get()`) rather
than derived during render.

### Planner canvas (Excalidraw)

`/planner` has a **Canvas** tab — an embedded Excalidraw scratchpad for outlines
and notes. It is deliberately *beside* the structured plan, not a replacement:
`study_plans` is read by `src/lib/home-data.ts` and `src/lib/telegram/daily.ts`,
and a bag of shapes cannot feed the dashboard or the daily reminder. Scenes live
in their own `planner_canvas` collection so that hot doc stays small.

- `src/components/planner/PlannerCanvas.tsx` — dynamic (`ssr: false`) boundary.
  Excalidraw touches `window` at module scope, and its ~1.8MB chunk must stay
  out of the planner's initial payload (verify: the chunk id must not appear in
  `.next/server/app/planner/**` after a build).
- `src/components/planner/canvas-editor.tsx` — the editor, autosave, `UIOptions`.
- `npm run excalidraw:assets` — re-run after any `@excalidraw/excalidraw` bump.
  Font filenames are content-hashed, so a stale `public/excalidraw` 404s and the
  editor silently falls back to Excalidraw's CDN, which our CSP then blocks.

**`EXCALIDRAW_ASSET_PATH` must be origin-absolute.** Excalidraw normalises a
root-relative value with `new URL(path.replace(/^\/+/, ""), location.href)`, so
`/excalidraw/` resolves to `/planner/excalidraw/` and every font 404s.

Image insertion is off (`tools: { image: false }`) — Excalidraw inlines images as
base64 into the scene, which would blow past the row size cap. Turning it on
means routing uploads to R2 first. The library trigger is hidden in
`globals.css` because it fetches shape packs from `libraries.excalidraw.com`.

### Analytics — the product funnel

`src/lib/analytics/` answers one question: of the people who sign up, how many
reach the paywall and how many pay. Before it, the app shipped GA pageviews and
**not one custom event**, so none of that was knowable.

Three files. `events.ts` is the whole vocabulary (pure, no imports — read by
both halves and by tests) plus `sanitizeProps`, which strips essay text,
transcripts, prompts and emails on the way out; `client.ts` is the browser
half; `server.ts` is a `fetch` to PostHog's `/i/v0/e/` with no SDK, because
these routes run on functions that can be frozen the moment a response
returns and a batching client's queue would go with the instance.

**A declared event is not a sent event, and `wired.test.ts` is what says so.**
Three names sat in the union and were fired from nowhere — `exam_started`,
`drill_completed` and `onboarding_completed` — which is the failure this
taxonomy invites, because writing the name feels like most of the work. The
result was not a missing dashboard but a *plausible* one: the funnel rendered,
the surviving steps had numbers, and the two activation steps in the middle
read as zero, indistinguishable from a product nobody was using. The test
parses the union out of the source text (a type is erased at runtime) and fails
on any name the rest of `src` never mentions. Where each now fires:

- `drill_completed` — `POST /api/drills/submit`, server-side beside the score,
  for the reason `exam_submitted` is: the key never reached the client, so the
  event cannot be fabricated. It is the activation step that matters, because
  `exam_submitted` needs a full 40-question paper and most readers never sit one.
- `exam_started` — `useExamStarted` (`src/components/exam/exam-started.ts`) in
  all three exam shells, once per mount. Client-side on purpose: starting is
  not a claim worth forging and there is no request to hang it on, so the pair
  is an *upper* bound on abandonment, which is the safe direction to be wrong in.
- `onboarding_completed` — both exits of `OnboardingModal`, separated by
  `exit: "finish" | "skip"`. Skip writes a profile and lands the reader in the
  app exactly as Finish does, so counting only Finish would print a drop-off
  that is not one.

Four rules, each of which has a way of being quietly broken:

- **Autocapture and `capture_pageview` are OFF.** A named taxonomy is what
  makes a funnel readable, and it is also what keeps volume inside PostHog's
  free 1M events/month — autocapture on a study app fires a DOM event per
  answered question. Pageviews are sent by `PostHogProvider` on `pathname`
  change instead; posthog-js hangs its own on history events the App Router
  does not reliably emit.
- **Money and reward events are captured server-side.** A `payment_confirmed`
  the browser sends is one anybody can send.
- **`identify()` uses the same uid the server sends as `distinct_id`** — the
  Firebase/Telegram uid. Without that agreement a payment lands on a different
  person from the checkout that produced it.
- **The SDK is lazy, the queue is not.** posthog-js is imported on the first
  idle callback; events fired before it lands are held and flushed in order.
  `track()` is safe to call anywhere, signed in or out, configured or not.

Session replay is **off** unless `NEXT_PUBLIC_POSTHOG_RECORD=1` (it is the
expensive quota: 5k recordings against 1M events), and inputs and text are
masked either way — a reader's Task 2 essay must never appear in a replay.
Blank `NEXT_PUBLIC_POSTHOG_KEY` disables everything, both halves, silently.

`PostHogProvider` sits **inside `AuthProvider`** in the root layout, and reads
the query string through `window.location.search` rather than
`useSearchParams()` — that hook would opt every route beneath it out of static
rendering.

**`onProActivated` in `src/lib/payments.ts` is the one place a Pro activation
settles up**: teacher-referral conversion, the inviter's reward days, and the
`payment_confirmed` event. Four paths reach it — the LemonSqueezy webhook,
`activateSubscription` (Telegram `/pro`), and get9admin's two console routes
via `POST /api/admin/pro-activated` (shared bearer secret, same one
`/api/admin/invalidate-content` takes). **Manual UzCard transfers activated
from get9admin are the majority of real payments**, so that hop is not
optional: without it the funnel shows almost no conversions and every invite
reward goes unpaid. A comped or lifetime grant carries `source: "admin"`,
which is what keeps it out of revenue *and* out of the invite economy.

### AI grading is Pro-only

`gradeTierLimit(false)` is **0**. Free accounts get no AI writing or speaking
grades at all; Pro gets 6 per module per day.

It was 50 per module per *month*, which no real candidate ever exhausted — a
student writes 8–15 essays a month — so the paywall never arrived and the
Gemini spend bought no conversion. The monthly machinery is kept rather than
deleted: `GRADE_FREE_MONTHLY` re-opens an allowance without a deploy (a promo,
a campaign) and the existing `writingMonth`/`speakingMonth` counters stay
readable.

`assertGradeQuota` distinguishes the two zeros. A free account is an **upsell**
and the response carries `proOnly: true`, which `useGrade`, the writing exam
and `GradePanel` read to render `ProPaywall` instead of an amber "couldn't
grade this" card that reads as a bug and teaches the reader to retry. A *Pro*
account at zero is a misconfigured `GRADE_PRO_DAILY` — an outage, not an offer.
The HTTP status stays 429 and `code` stays `GRADE_LIMIT` on purpose: clients
route that pair to the Pro screen, and changing either would break the upsell
on every build already shipped.

### Student invites

`src/lib/invites/` — a second, separate referral system beside the teacher one
in `src/lib/referrals/`. A teacher code buys the student a **discount** and
pays the teacher **cash**; an invite code buys both sides **Pro time** and pays
nobody. Different collections, so one account can carry both without either
knowing the other exists.

The deal (`config.ts`, pure): the friend gets **7 days of Pro on arrival**, the
inviter gets **30 days when that friend buys**. Asymmetric on purpose —
rewarding both at signup is what every referral farm exploits, and a Telegram
account costs nothing here, so a signup-for-signup trade would print free Pro.
A purchase cannot be faked by the person collecting. `INVITE_TRIAL_CAP` (20)
bounds the Gemini bill one link can run up.

- **Codes are random, not derived from the uid** (`codes.ts`): a derived code
  cannot be rotated and leaks the id it came from. The alphabet drops `0 O 1 I
  L`, because a code is read aloud in a voice note and typed back by someone
  who has never seen it written. `normalizeInviteCode` **unwraps a pasted share
  link first** — stripping non-alphabet characters up front turns
  `https://imora.uz/?invite=ABC234` into `HTTPSI`, a valid-looking code
  belonging to nobody.
- **`invites/{invitedUid}` is keyed by the invited account**, like
  `referrals/{studentUid}`, so "already invited by someone else" is a document
  check inside the claim transaction rather than a query racing itself.
- **Pro time is granted by `src/lib/pro/grant-days.ts`, never by
  `activateSubscription`** — that would stamp `proPlan` with a catalog id and
  the account would read as a paying customer in the revenue tools. `grantProDays`
  extends from `max(now, existing expiry)` (so rewarding someone who already
  bought 6 months adds to it), only claims the `proPlan` slot when nothing
  active is in it (overwriting `"6month"` would revoke the Admission Center,
  since `hasAdmissionAccess` reads that field), and leaves lifetime accounts
  alone entirely — writing them an expiry would take Pro *away*.
  `grant-days.test.ts` pins all four.
- `INVITE_TRIAL_PLAN` / `INVITE_REWARD_PLAN` must never be `""`, `"6month"` or
  `"lifetime"`, for that same `hasAdmissionAccess` reason. `config.test.ts`
  asserts it against the real function.
- `InviteCapture` (root layout, inside `AuthProvider`) parks `?invite=` in
  **sessionStorage** and redeems it after sign-in — the link lands on a
  signed-out visitor almost every time. sessionStorage, not localStorage: an
  unredeemed code should not follow someone for weeks and fire on a visit they
  have forgotten the reason for.

Surfaces: `/invite` (share screen), a card on `/profile`, and a row in
`MoreMenu`. Routes are `GET /api/invites/me` and `POST /api/invites/claim`.

### Freemium / Pro access

Access rules live in `src/lib/pro/access.ts` (pure, no I/O). Server-side enforcement is in `src/lib/pro/server.ts`.

- **Free**: 1 full test pack per catalog category (Cambridge / ZIM / Real-Exam / Gold / 101), 1 drill per question-type, 1 vocab card, 1 course per skill.
- **Pro**: full library. `isProActive(profile)` checks `isPro === true` and `proExpiresAt` (missing expiry = lifetime). Plans are in `src/lib/plans.ts` (1/3/6 month, prices in UZS via LemonSqueezy).
- Pro is enforced **server-side** on exam pages, audio API, and `/api/exams/submit`. Client-side `ProPaywall` and `ProExamGate` components are secondary UI only.
- `node scripts/admin/set-admin.mjs <email-or-uid>` grants the `admin` custom claim for full access + admin panel.

### Asset delivery

`src/data/cambridge/assets.ts` → `resolveCambridgeAsset(path)` resolves all Cambridge media:
- **Audio (`.mp3`)**: always routed through `/api/cambridge-audio` (session-gated, Pro-gated). Chrome/Edge get a presigned R2 redirect; Safari/iOS get a proxied stream with Range support. Never ship MP3s under `public/` in production — `.vercelignore` excludes them.
- **Images**: served from Cloudflare R2 public domain (`NEXT_PUBLIC_R2_PUBLIC_URL`) when set; falls back to `/public` in dev.

Admin image overrides (per-slot URL replacements) live in Firestore (`cambridge_assets`) and are applied at query time via `src/data/cambridge/asset-slots.ts`.

### Authentication

Firebase Auth on the client (`src/lib/firebase/client.ts`). `AuthContext` (`src/context/AuthContext.tsx`) listens to `onIdTokenChanged`, POSTs the ID token to `/api/auth/session` to set an HttpOnly `__session` cookie, and stamps `localStorage` to avoid re-hitting Firestore on every token refresh. Server components use `getUser()` from `src/lib/auth-server.ts` — pass `{ checkRevoked: true }` only on sensitive routes (payments, admin) to avoid double-latency on routine reads.

Telegram login is supported alongside Firebase. Telegram messages are sent via bot (`src/lib/telegram-server.ts`, reads `TELEGRAM_BOT_TOKEN`). Daily reminders are dispatched by the `/api/telegram/daily` cron endpoint (GET or POST) secured with `Authorization: Bearer <CRON_SECRET>` — run it **hourly** (each user is gated to their local `telegramReminderHour`, default 08:00; idempotent per local day via `telegramLastSentDate`). We schedule it from **cron-job.org** (there are no `vercel.json` crons). `/api/telegram/reminders` is the *user-facing* link/settings endpoint (session-auth), **not** the cron.

### Session recording

After any exam or drill submission, call `recordPracticeSession()` from `src/lib/activity/record.ts` (client-side). This hits `POST /api/sessions`, which writes `practice_sessions` (plus `profiles/{uid}/aggregates/*`) through the Neon document store, awards XP, and updates streaks. Full reading/listening exams use `POST /api/exams/submit` instead (server-scored, higher XP rate). Always pass `module`, `correct`, `total`, and `source`.

XP policy is in `src/lib/session-xp.ts`: server-scored exams earn 5 XP/correct
(max 200, so the cap binds at a perfect 40/40 paper), client-reported drills earn
3 XP/correct (max 40) to limit farming, and writing/speaking are paid from the
band rather than a client correct-count. A repeat attempt at the same paper or
drill pays `RETAKE_XP_FACTOR` (25%) — `/api/exams/submit` hands the answer key
back in its own response, so a replay would otherwise out-earn new work.

**The band a writing or speaking session is paid from is not the client's to
assert.** Those two modules ignore `correct_count` entirely and pay from
`band_estimate`, and `/api/sessions` passed that body field straight through —
so `{ module: "writing", band_estimate: 9 }` earned a band-9 award with no
essay behind it, and neither brake caught it because both keys are the caller's
own strings (the 3-minute dedupe is `submit_id`, the retake reduction is
`source` + `activity_type`). The grade routes now leave a receipt
(`src/lib/grade-band-receipt.ts`) and `/api/sessions` clamps the payout to it.
Three things about that are load-bearing: it is a **ceiling, not a
substitution** (a writing band is the client's average of two separate grades,
which the server cannot reconstruct and does not need to — an average is never
above its parts); it is **consumed by submit id, not on read**, so a retried
session write keeps its band and a different one does not; and it clamps
`xp_band`, **not** the recorded `band_estimate`, so a learner whose receipt
expired still sees their band in the attempts feed and simply earns the
participation award. Every grade path issues one, cache hits included — a cache
hit means this reader really did have that answer graded. Levels
are computed from XP in `src/lib/levels.ts`, which is an authored 15-entry
threshold table, **not** a formula: `100 × (level-1)²` is one shape everywhere,
and the product wants a cheap level 2 and an expensive level 15 at once.

### Lesson XP

Practice sessions are one XP path; **finishing a lesson is the other**, and it has exactly one implementation: `awardLessonCompletion()` in `src/lib/lessons/award.ts`. All four lesson surfaces go through it — `/courses`, `/admission/packages/*`, `/grammar` and `/general/grammar` (The Road) — and each pays `XP_PER_LESSON` (25, declared once in `src/lib/curriculum-core.ts`), plus the day's streak, the `dailyActivity` row (lesson count, study seconds, one problem solved) and ranked XP under the leaderboard's own daily cap.

Idempotency is the completion map `profiles/{uid}.courseProgress`, not a client flag: **one key, one payout, forever**. Keys are built in `src/lib/lessons/keys.ts` — course keys keep their bare `<skill>/<course>/<lesson>` shape; the others are namespaced (`admission/…`, `curriculum/…`, `grammar/…`). Write them as a **dotted path** (`courseProgress.<key>`): `set(..., {merge:true})` on this store *replaces* a top-level object instead of deep-merging it (`lib/db/patch.ts`), so the nested form wipes the whole map and re-arms the XP guard for every lesson already paid for. `src/lib/lessons/award.test.ts` locks that down.

### Course covers — art plates with the type still live

A `/courses` book is a *cover*, and where a course has a generated plate under
`public/courses/<skill>/<slug>.webp` that plate replaces the series board
entirely: the deep/pale alternation, the cloth weave and the blind-stamped
skill device all come off, because a plate already has a subject. The title
stays real DOM text on top — the Uzbek carries `oʻ`/`gʻ` digraphs that image
models mangle every other run, and a title baked into a raster cannot be
reworded, translated, read aloud or indexed.

**The whole title is set, at one size.** It used to be split twice — a kicker
lifted off the colon and set in 11px caps, and the free-standing function words
dropped to 0.55em after Norman's "The DESIGN of EVERYDAY THINGS" — between them
three quarters of some titles arrived shrunk. The function-word *binding* stays
(the pair never breaks across lines, so "va" opens its phrase's line instead of
stranding at the end of the one before); only the size change went.

**The three colours are measured off the plate, never typed beside it.**

```bash
npm run courses:covers -- <plate.png> --slug=<course-slug>
npm run courses:covers -- <plate.png> --slug=ielts-101 --stock='#F3F0E7'
npm run courses:covers -- <plate.png> --slug=… --stock='#E3DAC6' --keep-alpha
npm run courses:covers -- <plate.png> --slug=… --place=bottom
npm run courses:covers -- <plate.png> --slug=… --ink=light
npm run courses:covers -- --all --from=~/Desktop     # after changing a constant
```

`scripts/courses/build-cover-plates.mjs` writes the asset and the slug's entry
in `src/data/courses/cover-plates.json`, which the card reads. Hand-picking
does not survive two dozen covers: the ink has to clear 4.5:1 against
everything the type actually crosses, which is not the swatch list in the
brief. Plate 01's brief names Graphite `#22252A` — 4.2:1 on that plate's own
signal orange, fine under the display size and short under the imprint set in
the same colour.

- `ground` is the plate's dominant colour: what stands behind the board before
  the image decodes. It is **not** the spine on a plated cover — the artwork
  already runs through that strip, so the spine there is neutral shading and
  the plate's own colours carry through it.
- `ink` and `footInk` are black-ish or white-ish — **the one the plate itself
  asks for**, with the veil spent making that work, and the other taken only
  where the preferred one cannot clear AA at any veil. The first cut picked
  whichever was *cheapest to rescue* and it was wrong in a way no contrast
  number catches: a Blue Note sleeve came back with black type on it, because
  black was cheaper than white over a cream speaker cone, and a heavy wash
  across a midnight sleeve to make black legible is two mistakes reinforcing
  each other. `--ink=light|dark` overrides the read outright and raises the cap
  — a named ink is a decision, and the machine's job is then to find the veil
  that carries it or fail out loud. Plate 06 is set that way and takes a 0.75
  veil, which is a near-solid header block, which is also what those sleeves
  have. Title and imprint choose separately; `footInk` appears only where they
  differ, because a cover setting white over a dark sky and black on a pale
  foot is a cover, not an inconsistency.
- `scrim` and `footScrim` are how much of the plate to lay back under each,
  raised in 0.05 steps only until the ink clears AA and absent where it cleared
  unaided. **The veil moves toward the ink's opposite, not toward the band's
  average**, and that is the difference between the machinery working and not:
  plate 04 sets its title over black bars and cadmium yellow at once and plate
  06 over midnight blue and a cream speaker cone, and no ink clears a band
  holding both ends of the scale. Veiling toward the middle moves neither end
  anywhere; veiling toward the plate's own lightest field under a dark ink
  collapses the range from the side the ink needs. The two bands are measured
  apart, and the foot may go almost opaque (0.85 against the title's 0.55) —
  it is the last tenth of the board, where a solid panel under a publisher's
  mark is ordinary practice. **The foot band is the mark's own footprint, not
  the width of the board** — "— IMORA · MINDSET" is eight per cent of the
  height and reaches barely past halfway across. Measured full-width it dragged
  in artwork the mark never touches, and the veil that bought the contrast back
  was a visible slab across the foot of two covers.
- `build` records what a person decided: the source file name and any
  `--stock` / `--keep-alpha` / `--place` / `--ink`. Without it the shelf is not
  reproducible — the sources are 3.5MB apiece and live outside the repo, so a
  change to a band constant would mean remembering, one cover at a time, which
  needed what. `npm run courses:covers -- --all --from=~/Desktop` rebuilds
  every plate from its own record, and is the right move after touching any
  constant here, since they all invalidate at once.

Three things the script learned the hard way, each of which produced a
confident wrong answer first:

1. **Everything is measured on a *blurred* copy.** Pixel for pixel, plate 01
   scores 2.7:1 and fails: its three graphite hairlines are 12% of the title
   band and own the 3rd percentile, so the arithmetic concludes no ink can be
   read over a cover that is, to the eye, cream. Type does not have to clear a
   hairline, it has to clear the field the hairline is drawn on. Blurred at
   roughly one stroke of the display type it scores 5.2:1, which is what it
   looks like.
2. **`.raw()` hands back whatever channel count the pipeline carries, and
   `flatten` leaves the alpha band in place once `ensureAlpha` has added one.**
   Read the stride off the result. At an assumed 3-byte stride the sampler
   walks the plate diagonally and reports cream hairlines as saturated blue.
3. **A plate that is nowhere solid keeps its colours and loses its alpha.** A
   cut-out is solid somewhere — plate 01 is 56% at full alpha and 43% at zero,
   because an arc has an interior and an edge. A model that simply rendered a
   dark or delicate image *translucent* never commits: plates 06, 07, 09 and 10
   top out at 0.2% solid or less. Compositing those onto a stock is not
   honouring an intention, it is fading the artwork by whatever alpha the model
   picked — plate 07's spectrogram came out a bare grid with a thread of green
   through it, having lost every block of colour it was drawn with. `solid <
   2%` discards the alpha and keeps the full frame; `--keep-alpha` overrides
   for a plate that really is a faint device on its stock (plate 11 is one).
   Solidity, not "how much alpha sits mid-range": gpt-image-1 renders an opaque
   sheet at 210-250, so mid-range describes a fifth of plate 02 — an ordinary
   engraving with a ragged edge — as readily as a genuinely see-through plate.
4. **The trim is the box the drawing occupies, not a fringe rule.** The model
   leaves colour noise under a soft alpha ramp at the trim *and* the briefs ask
   for a 3% margin, so the plate arrives as an object floating in a frame. The
   card wants a board — a mat inside a book cover reads as a mistake — so
   everything under half alpha is the frame. An alpha that was discarded is not
   asked where the trim is.

**Each cover sets its title in its own school's face.** With one typeface
across the shelf the artwork was two dozen different books and the type was one
template — a 1548 treatise and a 1959 Swiss cover wearing the same grotesque,
which is the single thing that made a wall of distinct plates still read as a
system output. `src/app/courses/[skill]/cover-type.ts` is that art direction:
face, weight, case and tracking per slug. Three families load in
`src/app/courses/layout.tsx` and nowhere else, the way the exam layout scopes
its own — EB Garamond for the historical plates, Archivo Narrow for the sleeve
and the poster, IBM Plex Mono for the technical monograph; the modern covers
keep Geist, which is what a neutral grotesque is for.

**That file is hand-authored and `cover-plates.json` is not**, and the line
between them is which side the contrast arithmetic depends on:

- A **face, weight, case or tracking** cannot move the type off the band that
  was measured, so it is art direction and lives in `cover-type.ts`.
- **Where the title sits** can, so it is `--place=top|bottom` on the script and
  lands in the registry beside the ink. Plate 11 sets low, with its imprint
  under it, the order a sixteenth-century title page uses.
- Each face declares its own **average character advance**, because `fitScale`
  needs it to know how large a title can be set before its longest word runs
  off the board. A condensed grotesque sets the same word two thirds the width
  of Geist and caps set it wider than lower-case; one constant either wastes a
  third of the board or overshoots the trim. Getting it wrong errors nothing.

**A measurement and a render have to model the same veil.** The script scores a
*flat* scrim over the title band; the card first drew a gradient that had faded
to nothing by half that depth, so plate 04's last line landed past the fade, in
black caps, on a black bar. The scrim now holds at full strength across the
measured band and feathers below it. The band itself ends at **46%** — where
the longest title on the shelf actually stops — and not the 60% it began at, on
the reasoning that a title *could* run deeper: that cost plate 04 its Mondrian
to a 35% cream wash for the sake of a panel starting below the last line.
Narrowing it dropped seven of eleven covers to no title scrim at all.

**Plate 07 renders darker than its source and that is the honest read.** Its
colour is carried entirely in a low alpha channel; unpremultiplying to recover
it amplifies the trim noise into white blowouts across the whole border. If the
blocks matter, regenerate it on an opaque ground rather than post-processing.

**The files are served straight from `/public`, not through `next/image`.**
They are pre-compressed at q72 to the size the card actually renders, so the
optimizer has nothing left to win and costs a round trip per cover on a cold
CDN. The first four in a section load eagerly and the rest lazily.

The size is measured off the card, not assumed, and `OUT_W`/`OUT_H` in
`build-cover-plates.mjs` is where that measurement lives — currently
**720x960**. The grid is `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` inside a
`max-w-5xl` scroll container, and `max-w-5xl` is the load-bearing part: it caps
the 4-up desktop card at 219 CSS px, so widening the window buys nothing and
the *desktop* case is the least demanding one. The ceiling is a 744px iPad mini
2-up (342 CSS px, 684 @2x) and a 430px phone (189, 567 @3x) — roughly 700, not
the 483 an earlier note claimed off a 390px phone. It shipped at 540x720, went
to 480x640 on that wrong figure, and is 720x960 now. **Quality is not the lever
and neither is the format**: on the old painterly plates q72 -> q50 saved 18%
and started eating the cloth weave, the guilloche and the engraved hatching;
the flat-ground plates have no texture to lose, which is why tripling the pixel
count cost so little. AVIF came in at 98% of WebP, for the price of a second
format and a `<picture>` in place of the plain `<img>` the card wants.

**Eleven of the twenty-five plates predate the 720 bump and are still 480x640**,
upscaling ~1.4x on exactly the two devices the bump was for — invisible on a
laptop, which is the only place a cover shelf ever gets reviewed. Each needs its
own 3.5MB master to rebuild and none of those are in the repo.
`src/data/courses/cover-plates.test.ts` reads `OUT_W`/`OUT_H` out of the script
and holds the eleven as a named list that may only shrink, so a *new* cover at
the wrong size fails the build and a rebuilt one has to be struck off.

One dev trap, now sidestepped but worth knowing: Next caches optimized images
at **`.next/dev/cache/images`, not `.next/cache/images`**. While the covers
went through `next/image`, rebuilding a plate under the same filename kept
serving the previous one — including its alpha, which showed as the whole board
flooding with `ground` — and clearing the wrong directory looked like the change
simply had no effect.

### Unpublished courses (`internal`)

A skill in `curriculum.json` may carry `"internal": true`, and
`scripts/courses/seed-curriculum.mjs` splits the file on it: internal sections are
published to the Neon document **`curriculum/internal`**, everything else to
**`curriculum/ielts`** as before. The first one is `software` /
`software-engineering` — a non-IELTS, university-syllabus course written in
Uzbek while it is still being reviewed.

**The split is the access control, not a UI check.** `curriculum/ielts` is what
the public `GET /api/curriculum` reads, so a section held back cannot leak
through it by somebody forgetting one `if` in one more consumer. The only reader of
the second document is `getViewerSections()` / `getViewerCurriculumIndex()` in
`ielts-curriculum.server.ts`, which merge it in for an **admin session only**
(`isAdminUser` — the custom claim, per `src/lib/admin.ts`).

Consequences, all of them already wired:

- Every `/courses` route and curriculum API calls the `getViewer*` loaders.
  `getSections()` / `getCurriculumIndex()` stay non-auth-aware on purpose — they
  are the hour-cached content reads, and a cache keyed on content must not vary
  by viewer. The `getViewer*` wrappers add the second (separately cached)
  document on top; both sit under the `curriculum-content` tag, so one
  `invalidateContentCache()` still drops both.
- `/api/curriculum` answers an admin with `private, no-store`. Without that the
  CDN caches one admin response and serves the unpublished course to everyone —
  the route was `public, s-maxage=3600` and would have done exactly that.
- `/courses/[skill]` and `/courses/[skill]/[courseId]` became `force-dynamic`,
  since they now read the session cookie.
- `canAccessCourse` grew an admin branch. An internal course is not in the free
  set (that set is built from the *published* curriculum), so without it an
  admin previewing their own draft hits the Pro paywall on it.
- The `/courses` tab for an internal section is derived from the sections the
  server actually served, not from a second admin check in the client — the
  section's presence in the payload *is* the permission.

Publishing one for real means deleting the flag, adding the skill to
`SKILL_ORDER` and to `src/app/sitemap.ts`, re-running `npm run courses:publish`,
and deleting the stale `curriculum/internal` document.

### Non-IELTS course subjects

A course may carry `"subject": "<key>"`, which swaps the generator's entire
factual contract (`scripts/courses/subjects.mjs`): writer persona, pinned ground
truth, grounding instruction, fabrication bans, teacher voice, dossier section
list, fact-checker persona, quiz-author persona. Not an addition — a
replacement. Handed the IELTS facts as well, the pilot software lesson closed
with a paragraph on describing a UML class diagram in Speaking Part 2, and
`<BandScale>` is withheld from a subject course for the same reason.

Details, including why the ground truth earns its place (a model gets Royce,
Brooks, Conway and the 2020 Scrum Guide *nearly* right from memory, which is the
dangerous kind of wrong) are in `scripts/courses/AGENT.md`.

### Lesson practice (exercises)

**Naming.** The grammar path lives at **`/grammar`** (sidebar: "Grammar") — it was `/curriculum` until the rename, and `next.config.ts` keeps a permanent 308 off the old URL. Everything *behind* the route still says `curriculum` on purpose and must stay that way: `src/data/curriculum/**` (bodies + exercise sets), `src/lib/curriculum-core.ts` (the shared contract module), the `kind: "curriculum"` API value, and above all the `curriculum/<node>` completion keys — those are persisted in `profiles.courseProgress` for real accounts, so renaming the namespace would orphan every completion and re-pay the XP behind it. The URL is a name; the key is a record.

**The roadmap is the one for the reader's level.** `CurriculumLevel` in `nodes.ts` is Beginner / Intermediate / Advanced, every node declares one (the preface declares `"all"`), and `nodesForLevel()` is what the rail, the live tile, "next lesson" and the chapter seal all run on. 43 nodes is a wall to anyone who does not yet know which of them are theirs: a candidate writing fragments and one chasing "frequent error-free sentences" have different work, and showing each the other's makes the road look longer and the next step harder to find. The split is the course's own argument from its preface — foundation and tenses *reduce errors* (to ~6.5), complex sentences and precision *widen range and clean up* (6.5 → 7), register is what is left once the grammar is already right. The choice is device-local (`lib/curriculum/level.ts`, same external-store shape as `local-done.ts`) and deliberately **not** on the account: completion keys are `curriculum/<id>` and owe nothing to level, so switching never orphans progress or re-pays XP, and a profile field would buy a round trip for a choice re-made in one tap. `selected` indexes the *slice*, so it resets on a level change — without that, switching lands the reader on whichever node inherited that position.

**Each level declares its content language** (`LEVELS[...].lang`), and Advanced is `"en"`: a Band 7 candidate is assessed on reading English, and a translation at that point costs them the exposure. Below it the opposite holds. This governs the lesson body and the exercises only — **the UI chrome is English at every level** (see the `COPY` note in `stage.tsx`); the split is that nothing in a component file is content and everything in `data/curriculum/**` is. `nodes.test.ts` enforces both halves: every node is on a road somebody can reach, and a body or exercise set filed under an English level must not contain Uzbek `o'`/`g'` digraphs — an Uzbek body on the Advanced road defeats the feature *silently*, since it renders perfectly.

**A lesson is a route segment: `/grammar/<node>`.** The board — rail, level, done store, review pool — is `src/app/grammar/layout.tsx` + `path.tsx` and persists across navigations; the page under it (`[node]/page.tsx`, statically generated for every node) compiles that one lesson's MDX and renders `lesson-slot.tsx`, which reads the board through `useGrammarBoard()` and draws the stage, the checkpoint sitting or the review. Selection *is* the URL (`useSelectedLayoutSegment`), so the rail, the header and the body can never disagree, and picking a node is a soft navigation that fetches ~86KB. Before this, every written body rode down with the board in one map — a design that said of itself "past roughly a dozen bodies the page is shipping HTML nobody reads" — and at 73 lessons `/grammar` was **2.9MB of HTML**. The exercises for every node still come down in the layout, on purpose: the review and the checkpoints deal from finished lessons, so the board needs the map, and they are client-graded by design. `/grammar` alone lands the reader on their current node with `router.replace`; `/grammar?node=<id>` (the shape old grade reports link to) is forwarded by the same effect — one effect, because as two the default-node one ran second and overrode the deep link.

A lesson body teaches; the exercises are where the reader finds out whether they learned it. A `/grammar` lesson is **three screens — read → practise → done** (`src/app/grammar/stage.tsx`), and the XP is paid on the third: reading is exposure, answering is evidence.

The screens exist to keep the footer honest. When practice sat under the article in the same scroll, one button was gated on two different things and needed a checklist beside it saying which half was still owed. **One screen, one job, one button** — and the button is never disabled on the read screen, because it *is* the reading. On the practice screen the footer **stands down entirely**: the deck's verdict band is that screen's button, and a greyed-out "Darsni tugatish" beneath it was still a button — taking a strip of the screen, inviting a click, answering with nothing. It returns for the receipt, where finishing the lesson is once again the only thing to do. (The rail's own "Continue" hides on the same principle: it means *take me back to where I left off*, so on the lesson it would jump to it is a button whose job is already done — the index button takes the width and names itself instead.) Moving between screens is *not* navigation: the node never changes and nothing advances to the next lesson until the reader presses for it on the done screen. Both panes stay mounted with `display` toggled inline (not a utility class, which would lose the specificity fight) so going back to re-read a rule cannot throw away a half-finished set.

**The read screen reveals the lesson a beat at a time**, the button adding the next section and nothing ever being taken away, so the article builds itself under the reader and can be scrolled back over. This is not pacing, it is nerve: a page of a foreign language arriving all at once reads as *how much is left* before it reads as a lesson, and that is where a learner leaves. It also deleted the screen's disabled state — the old button greyed out until an IntersectionObserver saw the foot of the article, which could tell a reader who had genuinely finished a short lesson to keep reading.

**A beat is a section, not a paragraph** (`src/data/curriculum/beats.ts`). Splitting at every blank line turns a 300-word lesson into eleven clicks, trading dread for drudgery; headings are where the author already decided one idea ends, with `BEAT_MAX_WORDS` (110, about a phone screen) underneath so a long section still splits. The cut happens **on the server, on the MDX source** — `LessonBody` compiles to an opaque ReactNode and no client component can take one apart — so each beat is its own MDX compile. `/grammar/<node>` is statically rendered, so that is build time, one lesson per page. `beats.test.ts` holds the two invariants a reader would otherwise discover in production: **every beat closes what it opens** (a split through a `<Compare>` takes the page down) and **no word is lost or duplicated** (the reveal is a curtain, not an edit).

Two things that look like details and are not. Unrevealed beats are **not mounted** — a `hidden` beat is still in the document, which is a screen reader and a find-on-page reading straight past the curtain. And the scroll to a new beat uses `behavior: "auto"`: the pane carries `.lesson-fade`, a `mask-image`, and Chrome silently refuses a smooth programmatic scroll on a masked scroll container (measured: `scrollTop` 0 under `"smooth"`, 1,857px under `"auto"`). A glide that never happens is worse than a jump that does.

One progress bar spans the lesson — reading fills the first half (beats revealed, not pixels scrolled), practice the second (exercises settled, reported by the deck's `onProgress`). The deck therefore draws no indicator of its own; a second bar under the first was two answers to one question.

**Two budgets govern authoring, and both are enforced by tests rather than left as taste.**

**Body length** — `src/data/curriculum/body-budget.ts`. A rule node is **160–340 words** of prose (a `/courses` lesson is ~1,100 for scale); the `start` preface gets 300–620 because it argues rather than teaches. A node has four jobs and no more: what the rule is and what it costs, the one mechanic that makes it usable, the wrong version learners actually write beside the right one, and where it is scored. `bodies.test.ts` fails the build on an overrun and on a body that is unbroken prose (every one carries at least one `Compare`/`Callout`/`Steps`/table). Component tags and table pipes are stripped from the count, so a lesson cannot buy budget by moving a paragraph into a table.

**Exercise kinds** — five, and they are a **ladder, not a menu** (`EXERCISE_LADDER` in `types.ts`):

| Rung | Kind | Demands | Interaction |
|---|---|---|---|
| 0 | `flashcard` | *recall* — say the rule back from a cue | the vocabulary review's flip card; the reader rates themselves |
| 1 | `verdict` | *notice* — is this sentence wrong? | two buttons; a wrong sentence must carry its `fix` |
| 2 | `gap` | *choose* — which form fills the blank | 2–4 options of the *same* thing; the pick drops into the sentence |
| 3 | `error-hunt` | *repair* — which word, and what instead | tap the token; the correction replaces it in place |
| 4 | `builder` | *produce* — write the structure from parts | tap-to-place tiles, never drag (needs a pointer polyfill on iOS, dead to keyboards) |

`validateSet` enforces that a set **climbs**: kinds appear in non-decreasing rung order, at least two distinct kinds, 2–5 exercises. So every set ends on the hardest rung it uses, and production is where it finishes — noticing an error and being able to write the structure that avoids one are different skills, and only the last rung moves a band. Free-text ("rewrite this sentence") is deliberately absent: it cannot be graded without shipping the answer key to the client or sending every keypress to a model; `builder` is the honest version.

**`flashcard` is rung 0 because the ladder ranks evidence, not effort.** Recalling a rule from a bare cue is harder than spotting a broken sentence, but the card is graded by the reader — "Bildim" is a claim, not a demonstration — so it primes the rule and hands over to the rungs that can prove something. Being lowest is also what keeps it out of the last slot: the climb rule plus "at least two kinds" means a set can open with a card and never finish on one. Two consequences follow: **it earns no bonus** (`SELF_GRADED_KINDS` in `types.ts`; `isFlawless` drops those results, or a button labelled "I knew it" would hand out the XP the graded rungs are for), and **"Bilmadim" is an ordinary wrong attempt** — the card turns back to its cue and is asked again, the same "Again" the vocabulary review deals, which is what keeps the deck's one rule ("you do not move on until you have it") intact. `Flashcard.tsx` is that review card's flip, reused: same `[perspective]` / `preserve-3d` / `rotateY(180deg)`, two ratings instead of four (nothing here schedules a next review), and a hidden third face sizing the frame so the card cannot resize mid-flip.

The engine is pure, like `curriculum-core.ts`: `src/lib/exercises/types.ts` (the `Exercise` union + the ladder), `check.ts` (grading, the seeded bank shuffle, `validateExercise`, `validateSet`), `score.ts` (the bonus). None of the tap kinds has a Check button — the tap is the answer — and an un-settled pick is by definition a wrong one (a correct answer settles on the spot), which is how a standing wrong choice is marked without any extra state.

**Authoring is a JSON file, not more MDX**: `src/data/curriculum/exercises/<node-id>.json`, read by `practice.server.ts` beside the body. Answer keys stay out of MDX because the body sanitizer escapes `{`/`}`. A broken exercise is dropped on load (one typo must not take a lesson page down) and `src/data/curriculum/exercises.test.ts` is what fails loudly instead — it checks every set against the engine, requires both kinds in a set, and requires each builder to carry at least one distractor. **Gotchas:** tile banks are matched by a real subset-permutation search (`matchTiles`), so a reworded `accept` with a stale bank is caught rather than trapping a reader; and the bank shuffle is seeded from the exercise id, so server and client agree and a re-render never reshuffles tiles under a finger. New sets need `src/data/curriculum/exercises/**` traced in `next.config.ts` (already there) or practice vanishes in production only.

**The deck header names the task, and the prompt line is gone.** "Xatoni toping" above "Bitta so'z xato. Uni toping." is one sentence printed twice, and the second copy pushes the thing the reader is meant to be looking at further down the screen. The `prompt` stays in the data and renders `sr-only`, so assistive tech still gets the fuller wording. A per-exercise constraint therefore has nowhere to appear — if one ever matters, it belongs in the exercise itself, not in an instruction line.

**The verdict is a band pinned to the foot of the screen**, not a paragraph that grows under the question. It always occupies the same strip, so the reader's eye learns one place to look, and the `why` — the half that actually teaches — can never land below the fold on a laptop. The inline version needed a `scrollIntoView` on every settle to drag itself up; pinning deletes that problem rather than managing it. The band is also where the only pending action lives, so there is exactly one thing to press at any moment: **Check** while a builder has tiles down, **Continue** once the exercise has settled. Its tint is the verdict — green for right, coral for not yet, grey for revealed — and a wrong answer gets no `why`, because the reader still has the answer to find. No band renders when there is nothing to say and nothing to press: an empty strip is a promise that something is about to happen there. The action sits **beside** a one-line message and **beneath** a paragraph: sharing the row with the `why` cost the explanation half its width — the same sentence ran to six lines instead of four — and parked the button at the top of a block the reader finishes at the bottom. It wears the *same* green pill as the lesson footer's own button (`ACTION` in the file) — the two sit one above the other on this screen, and two different-looking primary buttons stacked read as two different kinds of action when only one is ever live. Above the band, the header stays pinned to the top and the exercise is centred in what is left: a three-line question pinned to the top of a tall pane leaves the reader looking at a field of white.

That layout needs the pane's full height to divide, so `PracticeDeck` **is** the practice screen — the stage hands it a bare `flex-1 overflow-hidden` box and the deck scrolls its own question column. The old `variant="section"` (practice inline under a lesson body, one scroll) is gone: nothing had used it since `/grammar` split into three screens, and a pinned band is meaningless inside someone else's scroll.

**The header names the task and nothing else.** It once carried four things at once — an eyebrow reading "Mashq", a live bonus pill, an "n of m" counter and a row of progress segments — a status bar sitting where the question should be, every element answering a question the reader had not asked. What a reader needs before reading a prompt is what kind of thing is being asked, so that is what is there: the rung's name and mark, in the rung's colour (`KIND` in `PracticeDeck.tsx`). The top-right slot is the one escape hatch and holds whichever help the exercise currently offers — a builder's authored `hint` once an attempt has been spent (it was declared in the type and rendered nowhere until then), and after two wrong tries the reveal. A hint behind a hover tooltip is a hint a phone cannot read, so it opens inline.

Gamification: a flawless set (every graded exercise first try, none revealed) pays `PRACTICE_BONUS_XP` on top of the lesson, shown on the receipt once earned rather than advertised on every question — a reward on screen all the way through is a running scoreboard, not an incentive. It is client-reported, so it is bounded twice — only a lesson that actually has exercises can claim it, and it is idempotent per lesson key like every other lesson payout.

Client side: `useLessonXp()` (`src/lib/lessons/progress-client.ts`) is the map, the write and the reward in one hook — `complete(vars, { source })` marks the lesson, bumps XP optimistically, and calls `celebrateXp()` so the pressed button pops and a "+25 XP" badge arcs into `#xp-pill` (or the toast pill on boards that have none). It no-ops on an already-finished lesson and never promises XP to a signed-out reader. Endpoints: `POST /api/lessons/progress` for every kind (paid content is gated there as well as on the page); `/api/courses/lesson-progress` stays for the courses client and writes through the same helper. Adding a fifth surface means a key builder, a `resolveLesson()` branch in `resolve.server.ts`, and nothing else.

### Career map (`/job`) — researched, bilingual job pages

A field is a landscape of jobs; opening a plate opens a panel written as a
lesson. Everything that panel prints beyond its geometry is **researched, not
remembered** — see `scripts/kasb/AGENT.md` for the full contract.

**The route is `/job`; everything behind it still says `kasb`.** Same split
`/grammar` keeps over `src/data/curriculum/**`, and for the same reason — the
URL is a name, the identifiers are a record. `src/data/kasb/**`,
`src/lib/kasb/**`, `/api/kasb/*`, the `imora.kasb.*` storage keys and the
`kasb:*` scripts are unchanged, and the word is the Uzbek for "profession" in
several hundred lesson bodies besides. `next.config.ts` carries a permanent 308
for `/kasb` **and** `/kasb/:path*`: the wildcard matters more here than it did
for `/grammar`, because every field and all ~890 job pages were in the sitemap
under the old prefix, so the whole subtree has ranking to hand over.

```bash
npm run kasb:field -- it                    # research → write → cite → check
npm run kasb:field -- it --only=qa-tester   # one job
npm run kasb:field -- it --fallback         # retry failures on the next CLI in the ring
npm run kasb:ai -- it                       # backfill the automation-exposure section
npm run kasb:ai-answers -- it               # write `aiRisk` from that section
npm run kasb:trim -- it                     # pull over-long answers back inside their word bands
npm run kasb:field-copy                     # translate the field catalogue
npm run kasb:job-names                      # translate the plate names
npm run kasb:admission-map                  # re-freeze the /admission join
npm run kasb:gen-index                      # rebuild research-index.json (prebuild does it too)
npx vitest run src/data/kasb/kasb.test.ts
```

`agy` (antigravity-cli) drives the research with web search; `cursor-agent`,
`codex` and `opencode` are also wired (`KASB_CLI=` to swap, and `--fallback`
walks the ring). Four steps, each reading the last one's file: dossier
(`scripts/kasb/briefs/<field>/<job>.md`, 14 sections) → answers
(`src/data/kasb/content/<field>.json`) → citations
(`src/data/kasb/sources/<field>.json`) → `kasb:validate`.

**"Which CLI" and "which model" fail separately, and the second is invisible.**
A CLI whose *configured* model is out of quota returns a bare "Agent execution
terminated due to error." on every job while `agy models` still lists fourteen
ids and every other model on the same account answers — and `--fallback` cannot
help, because it swaps the CLI, not the model. Diagnose with three probes, not
one: list the models, then send a one-word prompt to the default and to a named
model. `KASB_MODEL` picks it.

**A field's research is loaded per field, and there are two doors onto a
map.** `fieldJobsBare(slug)` is synchronous and gives the plates as the field
module authored them — id, name, kind, pay, coordinates, first-pass Uzbek.
`fieldJobs(slug)` is **async** and gives the same plates with the researched
answers merged in, importing that one field's dossier on the way. The bare door
is for anything that walks every field (the sitemap, the shortlist index,
`generateStaticParams`, the quiz's candidate pool — none of them prints a
researched answer); the async door is for anything that renders a panel.

The async one keeps the plain name on purpose: a caller that reaches for the
research and forgets gets a `Promise<Job[]>` and a type error, rather than a
page that quietly renders the pre-research first pass. `landing-facts.test.ts`
is the standing example — it checks that a landing tile quotes the *researched*
English verbatim, and `fieldJobsBare` would have passed its structural half
while comparing the quote against the wrong text.

Before the split, `content.ts` and `sources.ts` statically imported all 51
dossiers and all 51 citation lists, and `it.ts` merged the lot at module load.
That compiled to a single **16.1MB** server chunk that every kasb route pulled
in whole: measured, **145ms and 32MB of heap on a cold instance to render one
job**. Now it is one ~320KB chunk per field — 3ms and 1.5MB. Static `import()`
rather than `fs`, per `content/README.md` rule 5, so Next traces each chunk and
there is no `outputFileTracingIncludes` entry to forget.

**"Which jobs are researched" is a question about the corpus, so it does not
open the corpus.** `researchedJobIds` and `sourcedJobIds` read the generated
`src/data/kasb/research-index.json` (41KB) — the quiz asks it of ten fields on
every request, which used to mean loading ten dossiers. Rebuild with
`npm run kasb:gen-index` (`prebuild` runs it); `kasb.test.ts` re-derives it from
the corpora and fails on drift, the same guard `catalog-index.test.ts` puts on
its index.

**The split between hand-authored and generated is the thing to preserve.** A
field module (`src/data/kasb/<field>.ts`) owns geometry, names, edges and a
first-pass Uzbek answer, so a new field ships readable on day one. The pipeline
owns what the panel says, and it lands in JSON merged over the map at load
(`content.ts`) — a regenerated answer must never be able to move a plate.

Answers are `Bilingual`: a bare string is Uzbek (where ~790 unresearched jobs
sit), `{uz, en}` once researched, read only through `say()`. English is not a
localisation afterthought but the reading a student practising for IELTS
actually wants.

**The UZ/EN switch is on the hub beside the title, not only on a job panel** —
a reader who wants a different language wants it before reading fifty cards to
find their field. One stored value (`lib/kasb/lang.ts`) backs both, so the
choice follows them hub → map → job. That is why `npm run kasb:field-copy` exists: it
translates the 50-field catalogue into `fields.en.json`, read through
`fieldCopy()`, so the cards under the switch actually change. It is a
*translation* step, deliberately outside `kasb:field` — there is nothing to
verify against a register, and the dossier machinery would invite the model to
"improve" copy that was a deliberate choice. `src/app/job/page.tsx` stays a
server component for its metadata; `hub.tsx` is the client half.

**The plate names are the other half of that, and `Job.name` is `Bilingual`
because of it.** The names are authored in Uzbek in the field module, beside the
coordinates that place the plate; `npm run kasb:job-names` writes the English to
`jobs.en.json` and `job-copy.ts` lays it over the map in `fieldJobs()`, so
nothing downstream does anything but `say(job.name, lang)`. Same split as the
catalogue and the researched answers: generated copy never lands in the
hand-edited source someone moves plates in. It is all-or-nothing by test —
`kasb.test.ts` fails on a job with no English name, and on an "English" name
still carrying an `oʻ`/`gʻ` digraph — because one Uzbek plate among sixteen is
the whole switch looking broken. The map's own chrome (zoom, "you are here",
the axis) reads from a `COPY` dict in `career-map.tsx` for the same reason.
Metadata on `/job/<field>/<job>` stays Uzbek: it is written once on the server,
for search, and `say(…, "uz")` is what keeps a `Bilingual` from printing
`[object Object]` into a description.

**The eighth answer is `aiRisk` — "will AI replace this job?"** It is `day`'s
second half, which is the pairing the panel was missing, and it is a *lookup*
rather than an opinion: dossier section (1) collects the job's **ISCO-08 unit
group**, and the ILO, OECD and WEF exposure indices are keyed to that code, so
the answer carries a score, a scale, a year and a publishing body. It must name
which tasks are exposed rather than deliver a verdict on the job, and must say
when an index measures *task* exposure rather than *job* elimination. Dossiers
researched before section (14) existed are backfilled by `npm run kasb:ai`,
which appends only that section — a `kasb:dossiers --force` re-run would rewrite
every figure and fail `validate` against answers that were already correct.

**`kasb:answers` has no length gate, so `kasb:trim` is a normal part of
finishing a field.** The generator asks itself for 220/320 words against a
validator allowing 220/360 and still comes back at 362–510, most often on
`study`.en. `kasb:trim` re-asks for that one paragraph, shorter, and **refuses a
candidate carrying any number the original did not** — the failure mode of
"shorten this" is not that it stays long, it is that `EUR 726` becomes "about
EUR 700" on the way past. Word bands live in `scripts/kasb/bands.mjs`, imported
by both the trim and the check so the two cannot drift.

**`kasb:validate` is the gate and it catches sharpening, not invention.** Every
number in an answer must appear in that job's own dossier digit for digit (EUR
726 written as EUR 700 reads identically and destroys the page's credibility),
every domain named must appear there too (an invented job board is the most
costly thing this product can print), and the English must not be byte-identical
to the Uzbek.

**The pay table is the seam with `/admission`.** Its countries are exactly the
23 the admission catalogue sells packages for, so each row links to that
package and carries the route's language gate and tuition, frozen into
`admission-map.json` by `npm run kasb:admission-map`. It is frozen rather than
imported because the panel is a client component and the package catalogue
(`data/admission/packages.tsx` + 24 catalogue modules, ~115KB) has no place
in it; `kasb.test.ts` re-derives it and fails on drift, so re-run the script
after editing a package's stat strip. **Seven of the
23 are not gated on IELTS** — Austria on German, Japan JLPT, China HSK, the US
TOEFL, plus France, Spain and Czechia — so the label always travels with the
value, and a test asserts those seven are never marked IELTS.

### Universities (`/admission/universities`) — a cited corpus, not a table

The list ships **entry band, tuition and next deadline with the university's
own page cited behind each figure**, because those three numbers are the three
most-misreported in this market and a student cannot tell a real fee from an
agency's fee without the link. **A row is a university at a level**: `tum-ba`
and `tum-ma` are two records with their own citations, and the toolbar's degree
filter (bachelor's by default) shows one level at a time — a master's fee under
a bachelor's fee in the same column is the comparison this screen exists to
prevent. Page copy counts *universities*, not rows. `npm run uni:research` drives the **opencode**
CLI (`websearch` + `webfetch`) to produce one JSON record per university, and
`scripts/admission/uni-schema.mjs` **rejects a record whose band, tuition or
deadline is cited anywhere but the university's own domain**. The reader sees
that as the "Sources" button in the expanded row. Full pipeline:
`scripts/admission/UNIVERSITIES.md`.

Two things not to undo. **The sample fallback is load-bearing**:
`getUniversities()` serves the invented `universities-mock.ts` while
`content/admission/universities/index.json` is empty and reports
`source: "sample"`, and that single value drives the amber notice, the per-row
"not yet verified" label and `robots: noindex` on the page — the day the first
researched record lands, all three flip on their own. And the list component is
`"use client"`, so it receives rows **as props from the page**; the loader is
`server-only` and `content/` never enters the bundle.

**A deadline is the one figure an admin may set by hand, because it is the one
that expires on its own.** A research run that was right in March is wrong in
September with nobody having touched it: on 2026-09-16 four records were
serving dates that had already passed, and the lowest-band one was the first
row on the page. ImoraAdmin's **Uni deadlines** tab searches the corpus and
repairs one; `npm run uni:validate` is what finds them (it reports them as
`stale` and **exits 0**, so nothing currently fails because of them).

The edit is a row in Neon (`university_deadlines`), merged at read time by
`getUniversitiesWithDeadlines()` — **not** a write into
`content/admission/universities/`. That corpus is a *static import*, compiled
into the bundle, so a file written from the admin app would work in dev and
change nothing in production until the next deploy. This is the
`cambridge_assets` override shape, not the Cambridge test-editor shape, and
which one applies is decided by whether the reader's loader uses `fs` or
`import`.

```bash
npm run uni:validate                      # errors fail; stale only warns
npm run uni:validate -- --fail-stale      # stale fails too — the nightly job
npm run uni:apply-overrides -- --dry-run  # what the drain would fold in
npm run uni:apply-overrides               # fold them in, delete the rows
```

**The override is a patch queue, and it drains.** Rule 1 in
`content/README.md` is one home per content type, and it names the failure:
256 drill files beside 1,008 rows, 233 of the files stale behind admin edits,
and an audit that read the files giving the wrong answer about the product. A
second home is only safe while it is temporary, so `uni:apply-overrides` folds
each override into its record file — same citation swap the reader sees — runs
it through `validateRecord` with the university's own domain, and deletes the
row. Run it before a research pass; after it, `content/admission/universities/`
is once again the whole truth. A record it cannot validate stays pending rather
than being dropped, because losing the correction would leave the expired date
in the file.

**Staleness is caught by the calendar, not by a diff.** `--fail-stale` is off
by default and on in `.github/workflows/content-freshness.yml` (nightly). A
time-dependent check in the PR gate fails a branch that passed on Friday, the
author learns the red X is not about their change, and from then on it is
noise.

**And the page no longer takes the corpus's word for it.** `isPastDeadline`
and `compareByDeadline` (`lib/admission/university-deadline.ts`) mean an
expired row is struck through and labelled "passed", the detail panel says the
date *has passed* instead of that it "is the next application deadline", and
"Deadline: soonest" sinks expired rows beneath every live one — soonest means
the next one a reader can still apply to. `today` is computed on the **server**
and passed as a required prop: a clock read during hydration can disagree with
the one the HTML was built with. This is the half that holds whether or not
anybody notices, which is why it matters more than the data fix.

Three things hold it together:

- **The citation moves with the date.** The edit requires a source URL on the
  university's own domain (`sameSite`, the same rule `uni-schema.mjs` enforces)
  and that page *replaces* the deadline's entry in `sources`. Keeping the
  researched citation would leave the Sources list pointing at a page showing a
  different date — a citation that no longer backs its own figure.
- **Only `deadline`.** Band, tuition and scholarship stay research-only:
  a hand-typed fee beside a "Sources" button is the failure the corpus exists
  to prevent. `updated` is left alone too — it records a research run.
- **Nothing handed to `cached()` may be a `Map`.** It is serialised through
  `unstable_cache` in production and comes back `{}`; `next dev` skips that
  layer, so the Map version worked by hand and failed the production build with
  `b.get is not a function`. The cached value is an array and the Map is built
  on this side of it.

### ISCED-F is the join key, and `/majors` is its first consumer

`Major.isced` is an ISCED-F 2013 detailed code and so is
`UniProgram.isced` on every researched university programme. That one code is
what lets a plate on `/majors` answer **"which universities teach this"** — the
panel's list comes out of `content/admission/universities/`, joined by
`src/lib/majors/universities.ts` on the server page and handed to the client
panel as props. There is no second corpus and no per-major list: a major gains
a university because somebody researched that university, which is the only
form in which the panel's numbers can be trusted.

```bash
npm run majors:isced-index    # majors corpus → scripts/lib/isced-codes.json
```

The frozen list is what `uni-research.mjs` prints into its prompt and what
`uni-schema.mjs` validates against, the same freeze-and-pin shape
`kasb:admission-map` uses; `src/data/majors/isced.test.ts` fails the build on
drift. **Add or renumber a major and that file is stale**, and the symptom is a
research run whose codes are all rejected.

Four properties, each of which is a decision rather than an accident:

- **The join is many-to-many and that is correct.** Three plates share `0613` —
  software engineering, applied programming, data science — because our
  taxonomy is deliberately finer than ISCED's there. One Computer Science BSc
  therefore answers all three, which is true of the degree.
- **A code is a classification, not a figure, so it carries no citation.** It is
  absent from `CITED_FIELDS` on purpose: no university publishes its ISCED
  codes, so demanding a source on the university's own domain would be
  demanding evidence that does not exist. It is checked against the frozen list
  instead — a well-formed code nothing on the map carries joins to nothing and
  would sit in the corpus looking correct indefinitely.
- **`isced` is optional and omitting it is a real answer.** Materials
  engineering and nanotechnology are real fields with no plate; "Integrated
  System Eng." is a name too vague to classify. Those stay uncoded, still list
  on `/admission/universities`, and reach no major. A wrong code is much worse
  than a missing one — it puts a university in front of a student choosing a
  different subject.
- **The sample corpus can never reach `/majors`.** That page has no amber
  notice, no per-row warning and no `noindex`, so an invented row would be
  presented there as fact with nothing to contradict it.
  `universitiesForMajor` takes the loader's `source` and returns nothing for
  `"sample"`, *and* `universities-mock.ts` types its programmes as bare strings
  so a fixture row cannot carry a code at all. Two locks, because the failure
  is silent.

Bare-string programmes are still accepted by the schema and normalised to
`{ name }` by the loader, so no record had to be rewritten in one go — the same
accept-both migration the TTS `speakers`/`voices` split runs. The eighteen
records that predate the field were coded once from a table in
`scripts/archive/uni-backfill-isced.mjs`, which is provenance, not a step.

**The same key is what unblocks the two sections still marked pending on the
panel.** OECD *Education at a Glance* earnings-by-field and Eurostat graduate
employment are published against these codes, which is the whole reason
`Major.isced` exists; `major-panel.tsx` already has the named, empty sections
waiting for them.

### Product news

`/news` is the changelog the app shows its own learners, and `src/data/news.ts` is the publish button: add an entry at the top of `NEWS`, deploy, done. No Firestore collection and no admin screen — news is written by the team, not a user, so a TS file that ships with the build cannot render a half-written draft. `news.test.ts` fails on an out-of-order list, a duplicate id or an off-site link.

Ids are permanent: they anchor a post (`/news#vocabulary-games`) **and** they are the read-state key, so renaming one re-notifies everyone who had already read it. Dates are plain `YYYY-MM-DD` calendar days, parsed and formatted from the string (`src/lib/news.ts`) rather than through `new Date()` — an instant would put the same post on different days for a reader in Tashkent and one in London, and a locale-formatted date would break hydration.

Unread state is device-local (`localStorage: imora.news.seen`, a list of ids) and deliberately does not reconcile with the account: nothing here gates access, so re-reading a post on a second phone costs nothing and a server round trip would buy nothing. Two rules decide the count — a post is unread until its **id** is stored (not until a timestamp passes, which two same-day posts would race), and only posts from the last `UNREAD_WINDOW_DAYS` can be unread at all, so a first-time visitor is not met with the whole archive as a "9+" badge.

Each post also has a permalink at `/news/<id>` (public, in the sitemap, `generateStaticParams` over the whole list) — the address an announcement is shared at, since the feed marks everything read on sight. `detail` is the longer body shown only there; `screens` is a gallery of iPhone frames (`phone-mockup.tsx`). A screen with no `src` draws a skeleton of the app's own layout rather than a grey box — an announcement written ahead of the build is claiming the screen exists, so it should look like it does; dropping a capture in `/public` and naming it in `src/data/news.ts` is the whole swap.

The pure half of the logic (dates, the unread rule) is `src/lib/news-core.ts`, not `news.ts` — the permalink renders on the server, and a `"use client"` module's exports are references there, not callable functions. Same reason the category chip lives in `post-parts.tsx`: Phosphor icons render through a React context and cannot mount in a server component.

`MoreMenu` owns the badge and is the only route to News at every width — the rail's scrolling nav puts it below the fold on a 900px window, and its pinned footer has no slot to spare. Nothing else may render the count, or the same unread state gets drawn twice and drifts.

### The barrel rule — enforced, not remembered

**No module may statically import a whole corpus**, and
`src/data/content-barrels.test.ts` is what says so. It walks `src/data`,
`src/lib/content` and `content`, follows each module's *static* relative
imports transitively, and fails when one pulls in more than 1MB.

This is the one architectural defect this codebase kept rebuilding. Three times
a content type was authored as one file per item and then gathered into a module
with one `import` per item — vocabulary decks, kasb field dossiers, admission
lesson bodies. Every time the bundler compiled that barrel into a single chunk
holding the whole library, and every route touching any part of it loaded all of
it. Measured before the fixes: kasb 16.1MB in one chunk, 145ms and 32MB of heap
on a cold instance to render one job page; admission 4.2MB, carried by
`/api/bot/telegram` and `/api/telegram/daily`, whose job is to send one reminder
message (4.5MB parsed to write it; 152KB now). Each was found by symptom, months
later, by someone measuring a slow route.

**The budget is bytes, not imports, because counting siblings cannot tell the
two shapes apart.** `italy.bodies.ts` gathers that one package's fifteen lessons
and *is* the unit loaded lazily — 172KB, correct as written. `bodies.ts`
gathered all thirty packages and was the defect. Both are "one import per item";
only one grows with the library.

The fix is always the same, and it is `content/README.md` rule 5: a **registry
of `() => import(…)`** keyed by id, resolved for the item actually asked for.
`src/lib/content/vocabulary.ts`, `src/data/kasb/content.ts` and
`src/data/admission/bodies.ts` are the three worked examples. Next traces each
chunk on its own, so nothing is lost and no `outputFileTracingIncludes` entry is
needed.

Two consequences worth knowing before you hit them:

- **The accessors become async, and that is the guard.** `fieldJobs`,
  `lessonBody`, `getAdmissionLessonSources`, `packageLessons`,
  `formatAdmissionPlanMessage` and `computePlanStats` all return promises now. A
  caller that forgets gets a type error rather than a page that quietly renders
  the wrong thing — which is why `fieldJobs` kept the plain name and the cheap
  synchronous door is `fieldJobsBare`.
- **A route still *carries* every chunk; it just stops *loading* them.** NFT has
  to trace every `import()` target, so the function's disk size barely moves.
  The win is cold-start parse and heap, and that is the number to measure.

`READ_WHOLE` in the test is the exemption list. An entry is a claim that every
byte is needed on every read, with the reason — `src/data/kasb/it.ts` is there
because the sitemap and the quiz pool genuinely walk all 55 fields' geometry. It
is not a way to silence a finding: if the module is read one item at a time, it
belongs in a registry instead. A second test fails if an exemption names a file
that no longer exists.

### Content cache

`src/lib/content-cache.ts` — dual-layer TTL cache wrapping content reads (local JSON + Neon/Firestore fallbacks):
1. **In-process Map** — zero-cost hits within a warm instance.
2. **Next.js Data Cache** (`unstable_cache`) — shared across Vercel instances, survives cold starts.

Default TTL: 5 min. Cambridge catalog: 1h prod. In `next dev` the Data Cache layer is skipped and the in-process TTL defaults to **2 minutes** (was 2s) so hot reloads don't burn Spark. After a re-seed, use `invalidateContentCache()` or wait for natural TTL expiry. Daily drill hub badges read `drills_meta/daily` — refresh with `npm run drills:rebuild-counts` after bulk drill seeds.

**Watch quota while developing.** Cambridge content comes off disk (and is file-traced into serverless via `outputFileTracingIncludes`). Product data goes to Neon (`DATABASE_URL`). The Firestore Admin path is only the Cambridge catalog fallback when local books are missing. For live content authoring use a short TTL; for UI work the 2-minute default is enough:

```bash
CONTENT_CACHE_LIVE=1 npm run dev              # ~2s TTL while editing content
CONTENT_CACHE_DEV_TTL_MS=600000 npm run dev   # hold content for 10 min
```

`CONTENT_CACHE_BYPASS=1` does the opposite — no cache at all, for seeding.

### Rate limiting

`src/lib/rate-limit.ts` — sliding-window limiter with two backends, and which
one a limit gets is **opt-in per call site**.

The default is an in-process `Map`: counts per function instance, so the real
ceiling is the stated limit times however many are warm. That is correct for
every limit whose actual wall is somewhere else — a durable per-user counter in
the store, or an operation cheap enough that a multiplied ceiling is still a
ceiling.

`shared: true` sends the scope to Upstash Redis instead, one counter across all
instances. Reserved for the limits that *are* the wall: guessing a secret,
spending money, or mailing an address the caller chose. Per-instance counting
does not weaken those so much as delete the property they exist for — a 6-digit
Telegram login code guessed at 10/min/instance falls N times faster with N
instances, and nothing downstream notices.

**Eleven scopes carry it**, pinned by `src/lib/rate-limit-shared.test.ts`, which
also fails if a scope is shared in one route and not another (two counts, so
neither is the advertised limit). Every one is a once-or-twice-in-an-account's-
life event, which is what makes the set affordable: the Upstash pipeline is four
commands per request, so a scope on the reader's normal path costs ~72 commands
per active day against a free allowance of 500K a month. All ~70 call sites were
shared once, which put the whole app's ceiling at **~230 daily users** — and put
a Redis round trip on the reader's path for a check the database mostly already
performs, against the "fewer round trips" rule above. `auth.telegram.session.poll`
is the one to keep in mind: ~200 polls per login attempt, so sharing it alone
would outspend every other scope combined.

`/api/grade` is shared for a reason worth not undoing. `assertGradeQuota` reads
`grade_usage` **without locking** and `incrementGradeQuota` only runs *after*
Gemini answers, so concurrent submits can all pass the check against the same
stale count. The burst limit is what bounds that window; the durable quota is
the budget, not the concurrency guard.

Without the `UPSTASH_*` pair those eleven degrade to per-instance — still
counted, never uncounted — and `register()` in `src/instrumentation.ts` names
them at boot. That warning is deliberately narrow: it means the guessing,
mail-sending and spend walls are soft, not that rate limiting is off.

### Scripts

**`scripts/README.md` is the index — read it before adding a script.** Every
data, content and ops script lives there, one folder per domain. Nothing sits
loose at the repo root or at `scripts/`; a new script goes in an existing folder
or gets a new one. They load `.env.local` themselves and use the Admin SDK
directly.

| Folder | What lives there |
|---|---|
| `scripts/courses/` | Courses, lessons, curriculum (the grammar spine) — author → verify → publish |
| `scripts/admission/` | Admission-package lessons (`/admission`) **and** the researched universities corpus — see `scripts/admission/UNIVERSITIES.md` |
| `scripts/kasb/` | Career-map research (`/job`) |
| `scripts/cambridge/` | Exam-book import: PDF → OCR → structured test JSON |
| `scripts/bbc/`, `scripts/voa/`, `scripts/librivox/` | Outside audio sources |
| `scripts/tts/` | Listening drills we write ourselves: write → validate → synth → upload |
| `scripts/drills/` | Visual drill assets (plans, diagrams) + visual validation |
| `scripts/vocab/`, `scripts/mascot/` | Vocabulary word index, mascot SVGs |
| `scripts/db/` | Neon + Firestore: schema, health, migrations, seeding, backfills |
| `scripts/admin/` | User / partner / email operations |
| `scripts/media/` | R2 uploads and asset processing |
| `scripts/lib/` | Shared helpers — imported, never run |
| `scripts/archive/` | One-off scripts that already ran. Provenance only, never re-run blind |

The most-used entry points:

| Script | Purpose |
|---|---|
| `scripts/db/db-init.mjs` | Create the Neon `documents` table + indexes |
| `scripts/cambridge/AGENT.md` | Agent instructions for PDF → JSON extraction |
| `scripts/cambridge/cli.mjs` | Cambridge CLI (validate, normalize, scaffold, patch-reading, seed) |
| `scripts/courses/gen-lessons.mjs` | AI-generate lesson MDX content |
| `scripts/drills/productive/AGENT.md` | Writing + Speaking drill generation (`/drills/writing`, `/drills/speaking`) |
| `scripts/courses/seed-curriculum.mjs` + `seed-lessons.mjs` | Publish courses to Neon (`npm run courses:publish`) |
| `scripts/voa/gen-drill.mjs` | Transcribe + gen IELTS drills from VOA MP3 via Gemini CLI |
| `scripts/voa/import.mjs` | Fetch VOA episode manifests |
| `scripts/bbc/sync.mjs` | Sync BBC podcast episodes |
| `scripts/tts/synth.mjs` | Synthesize TTS audio for listening drills |
| `scripts/media/upload-cambridge-to-r2.mjs` | Upload Cambridge media to Cloudflare R2 |
| `scripts/admin/set-admin.mjs` | Grant `admin` custom claim to a user |

### Required environment variables

```
NEXT_PUBLIC_APP_URL                # https://imora.uz
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN   # www.imora.uz (/__/auth/* is rewritten
                                   # to <project>.firebaseapp.com)
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
DATABASE_URL                       # Neon — product store (profiles, sessions, plans)
NEXT_PUBLIC_R2_PUBLIC_URL          # Cloudflare R2 public domain for images
R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET
UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   # rate limiting (prod)
CRON_SECRET                        # Bearer token for /api/telegram/daily (hourly cron)
TELEGRAM_BOT_TOKEN                 # bot token for sending reminder messages
TELEGRAM_WEBHOOK_SEC               # required — webhook fails closed if unset
GEMINI_API_KEY                     # writing/speaking grade
LEMONSQUEEZY_WEBHOOK_SECRET + LS_VARIANT_*
```

See `.env.example` for the full list.

### Product store (Neon) vs Firestore fallback

`src/lib/db` is a Firestore-shaped API over Neon (`documents` table). Almost every product collection (`profiles`, `practice_sessions`, `study_plans`, `drills`, `curriculum`, payment orders, aggregates) lives there.

**No content is seeded to Firestore any more.** `scripts/db/seed-firestore.mjs`
is gone: its Cambridge half fed a fallback no deploy can need, and its
`curriculum`/`lessons` halves wrote copies nothing read. The scripts that
write the Neon copies the app actually serves are `seed-curriculum.mjs` and
`seed-lessons.mjs` (`npm run courses:publish` runs both). Judge a seed script
by its import, not its name — `seed-reading-drill.mjs` and
`rebuild-drill-counts.mjs` wrote to Firestore for months after the app
stopped reading it.

**`npm run build` ends with `scripts/lib/check-tracing.mjs`** (`postbuild`):
it reads every route's `.nft.json`, finds each `fs` read of `src/data/**` in
the route's compiled chunks, and fails the build if that route traces none of
the files it reads. That is the bug class `outputFileTracingIncludes` exists
for, caught by the build instead of by a user. It is also why the Firestore
Cambridge fallback could be deleted: a function that needs it can no longer
be deployed.

Firebase Admin (`adminDb`) touches **no content**: auth, `cambridge_assets` (admin image overrides), Telegram and account operations only.

| Collection (logical) | Contents |
|---|---|
| `src/data/cambridge/books/**` (files) | Book metadata + full `CambridgeTest` — the only copy |
| `drills` | AI-generated daily drills with difficulty tags (Neon) |
| `curriculum` / `lessons` | Course structure + MDX lesson bodies (Neon) |
| `curriculum/internal` | Unpublished sections — admin sessions on the website only |
| `practice_sessions` | Per-user practice history (Neon) |
| `profiles/{uid}/aggregates/*` | Recent sessions, skill bands, completed tests/drills |
| `cambridge_assets` | Admin image overrides |
| `profiles` | XP, streak, Pro (`isPro`, `proExpiresAt`, `proPlan`) |

### Firestore operations

Deploy rule changes: `firebase deploy --only firestore:rules`

Content reads happen only in server components/API routes — off disk for Cambridge content, otherwise through `src/lib/db` (Neon). Never expose answer keys to the client before exam submission.
