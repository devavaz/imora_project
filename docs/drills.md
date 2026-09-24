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

## The corpus has to be swept, not just gated

**`validate-reading-drill` is a gate; `drills:audit` is the sweep.** The gate
sits in front of `cambridge:seed-reading` and judges one drill, so it only ever
saw the drills someone remembered to run it on — and 143 published drills
carried an ERROR it would have printed. `scripts/drills/audit-corpus.mjs` runs
it over all 1,038 and groups findings by rule rather than by drill, because
that is the shape of the decision: forty drills failing one rule is one fix,
and one drill failing forty is a different conversation.

It spawns the validator per drill rather than importing it — that script is a
top-level program over one drill, and rewriting it into a library to save
process startup would put the checks themselves at risk. What it does avoid is
the network: the validator loads the whole corpus on every run to compare a
drill against its peers, so the audit snapshots that query once into
`DRILL_CORPUS_CACHE` and every child reads the file.

Running it found two bugs in the validator before it found anything else, both
invisible to a one-drill run:

- **A check that fails what it means to spare.** The single-block summary rule
  hard-fails a *new* draft and warns on a shipped one, and it told them apart
  by the draft file's mtime. A published drill has no draft file, so `statSync`
  threw and the catch called it fresh — every live summary failed a rule
  written to grandfather it, 46 of them. No path means nothing to date, which
  means not fresh.
- **A rule that fires where the thing is not used.** Paragraph letters are the
  answer pool for the two types that point at a paragraph and decoration
  everywhere else; warned unconditionally, it fired on 188 drills of which 186
  have no use for a label. A warning at that hit rate stops being read.

And one finding that was not a defect at all: 44 of the 83 multi-select drills
carry no per-item prompt, because a real paper prints that question as the
instruction above the options — "Which TWO features of the 'flow state' are
mentioned in the text? Choose TWO letters, A–E." The renderer prints the
instruction line, so the candidate is asked the question; adding a prompt would
print it twice. The rule now excuses it only when the instructions actually
carry a question, and `cd-questions.test.tsx` holds the rendering that
conclusion rests on. Which is the point: whether a row is a defect is a
question about the screen, and the only way to answer it is to render.

## The reading sweep of September 2026

