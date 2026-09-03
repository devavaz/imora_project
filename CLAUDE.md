# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # start Next.js dev server (localhost:3000)
npm run build        # production build
npm run typecheck    # tsc --noEmit (run before every PR)
npm run lint         # eslint
npm run test         # vitest watch mode
npm run test:run     # vitest single run (CI)
npx vitest run src/lib/scoring.test.ts   # single test file
npm run vocab:gen-words                  # regenerate the vocabulary headword index
```

`src/app/vocabulary/` is split by weight: `data.ts` holds deck metadata,
`pools.ts` the ~600KB of word bodies, and the generated `deck-words.ts` a
headword-only index. The deck list and home dashboard read the light modules —
importing `pools.ts` from either drags the whole corpus into that route's client
bundle. `word-pool.ts` is the gate onto `pools.ts`: it applies the free/Pro deck
rules once and dedupes headwords, and the review session plus all five games
(`match/`, `collocations/`, `speed/`, `true-false/`, `memory/`) all draw from
it, so a game can never deal a deck the account cannot open. Question builders
are pure and live in `src/lib/vocab/games.ts`; the shared chrome is
`session-chrome.tsx` and `game-kit.tsx`, and a game's rotation log is keyed by
its `VocabGame` id in `src/lib/vocab/seen.ts`. **A new game route needs adding
to `VOCAB_GAME_PATHS` in `src/lib/sale.ts` as well** — it is a second copy of
the route list, and three games once shipped full-bleed while the promo bar
still hung 180px short of the left edge. Half the corpus is multi-word phrases
and example sentences run ~16 tokens; that shape is what rules out
letter-anagram and sentence-reordering games. After editing a pool, run `npm run vocab:gen-words`; `deck-words.test.ts`
and `deck-stats.test.ts` fail if either derived copy drifts.

Publish local content JSON to Firestore (the app reads the JSON directly — seed
only when content is ready to ship):
```bash
npm run seed:firestore               # seed everything (new cambridge tests only)
npm run seed:firestore:dry           # dry-run preview
node scripts/seed-firestore.mjs --only=cambridge   # one collection
node scripts/seed-firestore.mjs --only=cambridge --books=cambridge-19 --force  # push JSON edits over Firestore
node scripts/seed-firestore.mjs --only=lessons   # Firestore copy (fallback only)
node scripts/seed-lessons.mjs                   # lesson MDX → Neon (what the lesson page reads)
npm run seed:curriculum                         # curriculum.json → Neon (what /courses reads)
npm run courses:publish                         # both of the above
node scripts/seed-lessons.mjs --dry-run         # show which lesson bodies drifted
```

Cambridge content pipeline (PDF → JSON):
```bash
npm run cambridge:validate           # validate all test JSON files
npm run cambridge:normalize          # normalize schema across books
npm run cambridge:scaffold           # scaffold a new book skeleton
npm run cambridge:ocr                # PDF → verified text (see below)
npm run cambridge:patch-reading      # patch reading passages from OCR output
npm run cambridge:seed               # seed only cambridge collections
```
See `scripts/cambridge/AGENT.md` for the full PDF extraction agent workflow.

**Getting text out of a book PDF: `npm run cambridge:ocr`.** It writes the same
`~/ocr-work/<label>/all.txt` with `===== PAGE n =====` markers that
`structure-from-ocr.mjs` and `patch-reading-from-ocr.mjs` already parse, plus
`report.json` and `pages.json` beside it.

```bash
npm run cambridge:ocr -- --pdf=~/Desktop/c19.pdf --start=98 --end=116 --label=c19-t3
npm run cambridge:ocr -- --pdf=… --label=… --verify=full --strict      # CI gate
npm run cambridge:ocr-benchmark -- --truth=…/all.txt --candidate=…/all.txt
```

Four things happen, and the order matters:

1. **Triage.** A page whose own text layer is complete and scores as language is
   read straight from the PDF — OCR can only lose information there. The
   decision is *verified*, not guessed: sampled native pages get OCRed anyway
   and the run escalates to full OCR if the OCR keeps finding text the layer
   lacks. Heuristics cannot tell a digital page from a scan carrying a caption
   layer (both measure ~0.12 text coverage); the sample can.
2. **Read.** Scanned pages go to **Apple Vision** (primary) and **Tesseract**
   (second opinion). Vision is a `swiftc`-compiled helper in `ocr/`, built on
   demand into the gitignored `ocr/bin/`. Both return line geometry.
3. **Layout.** One reading-order engine over that geometry. A column split has
   to be earned — a whitespace band only counts as a gutter when no line in the
   region crosses it *and* both sides run ≥8 lines that fill the band. A table's
   label/value gap passes the first test and fails the second, which is what
   keeps "Name" on the same line as its answer.
4. **Verify.** Cross-engine agreement, intrinsic text quality, a third
   differently-configured re-read to adjudicate anything flagged, a provenance
   guard, and document invariants (question numbers run 1..N once each). Pages
   that survive none of it are listed by number for a human.

**Do not use `ocr-stdin.mjs`, `ocr-test-pages.mjs` or `ocr-scan-pdf.mjs`.** They
print a deprecation notice now. Measured against known-good text on a degraded
scan, their defaults score **9.7%** on reading order versus **98.9%** for
`cambridge:ocr` — they crop every page at `width/2`, which duplicates and
interleaves single-column prose, and they OCR pages that already have a text
layer. Word accuracy alone hides this (86% vs 99%), which is why
`cambridge:ocr-benchmark` reports reading order separately.

**Checking content against the source: `cambridge:verify-keys` and
`cambridge:verify-content`.** The audit below finds text that *looks* wrong;
these two ask whether it *matches the book*.

```bash
npm run cambridge:verify-keys -- --book=cambridge-14 --pdf=~/…/Cambridge\ 14.pdf --pages=89-95
npm run cambridge:verify-content -- --books=10-19 --threshold=0.9
```

`verify-keys` compares every stored answer against the key printed in the PDF.
It pairs numbers to answers by *geometry*, not by parsing text, and requires two
independent readings (350 and 480 dpi) to agree before contradicting the stored
value — a single glyph is not evidence. It also refuses to report a reading
outside the question's own option set, and folds answer-key notation
(`(deer) antlers`, `car (-) sharing`, roman `l` for `i`). Anything it cannot
read twice is counted **unverified**, never as a mismatch. This is what found
the eight answers Cambridge 11's own errata page corrects and nobody applied.

Two traps it now handles, both of which produced convincing false findings
first: Academic books print the **General Training** keys in the same section
(a page with no `TEST` header used to inherit the previous page's context), and
some books number their tests 5-8 rather than 1-4 (`--test-offset`, inferred by
default).

`verify-content` scores how much of each stored passage, question stem and
transcript actually appears in the source OCR. On a clean import passages and
stems sit at 1.00 median. It is the check that caught cambridge-16 test 4's
**fabricated transcripts** — paraphrases short enough (1508 chars against a real
part's 3000-4500) to be summaries, which then "justified" wrong answers.

**Auditing what already shipped: `npm run cambridge:audit`.** Same scorer,
pointed at `src/data/cambridge/books/**` instead of at fresh OCR. It walks every
string in every test JSON, so passages, stems, choices and transcripts are all
covered without it knowing the schema.

`cambridge:validate` catches contamination it has seen before — its
`OCR_GARBAGE_RE` is a hand-kept list of specific misreadings (`Wiitteiy`,
`aadive`, `nptear`) that only grows after a human notices. The audit is general:
dictionary agreement over lower-case tokens (capitalised ones are proper nouns
no wordlist carries), repeated-character runs, mid-word case flips, literal
`\n` that ships as visible text, and two signals for damage where every
surviving word is real: fragmentation, for passages shredded and respliced out
of answer-sheet offcuts, and truncation, for text clipped at a page edge
("spend about 20 minutes on this t", "not enough of the we") where words are
simply missing rather than misread.

It reports two bands, because one cliff cannot separate these. Curated passages
run 0.82–0.98, held down by proper nouns and technical vocabulary; confirmed
damage runs below 0.80. `--fail-below` (default 0.80) drives the exit code; the
band above it is advisory. Scoring is skipped for anything with under 30
lower-case words — a form or a timetable is labels and blanks, and judging one
by an English dictionary flags every correct handout in the library.

Two known limits. **Run exactly one test's page range at a time.** Running heads
are found by looking for lines that repeat across pages, so a one-page run
cannot detect them; and question numbers restart at 1 in each test, so a range
spanning two tests reports every number as a duplicate. And the second engine is English-only by default: for a
non-English book pass `--langs` (Vision) *and* `--tess-lang` (needs
`brew install tesseract-lang`), or every page will be flagged.

Generate listening drills from VOA audio via Gemini CLI:
```bash
npm run voa:import -- --show=science-technology   # fetch episode manifests
npm run voa:gen -- --show=science-technology       # transcribe + gen drills
```

BBC content sync:
```bash
npm run bbc:sync              # fetch new BBC episodes → R2 audio + episodes.json
npm run bbc:align             # local Whisper karaoke timings (+ upload to R2 if env set)
npm run bbc:upload-timings    # upload src/data/bbc/timings/*.json → R2 bbc/timings/
```
Karaoke timings production source of truth is R2 (`bbc/timings/<id>.json`). Local files are an authoring cache for `next dev`.

TTS synthesis for listening drills:
```bash
npm run tts:validate   # check which drills need audio
npm run tts:synth      # synthesize audio via TTS
npm run tts:gen        # generate drill content + audio
node scripts/lib/layout-inventory.mjs flow_chart   # UI layout counts (flow/table/note)
```

**Drill UI layout variety (listening + reading):** completion types must rotate handout
shapes — not every flow chart is a vertical `↓` chain, not every table is a 3-col hire
grid. Before authoring `flow_chart_completion` / `table_completion` / `note_completion`,
run `node scripts/lib/layout-inventory.mjs <kind>` and pick an underused layout.
New drills that pile onto the dominant shape fail validate (`scripts/lib/context-layout.mjs`).
Layout banks live in `.grok/skills/gen-drill/SKILL.md` and `gen-reading-drill/SKILL.md`.

**Map / plan and diagram labelling need a picture, and it has to reach R2.**
Both types are defined by relating a description to a visual: "assesses the
ability to understand … a description of a place, and to relate this to a
visual representation … language expressing spatial relationships and
directions" (ielts.org). A drill of either type with no image is not a hard
drill, it is an unanswerable one — all 35 map drills shipped that way once.

The drawings are generated, not hand-drawn. Specs live in
`src/data/drill-maps/<id>.json` (plans, keyed to a listening episode) and
`src/data/drill-diagrams/<id>.json` (cross-sections, keyed to a reading drill);
`scripts/lib/plan-svg.mjs` renders them.

```bash
npm run drills:build-maps        # specs → public/drills/maps/*.svg + patch episodes.json
npm run drills:build-diagrams    # specs → public/drills/diagrams/*.svg + patch reading drills
npm run drills:validate-visual   # enforce the task-type rules (see below)
npm run r2:upload:drills         # public/drills/** → R2 (required — see below)
```

The build derives the answer key *from the drawing*: a letter not on the plan
fails the build. That is deliberate — the old keys were written with no picture
to be consistent with, and eight drills ended up keyed A B C D E, scoreable
without playing the audio. `build-maps` also rewrites `group.choices` to bare
position letters; option text that repeats a question's place name is the
answer key sitting in the payload.

`validate-visual.mjs` encodes the published rules, each traceable to a source in
its header: an image that resolves, more lettered positions than questions
(the UCLES sample plan offers 9 for 5), a key that does not run in alphabetical
order, and audio that never names the letter.

**Twelve drills whose audio reads the key aloud are staged, not live.** Their
rewritten narration sits in `src/data/tts/scripts-pending/<id>.json` and their
re-lettered plan in `src/data/drill-maps/<id>.pending.json`; `build-maps` skips
`.pending.json`, so the live audio, transcript and key stay consistent with each
other until someone chooses to spend the TTS credits. Promote one at a time:

```bash
npm run drills:apply-rewrite -- <id>          # staged files → live (refuses if a letter is still read aloud)
npm run tts:synth -- --script=<id> --provider=<the episode's ttsProvider>
npm run drills:build-maps -- <id>
npm run r2:upload:drills
npm run drills:validate-visual -- <id>
```

The order is not negotiable: `synth.mjs` reads the script and writes the episode
— transcript and drill included — into the manifest, so the staged script has to
be in place first.

`drills:relabel-plans` is what produced the `.pending.json` specs. It does not
shuffle: letters go on in reading order across the plan while the questions stay
in the order the recording visits them, and the key scrambles because those two
orders differ — the same mechanism that gives UCLES's library plan its H G D B F.
Where a recording happens to tour the site in reading order the two coincide, so
a spec can set `letterOrder: "clockwise"` to letter round from the entrance
instead.

**Checking a plan is a human job — use the console.** `drills:validate-visual`
proves a letter exists on the drawing; only a person can say whether the ticket
office is really in the south-west corner the recording describes. get9admin's
**Visuals** tab (`/visuals`) shows every map and diagram with its key and its
rule findings on one screen, reading this repo through `GET9_REPO_DIR`. It
imports `scripts/lib/visual-rules.mjs` directly, so the page and the CLI can
never disagree — add a rule there, not in the admin app.

**Upload after every build.** `resolveCambridgeAsset` rewrites every image path
onto the R2 public domain as soon as `NEXT_PUBLIC_R2_PUBLIC_URL` is set — which
it is in `.env.local` too — so the `public/` copy is the *upload source*, never
a runtime fallback. A drill image that exists only under `public/` 404s in dev
and in production alike. That is how two diagram drills pointed at JPGs nobody
could see.

R2 asset upload:
```bash
npm run r2:upload        # upload Cambridge audio/images to R2
npm run r2:upload:dry    # dry-run preview
```

## Architecture

### The mobile app compiles against this repo

`../imoramobile` (the native iOS/Android app) is a second consumer of this
codebase, in two ways that are invisible from here unless you know to look:

- **`src/lib` is aliased into its bundle as `@shared`.** Pure modules only —
  `vocab/srs.ts` and `curriculum-core.ts` today. React Native evaluates these
  files: an import of `fs`, `next/*`, React, or anything reading
  `localStorage` breaks the other app at *its* build, not yours.
  `curriculum-core.ts` is the single declaration of the curriculum types, the
  quiz shape, and `XP_PER_LESSON` — it exists because that constant was once
  declared four times across three repos and drifted (mobile paid 20 against
  the web's 25). Shared truth goes there, once; renames need both repos
  typechecking in the same sitting.
- **Its course content is generated from the same Neon rows this app serves**
  (`documents` collections `curriculum` and `lessons`), by
  `imoramobile/scripts/gen-courses.mjs`. Reshaping those documents or the MDX
  block vocabulary means regenerating and re-shipping the mobile catalogue,
  not just redeploying here.

(`../ImoraAdmin` still carries its own copy of `ielts-curriculum.ts` — not yet
on the shared module.)

### The Telegram Mini App is a separate app that talks to this one

`../imoraminiapp` is the Imora Mini App — the URL registered with @BotFather
as the bot's Web App. It is a **third** consumer of this repo, alongside the
phone app: its design is imoramobile's (a port of that app's tokens and
screens, not this site's), and everything it knows about an account comes
from the routes here.

It briefly lived at `/mini` inside this app. Moving it out cost one thing —
same-origin API calls — and the replacement is better than what it replaced,
because the same-origin version was quietly broken on the desktop client. See
that app's own CLAUDE.md for the reasoning; what matters at *this* end is the
seam:

- **`POST /api/auth/telegram/miniapp` is the whole of the Mini App's
  authority here.** It verifies `initData` (`src/lib/telegram/init-data.ts`)
  and mints the same custom token the 6-digit code path does, so the website,
  the phone and the Mini App all land on one `telegram:<id>` account rather
  than three. The Mini App holds no bot token and no service account: it
  forwards the credential and this route proves it.
- **An existing account wins over a new `telegram:<id>` one.** Before minting,
  the route looks up `telegramChats/<telegram id>.uid` — for a one-to-one chat
  the chat id *is* the user id — and if that names a different account, it
  mints for that one instead. Without this, a reader who signed up on the web
  with Google and then opened the Mini App got a **second, empty account**:
  two uids, two XP totals, two streaks, two plans. A link pointing at a
  deleted account falls back to the ordinary path rather than failing the
  sign-in.
- **`/api/auth/telegram/claim-token` → `/link/telegram` → `/api/auth/telegram/claim`
  is how that link gets made, and it is also how Google reaches the Mini App.**
  Google sign-in cannot run inside a Telegram webview — `signInWithPopup`
  needs a popup the client blocks, and `signInWithRedirect` is broken in the
  cross-origin iframe Telegram Desktop uses — so the reader is sent out
  through `WebApp.openLink` to `/link/telegram`, which sits **behind
  `AuthGate` on purpose**: the modal it meets is the site's own sign-in, with
  Google in it. **Both halves are required**: the one-time token proves which
  Telegram person is asking (its `initData` was verified when the token was
  minted), the session proves who owns the account. Neither alone can link
  anything. Single-use via transaction, and it refuses to move a Telegram id
  off a *real* account — only off the auto-made `telegram:<id>` one.
- **`initData` verification lives here and only here.** Two details are
  load-bearing and both fail silently and totally when wrong: `signature` is
  excluded from the check string alongside `hash` (Telegram's Ed25519 field is
  not part of the HMAC — including it rejects every current client and looks
  exactly like a wrong bot token), and values are compared **decoded**, or a
  Cyrillic first name never signs in. `auth_date` is checked too, without
  which a leaked initData string is a permanent credential.
  `init-data.test.ts` signs its own fixtures longhand rather than calling the
  module's helper: a test that shares the implementation proves the two agree,
  not that either is right.
- **`src/lib/lesson-blocks.ts` is the one MDX→blocks parser.** This app
  renders lesson bodies as MDX; neither of the other two can (React Native has
  no MDX runtime, and the Mini App is not shipping one over a chat
  connection), so the same vocabulary resolves to a typed block union anything
  can draw. It began as a private function inside
  `imoramobile/scripts/gen-courses.mjs` and moved here when a second app
  needed the same answer — **the phone's generator should import it rather
  than keep its copy**; until it does, the two are a `git diff` apart. It has
  zero imports so `@shared` can mirror it. `GET /api/curriculum/lesson` serves
  the parsed blocks, authenticated but not Pro-gated (same line the phone
  draws: bodies ship regardless, `locked` gates the interface).
- **Five read-only routes exist for it**, each a third *reader* of something
  this repo already owns rather than a new source of truth:
  `/api/drills/types` (`lib/drills-wire.ts`), `/api/curriculum/lesson`
  (`lib/lesson-blocks.ts`), `/api/podcast/episodes` and `/api/podcast/episode`
  (`data/bbc/queries.ts` + `parseTurns`), and `/api/vocab/words`
  (`app/vocabulary/pools.ts`). The podcast list computes `freeIds` from the
  **whole** catalogue, never a filtered one — per-show is the unit, so a set
  derived from the current filter is right by accident under a single show and
  wrong the moment the reader taps "All".
- **Everything else it calls is an ordinary API route, authenticated the
  ordinary way.** The Mini App's server exchanges a Firebase ID token for a
  `__session` cookie at `POST /api/auth/session` and replays it, server to
  server. Nothing here special-cases it, and nothing should: a route that
  works for the website works for the Mini App by construction.

**Do not add a `/mini` route back to this app**, and do not re-add the
`embedded`/`SameSite=None` branch to `/api/auth/session` — both were built,
shipped and removed when the Mini App moved out, and the cookie never crosses
a browser boundary any more.

### Tech stack
Next.js 16 (App Router) + React 19, TypeScript, Tailwind CSS v4, Firebase Auth (session cookie), **Neon Postgres** as the product document store (`src/lib/db` — Firestore-shaped wrapper over a `documents` table), Firebase Admin **only** as the Cambridge catalog fallback, Cloudflare R2 for media, LemonSqueezy + UzCard for payments, Telegram login + reminders, Vitest for unit tests.

### Data flow: content pipeline

The JSON under `src/data/cambridge/books/` is the **source of truth** for all IELTS content. `src/data/cambridge/queries.ts` reads those files straight off disk whenever the directory is present, so an edit — by hand or from the get9admin test editor — is live on the very next request. Firestore (`cambridge_books` + `cambridge_tests`) is the **fallback**, populated by `npm run seed:firestore` when content is ready to publish; it serves deploys that don't ship the books directory.

```
PDF → scripts/cambridge/AGENT.md ─┐
get9admin test editor ────────────┴→ src/data/cambridge/books/<bookId>/test-<n>.json
                                          ↓                        ↓
                    src/data/cambridge/local-loader.ts   npm run seed:firestore
                              (fs, mtime-fresh)                    ↓
                                          ↓          Firestore: cambridge_books
                    src/data/cambridge/queries.ts ←── + cambridge_tests (fallback)
                        (server only, TTL-cached)
                                          ↓
                          page.tsx (server component, force-dynamic)
                                          ↓
                                 exam client component
```

Exam pages are `export const dynamic = "force-dynamic"` (Next 16 + `cookies()` for Pro gating cannot be statically generated). Do not add `generateStaticParams` + `revalidate` back.

Fix content in the JSON first, then seed. Both halves of every query — catalog,
book index and single test — prefer local JSON, so `/tests`, the exam pages and
Tier-1 drills all reflect an edit without a re-seed.

`local-loader.ts` reads with `fs`, not `require`: `require` memoises, so a file
rewritten by the editor would keep serving stale content until the dev server
restarts, and a dynamic `require` template bundles all ~13MB of books into every
serverless function. File text is cached keyed by (size, mtime) and derived
values (catalog, book index) are memoised on a signature of the whole directory,
so an untouched tree costs one stat sweep.

`CAMBRIDGE_SOURCE=firestore` forces the Firestore path even in dev (useful for
checking exactly what production will serve); `CAMBRIDGE_BOOKS_DIR` overrides the
books path.

`CAMBRIDGE_SOURCE=local` is the opposite: serve JSON and **never** fall back to
Firestore. Under the default `auto`, a book missing from disk silently falls
through to a Firestore read — correct for deploys that do not ship the books
directory, but while content is being authored it burns the Spark read quota
invisibly and can serve a stale seeded copy over the JSON being edited. In
`local` mode a missing book is an honest empty result. This is the mode to use
when editing content through get9admin: the editor writes these JSON files
directly, so a save is live on the next request with no re-seed. It is set in
`.env.local` (dev only, gitignored). Do not set it in production unless every
Cambridge-reading route is in `outputFileTracingIncludes` — without the fallback
a missing entry serves an empty page instead of degrading to Firestore.
`local-only.test.ts` guards this by making any Admin SDK call throw.

**The /tests hub reads a generated index, not the corpus.**
`src/data/cambridge/catalog-index.json` (302KB) holds the titles, test numbers
and question ranges the hub needs. Building that live means parsing all 12.3MB
of test JSON — ~116ms of CPU that every cold serverless instance paid before it
could render. The index loads in ~1ms.

It is generated by `npm run cambridge:gen-index`, which also runs from
`prebuild`, so a forgotten manual step cannot ship a stale hub. It imports
`summariseTest` from the app rather than reimplementing it — there are already
two copies of that logic and a third would drift.
`catalog-index.test.ts` rebuilds it from the books and fails on any difference,
the same way `deck-words.test.ts` pins the vocabulary headword index.

**Never used while content is being authored.** The index is skipped in dev and
whenever `CAMBRIDGE_SOURCE=local` is set, because the get9admin editor writes
these JSON files directly and a save must be live on the next request — a
pre-built index would keep serving the previous titles and ranges.
`CAMBRIDGE_LIVE_INDEX=1` forces the live path unconditionally.
It is imported statically, so Next traces it into every bundle automatically and
it does **not** depend on `outputFileTracingIncludes`.

**Adding a route that reads Cambridge content?** Add it to
`outputFileTracingIncludes` in `next.config.ts`. The books are read via `fs`, so
NFT cannot see them, and the include list is scoped per route — a global `/*`
key copied all 13MB into every serverless function, `/api/auth/session`
included. Missing an entry is not a breakage: that route silently falls back to
the Firestore path (slower, more reads). Only local dev hides the mistake, since
the books directory is always present there — verify against
`.next/server/**/*.nft.json` after a build.

### Core data schema

`src/data/cambridge/types.ts` is the single source of truth for all IELTS question structures. **Read this file first** before touching any question rendering or extraction code. Key types:

- `ReadingPassage` — has `paragraphs: Paragraph[]` (one entry per paragraph, each with optional `label` like "A"/"B") and `groups: QuestionGroup[]`. The field is `groups`, not `questionGroups`.
- `QuestionGroup` — one block of questions sharing type/instructions/context. Has `range: [start, end]`, `type: QuestionType`, optional `context` (for completion types), `choices` (for matching pools), `items: QuestionItem[]`.
- `CambridgeTest` — full test: 3 `ReadingPassage`, 4 `ListeningSection`, 2 `WritingTask`, 3 `SpeakingPart`, `AnswerKey`.
- `Drill` — a single sliced question group from any source, with `skill`, `group`, `answers`, optional `passage` or `listening` context. Defined in `src/data/drills/types.ts`.

### Question rendering

`src/app/tests/(exam)/reading/reading-questions.tsx` is the **universal question renderer** shared by both the full exam and drills. It handles all 16 `QuestionType` values. `QuestionRenderer` is the main export; `isAnswerCorrect` and `scoreGroup` are re-exported from `src/lib/scoring.ts`.

Scoring lives in `src/lib/scoring.ts` — pure functions, unit-tested. `scoreGroup` handles `multiple_choice_multi` (intersection-based) separately from per-question grading.

**`CdQuestions` is memoised with a custom comparator** (`sameVisibleState` in
`cd-questions.tsx`). It re-renders only when something inside its own
`group.range` moves — a plain `memo` would never hit, because one keystroke
replaces the whole `answers` object and so breaks reference equality for every
group on screen. Two consequences when adding props:

- Anything the component reads must be addressed by question number **within
  `group.range`**, or add it to the comparator. `multiple_choice_multi` already
  relies on this (it stores under `group.range[0]`).
- Never pass a freshly-allocated prop (array/object/inline arrow). It defeats
  the memo silently — the UI still works, it just re-renders everything again.
  `paragraphLabels` is memoised per passage in `reading-exam.tsx` for this
  reason.

### Exam shells

There are two exam contexts, each with its own shell:

1. **Full test** (`src/app/tests/(exam)/listening/listening-exam.tsx` and `reading-exam.tsx`) — 40 questions, timer, section navigation, submit + results dialog. Pages at `/tests/listening/<book>/<test>` and `/tests/reading/<book>/<test>`. Routes are **force-dynamic** (Pro gate reads the session cookie). Exam answer keys and listening transcripts are **stripped from page payloads** and returned only by `POST /api/exams/submit` (server-side scoring).

2. **Drills** (`src/app/drills/[type]/`) — one question group at a time, orchestrated by `DrillTypeShell`. Two tiers:
   - **Tier 1**: sliced on-the-fly from the Cambridge catalog (local JSON, Firestore fallback — no `drills` doc, id derived from source coords).
   - **Tier 3 / "Daily drills"**: AI-generated docs stored in the `drills` Firestore collection, with `difficulty: "easy"|"medium"|"hard"` and a real UUID.

The exam layout (`src/app/tests/(exam)/layout.tsx`) escapes the global sidebar gutter with a negative margin so the exam fills the full viewport.

**Test-day chrome** — Reading, Listening and Writing render inside `CdExamShell`
(`src/components/exam/CdExamShell.tsx`), a *pixel reconstruction* of the Inspera
player used on test day. The measurements were taken off 2x screenshots of the real
player (page 1512 x 982 CSS px) and are listed in the file header; re-measure before
changing any of them:

| Element | Spec |
|---|---|
| header | 55px + 1px `#c1c1c1` rule; mark at x15, ID block at x140, icons 44px on a 12px gap |
| part banner | `#f1f2ed` on `#d5d5d5`, square corners, 16px page inset, 32px below the header |
| body copy | Arial 16px/22px — group titles 17px, the single biggest fidelity lever |
| answer box | 144 x 23px, square, 1px `#535353`, bold black, 2px `#568cc3` ring on focus |
| navigator | 53.5px, **no** top rule; inactive parts collapse to "x of 10", the active one expands into 21px cells (26px for two digits) with an answered-tick row above |
| tick block | 77 x 53.5 `#efefef`, flush right and bottom |
| arrows | 55px squares, r6, `#dddddd` + `#000`, parked at right 32 / bottom 144 |
| time critical | header goes `#f3d0d4` at <= 120s and the countdown takes over the status line |

