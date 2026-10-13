# scripts/

Every data, content and ops script in the repo. Nothing lives loose at the repo
root and nothing lives loose at `scripts/` — a script belongs to exactly one
folder below.

All of these load `.env.local` themselves and talk to Firebase Admin / Neon /
R2 directly. Run them from the repo root.

| Folder | What lives here |
|---|---|
| `courses/` | Course + lesson + curriculum (grammar spine) authoring, all the way to publish |
| `admission/` | Admission-package lesson pipeline (`/admission`) |
| `kasb/` | Career-map research pipeline (`/job`) |
| `majors/` | Majors map: frozen ISCED/feeds indexes + the researched earnings & AI corpus |
| `cambridge/` | Cambridge & exam-book import: PDF → OCR → structured test JSON |
| `bbc/` | BBC Learning English episode sync (six shows) + karaoke timings |
| `voa/` | VOA Learning English import + drill generation |
| `tts/` | Listening-drill scripts: write → validate → synthesize → upload |
| `drills/` | Visual drill assets (plans, diagrams) + visual validation |
| `writing/` | Writing Task 1 chart figures: fetch real statistics, verify citations |
| `varaq/` | The Varaq Writing book (`/courses/ielts-writing`): build the sibling repo and pull its book in unchanged, audio to R2 |
| `vocab/` | Vocabulary deck word index |
| `librivox/` | Public-domain audiobook import |
| `levels/` | Level badges: one drawn SVG per level in the XP ladder |
| `mascot/` | "Imo" mascot SVG rendering |
| `db/` | Neon + Firestore: schema, health, migrations, seeding, backfills |
| `admin/` | User / partner / email operations |
| `media/` | R2 uploads and asset processing |
| `lib/` | Shared helpers imported by the pipelines above — not entry points |
| `archive/` | One-off scripts that already did their job. Kept for provenance only |

Folder-level agent contracts live beside the code: `courses/AGENT.md`,
`admission/AGENT.md`, `kasb/AGENT.md`, `cambridge/AGENT.md`, `tts/AGENT.md`,
`writing/AGENT.md`.

---

## courses/ — courses, lessons, curriculum

The grammar spine and every non-IELTS course. Authoring order is top to bottom.

| Script | npm | Purpose |
|---|---|---|
| `add-course.mjs` | `courses:add` | Add ONE new course to a skill |
| `gen-dossiers.mjs` | `courses:dossiers` | Research one evidence dossier per lesson |
| `gen-sources.mjs` | `courses:sources` | Lift each lesson's citations out of its dossier |
| `gen-lessons.mjs` | `courses:gen` | Generate the long MDX lesson bodies |
| `gen-quizzes.mjs` | `courses:quizzes` | Author each lesson's knowledge-check quiz |
| `verify-lessons.mjs` | `courses:verify` | Fact-check pass over generated MDX |
| `validate-lessons.mjs` | `courses:validate` | Static check before publish |
| `check-numbers.mjs` | `courses:numbers` | Flag numbers the dossier does not support |
| `seed-curriculum.mjs` | `courses:publish` | Publish `curriculum.json` → Neon |
| `seed-lessons.mjs` | `courses:publish` | Publish lesson MDX bodies → Neon |
| `build-cover-plates.mjs` | `courses:covers` | A generated cover PNG → web asset + a *measured* palette |
| `localize-curriculum.mjs` / `localize-lessons.mjs` | — | English → Uzbek |
| `proof-uz-lessons.mjs` | — | Uzbek orthography pass |
| `cli.mjs`, `course-lang.mjs`, `ielts-facts.mjs`, `lesson-clean.mjs`, `lesson-style.mjs`, `subjects.mjs`, `uz-transfer.mjs` | — | Shared pipeline modules |

A course's cover is separate from its content and runs on its own:

