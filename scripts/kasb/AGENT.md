# Career-map research pipeline (`/kasb`)

Everything a job's panel prints beyond its geometry is researched, not
remembered. This file is the contract that makes that true.

## Why the pipeline exists

The career map shipped with hand-written Uzbek answers. They read well and
were, in the main, right — but nothing on the page could be checked, and the
one question a seventeen-year-old most needs answered was the one it did not
answer at all: *where do I actually go to study this, what does it cost, and
what will that country ask of my English?*

That question cannot be answered from memory. It is a hundred institutions, a
hundred tuition figures with intake years attached, and twenty-three language
gates of which **seven are not IELTS**. A model writing it unaided produces
plausible universities that do not run the programme, plausible fees off by a
factor, and plausible job boards that do not exist — and a reader will act on
all three.

So the shape is the one `scripts/admission/` already proved: **research first,
write second, cite third, check fourth**, with each step reading the last one's
file off disk.

## The commands

```bash
npm run kasb:field -- it                      # the whole field, all four steps
npm run kasb:field -- it --only=qa-tester     # one job, start to finish
npm run kasb:field -- it --force              # redo everything
npm run kasb:field -- it --fallback           # retry failures on the other CLI

# or one step at a time
npm run kasb:dossiers -- it [--only=…] [--force] [--shard=1/3]
npm run kasb:answers  -- it [--only=…] [--force] [--dry-run]
npm run kasb:sources  -- it [--only=…] [--force]
npm run kasb:validate -- it [--verbose]

npm run kasb:ai       -- it [--only=…] [--force] [--shard=1/3]   # backfill section (14)
npm run kasb:ai-answers -- it [--only=…] [--force]              # write `aiRisk` from it
npm run kasb:trim     -- it [--only=…] [--dry-run]              # pull over-long answers back into band

npm run kasb:field-copy                       # translate the field catalogue (hub cards)
npm run kasb:admission-map                    # re-freeze the /admission join
npx vitest run src/data/kasb/kasb.test.ts     # the tests
```

**Which CLI.** Four are wired: `agy` (antigravity-cli) by default, then
`cursor-agent`, `codex` and `opencode`. `KASB_CLI=cursor|codex|opencode` swaps
the default; `--fallback` retries a failed job on the next one in the ring
rather than dropping it, which matters on a seventy-job run — losing four jobs
to a transient rate limit means hand-reconciling four files afterwards.

`otherCli()` is a **ring**, not a toggle, and that is a scar. It used to be
`agy ? cursor : agy`, which is fine until the afternoon both are capped at once:
every retry then went from a dead CLI to another dead CLI and lost each job
twice. Measured on one dossier each, on the day all four were tried:

| CLI | invocation | one dossier | notes |
|---|---|---|---|
| `opencode` | `run --format json` | **80–120s** | fastest; narrates, so JSON and `extractOpencode()` |
| `agy` | `-p … --print-timeout` | 67–250s | depends heavily on the model |
| `codex` | `exec -c tools.web_search=true` | ~875s | correct but slow; web search is OFF by default |
| `cursor-agent` | `-p … -f` | — | out of usage that day |

Two of those need saying out loud. **`codex exec` rejects `--search`** — the
flag exists on `codex` itself — so search goes through the config override, and
a codex run without it answers from memory, which is the one thing this pipeline
exists to prevent. And **opencode lives at `~/.opencode/bin`**, which is on an
interactive shell's PATH and not on the one node inherits: `execFileSync` reads
no profile, so the bare name resolves for a human and ENOENTs for the pipeline.
`cli.mjs` resolves it absolutely; `KASB_OPENCODE_BIN` overrides.

**Which model.** `KASB_MODEL` picks the model *inside* that CLI, and it is a
separate failure from the CLI itself — `agy models` lists the ids.

```bash
KASB_MODEL=gemini-3.8-flash-high npm run kasb:field -- dengiz
```

This matters because a CLI whose selected model is out of quota fails every
job while every other model on the same account still answers, and `--fallback`
does nothing for it: it swaps the CLI, not the model.