Font size, typeface and module extras (reading/writing pane split, writing editor
mode) live in the header hamburger, not a settings dialog. Time warnings go to the
header bell as `CdNotice`s rather than an inline banner.

Speaking deliberately stays on the older `ExamChrome` — there is no computer-delivered
speaking screen to mirror, and its header carries a stepped primary action instead.

**The countdown must never live in exam component state.** Reading, Listening and
Writing drive it through `useExamClock` (`src/components/exam/exam-clock.ts`),
which keeps the seconds in a ref with a subscriber set. Only the header clock
subscribes, so the exam body does not re-render on a tick — which is what keeps
the `children` element identity stable and lets React skip the whole question
subtree. Putting `timeLeft` back into `useState` silently costs ~3,600 full-tree
renders per paper (measured: 32 renders per 8 idle seconds, versus 0).

Time warnings go through `onTick`, expiry auto-submit through `onExpire`; both
are read from refs, so callbacks may reference values defined later in the
component. Elapsed time is captured at submit (`totalTime - clock.get()`) rather
than derived during render.

### Planner canvas (Excalidraw)

`/planner` has a **Canvas** tab — an embedded Excalidraw scratchpad for outlines
and notes. It is deliberately *beside* the structured plan, not a replacement:
`study_plans` is read by `src/lib/home-data.ts` and `src/lib/telegram/daily.ts`,
and a bag of shapes cannot feed the dashboard or the daily reminder. Scenes live
in their own `planner_canvas` collection so that hot doc stays small.