An audit of the 1,038 live reading drills found problems no single-drill gate
would: 754 were AI-written under fake source links ("Adapted from The
Conversation" over 404s and `-12345` ids); the multiple-choice key was the
uniquely longest option 41% of the time against a 25% chance rate; NOT GIVEN
was 17–21% of TFNG/YNGN answers against Cambridge's 26–27%, with 28 drills
having none; YNGN ran over purely factual passages; and 451 drills had no
`evidence`. Every repair below dry-runs, was read before `--write`, and has a
backup to return to (`.tmp/backups/reading-drills-2026-09-24.json`).

- **Sources.** 624 drills relabelled `original` (the old claim kept in
  `source_unverified`), 130 verified sources kept; `source-label.ts` prints
  nothing for `original`. Then all 761 unsourced passages fact-checked: 61
  flags on 57 drills, each read by hand, verdicts in
  `factcheck-decisions.json`. The script protects evidence and completion keys
  but **not** MC options or TFNG statements — grep the question text after any
  passage edit (it caught three).
- **Multiple choice.** New distractors on 142 questions, each re-solved blind;
  that pushed "key is longest" to 0%, itself a tell, so `balance-mc-lengths`
  brought it back to 21%.
- **Question type.** 40 YNGN drills over factual passages retyped TFNG; 17
  whose statements are framed as views ("The writer believes…") stay YNGN and
  are listed for rewording.
- **NOT GIVEN.** 94 new statements in 79 drills. The first draft made 82% of
  them comparisons (Cambridge: 27%), a new tell, so the script rotates detail /
  cause / consequence / comparison. Four drills still had none after the
  judge's rejections; those were written by hand.
- **Evidence** — see "Evidence cannot be backfilled by search" above.
- **Passage order.** With evidence on every item, the audit could finally see
  order: 74 TFNG/YNGN/MC/sentence-ending groups jumped backwards through the
  passage, which trains re-scanning the exam never rewards.
  `drills:reorder-by-evidence` renumbers each item (prompt, options and key
  move together) to the slot its evidence earns. NOT GIVEN items sit at their
  near miss.
- **Word limits** — see "A key the instructions forbid" above.
- **The control nobody could find.** The CD question pane drew TFNG, YNGN and
  multiple choice itself and never rendered the evidence control, so on those
  types "why?" did not exist. It is now a worded "Show evidence" toggle under
  each wrong answer (`EvidenceToggle`), and the matching types' red "!" became
  the same toggle — on drills only, since a mock test has nothing to highlight.

Then, with agy capped, the last two jobs ran under Codex (`AI_CLI=codex` in
`lib/agy-json.mjs` — same prompts, same cache, read-only sandbox):

- **Off-topic NOT GIVEN.** "Auroras on Jupiter are much larger than those on
  Earth" reuses the passage's words around a subject it never names, so it
  clears the 25% word-overlap bar and is dismissed on sight. `repair-not-given
  --screen` has a reader flag those: 26 in 140 drills. 24 rewrites passed the
  gates; 6 were rejected by hand (two risked being TRUE, four were clumsy), 18
  written. Rerun with `--skip` — the reviewer's rejections are not stored, and
  the 20 from the first pass were recovered from its log.
- **View-framed YNGN.** 11 drills over factual passages asked "The writer
  believes…". `retype-factual-yngn --reword` restates each as the plain claim,
  and a blind judge must reach the mapped verdict (YES→TRUE, NO→FALSE); 10
  passed and were retyped. The eleventh, why-we-yawn, failed because its key
  was wrong: "yawning in a meeting is a sign of extreme exhaustion" was keyed
  NOT GIVEN over a passage that says it is "just" the brain cooling. Fixed by
  hand.

Still open: multi-select passages split one pair per drill, which fold
naturally into full-length passages with several question groups.

## Submitting is its own corpus check, and its own failure surface

**`drills:audit` judges how a drill is made; `drills:audit-submit` asks the
learner's question** — when I press Submit, does what I typed reach the marker,
and does the key it is marked against agree? `scripts/drills/audit-submit.ts`
answers it by *being* the submit path rather than describing it: it builds the
answers a flawless candidate would give from each drill's own key and puts them
through `JSON`, `normalizeAnswers` and `scoreGroup` — the three things that
actually stand between a keystroke and a mark. Anything short of full marks is a
mark no learner can earn either. All 1,497 published drills (1,038 reading, 459
listening) come back clean; run it after any change to the marker, the wire or
the corpus.

It is TypeScript under `tsx` for the reason `drills/productive/validate.ts` is:
a checker that reimplements the marking rules drifts from them, silently, and
the drift only shows up as a learner losing a mark they answered correctly.

The faults it looks for are the ones that render and mark *silently* — a
question numbered outside 1–40 (`normalizeAnswers` drops it, so the answer never
reaches the marker), a question in range with no key (a mark nobody can score,
counted in the denominator anyway), a range and an item list that disagree, and
a key naming an option the drill does not print.

### What the submit path itself got wrong

The corpus was clean; the path around it was not. Four faults, each of which
cost a learner work they had already done:

- **Two different drills could share one practice-session key.** With no
  explicit `submit_id`, `recordPracticeSession` derives one from module +
  source + question type, and 88 of the 1,038 reading drills share a (source,
  question type) pair with another — seven `short_answer` drills all read
  "original". Two of them finished inside the three-minute dedupe window
  collapsed into one write: the second earned no XP, advanced no streak, never
  reached the attempts feed, never marked its drills done on the account and
  never ticked the plan task that asked for it. Nothing failed — the write
  returned `duplicate: true` and the browser, which does not read the reply,
  carried on. `lib/drills/set-session.ts` now gives each run of the runner its
  own id; a network retry re-sends the same one, so the write stays idempotent
  where it should be. The productive drills reached this conclusion first
  (`drillSessionInput`), and the reading runner never got the fix.
- **A database blip told the learner their drill did not exist.**
  `getDrillById` caught every error and returned `null`, the Pro gate read that
  as "no such drill", and `/api/drills/submit` answered **404** — the one status
  a client is right never to retry — for a drill the learner was looking at.
  The db client raises a saturated pool as a *retryable* error precisely so the
  route can answer 503. It does now, and so does `/api/drills/item`. The same
  applies to the Pro check: a profile read that fails is not proof a learner is
  not Pro, and "Pro required" sends a paying customer to the pricing page with
  their attempt lost, so `readUserPro` reports `degraded` and the route answers
  503.
- **Submit was dead until every question was answered.** The full paper has
  never worked that way — it submits whenever asked and confirms first, naming
  what is blank — but a drill hard-disabled the button with nothing on screen to
  say why, so a reader who could not answer one item could neither finish the
  drill nor see the answer that would have taught them it. Both runners now use
  the paper's own `CdSubmitConfirm`, and only when something is outstanding.
- **A multi-select counted as complete on the first tick.** The renderer mirrors
  the selected array across every question number in the range so the navigator
  can tick them all, so counting numbers that hold an answer said "2 of 2" when
  one box was ticked: the set submitted as finished and the second mark was
  simply lost. `lib/drills/sheet-progress.ts` counts the ticks.

Marking is a pure read — the same answers score the same way every time and the
route writes nothing — so the runner now sends it through `postJsonWithRetry`,
and a 401 (the five-day session cookie expiring while the drill was open, not a
reader who is signed out) re-mints the cookie and marks the sheet instead of
asking them to sign in and lose it.

## Evidence cannot be backfilled by search

**451 drills have no `evidence`, so "why?" does nothing on them, and the
obvious repair does not work.** The tempting fix is to search the passage for
the sentence that best matches the prompt — cheap, and for `matching_information`
it can even be restricted to the paragraph the key already names, so a miss
still lands in the right region.

Measured against the 54 matching_information items that *do* carry authored
evidence, best-overlap scoring reproduced it exactly 20% of the time and picked
a different sentence **56%** of the time. The reason is the task itself: a
matching prompt is a deliberate paraphrase, sharing as little vocabulary with
its target as the author can manage. "The lack of understanding about what
gives the storm its distinctive tint" points at "the exact chemical processes
causing this vivid coloration are still a mystery" and shares not one content
word with it. Lexical overlap is not weak here, it is anti-correlated with the
answer.

So evidence stays an authoring output — `cambridge:gen-reading` writes it with
the passage in hand — and the backlog is a generation run, not a repair script.
Recorded here so the next person does not spend the afternoon rediscovering it,
and so nobody ships a highlight that is wrong more often than right. A wrong
highlight is worse than an absent one: it teaches the passage says something it
does not.

**And then it was authored (2026-09-25).** `drills:backfill-evidence` gives agy
one drill at a time with the passage, every question and its key, and keeps a
quote only if it is verbatim in the passage, sits in the paragraph a
paragraph-keyed answer names, and — for "choose TWO" — comes one per correct
letter. 2,106 items in 474 drills, none refused by those checks; a hand read of
28 found one weak pick and no wrong one. Two traps worth knowing: agy keys its
JSON `"Q3"` about as often as `"3"`, and a lookup on `"3"` alone silently
discarded nearly every answer as "no quote"; and a quote that is verbatim can
still be the wrong sentence, which only reading catches (`--show` prints them).

## The options have to reach the screen

**An option stored as a map is an option that never renders.** `options` is
`Choice[]` — `[{ label: "A", text: "…" }]` — and 209 items across 52 live
drills held `{ "A": "…", "B": "…" }` instead. The two are indistinguishable
until something asks for `.length`, and `CdQuestions` is what asks:
`(item.options?.length ? item.options : group.choices) ?? []`. On a map that
length is `undefined`, so it fell through to `group.choices` — which a
`multiple_choice` group does not carry, every option being per-item — and drew
an empty list. The candidate got the stem, no radio rows, and no way to answer.
80% of the reading multiple-choice pool shipped that way. `drills:repair-mc-options`
converts them; `validate-reading-drill` already called the shape an error.

Two things this cost beyond the 209 questions, both worth remembering:

- **A validator that dies mid-run reports nothing.** The same malformed shape
  crashed `validate-reading-drill` on `item.options.map(...)` a few checks
  later, so the drill it was meant to catch is precisely the drill it could not
  finish auditing. It now reads options through the same `optionsOf`
  normalisation the repair scripts use, and lets the shape error do the
  complaining.
- **A census cannot count what it cannot parse.** `validate-keys` derives pool
  width from the options, so those 52 drills were *absent from the balance
  table* — reading multiple choice read n=96 and flat. With them counted it was
  n=305 and B 44%, χ²=97.5: a student who always picked B scored 44% without
  reading the passage. `rebalance-keys` flattened it to 25/25/25/25. A green
  check on a sample that silently excludes the broken fifth is not a green
  check.

## A key the instructions forbid

**"Choose NO MORE THAN TWO WORDS" over a key of "volatile organic compounds"
is not a hard question, it is an impossible one.** A candidate who obeys the
instruction cannot produce the answer and one who ignores it is marked right,
so the instruction teaches the wrong habit either way. 51 questions across 43
drills were keyed past their own limit, and 14 more carried a key that never
occurred in the passage at all — a British spelling for a passage written in
American ("millimetres" for "millimeters"), "hundreds to thousands" for a
passage that says "hundreds or thousands".

The key is the part that must not move: it was lifted from the passage, and
the three-word ones are indivisible ("regulatory T cells", "line of sight",
"Park Cool Island"). So `drills:repair-word-limits` widens the *instruction*
instead, preferring the number clause ("…TWO WORDS AND/OR A NUMBER", which
fixes a key like "2 and 5" without moving the word cap) over a wider cap, and
never going past THREE — the ceiling a real Academic Reading paper prints.
`group.wordLimit` and `group.instructions` both carry the limit and both move,
or the screen contradicts itself.

What no limit could fit went to `drills:repair-long-keys`, one decision per
question against the passage. Keys shorten to the span a candidate would
actually write, keeping the long form as an accepted alternate — an array key
is "any of these" to `isAnswerCorrect`, and review prints it joined with " / ",
so the list stays to two or three with the in-limit form first. Three questions
turned out to be asking for two facts at once ("When were the first stone tools
developed, and where?"); those have no three-word answer and the limit was
never what was wrong, so the question was narrowed rather than the limit
widened.

**A short answer may be a composition of lifts.** "Name two materials" is
answered "bark and hemp" and "Who, and in what year?" is answered "Richard
Thompson 2004" — neither phrase is printed anywhere, both are right, and the
flat verbatim check called them fabricated. `validate-reading-drill` now splits
a `short_answer` key on the joiner and on a trailing year before giving up, and
requires every *part* to be verbatim. A completion gap gets no such licence: it
is one contiguous lift by definition, which is why "3.3 million years ago
Lomekwi" — passage words in an order the passage never uses — still fails.

**Reversed on 2026-09-25: an over-long alternate is dropped, not kept.**
`repair-long-keys` kept the long form beside the short one so nothing that
used to score stopped scoring — "heat" / "heat from the sun" under THREE WORDS.
But the exam marks the long form wrong, so a drill that accepts it rewards the
exact habit that loses the mark. 42 such keys in 38 drills, found only because
the rule was being read from `group.wordLimit` — which 132 groups never set,
printing the limit in their instructions alone. The validator now reads the
instructions when the field is empty and fails any accepted alternate over the
limit, not just a key with no fitting form; `drills:repair-word-limits` drops
the long alternates and fills `wordLimit` from the prose. Two keys needed a
hand decision: the passage's "over one metre per day" became the answer to a
reworded question ("How much can some bamboo species grow in a single day?"),
and spacesuit labels shortened to the span that still names the part.

## Punctuation is the candidate's business

**A key of "continuous, stable electrical current" demanded the comma.** The
same four words typed plainly scored nothing, and a key of "30,000" rejected
"30000". `comparable()` already folded a hyphen to a space and dropped the
habitual trailing full stop; it left every other mark standing, on both the
key and the typed answer, so the two could only agree if the candidate
reproduced the author's punctuation exactly. It now closes a comma between
digits (a thousands separator is not a word boundary), turns any other comma
into a space, and folds en and em dashes in with the hyphen — a key printed
"1989–90" has to accept the "1989-90" a keyboard actually produces.

Twenty stored keys carry a comma and one carries an en dash, so the blast
radius was small; the reason to fix it in the comparator rather than by adding
spellings to those twenty-one keys is that the next authored key would have
had the same problem, and a second spelling reads as a typo where review prints
the alternates joined with " / ". `scoring.test.ts` covers each case, including
that "stable electrical current" is still *not* the same answer as
"continuous, stable electrical current".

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