**`KASB_MODEL` applies to the primary CLI only, and it has to.** A model id
belongs to one CLI, so carrying it into the ring is not a degraded retry, it is
a guaranteed one: cursor answers "Named models unavailable. Free plans can only
use Auto." and codex 400s with "not supported when using Codex with a ChatGPT
account", both instantly, both for every job. Three instant failures in a row
are what the breaker reads as a cap, so the field stops. Measured on a
four-field run (`ai`, `parvarish`, `xizmat`, `hunar`) launched as
`KASB_MODEL=gemini-3.8-flash-high … --fallback`: agy hit its real cap around
the twentieth dossier, every single fallback then died on the model id rather
than on the work, and all four fields stopped at 19 dossiers of 64 reporting a
cap that was only half the story. `modelFor()` in `cli.mjs` now hands the
override to `KASB_CLI` and lets a fallback run on its own default. To name a
model for a fallback, run it as the primary: `KASB_CLI=opencode KASB_MODEL=…`.

**When agy is capped, opencode is the one to reach for** — it is the fastest of
the four and needs no model override. Measured on the same run's remaining
dossiers: 121s against agy's ~300s, at 3,900 words to agy's 5,500–8,700, which
clears the 2,500-char floor comfortably.

**This is not hypothetical and it is hard to see.** A field once stalled at nine
dossiers of sixteen with agy returning a bare "Agent execution terminated due to
error." on every job. agy was healthy: `agy models` listed fourteen ids, and a
one-word prompt answered on `gemini-3.8-flash-high` and `gemini-3.1-pro-high`
and failed only on the Claude model agy was configured to use. So the discriminator
is three probes, not one — list the models, then send "Reply with exactly: OK"
to the default and to a named model. Same string, three very different faults:
the account, the CLI, or one model inside it.

Reasoning effort is a second, quieter version of the same trap. On the same
field, `gemini-3.8-flash-high` ran past the 900s timeout on its first job while
the same CLI on a lower-effort default finished dossiers in ~70s. A hung run and
a capped one look identical from the log. Measured on one dossier,
`gemini-3.8-flash-high` and `gemini-3.1-pro-high` cost the same wall time
(~245s) and flash returned the better-sourced brief — twelve primary sources
with deep links against eight pointing at domain roots — so flash is the one to
reach for on a long run.

**The dossier floor is a knob.** A dossier under 2500 chars is not written,
because a CLI that errors or refuses returns a page of nothing that reads as a
dossier to every later step. `KASB_MIN_DOSSIER_CHARS` lowers it. The case that
needed it: a career map carries a few plates that are not jobs — Magistr
talabasi, PhD talabasi, postdoc — and half this template has no answer for
those, since the thing is an admission and a stipend rather than a vacancy. Be
slow to reach for it, though. On the field that prompted it the short answers
turned out to be a capped model returning stubs, and the same three plates came
back at 3300–4000 words once the CLI was healthy.

**The run stops itself when the account does.** Three jobs failing back to
back is not three bad jobs; it is the cap, expired auth, or the network, and
the old behaviour marched through the rest of the field and then the rest of
the queue writing `FAILED` against work never attempted. The generators now
break on that run and exit 2, `run-field.mjs` stops before the next step, and
everything already written is kept — re-running the same command resumes.

The wording is not the signal: agy reports the cap as a bare "Agent execution
terminated due to error." on most jobs and names it ("Individual quota reached
… Resets in 3h54m") on roughly one in sixteen, so the *run* of failures is what
is watched. A single failure still costs only that job.

**Sharding.** `--shard=1/3`, `--shard=2/3`, `--shard=3/3` in three terminals
splits a field. Safe for `kasb:dossiers` (one file per job) and **not** for
`kasb:answers` or `kasb:sources` — those write one file per *field*, so two
runs each read it at startup and each write back only their own slice, and the
second to finish silently discards the first's work.

## What goes where