- `src/components/planner/PlannerCanvas.tsx` — dynamic (`ssr: false`) boundary.
  Excalidraw touches `window` at module scope, and its ~1.8MB chunk must stay
  out of the planner's initial payload (verify: the chunk id must not appear in
  `.next/server/app/planner/**` after a build).
- `src/components/planner/canvas-editor.tsx` — the editor, autosave, `UIOptions`.
- `npm run excalidraw:assets` — re-run after any `@excalidraw/excalidraw` bump.
  Font filenames are content-hashed, so a stale `public/excalidraw` 404s and the
  editor silently falls back to Excalidraw's CDN, which our CSP then blocks.

**`EXCALIDRAW_ASSET_PATH` must be origin-absolute.** Excalidraw normalises a
root-relative value with `new URL(path.replace(/^\/+/, ""), location.href)`, so
`/excalidraw/` resolves to `/planner/excalidraw/` and every font 404s.

Image insertion is off (`tools: { image: false }`) — Excalidraw inlines images as
base64 into the scene, which would blow past the row size cap. Turning it on
means routing uploads to R2 first. The library trigger is hidden in
`globals.css` because it fetches shape packs from `libraries.excalidraw.com`.

### Freemium / Pro access

Access rules live in `src/lib/pro/access.ts` (pure, no I/O). Server-side enforcement is in `src/lib/pro/server.ts`.

