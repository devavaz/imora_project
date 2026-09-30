# Career map, universities and majors

`/job`, the cited universities corpus behind `/admission/universities`, and the ISCED-F code that joins them to `/majors`.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Career map (`/job`) — researched, bilingual job pages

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

Answers are `Bilingual`: a bare string is Uzbek (where any job not yet
researched sits; today all 887 are researched), `{uz, en}` once researched, read only through `say()`. English is not a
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

## Universities (`/admission/universities`) — a cited corpus, not a table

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

## ISCED-F is the join key, and `/majors` is its first consumer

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
`scripts/archive/admission/uni-backfill-isced.mjs`, which is provenance, not a step.

**The same key is what unblocks the two sections still marked pending on the
panel.** OECD *Education at a Glance* earnings-by-field and Eurostat graduate
employment are published against these codes, which is the whole reason
`Major.isced` exists; `major-panel.tsx` already has the named, empty sections
waiting for them.
