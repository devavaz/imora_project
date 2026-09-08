# Universities corpus — web-research pipeline (agy)

Builds the list behind **`/admission/universities`**: entry band, tuition, next
deadline and living cost for each university **at each degree level —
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
npm run uni:index                          # 3. fold the records into index.json
npm run uni:validate                       # 4. check what shipped
npm run uni:build                          # 3+4 together
```

Environment: `UNI_CLI` (`agy` | `opencode`), `UNI_MODEL` (model id inside that
CLI — `agy models` lists them; unset = the CLI's default), `OPENCODE_MODEL` /
`OPENCODE_BIN` for the opencode path, `UNI_RESEARCH_TIMEOUT_MS` (default 15 min
per record; agy finishes a record in 4–6 min).

**Targets carry a `lowBand: true` flag** for universities added because their
published English minimum is 5.5–6.0 — the half of the list a Band 6 candidate
can actually apply to. The flag is a research priority, not a figure: the band
the page prints is still whatever the research finds. Run that slice with
`--only=$(node -e '…filter(t=>t.lowBand)…')` or the command in the log.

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

**Discovery is separate from research on purpose.** A list of names and domains
is cheap, lands in a reviewable diff, and lets a human delete the three
"universities" that are language schools *before* an hour of research is spent
on them. Nothing on the screen is sourced from discovery — it answers only
"which institutions, and what is the official domain".

**Research is resumable.** A record that already validates is skipped unless
`--force`, so a shard that dies on university 30 of 44 costs one university.
Shard with `--shard=i/n` to run several terminals at once.

**Index is generated, never hand-edited.** `uni:validate` fails if a record
file exists that the index does not carry — the exact mistake that ships a
researched corpus the page cannot see.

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