- **Free**: 1 full test pack per catalog category (Cambridge / ZIM / Real-Exam / Gold / 101), 1 drill per question-type, 1 vocab card, 1 course per skill.
- **Pro**: full library. `isProActive(profile)` checks `isPro === true` and `proExpiresAt` (missing expiry = lifetime). Plans are in `src/lib/plans.ts` (1/3/6 month, prices in UZS via LemonSqueezy).
- Pro is enforced **server-side** on exam pages, audio API, and `/api/exams/submit`. Client-side `ProPaywall` and `ProExamGate` components are secondary UI only.
- `node scripts/set-admin.mjs <email-or-uid>` grants the `admin` custom claim for full access + admin panel.

### Asset delivery

`src/data/cambridge/assets.ts` → `resolveCambridgeAsset(path)` resolves all Cambridge media:
- **Audio (`.mp3`)**: always routed through `/api/cambridge-audio` (session-gated, Pro-gated). Chrome/Edge get a presigned R2 redirect; Safari/iOS get a proxied stream with Range support. Never ship MP3s under `public/` in production — `.vercelignore` excludes them.
- **Images**: served from Cloudflare R2 public domain (`NEXT_PUBLIC_R2_PUBLIC_URL`) when set; falls back to `/public` in dev.

Admin image overrides (per-slot URL replacements) live in Firestore (`cambridge_assets`) and are applied at query time via `src/data/cambridge/asset-slots.ts`.