| Path | Written by | Contains |
|---|---|---|
| `scripts/kasb/briefs/<field>/<job>.md` | `kasb:dossiers` | the evidence, in English, 14 sections |
| ↳ section (14) of the same file | `kasb:ai` | the exposure backfill, for dossiers researched before it existed |
| `src/data/kasb/content/<field>.json` | `kasb:answers` | the eight answers, uz + en |
| `src/data/kasb/sources/<field>.json` | `kasb:sources` | citations, verified against the dossier |
| `src/data/kasb/fields.en.json` | `kasb:field-copy` | the field catalogue in English |
| `src/data/kasb/admission-map.json` | `kasb:admission-map` | the `/admission` join, frozen |
| `src/data/kasb/<field>.ts` | **a human** | geometry, names, edges, first-pass Uzbek |

The last row is the important one. A field module owns *where a plate sits*;
the pipeline owns *what the panel says*. A regenerated answer must never be
able to move a plate, which is why the answers live in JSON and are merged over
the map at load (`content.ts`) rather than written back into the TypeScript.

## The seven answers, and why they pair

The panel asks seven questions. Five existed; two are new, and each new one is
the **second half** of an existing one — the how-and-where a reader asks half a
second after the what.

| | Question | Answers |
|---|---|---|
| `day` | Kuningiz qanday o'tadi? | what the work is |
| `aiRisk` | **Buni sun'iy intellekt almashtiradimi?** | **which of that work a machine is already taking** |
| `need` | Boshlash uchun nima kerak? | the qualification |
| `study` | **Qayerda va qancha o'qiysiz?** | **where that qualification is taught, and what it costs** |
| `fromUz` | Qayerda ishlash mumkin? | which routes are real |
| `findWork` | **Ishni qayerdan topasiz?** | **the boards those vacancies sit on** |
| `englishNote` | Ingliz tili qanchalik kerak? | the exam, the score, and the gap to the job |
| `time` | Birinchi maosh | a table cell, not a sentence |

**A new question that is not the second half of an existing one does not belong
here.** The panel is a reading, not a form; every heading added is a heading
between the reader and the money at the top.

`aiRisk` earned its place by that rule: `day` was the one *what* with no *how*,
and a sixteen-year-old choosing a four-year degree is placing a bet on the 2030s
labour market that the panel described the work of without ever mentioning. It
is answerable only because section (1) already collects the **ISCO-08 unit
group**, and the ILO, OECD and WEF exposure indices are keyed to exactly that
code — so the answer carries a score, a scale, a year and a body, like every
salary figure here. Written from opinion it would be the worst thing on the
page: an unsourced automation claim is the single most repeatable line this
product can print, and a reader repeats it to their parents as fact.

Two rules the research must hold beyond the general ones. It must report
**which tasks from section (2)** are exposed rather than deliver a verdict on
the job, because jobs are rarely replaced whole and the actionable sentence is
which half of the day changes. And where an index measures *task* exposure
rather than *job* elimination it must say so — the two are routinely reported
as the same number and are not.

`study` is the one the pipeline exists for and the one to check hardest. It is
allowed 320 words per language where the others get 220, because naming four
universities with programme titles, lengths and fees does not compress.

## Rules the research must hold

These are enforced by `kasb:validate`, which exits non-zero. Run it before
shipping a field.

- **Every number in an answer appears in that job's own dossier, digit for
  digit.** The failure this catches is not invention — it is *sharpening*: EUR
  726 written as EUR 700, 34.7% as 35%, a 2023/24 figure relabelled 2025/26.
  The prose reads identically either way, and a reader who opens the register
  finds a different number and stops believing the page.
- **Every domain named in an answer appears in the dossier.** An invented job
  board is the most costly thing this product can print, because someone will
  type it in.
- **The English is a second reading, not a gloss.** Byte-identical halves fail.
  The reader is practising for IELTS; the English page is part of what they
  came for.
- **No bare currency symbols.** `USD 4,200`, `EUR 3,000`, `UZS 8,000,000`.
- **Anything the dossier marks UNVERIFIED is unusable**, including in softer
  words.
- **No agencies, consultancies or bootcamp resellers**, ever. Universities,
  official registers, ministry portals and the employers themselves only.

## Bringing an over-long answer back (`kasb:trim`)

