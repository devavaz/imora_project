# Writing Task 1 — cited figures and process shapes

Why a Task 1 chart prints real statistics, why every map is an invented town, and why a process diagram’s layout is a teaching decision.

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