### Authentication

Firebase Auth on the client (`src/lib/firebase/client.ts`). `AuthContext` (`src/context/AuthContext.tsx`) listens to `onIdTokenChanged`, POSTs the ID token to `/api/auth/session` to set an HttpOnly `__session` cookie, and stamps `localStorage` to avoid re-hitting Firestore on every token refresh. Server components use `getUser()` from `src/lib/auth-server.ts` — pass `{ checkRevoked: true }` only on sensitive routes (payments, admin) to avoid double-latency on routine reads.

Telegram login is supported alongside Firebase. Telegram messages are sent via bot (`src/lib/telegram-server.ts`, reads `TELEGRAM_BOT_TOKEN`). Daily reminders are dispatched by the `/api/telegram/daily` cron endpoint (GET or POST) secured with `Authorization: Bearer <CRON_SECRET>` — run it **hourly** (each user is gated to their local `telegramReminderHour`, default 08:00; idempotent per local day via `telegramLastSentDate`). We schedule it from **cron-job.org** (there are no `vercel.json` crons). `/api/telegram/reminders` is the *user-facing* link/settings endpoint (session-auth), **not** the cron.

### Session recording

After any exam or drill submission, call `recordPracticeSession()` from `src/lib/activity/record.ts` (client-side). This hits `POST /api/sessions`, which writes `practice_sessions` (plus `profiles/{uid}/aggregates/*`) through the Neon document store, awards XP, and updates streaks. Full reading/listening exams use `POST /api/exams/submit` instead (server-scored, higher XP rate). Always pass `module`, `correct`, `total`, and `source`.

XP policy is in `src/lib/session-xp.ts`: server-scored exams earn 10 XP/correct (max 200), client-reported drills earn 5 XP/correct (max 50) to limit farming. Levels are computed from XP in `src/lib/levels.ts` (threshold = 100 × (level-1)²).

### Lesson XP

Practice sessions are one XP path; **finishing a lesson is the other**, and it has exactly one implementation: `awardLessonCompletion()` in `src/lib/lessons/award.ts`. All four lesson surfaces go through it — `/courses`, `/admission/packages/*`, `/grammar` and `/general/grammar` (The Road) — and each pays `XP_PER_LESSON` (25, shared with imoramobile via `src/lib/curriculum-core.ts`), plus the day's streak, the `dailyActivity` row (lesson count, study seconds, one problem solved) and ranked XP under the leaderboard's own daily cap.

Idempotency is the completion map `profiles/{uid}.courseProgress`, not a client flag: **one key, one payout, forever**. Keys are built in `src/lib/lessons/keys.ts` — course keys keep their bare `<skill>/<course>/<lesson>` shape; the others are namespaced (`admission/…`, `curriculum/…`, `grammar/…`). Write them as a **dotted path** (`courseProgress.<key>`): `set(..., {merge:true})` on this store *replaces* a top-level object instead of deep-merging it (`lib/db/patch.ts`), so the nested form wipes the whole map and re-arms the XP guard for every lesson already paid for. `src/lib/lessons/award.test.ts` locks that down.

### Lesson practice (exercises)

**Naming.** The grammar path lives at **`/grammar`** (sidebar: "Grammar") — it was `/curriculum` until the rename, and `next.config.ts` keeps a permanent 308 off the old URL. Everything *behind* the route still says `curriculum` on purpose and must stay that way: `src/data/curriculum/**` (bodies + exercise sets), `src/lib/curriculum-core.ts` (the `@shared` module imoramobile imports), the `kind: "curriculum"` API value, and above all the `curriculum/<node>` completion keys — those are persisted in `profiles.courseProgress` for real accounts, so renaming the namespace would orphan every completion and re-pay the XP behind it. The URL is a name; the key is a record.

