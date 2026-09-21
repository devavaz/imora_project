# Writing Task 1 — cited figures, chart forms and process shapes

Why a Task 1 chart prints real statistics, why every map is an invented town, why a chart's *form* is a teaching decision, and why a process diagram's layout is one too.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Cited figures, invented places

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

## Chart forms

**A chart's `kind` is a pedagogical field, exactly as a process diagram's
`layout` is.** The corpus reached 107 Task 1 topics drawing 77 charts, and
every one of them was a grouped column chart, a line graph or a pie — 27, 24
and 26. That is the process-diagram failure again in a different place: the
form is part of what the drill teaches, because each one needs language the
others do not.

| Form | What it is | The language it exists to teach |
|---|---|---|
| `bar` | grouped vertical columns | comparison across categories; negatives give it a baseline in the middle |
| `hbar` | the same bars on their side | ranking, and category names too long for an x-axis |
| `stacked` | columns cut into segments | a total *and* a composition: "the total rose and almost all of it was X" |
| `stacked100` | segments normalised to 100% | composition with the total withheld — where a falling *share* is not a falling amount |
| `line` | lines over time | direction, speed, turning points, crossovers |
| `area` | filled bands stacked over time | a band can shrink while the total grows |
| `combo` | columns plus a line on a second axis | two measures reconciled in one overview |
| `pie` | shares of one whole | fractions and grouped slices |
| `donut` | a pie with the whole named in the hole | the one number a pie cannot show, so a share can become a headcount |
| `pyramid` | two series back to back | symmetry: "near mirror images apart from …" |

The rules live in `src/lib/writing/chart-rules.ts` — read by the renderer, the
test and the CLI, so the three cannot disagree — and `chart-forms.test.ts`
caps any one form at 30% of the chart corpus, requires eight of the ten to be
in use, and requires every question type to draw in more than one form. A
form is also filed under the question type whose language it teaches: a
pyramid is a **bar-chart** question, a donut a **pie-chart** one, and a
column-and-line pair a **mixed** one, since its difficulty is one overview
across two measures.

```bash
npm run writing:forms        # chart-form inventory, and what is underused
```

**The topics in `task1-forms.ts` are invented and uncited, and that is the
rule rather than an exception to it.** They are *micro* topics — one
institution, one town, one company — and the 125-paper corpus never cites one,
because a candidate must not be able to know the answer. A macro topic still
belongs in `task1-sourced.ts` behind the fetcher.

## Process-diagram layouts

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
npm run writing:forms                            # chart-form inventory
npm run writing:verify-sources                   # every cited URL still resolves
```

The split is the thing to preserve, and there are now four files on the Task 1
side of it, gathered by `task1-sets.ts`. `task-content.ts` holds the
hand-authored seeds — the fictions a person owns. `task1-recent.ts` holds
topics recalled from real exams. `task1-forms.ts` holds the invented micro
topics that exist to vary the drawing. And `task1-sourced.ts` holds the sets
whose figures a script fetched, which must be written **against**
`task1-figures.json`, never before it: a number typed first and sourced afterwards is a number nobody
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
a machine with one symbol is a button that lies. There are 157 Task 1 sets now,
between eighteen and twenty-five per type.

**Nothing may statically import the whole corpus.** `task1-sets.ts` and
`task2-sets.ts` gather the two halves of the paper and are reached through a
registry of `() => import(…)` in `session.ts`, so a bar-chart page never loads
Task 2's essay questions and the hub loads neither to print twelve integers.
That is rule 5 of `content/README.md`, and `content-barrels.test.ts` is what
keeps it true — the barrel it replaced was 828KB against a 1MB budget before a
single new topic was written.

R2 asset upload:
```bash
npm run r2:upload        # upload Cambridge audio/images to R2
npm run r2:upload:dry    # dry-run preview
```
