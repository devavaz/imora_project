# Content architecture

**Read [`content/README.md`](../content/README.md) first** — it states the rules. This document is the applied half: where each content type actually lives, how it reaches a page, and the byte budget that keeps a corpus out of a client bundle.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## One home per content type

**Every content type has one home, and content never enters a client
bundle.** Authored content (word decks, lesson bodies, exercise sets, test
papers) lives as data files under the top-level `content/` directory and is
opened by exactly one `server-only` loader in `src/lib/content/<type>.ts`,
which validates every file on load (`src/lib/content/validate.ts`).
Generated-at-scale or runtime-edited content (daily drills) lives in Neon
behind the same kind of loader. A client component receives content as props
from a server component or as JSON from an API route — never by `import`.
`src/lib/content/rules.test.ts` fails the build on a `"use client"` module
that imports content or a loader.

The vocabulary corpus is the reference implementation: `content/vocabulary/
decks/<id>.json` (22 files), `src/lib/content/vocabulary.ts` (registry of
static `import()`s — traced into each function automatically, no
`outputFileTracingIncludes` entry to forget — with `getVocabCorpus(isPro)`
and `getVocabStats()`), delivered to the browser by `GET /api/vocab/corpus`
(session-aware, Pro gate applied **on the server**, `private` cache) through
`useVocabCorpus()`. The wire shape is `src/lib/vocab/wire.ts`. Before this the
bodies were a 600KB TypeScript module that seven `"use client"` files
imported, so every deck, review and game route shipped the whole paid corpus
and gated it afterwards; the three hand-kept copies of the deck counts
(`total:`, `deck-stats.ts`, `deck-words.ts`) and their drift tests are gone —
counts come from `getVocabStats()`.

`src/app/vocabulary/data.ts` is the deck *catalogue* — titles, tints, icons —
and is safe to import anywhere. `word-pool.ts` lays the reader's saved words
beside the corpus and dedupes headwords; the review session plus all five
games (`match/`, `collocations/`, `speed/`, `true-false/`, `memory/`) draw
from it. Question builders are pure and live in `src/lib/vocab/games.ts`; the
shared chrome is `session-chrome.tsx` and `game-kit.tsx`, and a game's
rotation log is keyed by its `VocabGame` id in `src/lib/vocab/seen.ts`. **A
new game route needs adding to `VOCAB_GAME_PATHS` in `src/lib/sale.ts` as
well** — it is a second copy of the route list, and three games once shipped
full-bleed while the promo bar still hung 180px short of the left edge. Half
the corpus is multi-word phrases and example sentences run ~16 tokens; that
shape is what rules out letter-anagram and sentence-reordering games.

Three more places the same rule was applied in the same change, each a
client import that looked ordinary: the admission lesson page resolved its
citations in a `"use client"` file, which static-imported all 24 packages'
source lists (870KB) — `page.tsx` now passes `sources` as a prop beside
`blocks`; `GradePanel` imported `lib/grammar/tags.ts`, which imports the
whole grammar node list to build a title map — `lib/grade.ts` now joins the
titles on the server (`grammarLinks`) and `tags.ts` is `server-only`; and
`RoadmapRail` defaulted `lessons`/`chapters` to The Road's corpus, pinning it
into `/grammar`'s bundle where it was never read — both props are required.

Publish local content JSON to Firestore (the app reads the JSON directly — seed
only when content is ready to ship):
```bash
node scripts/courses/seed-lessons.mjs                   # lesson MDX → Neon (what the lesson page reads)
npm run seed:curriculum                         # curriculum.json → Neon (what /courses reads)
npm run courses:publish                         # both of the above
node scripts/courses/seed-lessons.mjs --dry-run         # show which lesson bodies drifted
```

Cambridge content pipeline (PDF → JSON):
```bash
npm run cambridge:validate           # validate all test JSON files
npm run cambridge:normalize          # normalize schema across books
npm run cambridge:scaffold           # scaffold a new book skeleton
npm run cambridge:ocr                # PDF → verified text (see below)
npm run cambridge:patch-reading      # patch reading passages from OCR output
```
See `scripts/cambridge/AGENT.md` for the full PDF extraction agent workflow.

## The barrel rule — enforced, not remembered

**No module may statically import a whole corpus**, and
`src/data/content-barrels.test.ts` is what says so. It walks `src/data`,
`src/lib/content` and `content`, follows each module's *static* relative
imports transitively, and fails when one pulls in more than 1MB.

This is the one architectural defect this codebase kept rebuilding. Three times
a content type was authored as one file per item and then gathered into a module
with one `import` per item — vocabulary decks, kasb field dossiers, admission
lesson bodies. Every time the bundler compiled that barrel into a single chunk
holding the whole library, and every route touching any part of it loaded all of
it. Measured before the fixes: kasb 16.1MB in one chunk, 145ms and 32MB of heap
on a cold instance to render one job page; admission 4.2MB, carried by
`/api/bot/telegram` and `/api/telegram/daily`, whose job is to send one reminder
message (4.5MB parsed to write it; 152KB now). Each was found by symptom, months
later, by someone measuring a slow route.

**The budget is bytes, not imports, because counting siblings cannot tell the
two shapes apart.** `italy.bodies.ts` gathers that one package's fifteen lessons
and *is* the unit loaded lazily — 172KB, correct as written. `bodies.ts`
gathered all thirty packages and was the defect. Both are "one import per item";
only one grows with the library.

The fix is always the same, and it is `content/README.md` rule 5: a **registry
of `() => import(…)`** keyed by id, resolved for the item actually asked for.
`src/lib/content/vocabulary.ts`, `src/data/kasb/content.ts` and
`src/data/admission/bodies.ts` are the three worked examples. Next traces each
chunk on its own, so nothing is lost and no `outputFileTracingIncludes` entry is
needed.

Two consequences worth knowing before you hit them:

- **The accessors become async, and that is the guard.** `fieldJobs`,
  `lessonBody`, `getAdmissionLessonSources`, `packageLessons`,
  `formatAdmissionPlanMessage` and `computePlanStats` all return promises now. A
  caller that forgets gets a type error rather than a page that quietly renders
  the wrong thing — which is why `fieldJobs` kept the plain name and the cheap
  synchronous door is `fieldJobsBare`.
- **A route still *carries* every chunk; it just stops *loading* them.** NFT has
  to trace every `import()` target, so the function's disk size barely moves.
  The win is cold-start parse and heap, and that is the number to measure.

`READ_WHOLE` in the test is the exemption list. An entry is a claim that every
byte is needed on every read, with the reason — `src/data/kasb/it.ts` is there
because the sitemap and the quiz pool genuinely walk all 55 fields' geometry. It
is not a way to silence a finding: if the module is read one item at a time, it
belongs in a registry instead. A second test fails if an exemption names a file
that no longer exists.