```bash
npm run courses:covers -- <plate.png> --slug=<course-slug>
npm run courses:covers -- <plate.png> --slug=ielts-101 --stock='#F3F0E7'
npm run courses:covers -- <plate.png> --slug=… --stock='#E3DAC6' --keep-alpha
npm run courses:covers -- <plate.png> --slug=… --place=bottom
npm run courses:covers -- <plate.png> --slug=… --ink=light
npm run courses:covers -- --all --from=~/Desktop     # after changing a constant
```

It writes `public/courses/<skill>/<slug>.webp` and that slug's entry in
`src/data/courses/cover-plates.json` — the ground, the ink and how much scrim
the title needs, all measured off the plate rather than typed beside it. Pass
`--stock` only when the plate is a device on empty ground with no sheet to
sample; the script says so by name when it needs one. `--keep-alpha` forces a
plate that is nowhere solid to be composited rather than have its alpha thrown
away — the right call for a faint device printed on its stock, the wrong one
for an image the model simply rendered translucent. `--place=bottom` measures
the bands for a cover that sets its title low, and records it — placement is on
the measured side because it changes what the type crosses; the face, weight,
case and tracking are art direction and live in
`src/app/courses/[skill]/cover-type.ts`. `--ink=light|dark` names the ink
outright, for a cover whose school the arithmetic cannot see — a Blue Note
sleeve sets white type, whatever a contrast ratio says is cheaper. Every entry
records the flags it was built with, so `--all` can rebuild the shelf after a
constant moves.

## admission/ — admission packages

`admission:dossiers` → `admission:sources` → `admission:gen` → `admission:index`
→ `admission:validate` → `admission:numbers`. `admission:build` runs index +
validate over all 24 packages. `plan.mjs` and `lesson-check.mjs` are internals.

`admission:plain -- <pkg>` rewrites a package's lessons for plain reading via agy
(dry run into `.tmp/admission-plain/`, then `--write`). Facts come only from the
verified lesson as it was; each lesson needs a `plain: {form, owns}` entry in its
plan so no two lessons share a structure. Italy was the first package done.

The **universities corpus** lives in the same folder and is a separate pipeline
on a separate CLI (opencode, `websearch` + `webfetch`): `uni:discover` →
`uni:research` → `uni:index` → `uni:validate`, with `uni:build` running the
last two. It produces `content/admission/universities/`, where every band, fee
and deadline carries the university's own page as a citation — read
`admission/UNIVERSITIES.md` before running it.

`uni:apply-overrides` is the drain for deadlines repaired by hand in ImoraAdmin:
it folds each one into its record file, swapping the deadline's citation for
the page the new date was read on, and deletes the row. Run it before a
research pass so `content/` is the whole truth again. `uni:validate
--fail-stale` promotes an expired deadline from a warning to a failure and is
what the nightly `content-freshness` workflow runs.


**Motivation-letter course** (`admission/essay/`, the Motivation letter tab of
`/admission/applications`): `admission:essay-research` sends eight topic
questions to the Parallel Task API (`ESSAY_PROCESSOR=pro` for a deeper pass,
`-- --only=craft,mistakes` for some) and writes one dossier per topic to
`admission/briefs/essay/dossier/`. `admission:essay-verify` then opens every URL
in them and writes `_verified.json`. The nine lessons in
`src/data/admission/essay/` are authored from that dossier, and
`essay-lessons.test.ts` fails any lesson that cites a URL that did not come back
ok. Re-run both when a limit or policy needs refreshing; the dossier's `facts`
carry the year each one applies to.

## kasb/ — career map

`kasb:dossiers` → `kasb:answers` → `kasb:sources` → `kasb:ai` / `kasb:ai-answers`
→ `kasb:trim` → `kasb:validate`. `kasb:field` runs one field end to end.
`kasb:field-copy` and `kasb:job-names` produce the English switch.
`bands.mjs`, `cli.mjs` and `plan.mjs` are internals. The corpus probes are
run by hand with `npx tsx`, and answer a coverage question across the whole
catalogue rather than one field at a time:

| Probe | Answers |
|---|---|
| `dump-fields.ts` | the field catalogue, as JSON (spawned by `kasb:field-copy`) |
| `dump-names.ts` | every plate name (spawned by `kasb:job-names`) |
| `dump-jobs.ts` | one field's jobs |
| `count-jobs.ts` | how many jobs each live field has — one `tsx` start-up instead of fifty |
| `dump-all-jobs.ts` | every live field's job ids, for "which jobs still have no answers?" |

## majors/ — the majors map

`majors:isced-index` freezes the ISCED-F codes the university research is
validated against; `majors:feeds-map` freezes the major → job names the panel
prints. `majors:verify-sources` fetches every page the researched half of a
plate cites (`content/majors/<cluster>.json`) and fails on a dead link — the
companion to `src/lib/content/majors.test.ts`, which proves a printed number is
carried by a figure but cannot prove the page still exists.

## cambridge/ — exam book import

`cambridge` (`cli.mjs`) is the front door: validate, normalize, scaffold,
extract-text, ocr, audit, verify-keys, verify-content, structure-all,
patch-reading, seed. See `AGENT.md` for the full PDF → JSON workflow.

Beyond the CLI: `gen-catalog-index.mjs` (prebuild), reading-drill
generate/validate/seed, the `ocr-*.mjs` extractors, `verify-*.mjs` checks, and
the per-book data ops (`export-firestore-cambridge.mjs`,
`dump-cambridge-listening.mjs`, `patch-audio-urls.mjs`,
`patch-listening-answers.mjs`, `strip-listening-copyright.mjs`,
`seed-single-test.mjs`, `cleanup-gold1-stale.mjs`).
`lib/` holds the schema, validator and OCR engines. The per-book Python fixers
whose edits are already committed to `src/data/cambridge` live in
`archive/cambridge/per-book-fixers/`, not beside the live pipeline.

## bbc/ · voa/ · librivox/ — outside audio sources

`bbc:sync`, `bbc:align`, `bbc:upload-timings`, `bbc:stamp-speakers`,
`bbc:backfill-transcripts`, `bbc:gen-index` (prebuild) ·
`voa:import`, `voa:gen` · `librivox:import`.

## tts/ — listening drills we write ourselves

`tts:gen` is the one-command generator. Underneath:
`tts:rewrite` / `tts:rewrite:note` / `tts:rewrite:length` (script authoring),
`tts:validate` (gate), `tts:synth` / `tts:regen-gemini` (audio),
`tts:upload-r2`, `tts:gen-index` (prebuild). `lock.mjs`, `sfx.mjs`,
`script-length.mjs` are internals. `*.log` / `*.state.json` are resume state and
are gitignored.

`tts:shadowing` (`gen-shadowing.ts`) is the odd one out: it renders the model
answers the **Speaking** shadowing drill plays, not a listening drill. Same
Fish Audio path, one British woman at a followable 145wpm, and every word timed
against the render with Whisper — those times drive the karaoke highlight and
the in-step score, which is why they are measured rather than guessed. Output
is `src/data/drills/productive/shadowing-audio.json`; MP3s go to R2 under
`drills/speaking/shadowing/`. **Re-run it after editing a shadowing script** —
`shadowing-clips.test.ts` fails if the times no longer match the words.

```bash
npm run tts:shadowing                            # anything not rendered yet
npm run tts:shadowing -- --force --only=sh-1     # re-render one
npm run tts:shadowing -- --dry-run --speed=0.7   # try a pace, upload nothing
```

