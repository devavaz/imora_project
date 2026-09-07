# Adding a Writing Task 1 topic

`/drills/writing` deals a topic per run from `TASK1_SETS`. Six per type is the
floor (`task1-figures.test.ts` fails below it) because the topic reel is a slot
machine and a machine with one symbol is a button that lies.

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

## Adding a chart or table

Numbers first, prose second. A figure typed first and sourced afterwards is a
figure nobody checked.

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

**The last tile of a `builder` bank carries no full stop.** `accept` ends
"… to rise." and the tile is "rise": the reader taps tiles and the interface
prints the terminator, so a tile ending in "." can never be matched and
`validateExercise` rejects the whole exercise. This is easy to get wrong in
bulk — 95 tiles across the corpus had it — and the failure is silent until the
content test runs, where it aborts on the *first* bad exercise and hides every
one after it.

## Before shipping

```bash
npm run writing:fetch-figures       # refresh; reports any revised figure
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