**The roadmap is the one for the reader's level.** `CurriculumLevel` in `nodes.ts` is Beginner / Intermediate / Advanced, every node declares one (the preface declares `"all"`), and `nodesForLevel()` is what the rail, the live tile, "next lesson" and the chapter seal all run on. 43 nodes is a wall to anyone who does not yet know which of them are theirs: a candidate writing fragments and one chasing "frequent error-free sentences" have different work, and showing each the other's makes the road look longer and the next step harder to find. The split is the course's own argument from its preface — foundation and tenses *reduce errors* (to ~6.5), complex sentences and precision *widen range and clean up* (6.5 → 7), register is what is left once the grammar is already right. The choice is device-local (`lib/curriculum/level.ts`, same external-store shape as `local-done.ts`) and deliberately **not** on the account: completion keys are `curriculum/<id>` and owe nothing to level, so switching never orphans progress or re-pays XP, and a profile field would buy a round trip for a choice re-made in one tap. `selected` indexes the *slice*, so it resets on a level change — without that, switching lands the reader on whichever node inherited that position.

**Each level declares its content language** (`LEVELS[...].lang`), and Advanced is `"en"`: a Band 7 candidate is assessed on reading English, and a translation at that point costs them the exposure. Below it the opposite holds. This governs the lesson body and the exercises only — **the UI chrome is English at every level** (see the `COPY` note in `stage.tsx`); the split is that nothing in a component file is content and everything in `data/curriculum/**` is. `nodes.test.ts` enforces both halves: every node is on a road somebody can reach, and a body or exercise set filed under an English level must not contain Uzbek `o'`/`g'` digraphs — an Uzbek body on the Advanced road defeats the feature *silently*, since it renders perfectly.

A lesson body teaches; the exercises are where the reader finds out whether they learned it. A `/grammar` lesson is **three screens — read → practise → done** (`src/app/grammar/stage.tsx`), and the XP is paid on the third: reading is exposure, answering is evidence.