`tts:examiner` (`gen-examiner.ts`) renders the other side of the desk: every
line the examiner says in the examiner room (`EXAMINER_LINES`), in a different
Fish voice from the model answers so she never sounds like she is answering
herself. Clips are keyed by the line's text, so **re-run it after editing a
room lead-in or question** — `examiner-room.test.ts` fails on any line with no
clip. Output is `src/data/drills/productive/examiner-audio.json`; MP3s go to R2
under `drills/speaking/examiner/`. Both renders share `lib/fish-render.mjs`.

`studio-generate.mjs` has no npm script on purpose: it is the admin TTS studio
renderer, spawned by the **ImoraAdmin** app (`src/lib/tts-regen-jobs.ts`) to
re-render an existing script with a chosen provider and snapshot the published
MP3 so two providers can be A/B'd. Its only caller lives in another repo, so a
reference search inside this one reports it as dead — it is not. Do not archive
it; `tts:gen` authors new drills and does not replace it.

## drills/ — visual assets, and the productive drills

Visual assets for reading/listening drills: `drills:build-maps`,
`drills:build-diagrams`, `drills:relabel-plans`, `drills:apply-rewrite`,
`drills:validate-visual`, `drills:layouts`, `drills:rebuild-counts`.

Corpus repairs — each one dry-runs by default and writes only with `--write`,
and each exists because the defect it fixes had shipped:

| Script | npm | What it repairs |
|---|---|---|
| `repair-question-order.mjs` | `drills:repair-order` | Items out of question order |
| `reorder-by-evidence.mjs` | `drills:reorder-by-evidence` | Questions out of *passage* order, placed by where their evidence sits |
| `repair-items.mjs` | `drills:repair-items` | Items missing from a group's range |
| `repair-multi-select.mjs` | `drills:repair-multi-select` | One multi-select group holding several pools |
| `repair-mc-options.mjs` | `drills:repair-mc-options` | Item options stored as a map, so no option renders |
| `repair-word-limits.mjs` | `drills:repair-word-limits` | A key longer than the limit the instruction states |
| `repair-long-keys.mjs` | `drills:repair-long-keys` | Keys no limit can fit, and the questions behind them |
| `repair-matching-choices.mjs` | `drills:repair-matching-choices` | matching_information groups with no option pool of their own |
| `repair-passage-shape.mjs` | `drills:repair-passage-shape` | Too-few paragraphs, heading lists with no distractor, letters stuck in the prose |
| `repair-sources.mjs` | `drills:repair-sources` | "Adapted from …" over URLs that 404, redirect elsewhere or name nothing → `original` |
| `factcheck-passages.mjs` | `drills:factcheck` | False claims in passages written without a source; applies only verdicts recorded in `factcheck-decisions.json` |
| `repair-mc-distractors.mjs` | `drills:repair-mc-distractors` | Multiple-choice keys findable by being the longest option |
| `balance-mc-lengths.mjs` | `drills:balance-mc-lengths` | …and the overshoot: keys never the longest, brought back to ~25% |
| `retype-factual-yngn.mjs` | `drills:retype-factual-yngn` | Yes/No/Not Given over passages with no writer's view → True/False/Not Given |
| `repair-not-given.mjs` | `drills:repair-not-given` | TFNG/YNGN sets with too few NOT GIVENs, or unrelated ones |
| `backfill-evidence.mjs` | `drills:backfill-evidence` | Label-answer items with no `evidence`, so "why?" highlights nothing |

The seven below `repair-passage-shape` ask antigravity-cli through
`lib/agy-json.mjs`, which runs calls in parallel, caches every answer under
`.tmp/agy-cache/` (so a dry run and the `--write` after it see the same text,
and a run cut short resumes), and stops the run when agy's usage cap hits.
`AI_CLI=codex` sends the same prompts to the Codex CLI instead (read-only
sandbox, same cache), so a capped run can finish without re-asking anything.
Every AI edit passes a mechanical check before it is written, and the ones
that change a question also pass a blind re-solve that never sees the key.

