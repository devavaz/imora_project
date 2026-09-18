# Drills — authoring, visuals, keys and review

Reading and listening drills: layout variety, the pictures map and diagram types require, answer-key balance, where the corpus lives, and what review shows afterwards.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Layout variety

**Drill UI layout variety (listening + reading):** completion types must rotate handout
shapes — not every flow chart is a vertical `↓` chain, not every table is a 3-col hire
grid. Before authoring `flow_chart_completion` / `table_completion` / `note_completion`,
run `node scripts/lib/layout-inventory.mjs <kind>` and pick an underused layout.
New drills that pile onto the dominant shape fail validate (`scripts/lib/context-layout.mjs`).
Layout banks live in `.grok/skills/gen-drill/SKILL.md` and `gen-reading-drill/SKILL.md`.

## Map, plan and diagram drills need a picture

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

## Answer-key balance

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

## Where the reading corpus lives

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

## Generating drills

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

## Review — locating the answer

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

## Pacing and the drills hub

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

## Rendering a word bank

**A word bank has to be drawn.** `cd-questions.tsx` renders the note / form /
summary / table branch itself, and it used to drop `group.choices` on the floor
— so "choose your answers from the box below and write the correct letter, A–K"
printed with no box, across 292 exam questions in 58 groups. The legacy
`CompletionView` had been drawing it the whole time; the CD branch now prints
the same `CdOptionsList` the matching types use. Two drills whose instructions
promised a box *and* "NO MORE THAN TWO WORDS from the passage" had that
contradiction removed rather than the box.

## Staged rewrites, and checking a plan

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
