# Adding a Writing Task 1 topic

`/drills/writing` deals a topic per run from `TASK1_SETS`. Six per type is the
floor (`task1-figures.test.ts` fails below it) because the topic reel is a slot
machine and a machine with one symbol is a button that lies.

**Where a new set goes.** `task1-sets.ts` gathers four files and nothing else
imports them directly. Pick by what the topic *is*, not by convenience:

| File | For |
|---|---|
| `task1-sourced.ts` | a macro topic — countries, regions, decades. Real figures, fetched and cited. |
| `task1-forms.ts` | a micro topic — one institution, town or company. Invented, never cited. |
| `task1-recent.ts` | a topic a test-taker reported sitting, cited to the report. |
| `task-content.ts` | nothing new. It is the hand-written seed, kept as the reference for tone. |

Never import `task1-sets.ts` from a module under `src/data` or `src/lib` —
`session.ts` reaches it through a `() => import(…)` registry so a page loads
one task's corpus and not both, and `content-barrels.test.ts` fails the commit
that changes that.

## First: how a real Task 1 stimulus gets its data

This was checked, not assumed. `src/data/cambridge/books/**` holds **125 real
Task 1 prompts** — Cambridge 1–19, Gold, Kaplan, McGraw, ZIM, the Trainer. Read
end to end they show a consistent three-tier practice no published guide states:

| Topic kind | Where the data comes from | Examples in the corpus |
|---|---|---|
| **Macro** — countries, world regions, decades | A real published statistic, selected and rounded | England & Wales housing tenure 1918–2011 (census); water use by world region (FAO); CO₂ per person in four European countries; four Asian countries urbanising to 2040 (UN WUP); Fairtrade sales in five countries |
| **Micro** — one institution, one town | A plausible fiction, always unlookupable | Burnaby Public Library, Ashdown Museum, Islip, Norblton, Garlsdon, "one social centre in Melbourne" |
| **Process** | Real, and never invented | Salmon, geothermal power, instant noodles, cane sugar, plastic bottles, silk, cement, black tea, ethanol, frozen fish pies |

**Every map in 125 papers is a place that does not exist.** That is the rule to
copy, not an oversight: a candidate must not be able to *know* the answer, and
a real town's real redevelopment is checkable in a way a chart of national
statistics is not.

So: charts and tables are real and cited, processes are real and cited, maps are
invented towns drawn on documented patterns of change (dockside regeneration,
high-street pedestrianisation, schools building on playing fields, island
tourism, hospital access roads).

## Choosing the form before the numbers

```bash
npm run writing:forms        # what shape is every chart, and what is underused
```

**A chart's `kind` is a teaching decision, the same way a process diagram's
`layout` is.** The corpus once drew 77 charts as a grouped column chart, a
line graph or a pie, which is one picture per type and three in all. Each form
below needs language the others do not, and a candidate drilled on three has
never had to write any of the rest.

| `kind` | Shape | Needs | The sentence it teaches |
|---|---|---|---|
| `bar` | grouped columns | ≤ 4 series | comparison; negatives put the baseline mid-plot |
| `hbar` | bars on their side | ≤ 9 rows, ≤ 3 series | ranking, and long category names |
| `stacked` | segmented columns | 2–6 series | "the total rose and almost all of it was X" |
| `stacked100` | segments to 100% | 2–6 series, each column summing to 100 | a *share* falling is not an amount falling |
| `line` | lines over time | ≥ 3 points, ≤ 4 series | direction, peak, crossover |
| `area` | stacked bands | ≥ 3 points, ≤ 5 series | a band shrinking as the total grows |
| `combo` | columns plus a line | `secondaryUnit`, 2–3 series | two measures, one overview |
| `pie` | slices of a whole | 1 series summing to 100, ≤ 6 slices | fractions, grouped slices |
| `donut` | a pie plus `centre` | as `pie` | the whole, so a share becomes a headcount |
| `pyramid` | two series back to back | exactly 2 series, 4–10 bands | symmetry, and where it breaks |

`chart-forms.test.ts` caps any one form at 30% of the chart corpus, requires
eight of the ten to be in use, and requires each question type to draw in more
than one form. It also checks the filing: `FORM_TYPE` in
`src/lib/writing/chart-rules.ts` says which question type each form belongs
to, because a pyramid is a *bar-chart* question and a donut a *pie-chart* one.
A `mixed` visual holding two charts is exempt from that filing rule — which
two it holds is deliberately open, and a pair is the cheapest way to put an
underused form in front of a reader.

