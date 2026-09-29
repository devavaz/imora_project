# The study plan

How `/planner` decides what a learner does on a given day, and why each rule is
the rule. Four files, none of which touch the network:

| File | Answers |
|---|---|
| `src/lib/planner/types.ts` | The contract: task, config, catalog, signals. Zero imports. |
| `src/lib/planner/rhythm.ts` | **How long** a day is, **which skill** owes time, **which days are rehearsals**. |
| `src/lib/planner/library.ts` | **Which real item** answers a slot — the picker, and where the teaching is. |
| `src/lib/planner/plan.ts` | Horizon, band gaps, the day packer, the merge. The public API. |

`src/lib/planner/content.ts` is the one server-only module: it projects five
corpora into the catalog the generator reads.

## The plan is built in minutes

Every day has a **minute budget** — `dailyMinuteBudget(intensity, dailyMinGoal)`
scaled by phase — and is packed with real items until the budget is spent.
Task count is an outcome, not an input.

This is the change everything else follows from. The generator used to schedule
by task *count* (3 / 4 / 5 a day) with a fixed `MOCK_WEEKDAYS = {Mon, Wed, Fri}`
rule that put a full Cambridge Reading paper **and** a full Listening paper on
three days of every week. Measured: a plan labelled "Light · ~15–25m/day"
scheduled **87 minutes a day**, with 120-minute Mondays, and Light differed
from Standard by eight minutes. `dailyMinuteBudget` existed, was stored on the
config, was unit-tested, and was never read by the generator.

Two rules keep the budget honest:

- **A rehearsal borrows from its own week.** A 60-minute paper is three
  ordinary days of a Light plan, so the other days in that week shrink
  (`rebalanceWeeks`, floor 15 minutes) and the week still costs roughly what
  the reader signed up for.
- **A week that cannot hold a paper does not get one.** Under
  `weeklyBudget ≥ paper × 2.2` the rehearsal downgrades to one timed passage or
  section. The bar drops to `× 1.5` in the peak, because sitting a whole paper
  at least once before the exam is not optional.

## Learn → apply → perform → review

A day is a story, not four unrelated cards. Six **rungs**, and the mix across
them is what moves with the phase:

| Rung | What it is | Where it comes from |
|---|---|---|
| `study` | A lesson — the grammar road or a course lesson. | `/grammar/<node>`, `/courses/<skill>/<course>/<lesson>` |
| `drill` | One question type, one group, instant key. | the drill corpus; the Writing type decks; the Speaking drills |
| `section` | One real passage / section, on the exam clock. | `/tests/<skill>/<book>/<n>?part=N` |
| `paper` | The whole paper, exam conditions. | `/tests/<skill>/<book>/<n>` |
| `produce` | A written or spoken answer that gets graded. | `/tests/writing/…?part=N`, `/tests/speaking?book=…` |
| `vocab` | Spaced review. | `/vocabulary`, `/vocabulary/review` |

Before this, a plan could only hold `drill` and `paper`. **Lessons, the twelve
Writing type decks and the five Speaking drills — most of the teaching in the
product — could not appear in a study plan at all**, so a plan could tell a
reader to drill a question type but never to learn the rule behind the marks
they were losing, and Writing and Speaking (which no answer key can score)
were represented only by whole papers.

`?part=N` is why `section` exists at all: it works on all three exam shells and
turns 153 reading papers into 459 timed passages and 206 listening papers into
824 sections. `auto-complete.ts` was extended to match `passage-N` and
`section-N`, or none of it would ever tick.

## Where the minutes go

`skillGaps` → `skillShares` → a largest-deficit walk (`neediestSkill`).

`share ∝ gap ** 1.4`, clamped to [12%, 40%], then water-filled back to 1. The
exponent is the argument that the work is not linear in the gap; the clamp is
the argument that all four papers are sat on the same day, so nothing starves
and nothing takes the plan. `neediestSkill` then picks whichever skill's running
minutes are furthest behind its share, which is what makes the realised split
converge on the promised one — measured on a real account, target 40/20/20/20
came back as 43/21/18/18.

The water-filling is not ceremony. When *every* skill clamps at once — one
skill five bands off target and three at the floor — there is no unclamped
skill left to hand the leftover to, and an earlier version gave up there and
returned shares summing to **0.76**. That silently under-allocated the whole
plan, and it only surfaced on a real account, because every gap shape the tests
had invented left at least one skill in the middle.

Two guards on top:

- **No skill goes stale.** Untouched for five study days and it jumps the
  queue, whatever the weighting says.
- **The diagnose sweep.** The first days take a skill nothing has measured yet,
  so a baseline covers all four rather than three helpings of the heaviest.

The old generator's band weighting reached exactly two filler slots per day.
Listening and Reading were scheduled at fixed volume every single day whether
the reader was at Band 5 or Band 8.5.

## Which item — the picker

`PlanLibrary.pick` scores every candidate in the pool. In order of weight:

1. **Measured weak question types**, per skill (`reading:matching_headings` is
   not `listening:matching_headings` — eleven of the seventeen types are set in
   both papers and a reader can be fine at one and lost at the other). The
   bonus **saturates** — `need × 34 / (1 + servings × 0.9)` — because a flat
   bonus makes the worst type win every contest it enters, which produced a
   listening plan made of twelve map-labelling drills and nothing else.
2. **Interleaving.** Same type two days running costs −120 — big enough that
   nothing outweighs it, because once a small pool (Speaking has five drills)
   has been used through, every item carries the same "already used" penalty
   and a two-point difference elsewhere decides. Three days apart is free. The
   old generator walked the corpus in storage order, and since
   `content.ts` filled its 120-item cap type by type at 50 a go, **every
   reading drill in a four-week plan was True/False/Not Given**. The cap is now
   per type (24 each), so all seventeen are reachable.