`drills:audit` (`audit-corpus.mjs`) runs `validate-reading-drill` over every
published drill and groups the findings by rule. `validate-reading-drill` is
the gate in front of `cambridge:seed-reading`; this is the sweep behind it, and
it exists because a gate only ever sees the drills someone remembered to check.
Use `--errors` for the short list, `--json` for a dashboard, `--limit=N` while
iterating.

`drills:audit-submit` (`audit-submit.ts`) asks the other question — the
learner's. It builds the answers a flawless candidate would give from each
drill's own key and puts them through `JSON`, `normalizeAnswers` and
`scoreGroup`, so anything short of full marks is a mark no learner can earn
either. TypeScript under `tsx` for the same reason `drills/productive/validate.ts`
is: a checker that reimplements the marking rules drifts from them silently.
Covers the listening corpus too. Exits non-zero on a finding.

`drills/productive/` is the content pipeline behind `/drills/writing` and
`/drills/speaking` — see its `AGENT.md`.

| Step | npm | What it does |
|---|---|---|
| `gen.mjs` | `drills:productive:gen` | Author packs for a skill or one kind |
| `validate.ts` | `drills:productive:validate` | Gate packs with the app's own grading engine |
| `build-index.mjs` | `drills:productive:index` | Fold packs → `generated.ts` |
| `build-index.mjs --check` | `drills:productive:check` | CI: fail if the barrel is stale |

```bash
npm run drills:productive:gen -- writing --n=3
npm run drills:productive:gen -- --kind=cue-card --n=5
npm run drills:productive:validate && npm run drills:productive:index
```

Packs are JSON under `src/data/drills/productive/packs/<kind>/`. The
hand-written seed sets in `content.ts` are never touched; generated ids carry a
`g` so the two can never collide. Adding a drill kind is one entry in
`plan.mjs`'s `REGISTRY`.

## writing/ — the real numbers behind Task 1

`/drills/writing`'s Task 1 charts print real published statistics. This folder
is where they come from, and `writing/AGENT.md` is the contract — start there,
including the evidence for *why* they are real (125 real Task 1 prompts in
`src/data/cambridge/books/**`, read end to end).

| Step | npm | What it does |
|---|---|---|
| `sources.mjs` | — | The registry: one entry per chart, naming publisher, indicator, countries, years |
| `fetch-task1-figures.mjs` | `writing:fetch-figures` | Fetch → `src/data/drills/productive/task1-figures.json` |
| `verify-sources.mjs` | `writing:verify-sources` | Every cited URL still resolves |
| `layout-inventory.ts` | `writing:layouts` | Which shape every process diagram is in, and which shape is underused |

```bash
npm run writing:fetch-figures                    # all of them
npm run writing:fetch-figures -- --only=co2-per-capita --dry-run
npm run writing:verify-sources -- --offline      # list citations, no network
```

The fetcher refuses a year with no observation rather than drawing a chart with
a hole in it, and reports any figure a publisher has revised since the last run.
`task1-figures.test.ts` is the other half: it fails if a number printed on a
chart is not in the fetched file, so a hand-rounded figure cannot ship.

`writing:layouts` covers the diagrams rather than the numbers. A process drill
is teaching the *shape* as much as the stages — a ring is where "the cycle
begins again" comes from, a branch where "part of X while the remainder" comes
from — and the corpus once drew the same eight-box snake six times.
`process-layouts.test.ts` caps any one shape at a third.

## varaq/ — the animated Writing book

`/courses/ielts-writing` is the "IELTS Writing" book from the sibling
Varaq repository (`../varaq`): fifteen animated, narrated lessons on
Papermorph's static lesson player, behind Varaq's own cover-and-contents page.
**The rail row opens Varaq's screen, not an imora page**, and the book stays
Varaq's: everything is copied from its static build and served with the exact
shape it was built in, so a wrong lesson or page is fixed in Varaq and pulled
again.