## Adding a chart or table

Numbers first, prose second. A figure typed first and sourced afterwards is a
figure nobody checked. **This section is for a macro topic.** A micro topic —
one library, one town, one firm — is an invented scenario, carries no
`source`, and goes in `task1-forms.ts`; design its numbers so the form has
something worth noticing, and skip to "Writing the exercises".

1. **Register the source** in `scripts/writing/sources.mjs`. World Bank WDI
   covers most of what Task 1 asks about; add the indicator code, the ISO3
   countries and the **exact years the chart will print**. Options:
   - `also: { key: CODE }` — extra indicators for a multi-share chart (a pie).
   - `residual: "other"` — computes `100 − sum` as its own slice. WDI category
     shares leave an unclassified remainder, and `PieSvg` labels each slice as
     its share of whatever the values total, so a pie built on 99 prints 76%
     where the publisher says 75.
   - `combine: { oilAndOther: ["oil", "other"] }` — merges slices too small to
     label. Merging here rather than in the drill keeps the printed number
     something the script wrote.

2. **Fetch.** `npm run writing:fetch-figures` (or `-- --only=<id>`, or
   `--dry-run`). It refuses a year with no observation rather than leaving a
   hole in a chart, and reports any value a source has revised since last time.

3. **Write the set** in `src/data/drills/productive/task1-sourced.ts` against
   what the fetcher wrote. Use its values verbatim — 18.9, not 19.
   `task1-figures.test.ts` catches the difference.

4. `npx vitest run src/data/drills/productive/`.

### Choosing which numbers

A chart is worth setting only if it contains something to *notice*. The ones
here were picked for a specific feature, and that feature is what the four
exercises drill:

- forest cover — two countries down, two up (grouping, not listing)
- life expectancy — South Africa's dip (the turning point)
- tertiary enrolment — Korea passes 100 (a gross *ratio*, not a percentage of people)
- mobile subscriptions — Brazil peaks at 126 and falls (non-monotonic; and subscriptions ≠ owners)
- population 65+ — the US falls 0.2 points (the exception a chronological read walks past)
- electricity access — Nigeria starts second and finishes last (a reordering)
- CO₂ per person — the UK starts highest and ends third (a crossover)

Two to five categories, two to six time points. That is what the corpus does,
and a fifteen-bar chart is a different task.

## Adding a process

Research it against a named publication and cite the page.

**Then choose a `layout`, and choose it from the bottom of the inventory.**

```bash
npm run writing:layouts        # what shape is every process in, and what is underused
```

The corpus once held six process drills and drew the same eight-box snake six
times. That is a failure about *language*, not about pictures: the shape is
what the drill teaches. A search through published Task 1 process questions
returns rings (the frog and silkworm life cycles, aluminium recycling, the
stages of publishing a book), single left-to-right pipelines (fish pie, milk),
verticals, branches (milk splitting into bottled milk and cheese), merges
(limestone, clay, gypsum and water converging on a concrete mixer) and
two-panel questions (cement production beside concrete production).

| `layout` | Shape | Fits | The language it exists to teach |
|---|---|---|---|
| `linear` | one row, left to right | ≤ 5 stages | plain sequencers: first, then, finally |
| `snake` | four across, then back | any length | the same, over a long process |
| `vertical` | one column, wide boxes | ≤ 6 stages | a stage that needs a whole clause |
| `cycle` | a ring, plus `centre` | 4–8 stages | "at which point the cycle begins again" |
| `branch` | a stem plus `arms` | 2–3 arms | "part of X … while the remainder …" |
| `merge` | `inputs` converging | 2–4 inputs | "X, Y and Z are combined" |
| `panels` | two, plus `second` + `panelLabels` | — | one overview covering both diagrams |

`process-layouts.test.ts` caps any one shape at 35% of the corpus and requires
at least four of the seven to be in use, so the check runs whether or not
anyone remembered this file. The rules themselves live in
`src/lib/writing/process-rules.ts` — one copy, read by the renderer, the test
and the script, the way `visual-rules.mjs` serves the drill validator and the
get9admin Visuals tab.

Two notes on the data. A `panels` diagram keeps counting across the break
(stages 1–3 on the left, 4–8 on the right), so an exercise that says "stage
four" still points at a box that says 4. And `cycle: true` is the old boolean
form of `layout: "cycle"` — either works, but they must not contradict each
other, and `validateProcess` says so if they do.