3. **Expanding revisit.** A weak type returns at roughly +2, +6, +13 days.
4. **Difficulty ramp** by phase, **never what is already finished**
   (`completed_drills`, `completed_tests`, `courseProgress`), and a seeded
   tie-break so two readers with identical numbers do not get identical plans.

Writing and Speaking are steered by **graded criteria** instead of question
types: the lowest of `Task Response` / `Coherence & Cohesion` / `Lexical
Resource` / `Grammatical Range & Accuracy` / `Fluency & Coherence` /
`Pronunciation` picks the deck. These come off every AI-graded answer, were
already computed by `computePracticeAccuracy`, and had no consumer.

## Rehearsals

`mocksPerWeek`: none in diagnose, one a week through build, two through peak,
none in the taper (plus one timed *section* check on the first taper day). They
land on the **last open day of the study week**, because a full paper wants an
unbroken hour and that is where someone is likeliest to have one — which is a
better answer than "Monday, Wednesday and Friday because those are 1, 3 and 5".

The count comes from the candidate days' own phases, never the week's last day:
reading it off the last day gave the final week of a short plan no rehearsal at
all, since its last day is a taper day.

**Never two full papers on one day.** That was the 100-minute wall.

## Only what the book actually carries — and only what can be answered

`PlanCatalogTest.parts` holds, per paper, the **part numbers that are
answerable** in that test, derived from the per-test summary. Three separate
dead ends live behind that one field:

1. **Not every test has every paper.** 53 of the 206 on the shelf carry no
   Reading and `gold-1` carries 45 tests with Listening alone. The old
   generator assumed four papers per test and minted `Reading: Gold 1 Test 37`.
2. **Not every paper that exists is finished.** Three reading-first books
   (`lee-actual-rw`, `road-to-ielts-reading`, `actual-tests-reading`) carry
   **80 listening sections with no questions** and **40 writing tasks with an
   empty prompt** — a page that opens and cannot be answered, which is worse
   than a link that 404s. A section with no `questionRange` in the summary, or
   a writing task with no `prompt`/`instruction`, is not offered.
3. **Parts are positional.** `?part=2` means the *second* passage, so a count
   cannot express "task 2 is fine but task 1 was never typed up". The numbers
   can.

A `paper` rung additionally requires the paper to be whole — 3 passages, 4
sections, 2 tasks. Two of four sections under an exam clock teaches the wrong
thing about how long the paper is.

This one is worth remembering as a shape: **every time the planner learned to
schedule something new, the first thing it found was content that could not be
used.** It is cheaper to filter here than to explain a blank page.

## Regenerating is not a reset

`mergePlans(existing, fresh, fromDate)`, three rules in order:

1. **The past is history** — days before `fromDate` are kept exactly.
2. **Finished work is a record** — anything ticked stays on its day.
3. **What the reader wrote is theirs** — hand-added tasks (`custom: true`) stay.

Everything else is replaced, and a fresh task duplicating a kept one is
dropped. "Regenerate" used to overwrite `tasks` wholesale: every tick, every
hand-added task and every drag-and-drop went, and the progress chip reset to
0% — a destructive action behind a button labelled like a refresh.
`preserve: false` on the request opts out.

## Plan my week (what the dialog does now)

The week has a fixed shape: **seven days, five practice days, then a full
mock on each of the last two** (the Listening and Reading paper of the same
test, no drills that day). The dialog asks four things: Listening drills a day
(0–3), Reading drills a day (0–3), which Listening sections (1–4) and which
Reading passages (1–3) to practise, each one timed on its own, taking turns
across the practice days. There is also a vocabulary toggle. No day picker,
skill picker or mock count. `src/lib/planner/week.ts` (`buildWeek`, tests in
`week.test.ts`) turns the answers into slots and still asks
`PlanLibrary.pick` for the items, with an `accept` filter to pin the section
number. The route is `POST /api/planner/generate` with `mode: "week"`; the
answers are stored as `config.week`, and answers saved by the older
five-question dialog read back as defaults.

**Nothing is generated for a new student.** Onboarding used to call the
generator; it no longer does. `/planner` shows the empty week with a "Plan
your first 7 days" card, and a student can write their own tasks onto any day.
Hand-added tasks are saved `custom: true`, so a re-plan keeps them.

The exam-horizon generator below (`generatePlan`, `planPreview`) is still in
place for any caller that posts without `mode: "week"`, but the web UI no
longer uses it.

## The setup dialog (historical — replaced by Plan my week)

`planPreview` shares `planStudyDays`, `phaseForDay`, `dayBudget` and
`placeRehearsals` with the generator, so the horizon strip, the hours-a-week
figure and the rehearsal count cannot disagree with what gets built. It was
written for exactly this, documented as being for exactly this, and had **no
caller** — the only way to find out what "Intense" meant was to press the
destructive button.

Availability is now `studyWeekdays` (Luxon numbers, 1 = Monday) with a per-day
toggle. `includeWeekends` stays in the config, is still honoured, and loses to
`studyWeekdays` when both are present — thousands of stored plans carry it.

## Horizon

`weeksUntilExam`: no exam → 4 weeks; otherwise clamped to **1–12**. The old cap
was 8, with nothing behind it, which handed a reader sitting in four months a
plan that ran out three months before the exam with nothing in the product to
say so.

## Tests

`plan.test.ts` holds the behavioural claims (budget respected, no double
papers, no consecutive-day type repeats, gap weighting realised, weak types
targeted without taking over, finished work avoided, merge semantics).
`rhythm.test.ts` covers rehearsal placement and week borrowing;
`library.test.ts` covers the picker rules. None of them needs a database.
