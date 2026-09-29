# Universities corpus — web-research pipeline (agy)

Builds the list behind **`/admission/universities`**: entry band, tuition,
university-funded scholarship, next deadline and living cost for each university **at each degree level —
bachelor's and master's** — **with the university's own page cited behind every
figure**.

This is a sibling of the admission *lesson* pipeline in `AGENT.md`, not a mode
of it. That one drives agy/Gemini to write prose from a dossier; this one drives
a web-searching CLI to produce one small, strictly-validated JSON record per
university. **The default CLI is `agy`** (antigravity-cli, the same runner the
kasb and courses pipelines use, with its settle watchdog); `UNI_CLI=opencode`
swaps in [opencode](https://opencode.ai) (`websearch` + `webfetch`). It began on
opencode and was moved when opencode's free zen models stopped answering
mid-run — a whole session went by before it was clear the CLI, not the prompt,
was what had died.

```bash
npm run uni:discover -- de --limit=15      # 1. find universities + official domains
npm run uni:research -- --only=tum         # 2. research one university, both levels
npm run uni:research -- --level=master     # 2. or only the master's half of the list
npm run uni:research -- --shard=1/4        # 2. or everything, in parallel shards
npm run uni:prompt -- --open --count=25    # 2b. or: let Gemini find the universities too
npm run uni:prompt -- --country=it         # 2b. or: a prompt for a curated batch
npm run uni:import -- answer.txt           # 2b. …and the answer back, validated the same way
npm run uni:index                          # 3. fold the records into index.json
npm run uni:validate                       # 4. check what shipped
npm run uni:build                          # 3+4 together
```

Environment: `UNI_CLI` (`agy` | `codex` | `opencode` | `parallel`), `UNI_MODEL` (model id inside that
CLI — `agy models` lists them; unset = the CLI's default), `OPENCODE_MODEL` /
`OPENCODE_BIN` for the opencode path, `UNI_RESEARCH_TIMEOUT_MS` (default 15 min
per record; agy finishes a record in 4–6 min, codex in about one).

**When agy stops answering, it is the account cap, and it hides.** Every model
returns a bare "Agent execution terminated due to error"; only `agy --log-file`
shows the `RESOURCE_EXHAUSTED (code 429)`. The runner keeps the raw text of a
rejected attempt in `$TMPDIR/uni-research-<ts>.txt` — "0 chars" there is a
capped CLI, prose is a model narrating — and a breaker stops the run after
three failures in a row rather than marking the whole queue failed. The
fallback that finished the first low-band batch was `UNI_CLI=codex` (codex
exec with web search on, through the kasb runner). It is stricter than agy
about the prompt's rules, which is why two of them were loosened: a deadline
may be rolled forward from the university's own most recent published date
(in September no next-cycle date exists anywhere yet), and living cost may
come from the visa proof-of-funds figure when the university publishes no
estimate — living is not a cited field and never a reason to withhold a row.

**`UNI_CLI=parallel` is the one that does not run out.** agy and codex bill
research as chat tokens against an account cap; the [Parallel Task
API](https://docs.parallel.ai/task-api/task-quickstart) is a paid research
API, billed per run, with no cap to hit. It needs `PARALLEL_API_KEY` in
`.env.local`, answers in a JSON schema (so there is no prose to salvage —
`scripts/lib/parallel.mjs`), and goes through the same validator as every
other CLI. `UNI_PARALLEL_PROCESSOR` picks the tier (default `core`; `pro` for
records core gets wrong).

**Deadlines are stored as every round of the latest published cycle**
(`rounds: [{ name, deadline }]`), not as one rolled-forward date. The page
works out the rest (`deadlineView` in `src/lib/admission/university-deadline.ts`):
the nearest round still open; or, once the whole cycle has closed, the date
that went *and* the first round carried forward a year, labelled "expected".
So a closed cycle is a valid research answer as long as it is the latest one —
rounds more than a year old are an archived page and are rejected.

**A university that publishes no IELTS number is still listed.** Italian
universities in particular ask for "CEFR B2" or "adequate English" and name no
score. Such a record has `band: null` and an `englishNote` saying what the
university asks, cited to that page like any figure; the page prints the note,
counts the row as open to any band (`clearsBand` in
`src/lib/admission/university-row.ts`) and sorts it after the numbered rows.
Research must never turn a CEFR level into an IELTS number itself. Likewise a
fee page that states the main fee but not a small regional tax or stamp duty
gives `"from €500/year"`, not "unavailable". Only a missing fee or a missing
deadline still skips a record.

**Targets carry a `lowBand: true` flag** for universities added because their
published English minimum is 5.5–6.0 — the half of the list a Band 6 candidate
can actually apply to. The flag is a research priority, not a figure: the band
the page prints is still whatever the research finds. Run that slice with
`--only=$(node -e '…filter(t=>t.lowBand)…')` or the command in the log.

---

## When the CLI is capped: research by hand in the Gemini web app

`agy` and opencode both run out of quota, and when they do the research does not
have to stop — a person with a browser can do the searching. The only thing the
pipeline actually needs back is a record `uni-schema.mjs` accepts.

```bash
npm run uni:prompt -- --country=it --list          # what is pending, in batches
npm run uni:prompt -- --country=it --batch=5       # print batch 1; paste into gemini.google.com
npm run uni:prompt -- --country=it --batch-num=2   # the next batch
npm run uni:prompt -- --level=master --all         # write every batch to .tmp/uni-prompts/
npm run uni:import -- ~/Downloads/answer.txt       # unwrap, validate, write the records
npm run uni:build
```

Copy straight to the clipboard — the batch line goes to stderr, so it does not
land in the paste:

```bash
npm run uni:prompt --silent -- --country=it 2>/dev/null | pbcopy
```

### Two modes, and the difference is who picks the universities

`--open` names no universities at all. It hands the model the criteria — English-taught,
publishes a band, publishes an international fee, in one of the 33 countries the list
supports — and asks it to find as many as it can, returning the official `domain` with
each record. Discovery and research in one turn, which the CLI pipeline deliberately keeps
apart, so the safeguards move to the importer:

```bash
npm run uni:prompt -- --open --low-band                     # ONE prompt: both levels, anywhere
npm run uni:prompt -- --open --level=master --count=20      # master's only
npm run uni:prompt -- --open --country=my,tw                # scoped to two countries
npm run uni:prompt -- --country=it --batch=5                # the curated roster instead
```

**An open search covers both degree levels in one message unless `--level=` says
otherwise**, and asks for two records per university — `unibo-ba` and `unibo-ma`.
That is not a convenience: the same searching finds both pages, so splitting the
run pays for it twice. It halves the per-university default in exchange (10, not
20), because a chat turn has a ceiling — past roughly twenty records the model
stops opening pages and fills the tail in from memory, which is the one failure
the schema cannot see. The already-covered list is annotated per level, so a
university with a bachelor's row and no master's row is asked for again at the
level it is missing rather than skipped as done.

Use `--open` to grow the list and the roster mode to finish a country you have already
curated. `--low-band` tells it to spend its searching on the 5.5–6.0 universities a Band 6
reader can actually apply to, which is the half of the market the famous-university lists
never cover.

**The domain is the whole security model, and in open mode the model supplies it.** Every
citation is checked against it, so a record declaring an aggregator as its own domain would
pass that check trivially — the fee really is on that page. `uni-import.mjs` closes it three
ways: a denylist of hosts that are never a university (`bachelorsportal.com`,
`topuniversities.com`, `wikipedia.org`, the social sites), a check that `website` is on the
same domain, and a printed diff of every new target so a person sees what was added. It is a
floor, not a guarantee — read the `uni-targets.json` diff after an open import.

**Duplicates are resolved by domain, never by id.** The model slugs Bologna `unibo` one run
and `bologna` the next; only the domain is stable. A record whose domain is already on the
list is re-filed under the id the list already uses and says so (`unibo-ba → bologna-ba`),
because the file name is the id and a second slug would put the same university in the table
twice.

`uni-prompt.mjs` generates from the same targets, the same rules and the same
frozen ISCED menu as `uni-research.mjs`; what differs is the wrapper. One
message covers several universities, because a chat turn is expensive to set up
and cheap to extend, and the answer is asked for as one fenced ```json block —
that is what a chat UI gives you a copy button for. Pending is computed the same
way the CLI runner computes it (a file that validates against its own target's
domain is done), so the two paths cannot disagree about what is left.

**`uni-import.mjs` is the half that makes this safe.** A record arriving this
way went through a browser and a person, so nothing upstream has checked it; the
importer therefore runs the *same* `validateRecord` against the *same* target
domain and writes nothing that fails. An agency-cited fee, a deadline from a
closed intake, an ISCED code the majors map does not carry and an id naming a
university not on the target list are all rejected with the reason printed, and
the reason is the next chat turn: paste it back and re-ask for those records
only. It reads a fenced block, a bare array, a single object or several of any
of those with prose around them, so what you paste can be the whole reply.

Two things it repairs rather than rejects, both common enough to be noise:
`livingUsd` written into a source's `fields` where the label is `living`, and a
missing `packageSlug` / `updated`, which the target list and the clock know.

A batch of five is about the most Gemini will actually read pages for; past that
it starts answering the tail from memory, which is the one failure the schema
cannot see. Ask for fewer rather than re-asking for all of them.

---

## Why a citation is the product

The three figures on this screen — entry band, annual tuition, next deadline —
are the three most-misreported numbers in the Uzbek study-abroad market. An
agency quotes a fee with the semester contribution left out, a blog reprints a
deadline from two intakes ago, and a "no IELTS" listicle is selling a
language-school placement. A student cannot tell any of that from the number
alone, and neither can a model.

So the pipeline's output is never just the number. `uni-schema.mjs` **rejects a
record whose band, tuition or deadline is not cited to a page on the
university's own domain** — an agency link is not a fallback, it is a
rejection. What the reader gets for that is the "Sources" button in the
expanded row: four or five pages, each labelled with the figures it backs, each
showing its host, each dated.

Scholarship is researched with the same record, including the official name,
maximum annual amount in local currency and USD, whole-number tuition coverage
percentage, and its source. The percentage is stored in the record rather than
parsed from display copy. It is nullable:
the table says "Not listed" when the university publishes no broadly available
institutional award, rather than turning a country scheme or a narrow departmental
award into a promise. When present, its citation must be on the university's own
domain.

The corollary is that an honest gap beats a plausible invention. A research run
that cannot find the fee on the official site answers `{"unavailable": …}` and
writes no file, and the university simply does not appear until someone looks
by hand.

## A row is a university *at a level*

TUM's bachelor's band, fee and deadline and its master's band, fee and deadline
are six different figures on four different pages. The corpus holds them as
**two records** — `tum-ba` and `tum-ma`, each with its own citations — and the
list's degree filter shows one level at a time, because the whole design of
that screen is a column you can read down: a master's fee sitting directly
under a bachelor's fee is precisely the comparison it exists to prevent.

That is why the level is in the record id and checked against the `level`
field. A model told twice which level it is researching still occasionally
answers with the other one, and without that check the master's file would
overwrite the bachelor's one and nothing would look wrong.

`--level` narrows a run to one half of the work; `--only` names universities,
not records, so `--only=tum` researches both of TUM's levels. A university that
teaches nothing in English at one level answers `{"unavailable": …}` for that
level and keeps the other.

## The four steps

| Step | Script | In | Out |
|---|---|---|---|
| discover | `uni-discover.mjs` | country code | `uni-targets.json` (name, city, official domain) |
| research | `uni-research.mjs` | one target × one level | `content/admission/universities/<id>-ba.json`, `<id>-ma.json` |
| index | `uni-index.mjs` | every record file | `content/admission/universities/index.json` |
| validate | `uni-validate.mjs` | records + index | exit code + a report |

The codes the research step classifies programmes against come from a fifth,
standing input: `scripts/lib/isced-codes.json`, regenerated by `npm run
majors:isced-index` whenever the majors corpus changes.

**Discovery is separate from research on purpose.** A list of names and domains
is cheap, lands in a reviewable diff, and lets a human delete the three
"universities" that are language schools *before* an hour of research is spent
on them. Nothing on the screen is sourced from discovery — it answers only
"which institutions, and what is the official domain".

**Discovery adds only universities that accept IELTS.** Each find must come
with `ieltsUrl`, a page on the university's own domain stating an IELTS
minimum, and `uni-discover` fetches that page before writing the target: a
page that never says "IELTS", says it is not accepted, or does not load, drops
the find (`✗` in the output). Research used to learn this the paid way — the
first Turkish batch spent an hour per university to find TOEFL-only entry.
Targets added before this rule carry no `ieltsUrl` and were never screened.

**Research is resumable.** A record that already validates is skipped unless
`--force`, so a shard that dies on university 30 of 44 costs one university.
Shard with `--shard=i/n` to run several terminals at once.

**Index is generated, never hand-edited.** `uni:validate` fails if a record
file exists that the index does not carry — the exact mistake that ships a
researched corpus the page cannot see.

## `programs[].isced` — the join to the majors map

Every programme carries the **ISCED-F 2013 detailed code** of the field it
belongs to, and that code is the *only* thing connecting this corpus to
`/majors`. A reader opening "Software engineering" on the majors map gets the
universities whose programmes carry `0613`, sorted by entry band — see
`src/lib/majors/universities.ts`. No second corpus, no per-major hand-written
list: a major gains a university because somebody researched that university.

```jsonc
"programs": [
  { "name": "Computer Eng.", "isced": "0613" },
  { "name": "Civil Eng.",    "isced": "0732" },
  { "name": "Nanotechnology" }               // no plate on our map — leave it off
]
```

Four rules, each of which has a way of going quietly wrong:

- **The code must be one the majors map carries.** `scripts/lib/isced-codes.json`
  is the list, frozen from `src/data/majors/majors.ts` by
  `npm run majors:isced-index` and pinned by `src/data/majors/isced.test.ts`.
  `uni-research.mjs` prints it into the prompt and `uni-schema.mjs` rejects
  anything outside it. A well-formed code nothing on the map carries joins to
  nothing and would sit in the corpus looking correct forever — which is why
  the check is against the list and not against `/^\d{4}$/`. **Add a major and
  the list changes**, so re-run `majors:isced-index` before researching against
  a field that did not exist yesterday.
- **`isced` is optional, and omitting it is a real answer.** A programme can be
  genuinely off the map — the corpus has no materials-engineering or
  nanotechnology plate — and a name can be too vague to classify ("Integrated
  System Eng."). An uncoded programme still lists and still searches on
  `/admission/universities`; it just reaches no major. A wrong code is far
  worse than a missing one: it puts a university in front of a student choosing
  a different subject.
- **It is a classification, not a figure, so it carries no citation.** It is
  deliberately absent from `CITED_FIELDS`. Demanding a source on the
  university's own domain for "this is ISCED-F 0613" would be demanding
  evidence that does not exist — no university publishes its ISCED codes.
- **Classify from what the programme teaches, not from its name.** A
  "Management and Technology" degree that is a business degree is `0413`, not
  `0613`. This is the one judgement in the record, and it is why the research
  prompt asks for it while the model is already reading the programme's page
  rather than having a script guess from a string afterwards.

The eighteen records researched before this field existed were coded from a
table, once, in `scripts/archive/uni-backfill-isced.mjs` — which is provenance,
not a step. Bare strings are still accepted by both the schema and the loader
so no record has to be rewritten in one go; they normalise to `{ name }`.

## What the app does with it

`src/lib/content/universities.ts` (`server-only`) imports `index.json`,
validates it a second time — a loader and a script that disagree is how a
corpus ships a field the page cannot read — and hands the rows to the page,
which passes them to the client list as props. Content never enters a client
bundle; see `content/README.md`.

The **sample fallback** is the part worth knowing about. While the corpus is
empty the loader serves `src/data/admission/universities-mock.ts`, whose
figures are invented, and reports `source: "sample"`. That one value drives the
amber "Sample data" notice, the per-row "Sample figures — not yet verified"
label *and* `robots: noindex` on the page. The day `uni:index` writes its first
record, all three flip on their own. Nobody has to remember, which is the only
version of that guarantee worth having.

## Re-running

Every figure here rots. `uni:validate` reports two kinds of decay it cannot
fix — a deadline that has passed, and a citation last checked more than a year
ago — and the fix for both is the same:

```bash
npm run uni:research -- --only=tum --force && npm run uni:build
```