## Adding a map

Invent the place. Draw the change on a documented pattern. Do **not** add a
`source` — the test forbids it, because a citation on an invented town claims a
provenance that does not exist.

Coordinates are a 200×150 viewBox; keep items below `y≈18`, which is where the
year and the `N ↑` sit. A change is *the same footprint with a different label*
— that is what lets a reader write "was replaced by".

Labels wrap to fit their box (`labelChars` in `visuals.tsx`, about 4.2 units a
character), so a long name is safe — but **a single long word cannot wrap**, so
"Newspapers" needs 42 units of box whatever you do. And **nothing may sit at
the centre of a full-width background rectangle**: the pier drawn at x=88 on a
full-width "Sea" landed both labels on the same point and printed "Piera".

## Writing the exercises

Four rungs, in order: `choice` (the overview) → `verdict` (is this accurate to
the chart) → `gap` (the one word) → `builder` (write the sentence). That climbs
the ladder `validateSet` enforces and it matches every set already here.

Four more rules the tests hold you to, each of which has caught real content:

- **Every `answer` is authored at `0`.** `optionOrder` permutes the options
  onto the screen, and `option-order.test.ts` asserts the data is unshuffled —
  keying one at 2 by hand breaks the guarantee for the whole corpus.
- **The key must not be the longest option.** `choice-shape.test.ts` caps the
  key at 1.3× its longest distractor and caps "always pick the longest" at ten
  points above chance across the corpus. Write a distractor that is wrong on
  the *content* at the same length — a body sentence carrying real figures, a
  full introduction that reports the axes, an overview-shaped sentence the data
  contradicts.
- **A `why` never names an option by position.** The options are permuted, so
  "the second option" points at a row the reader cannot find. Quote the
  option's own words instead.
- **Every set needs one sentence that is a usable overview** — no figures, a
  comparison word, two things on the chart named or grouped, twelve to
  forty-five words — or `overview-item.ts` gives it no sprint. Naming a
  category means printing its label verbatim: "Conversational Spanish", not
  "Spanish".

**The last tile of a `builder` bank carries no full stop.** `accept` ends
"… to rise." and the tile is "rise": the reader taps tiles and the interface
prints the terminator, so a tile ending in "." can never be matched and
`validateExercise` rejects the whole exercise. This is easy to get wrong in
bulk — 95 tiles across the corpus had it — and the failure is silent until the
content test runs, where it aborts on the *first* bad exercise and hides every
one after it.

## Adding a Task 2 question

Same pipeline, one file to choose from, and no figures to fetch. `task2-sets.ts`
gathers `task-content.ts` (the seeds), `task2-topics.ts`, `task2-recent.ts`
(recalled exam questions) and `task2-domains.ts`, which is where a new
question goes unless it was actually reported from a paper.

The visual is a `prompt`, printed with the real rubric. Nothing here is
transcribed from a test paper: some questions sit close to territory that
recurs across preparation material, the rest are original and written to the
same register. The exercises are the same four rungs the charts use — and
every rule in "Writing the exercises" above applies unchanged, including the
key-length cap, which the Task 2 corpus was within four points of failing
before this batch was written.

What varies between sets is *which move* each rung drills, and varying it is
the point: a thesis against the question asked, a conclusion against the
thesis, a concession that can be turned, an example that proves something, a
paraphrase that quietly narrows the claim, a linker at the paragraph turn.
Each type also has its own trap to aim at — an "outweigh" question answered
with a list, a discussion question with no opinion in it, a two-part question
answered one-and-a-half times, a problem-solution essay whose solutions are
not attached to its problems.

## Before shipping

```bash
npm run writing:fetch-figures       # refresh; reports any revised figure
npm run writing:forms               # no chart form over the cap
npm run writing:layouts             # no process shape over the cap
npx vitest run src/data/drills/productive/
npm run writing:verify-sources      # every cited URL still resolves
```

`task1-figures.test.ts` is the check that actually catches mistakes: it failed
on a chart that printed 15.6 where the publisher said 15.2, and on five
mixed-chart series written from memory rather than read out of
`task1-figures.json`. Dump the figures and copy them; do not type them.

`verify-sources` reports 401/403/405/406/429 as **blocked, not broken** —
Britannica and most government sites refuse any script. Those need checking by
hand once; a 404 or a DNS failure is a real dead link and fails the run.