The screens exist to keep the footer honest. When practice sat under the article in the same scroll, one button was gated on two different things and needed a checklist beside it saying which half was still owed. **One screen, one job, one button** — and the button is never disabled on the read screen, because it *is* the reading. On the practice screen the footer **stands down entirely**: the deck's verdict band is that screen's button, and a greyed-out "Darsni tugatish" beneath it was still a button — taking a strip of the screen, inviting a click, answering with nothing. It returns for the receipt, where finishing the lesson is once again the only thing to do. (The rail's own "Continue" hides on the same principle: it means *take me back to where I left off*, so on the lesson it would jump to it is a button whose job is already done — the index button takes the width and names itself instead.) Moving between screens is *not* navigation: the node never changes and nothing advances to the next lesson until the reader presses for it on the done screen. Both panes stay mounted with `display` toggled inline (not a utility class, which would lose the specificity fight) so going back to re-read a rule cannot throw away a half-finished set.

**The read screen reveals the lesson a beat at a time**, the button adding the next section and nothing ever being taken away, so the article builds itself under the reader and can be scrolled back over. This is not pacing, it is nerve: a page of a foreign language arriving all at once reads as *how much is left* before it reads as a lesson, and that is where a learner leaves. It also deleted the screen's disabled state — the old button greyed out until an IntersectionObserver saw the foot of the article, which could tell a reader who had genuinely finished a short lesson to keep reading.

**A beat is a section, not a paragraph** (`src/data/curriculum/beats.ts`). Splitting at every blank line turns a 300-word lesson into eleven clicks, trading dread for drudgery; headings are where the author already decided one idea ends, with `BEAT_MAX_WORDS` (110, about a phone screen) underneath so a long section still splits. The cut happens **on the server, on the MDX source** — `LessonBody` compiles to an opaque ReactNode and no client component can take one apart — so each beat is its own MDX compile. `/grammar` is statically rendered, so that is build time; past a few dozen written lessons it is the cost to look at, along with `path.tsx`'s note about shipping every body at once. `beats.test.ts` holds the two invariants a reader would otherwise discover in production: **every beat closes what it opens** (a split through a `<Compare>` takes the page down) and **no word is lost or duplicated** (the reveal is a curtain, not an edit).

Two things that look like details and are not. Unrevealed beats are **not mounted** — a `hidden` beat is still in the document, which is a screen reader and a find-on-page reading straight past the curtain. And the scroll to a new beat uses `behavior: "auto"`: the pane carries `.lesson-fade`, a `mask-image`, and Chrome silently refuses a smooth programmatic scroll on a masked scroll container (measured: `scrollTop` 0 under `"smooth"`, 1,857px under `"auto"`). A glide that never happens is worse than a jump that does.

One progress bar spans the lesson — reading fills the first half (beats revealed, not pixels scrolled), practice the second (exercises settled, reported by the deck's `onProgress`). The deck therefore draws no indicator of its own; a second bar under the first was two answers to one question.

**Two budgets govern authoring, and both are enforced by tests rather than left as taste.**

**Body length** — `src/data/curriculum/body-budget.ts`. A rule node is **160–340 words** of prose (a `/courses` lesson is ~1,100 for scale); the `start` preface gets 300–620 because it argues rather than teaches. A node has four jobs and no more: what the rule is and what it costs, the one mechanic that makes it usable, the wrong version learners actually write beside the right one, and where it is scored. `bodies.test.ts` fails the build on an overrun and on a body that is unbroken prose (every one carries at least one `Compare`/`Callout`/`Steps`/table). Component tags and table pipes are stripped from the count, so a lesson cannot buy budget by moving a paragraph into a table.

**Exercise kinds** — five, and they are a **ladder, not a menu** (`EXERCISE_LADDER` in `types.ts`):

| Rung | Kind | Demands | Interaction |
|---|---|---|---|
| 0 | `flashcard` | *recall* — say the rule back from a cue | the vocabulary review's flip card; the reader rates themselves |
| 1 | `verdict` | *notice* — is this sentence wrong? | two buttons; a wrong sentence must carry its `fix` |
| 2 | `gap` | *choose* — which form fills the blank | 2–4 options of the *same* thing; the pick drops into the sentence |
| 3 | `error-hunt` | *repair* — which word, and what instead | tap the token; the correction replaces it in place |
| 4 | `builder` | *produce* — write the structure from parts | tap-to-place tiles, never drag (needs a pointer polyfill on iOS, dead to keyboards) |

`validateSet` enforces that a set **climbs**: kinds appear in non-decreasing rung order, at least two distinct kinds, 2–5 exercises. So every set ends on the hardest rung it uses, and production is where it finishes — noticing an error and being able to write the structure that avoids one are different skills, and only the last rung moves a band. Free-text ("rewrite this sentence") is deliberately absent: it cannot be graded without shipping the answer key to the client or sending every keypress to a model; `builder` is the honest version.

**`flashcard` is rung 0 because the ladder ranks evidence, not effort.** Recalling a rule from a bare cue is harder than spotting a broken sentence, but the card is graded by the reader — "Bildim" is a claim, not a demonstration — so it primes the rule and hands over to the rungs that can prove something. Being lowest is also what keeps it out of the last slot: the climb rule plus "at least two kinds" means a set can open with a card and never finish on one. Two consequences follow: **it earns no bonus** (`SELF_GRADED_KINDS` in `types.ts`; `isFlawless` drops those results, or a button labelled "I knew it" would hand out the XP the graded rungs are for), and **"Bilmadim" is an ordinary wrong attempt** — the card turns back to its cue and is asked again, the same "Again" the vocabulary review deals, which is what keeps the deck's one rule ("you do not move on until you have it") intact. `Flashcard.tsx` is that review card's flip, reused: same `[perspective]` / `preserve-3d` / `rotateY(180deg)`, two ratings instead of four (nothing here schedules a next review), and a hidden third face sizing the frame so the card cannot resize mid-flip.

The engine is pure and `@shared`-shaped like `curriculum-core.ts`, so imoramobile can take it as-is: `src/lib/exercises/types.ts` (the `Exercise` union + the ladder), `check.ts` (grading, the seeded bank shuffle, `validateExercise`, `validateSet`), `score.ts` (the bonus). None of the tap kinds has a Check button — the tap is the answer — and an un-settled pick is by definition a wrong one (a correct answer settles on the spot), which is how a standing wrong choice is marked without any extra state.

**Authoring is a JSON file, not more MDX**: `src/data/curriculum/exercises/<node-id>.json`, read by `practice.server.ts` beside the body. Answer keys stay out of MDX because the body sanitizer escapes `{`/`}`. A broken exercise is dropped on load (one typo must not take a lesson page down) and `src/data/curriculum/exercises.test.ts` is what fails loudly instead — it checks every set against the engine, requires both kinds in a set, and requires each builder to carry at least one distractor. **Gotchas:** tile banks are matched by a real subset-permutation search (`matchTiles`), so a reworded `accept` with a stale bank is caught rather than trapping a reader; and the bank shuffle is seeded from the exercise id, so server and client agree and a re-render never reshuffles tiles under a finger. New sets need `src/data/curriculum/exercises/**` traced in `next.config.ts` (already there) or practice vanishes in production only.

**The deck header names the task, and the prompt line is gone.** "Xatoni toping" above "Bitta so'z xato. Uni toping." is one sentence printed twice, and the second copy pushes the thing the reader is meant to be looking at further down the screen. The `prompt` stays in the data (it is `@shared`, and the phone has no rung chips) and renders `sr-only`, so assistive tech still gets the fuller wording. A per-exercise constraint therefore has nowhere to appear — if one ever matters, it belongs in the exercise itself, not in an instruction line.

**The verdict is a band pinned to the foot of the screen**, not a paragraph that grows under the question. It always occupies the same strip, so the reader's eye learns one place to look, and the `why` — the half that actually teaches — can never land below the fold on a laptop. The inline version needed a `scrollIntoView` on every settle to drag itself up; pinning deletes that problem rather than managing it. The band is also where the only pending action lives, so there is exactly one thing to press at any moment: **Check** while a builder has tiles down, **Continue** once the exercise has settled. Its tint is the verdict — green for right, coral for not yet, grey for revealed — and a wrong answer gets no `why`, because the reader still has the answer to find. No band renders when there is nothing to say and nothing to press: an empty strip is a promise that something is about to happen there. The action sits **beside** a one-line message and **beneath** a paragraph: sharing the row with the `why` cost the explanation half its width — the same sentence ran to six lines instead of four — and parked the button at the top of a block the reader finishes at the bottom. It wears the *same* green pill as the lesson footer's own button (`ACTION` in the file) — the two sit one above the other on this screen, and two different-looking primary buttons stacked read as two different kinds of action when only one is ever live. Above the band, the header stays pinned to the top and the exercise is centred in what is left: a three-line question pinned to the top of a tall pane leaves the reader looking at a field of white.

That layout needs the pane's full height to divide, so `PracticeDeck` **is** the practice screen — the stage hands it a bare `flex-1 overflow-hidden` box and the deck scrolls its own question column. The old `variant="section"` (practice inline under a lesson body, one scroll) is gone: nothing had used it since `/grammar` split into three screens, and a pinned band is meaningless inside someone else's scroll.

**The header names the task and nothing else.** It once carried four things at once — an eyebrow reading "Mashq", a live bonus pill, an "n of m" counter and a row of progress segments — a status bar sitting where the question should be, every element answering a question the reader had not asked. What a reader needs before reading a prompt is what kind of thing is being asked, so that is what is there: the rung's name and mark, in the rung's colour (`KIND` in `PracticeDeck.tsx`). The top-right slot is the one escape hatch and holds whichever help the exercise currently offers — a builder's authored `hint` once an attempt has been spent (it was declared in the type and rendered nowhere until then), and after two wrong tries the reveal. A hint behind a hover tooltip is a hint a phone cannot read, so it opens inline.

Gamification: a flawless set (every graded exercise first try, none revealed) pays `PRACTICE_BONUS_XP` on top of the lesson, shown on the receipt once earned rather than advertised on every question — a reward on screen all the way through is a running scoreboard, not an incentive. It is client-reported, so it is bounded twice — only a lesson that actually has exercises can claim it, and it is idempotent per lesson key like every other lesson payout.

Client side: `useLessonXp()` (`src/lib/lessons/progress-client.ts`) is the map, the write and the reward in one hook — `complete(vars, { source })` marks the lesson, bumps XP optimistically, and calls `celebrateXp()` so the pressed button pops and a "+25 XP" badge arcs into `#xp-pill` (or the toast pill on boards that have none). It no-ops on an already-finished lesson and never promises XP to a signed-out reader. Endpoints: `POST /api/lessons/progress` for every kind (paid content is gated there as well as on the page); `/api/courses/lesson-progress` stays for the courses client and the mobile app and writes through the same helper. Adding a fifth surface means a key builder, a `resolveLesson()` branch in `resolve.server.ts`, and nothing else.

### Career map (`/kasb`) — researched, bilingual job pages

A field is a landscape of jobs; opening a plate opens a panel written as a
lesson. Everything that panel prints beyond its geometry is **researched, not
remembered** — see `scripts/kasb/AGENT.md` for the full contract.

```bash
npm run kasb:field -- it                    # research → write → cite → check
npm run kasb:field -- it --only=qa-tester   # one job
npm run kasb:field -- it --fallback         # retry failures on the next CLI in the ring
npm run kasb:ai -- it                       # backfill the automation-exposure section
npm run kasb:field-copy                     # translate the field catalogue
npm run kasb:job-names                      # translate the plate names
npm run kasb:admission-map                  # re-freeze the /admission join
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

**The split between hand-authored and generated is the thing to preserve.** A
field module (`src/data/kasb/<field>.ts`) owns geometry, names, edges and a
first-pass Uzbek answer, so a new field ships readable on day one. The pipeline
owns what the panel says, and it lands in JSON merged over the map at load
(`content.ts`) — a regenerated answer must never be able to move a plate.

Answers are `Bilingual`: a bare string is Uzbek (where ~790 unresearched jobs
sit), `{uz, en}` once researched, read only through `say()`. English is not a
localisation afterthought but the reading a student practising for IELTS
actually wants.

**The UZ/EN switch is on the hub beside the title, not only on a job panel** —
a reader who wants English wants it before reading fifty Uzbek cards to find
their field. One stored value (`lib/kasb/lang.ts`) backs both, so the choice
follows them hub → map → job. That is why `npm run kasb:field-copy` exists: it
translates the 50-field catalogue into `fields.en.json`, read through
`fieldCopy()`, so the cards under the switch actually change. It is a
*translation* step, deliberately outside `kasb:field` — there is nothing to
verify against a register, and the dossier machinery would invite the model to
"improve" copy that was a deliberate choice. `src/app/kasb/page.tsx` stays a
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
Metadata on `/kasb/<field>/<job>` stays Uzbek: it is written once on the server,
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
imported because `data/admission/packages.tsx` pulls in all 24 lesson bodies and
the panel is a client component; `kasb.test.ts` re-derives it and fails on
drift, so re-run the script after editing a package's stat strip. **Seven of the
23 are not gated on IELTS** — Austria on German, Japan JLPT, China HSK, the US
TOEFL, plus France, Spain and Czechia — so the label always travels with the
value, and a test asserts those seven are never marked IELTS.

### Product news

`/news` is the changelog the app shows its own learners, and `src/data/news.ts` is the publish button: add an entry at the top of `NEWS`, deploy, done. No Firestore collection and no admin screen — news is written by the team, not a user, so a TS file that ships with the build cannot render a half-written draft. `news.test.ts` fails on an out-of-order list, a duplicate id or an off-site link.

Ids are permanent: they anchor a post (`/news#vocabulary-games`) **and** they are the read-state key, so renaming one re-notifies everyone who had already read it. Dates are plain `YYYY-MM-DD` calendar days, parsed and formatted from the string (`src/lib/news.ts`) rather than through `new Date()` — an instant would put the same post on different days for a reader in Tashkent and one in London, and a locale-formatted date would break hydration.

Unread state is device-local (`localStorage: imora.news.seen`, a list of ids) and deliberately does not reconcile with the account: nothing here gates access, so re-reading a post on a second phone costs nothing and a server round trip would buy nothing. Two rules decide the count — a post is unread until its **id** is stored (not until a timestamp passes, which two same-day posts would race), and only posts from the last `UNREAD_WINDOW_DAYS` can be unread at all, so a first-time visitor is not met with the whole archive as a "9+" badge.

Each post also has a permalink at `/news/<id>` (public, in the sitemap, `generateStaticParams` over the whole list) — the address an announcement is shared at, since the feed marks everything read on sight. `detail` is the longer body shown only there; `screens` is a gallery of iPhone frames (`phone-mockup.tsx`). A screen with no `src` draws a skeleton of the app's own layout rather than a grey box — an announcement written ahead of the build is claiming the screen exists, so it should look like it does; dropping a capture in `/public` and naming it in `src/data/news.ts` is the whole swap.

The pure half of the logic (dates, the unread rule) is `src/lib/news-core.ts`, not `news.ts` — the permalink renders on the server, and a `"use client"` module's exports are references there, not callable functions. Same reason the category chip lives in `post-parts.tsx`: Phosphor icons render through a React context and cannot mount in a server component.

`MoreMenu` owns the badge and is the only route to News at every width — the rail's scrolling nav puts it below the fold on a 900px window, and its pinned footer has no slot to spare. Nothing else may render the count, or the same unread state gets drawn twice and drifts.

### Content cache

`src/lib/content-cache.ts` — dual-layer TTL cache wrapping content reads (local JSON + Neon/Firestore fallbacks):
1. **In-process Map** — zero-cost hits within a warm instance.
2. **Next.js Data Cache** (`unstable_cache`) — shared across Vercel instances, survives cold starts.

Default TTL: 5 min. Cambridge catalog: 1h prod. In `next dev` the Data Cache layer is skipped and the in-process TTL defaults to **2 minutes** (was 2s) so hot reloads don't burn Spark. After a re-seed, use `invalidateContentCache()` or wait for natural TTL expiry. Daily drill hub badges read `drills_meta/daily` — refresh with `npm run drills:rebuild-counts` after bulk drill seeds.

**Watch quota while developing.** Cambridge content comes off disk (and is file-traced into serverless via `outputFileTracingIncludes`). Product data goes to Neon (`DATABASE_URL`). The Firestore Admin path is only the Cambridge catalog fallback when local books are missing. For live content authoring use a short TTL; for UI work the 2-minute default is enough:

```bash
CONTENT_CACHE_LIVE=1 npm run dev              # ~2s TTL while editing content
CONTENT_CACHE_DEV_TTL_MS=600000 npm run dev   # hold content for 10 min
```

`CONTENT_CACHE_BYPASS=1` does the opposite — no cache at all, for seeding.

### Rate limiting

`src/lib/rate-limit.ts` — sliding-window limiter. In production, set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` for multi-instance safety. Without them, each serverless instance has its own in-process Map (limits are soft).

### Scripts

All one-off data scripts are in `scripts/`. They load `.env.local` themselves and use the Admin SDK directly. Key ones:

| Script | Purpose |
|---|---|
| `scripts/seed-firestore.mjs` | Seed all content to Firestore |
| `scripts/cambridge/AGENT.md` | Agent instructions for PDF → JSON extraction |
| `scripts/cambridge/cli.mjs` | Cambridge CLI (validate, normalize, scaffold, patch-reading, seed) |
| `scripts/voa/gen-drill.mjs` | Transcribe + gen IELTS drills from VOA MP3 via Gemini CLI |
| `scripts/voa/import.mjs` | Fetch VOA episode manifests |
| `scripts/gen-lessons.mjs` | AI-generate lesson MDX content |
| `scripts/bbc/sync.mjs` | Sync BBC podcast episodes |
| `scripts/tts/synth.mjs` | Synthesize TTS audio for listening drills |
| `scripts/upload-cambridge-to-r2.mjs` | Upload Cambridge media to Cloudflare R2 |
| `scripts/set-admin.mjs` | Grant `admin` custom claim to a user |

### Required environment variables

```
NEXT_PUBLIC_APP_URL                # https://imora.uz
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN   # www.imora.uz (/__/auth/* is rewritten
                                   # to <project>.firebaseapp.com)
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
DATABASE_URL                       # Neon — product store (profiles, sessions, plans)
NEXT_PUBLIC_R2_PUBLIC_URL          # Cloudflare R2 public domain for images
R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET
UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   # rate limiting (prod)
CRON_SECRET                        # Bearer token for /api/telegram/daily (hourly cron)
TELEGRAM_BOT_TOKEN                 # bot token for sending reminder messages
TELEGRAM_WEBHOOK_SEC               # required — webhook fails closed if unset
GEMINI_API_KEY                     # writing/speaking grade
LEMONSQUEEZY_WEBHOOK_SECRET + LS_VARIANT_*
```

See `.env.example` for the full list.

### Product store (Neon) vs Firestore fallback

`src/lib/db` is a Firestore-shaped API over Neon (`documents` table). Almost every product collection (`profiles`, `practice_sessions`, `study_plans`, `drills`, `curriculum`, payment orders, aggregates) lives there.

**`scripts/seed-firestore.mjs` does *not* talk to that wrapper.** It imports
`firebase-admin` directly and writes to real Firestore — the Cambridge catalog
fallback, plus fallback copies of `curriculum` and `lessons` that nothing reads
while Neon is healthy. The scripts that write the Neon copies the app actually
serves are `seed-curriculum.mjs` and `seed-lessons.mjs` (`npm run
courses:publish` runs both). Judge a seed script by its import, not its name.

Firebase Admin (`adminDb`) is used **only** as the Cambridge catalog fallback when local JSON is missing (`cambridge_books` / `cambridge_tests`).

| Collection (logical) | Contents |
|---|---|
| `cambridge_books` | Book metadata — local JSON first, Firestore fallback |
| `cambridge_tests` | Full `CambridgeTest` — local JSON first, Firestore fallback |
| `drills` | AI-generated daily drills with difficulty tags (Neon) |
| `curriculum` / `lessons` | Course structure + MDX lesson bodies (Neon) |
| `practice_sessions` | Per-user practice history (Neon) |
| `profiles/{uid}/aggregates/*` | Recent sessions, skill bands, completed tests/drills |
| `cambridge_assets` | Admin image overrides |
| `profiles` | XP, streak, Pro (`isPro`, `proExpiresAt`, `proPlan`) |

### Firestore operations

Deploy rule changes: `firebase deploy --only firestore:rules`

Content reads happen only in server components/API routes — off disk for Cambridge content, otherwise through `src/lib/db` (Neon). Never expose answer keys to the client before exam submission.