| Script | npm | What it does |
|---|---|---|
| `pull.mjs` | `varaq:pull` | Run Varaq's `npm run build` with `VARAQ_ASSET_PREFIX=/courses/ielts-writing` (so the page's chunks load from under the mount), copy `out/ielts-writing/` (page, player, lessons, timings) and `out/_next/static/` to `content/varaq/ielts-writing/`, upload the MP3 narration to R2 under `varaq/ielts-writing/`, and write `manifest.json` (chapters parsed from each lesson's `CHAPTER` line, units from Varaq's `lib/books.ts`). `--no-upload` for an offline copy, `--no-build` to reuse Varaq's `out/`, `--from=<dir>` or `VARAQ_DIR` when the repo is not at `../varaq` |

`src/lib/content/varaq.test.ts` fails when the manifest and the copied tree
disagree or the page was built without the prefix. The serving side is
`src/lib/content/varaq.ts` and `src/app/courses/ielts-writing/[...file]/route.ts`;
see `docs/courses-and-lessons.md`.

## db/ — stores

| Script | npm | Purpose |
|---|---|---|
| `db-init.mjs` | `db:init` | Create the Neon `documents` table + indexes. Pinned by `src/lib/db/store-sql.test.ts` — change both together |
| `db-health.mjs` | `db:health` | Live health check against Neon |
| `db-store-health.ts` | `db:store-health` | Exercise the store wrapper end to end |
| `check-leaderboard-sql.ts` | `db:check-leaderboard` | Run every leaderboard query against the real DB |
| `migrate-firestore-to-neon.mjs` | `db:copy` | Copy operational collections Firestore → Neon |
| `seed-content.ts` | `seed:content` | Seed non-question Firestore content |
| `backfill-session-tab.mjs` | `backfill:session-tab` | One-time `tab` backfill on sessions |
| `rebuild-stats.ts` | `rebuild:stats` | Recompute `practice_stats/global` |
| `rebuild-drill-counts.mjs` | `drills:rebuild-counts` | Rebuild the daily drill badge counts |

## admin/ — people

`set-admin` (grant/revoke the `admin` claim), `partner:create` (teacher referral
partner + code), `admin:send-verify` (resend a verification email),
`admin:seed-demo` (the 44-day-streak showcase account for screenshots; re-run to
keep the streak on today, `--dry` to preview), `admin:seed-demo-league` (50
invented learners on the leaderboard for a pre-launch demo; re-run to move them
onto today, **`--remove` before launch**).

## media/ — bytes

`r2:upload` (Cambridge assets → R2), `r2:migrate-overrides` (Firebase Storage →
R2), `media:compress-images`.
`upload-cambridge-audio.mjs`, `upload-gold-audio.mjs`, `upload-zim1-to-r2.mjs`
and `import-cambridge-audio.mjs` are per-book audio imports, run by hand.

## levels/

`levels:badges` renders one enamel-pin badge per level in `src/lib/levels.ts` to
`public/levels/<n>.svg` — `data.mjs` is the system as a table, `badge.mjs` the
shared chrome, `motifs.mjs` the fifteen glyphs. `BADGES.md` explains the design;
`_preview.mjs` writes a contact sheet at the three sizes a badge actually renders
at. `src/lib/level-badge.test.ts` re-renders and fails on drift.

## mascot/

`mascot:build` renders every pose in `poses.mjs` to `public/mascot/<slot>.svg`.

## archive/

Dead by design — see `archive/README.md`. Nothing here is wired to an npm
script, and nothing should be re-run without reading it first.

It mirrors the layout above, one folder per domain (`archive/cambridge/`,
`archive/tts/`, `archive/kasb/`, …), so an archived script sits where its live
counterpart would. There is exactly one archive: a `archive/` folder nested
inside a domain folder is the shape this replaced.

`scripts/lib/repo-hygiene.test.mjs` enforces the split — a script in a live
folder that nothing references fails the build, and so does an npm script
pointing into `archive/`.