`kasb:answers` has no length gate. Its prompt asks for under 220 words, and 320
for `study`, against a validator that allows 220 and 360 — and it still
overshoots, routinely on `study`.en and by a lot: 362, 431, 510 words against a
cap of 360. So the last step of a field is regularly `kasb:validate` reporting a
dozen answers that are correct and too long.

`kasb:trim` reads the field's own content file, finds every half that is over
its band, and asks for that one paragraph again, shorter. It writes back only
what came out shorter and intact.

**It is not `kasb:answers --force`,** for the reason `kasb:ai` is not
`kasb:dossiers --force`. A forced re-run rewrites all eight answers from the
dossier to shorten one, so seven that already passed `kasb:validate` are
re-rolled — and a re-roll lands different figures off the same dossier often
enough that the job then needs its sources re-lifted too. It also does not
converge on the one property being fixed, since the generator has no length
gate: forcing it is a coin flip.

**The prompt spends most of its words forbidding a reword, and the script
refuses one it detects.** The failure mode of "shorten this" against a
researched paragraph is not that it stays long — it is that a figure gets
tidied on the way past. `EUR 726` becomes `about EUR 700`, `2023/24` becomes
`recent`, and the result still satisfies `MAX_WORDS` while breaking the check
that matters. So cutting whole clauses is named as the method, and every
candidate is checked before it is written: **any number in the new text that was
not in the old one is a rejection.** One-directional on purpose — a number that
vanished with the sentence around it is a trim; a number that came back
different is not. Codex was caught by this rewriting `2025/26`.

**Three goes on the same CLI before the ring**, which is the opposite of the
generators and right for a different reason. A dossier that failed failed at
browsing, so `--fallback` there means "try a different account". A trim is one
sampled paragraph against a hard threshold, and "357 when 360 was asked for" is
a coin landing wrong, not a sick CLI.

The bands come from `bands.mjs`, imported by both this and `kasb:validate`. A
second copy of "study may reach 360" would let a trim target one number while
the check enforced another.

## The CLIs fail in four different ways, and all four happened in one sitting

Worth writing down because each one looks like the others from the log, and
three of them are invisible in the wording:

| CLI | how it failed | what it looks like |
|---|---|---|
| `agy` | account cap | bare "Agent execution terminated due to error." on **every model** — `agy models` still lists fourteen |
| `cursor` | plan, not quota | "Named models unavailable. Free plans can only use Auto." — permanent, no retry helps |
| `codex` | usage limit | says so plainly, with a reset date |
| `opencode` | rate limit under load | `ETIMEDOUT`, and it *hangs* rather than erroring |

Two lessons are now in the code. **The ring skips a CLI that has proven dead**
(`otherCli`, `isFatalCliError` in `cli.mjs`): with cursor on a free plan, every
agy retry in a seventy-job run went to a CLI that could not answer any of them,
every log line blamed cursor for a failure agy had caused, and three in a row
tripped the breaker with agy healthy the whole time. And **the model probe has
to cover more than one model** — agy failing on its default is a model problem;
agy failing on `gemini-3.8-flash-high` *and* `gemini-3.1-pro-high` *and*
`gemini-3.6-flash-medium` is the account, and no `KASB_MODEL` will fix it.

**Concurrency is the thing that caused three of the four.** Eighteen fields in
parallel finished a lot of research and then walked agy, codex and opencode into
their limits within about an hour. Three or four concurrent fields is the rate
that ran all day without one.

## The `/admission` join

The pay table's countries are exactly the countries `/admission` sells a
package for, so a salary row and a destination page are one decision seen from
two ends. `admission-map.json` freezes four fields per country out of
`data/admission/packages.tsx` — slug, title, language gate, tuition, deadline —
and the row links to the package.

It is **frozen rather than imported** because `packages.tsx` pulls in all
twenty-four lesson bodies, and the job panel is a client component: importing
it there would ship the entire admission course into the career-map bundle.
`kasb.test.ts` re-derives the map from the catalogue and fails on drift, so
re-run `npm run kasb:admission-map` after editing a package's stat strip.

**The language cell is not always IELTS, and that is the point.** Austria
quotes German, Japan JLPT, China HSK, the United States TOEFL, and France,
Spain and Czechia their own languages — seven of twenty-three. A career map on
an IELTS platform that printed "IELTS" against all of them would be misleading
its reader about the one thing they are paying it to get right, so the label
travels with the value and a test asserts those seven are not marked IELTS.


## The language switch, and why `kasb:field-copy` is separate

The UZ/EN switch sits in two places: on a job panel, and — the one that
matters — **on the hub beside the page title**, so a reader can choose before
they have read fifty Uzbek cards to find the field they came for. One stored
value (`lib/kasb/lang.ts`) backs both, so the choice follows them hub → map →
job.

That is why `kasb:field-copy` exists. A switch that changes a job panel three
clicks later while leaving the fifty cards under it in Uzbek reads as broken to
exactly the reader who reached for it. So the hub's chrome is bilingual in
`hub.tsx`'s own `COPY` table, and every field's label, title, description and
blurb comes from `fieldCopy()`.

It is deliberately **not** part of `kasb:field`. This step is *translation*, not
research: someone already wrote that copy in Uzbek, there is nothing to verify
against a register, and putting it through the dossier machinery would invite
the model to "improve" claims that were a deliberate choice. The prompt's whole
instruction is: same claim, same length, same restraint, in English. It runs
once for the whole catalogue in batches of ten, and only needs re-running when
a field is added or its Uzbek copy is rewritten.

The English lands in `fields.en.json` as an overlay rather than widening
`Field`'s four strings to `Bilingual`, because those strings live in one
fifty-entry literal a human edits by hand — the overlay keeps generated copy
out of hand-edited source, the same split `content.ts` makes for job answers. A
field with no entry falls back to its Uzbek, so adding a field never breaks the
English page.

## The exposure backfill (`kasb:ai`)

Section (14) was added to the dossier prompt after several hundred jobs had
already been researched. `kasb:ai` appends it to those dossiers: it reads
sections (1) and (2) off the file — the ISCO code and the task list, the only
two the question needs — asks that one question, and appends the answer. A
dossier that already carries a section (14) is skipped, so a field researched
after the prompt changed and a field backfilled here end up as the same file.

**It exists instead of `kasb:dossiers --force`,** which would have been one
fewer script and wrong twice. A re-run rewrites all fourteen sections, so
tuition and salary figures come back from a fresh browse and land slightly
different — and every answer written from the old numbers then fails
`kasb:validate`, which compares an answer's digits against its dossier. A
one-question backfill would have become a rewrite of several hundred answers
that were already correct. It also costs about three times as much: ~50s
against ~150s per job.

Shardable (`--shard=i/n`) — it writes one file per job, like `kasb:dossiers`.

## Adding a field

1. `mkdir scripts/kasb/briefs/<field>` — or just run the pipeline; it creates it.
2. Add `<field>.json` stubs to `src/data/kasb/content/` and `src/data/kasb/sources/`
   (`{"field": "<field>", "jobs": {}}`), and register both in the static import
   lists in `content.ts` and `sources.ts`. They are static imports because these
   modules reach the client bundle, where a directory read does not survive.
3. Add the slug to `LIVE_FIELDS` in `plan.mjs`. (`LIVE` in `kasb.test.ts` is
   derived from the catalogue now, so there is nothing to add there.)
4. Add its glyph and hue to `LOOK` in `src/app/kasb/hub.tsx`.
5. `npm run kasb:field-copy` — the hub card is Uzbek until this runs, and
   `kasb.test.ts` fails until every field has an English entry.
6. `npm run kasb:field -- <field> --fallback`.

`src/data/kasb/registry.test.ts` is the guard on steps 2–4: it re-derives every
one of those lists from its own file and holds them to `FIELDS`, and it fails
per field on any plate with no dossier behind it. It exists because `ai`,
`hunar`, `parvarish` and `xizmat` reached the catalogue having done step 1 and
nothing else — 64 job pages live, with no research, no English and no
citations, and not one thing in the repo said so.

## Budget

About 160 seconds of CLI time per job across the four steps, so a 20-job field
is roughly an hour unsharded and twenty minutes across three terminals. The
dossier is most of it; `--force` on the answers step alone is cheap and is the
right move when the prose is wrong but the research is fine.
