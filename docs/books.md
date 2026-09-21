# Books — the chapter layer over `/courses`

Why the IELTS courses read as articles, what a book adds, and the pipeline that
keeps a chapter's worked examples tied to real corpus items.

## The problem this exists to fix

A `/courses` lesson today is ~900 words of prose and three multiple-choice
questions whose `explanation` was written before the learner existed. Nineteen
IELTS courses, roughly 285 lessons, all of that shape.

The reason is structural, not editorial. `scripts/courses/gen-lessons.mjs`
hands the writer a course title, a lesson title, an index — "Lesson 7 of 15" —
one dossier, and **nothing from the other fourteen lessons**. It has never seen
a sentence of lesson 6. `VARIETY_RULES` and the per-lesson component palette
then work to stop the results looking stamped, which is a cosmetic answer to a
structural fact: these are independently generated articles filed in a folder.

Chapter 7 of a book is written by whoever wrote chapter 6 and remembers it.

## What a book adds

Four things, each enforced rather than hoped for (`npm run books:validate`):

1. **A thesis.** One sentence the whole book argues. `reading-75` argues that
   IELTS publishes Band 7 at 30/40 and Band 8 at 35, so the distance is five
   questions, and they are five specific decisions.
2. **Chapters that climb.** A chapter declares `assumes`, and the validator
   refuses a dependency on a chapter later in the spine. This is what lets a
   chapter rely on its reader.
3. **One error class per chapter, unique across the book** — modelled on the
   grammar tag ids in `src/lib/grammar/tags.ts`, which already join "your essay
   has this problem" to "here is the lesson". It is the unit that lets feedback
   compound across chapters, drills and grades.
4. **Citations into this product's own corpus.** Every worked example is a real
   drill item with its real key and the real line of the passage that decides
   it. Nothing is invented.

A book is still a course underneath. It publishes into `curriculum/ielts`, its
chapters are lessons, and it inherits covers, progress, XP, the paywall, the
planner and the provenance modal unchanged.

## Citations, and why they are frozen

`drill:<drillId>#<n>` for an item, `drill:<drillId>` for a set.
`src/lib/books/citation.ts` is the parser and the checker; it is pure, because
the authoring script, the validator and the renderer all need it and two of
them run outside Next.

Citations are resolved **at authoring time** and frozen into
`corpus/<chapter>.json`, not fetched at render. A worked example's prose reasons
about the exact words of a statement ("notice `all`"); resolved live, a drill
regenerated next month leaves that paragraph arguing about a sentence no reader
can see. `books:validate --live` re-reads the corpus and fails when the
snapshot and the source have drifted — the same bargain `cover-plates.json`
strikes with its `build` record.

**The one check that carries the weight** is `spanIsVerbatim`. A model asked to
"quote the line that decides this" will tidy it about a third of the time —
dropping a hedge, fixing a comma — and the hedge it drops is usually the word
the answer turns on. Matching folds curly quotes, dashes and whitespace and
nothing else; a changed word is a changed claim.

## The evidence gap, and the loop that closes it

`QuestionItem.evidence` is set on **428 of 5,267 items** in the corpus (8%).
The drill player already knows how to highlight it. There is mostly nothing to
highlight.

Worse, the gap is not random. In the curated `rd-tfng-*` sets, every provable
item carries its line and **every NOT GIVEN item carries none** — the corpus is
silent on exactly the items learners get wrong most.

So a chapter may author the missing spans in `evidence/<chapter>.json`, each
verified verbatim by `books:pull`, and `books:pull --backfill` writes them back
onto the drill documents. Writing the book is what teaches the drill corpus to
explain itself: every student who later meets that item in `/drills` gets the
highlight, whether or not they opened the book.

`--backfill` writes to the live database and is never implied. Without it the
script only reads.

## Near miss is not evidence

On a NOT GIVEN item there is no proof, only the line the statement comes
closest to. `drills-wire.ts` already draws that distinction for the player
("the closest the passage comes"); the book keeps it as a separate field
(`nearMiss`), renders it amber rather than green, and `books:validate` fails a
NOT GIVEN item that claims to have `evidence`. Highlighting a near miss as
proof teaches the opposite of the answer.

## Why the worked example is behind a disclosure

This is the one piece of interaction in an otherwise static chapter, and it is
there on evidence.

Chi, Bassok, Lewis, Reimann & Glaser (1989) found that what separated students
who learned from worked examples was self-explanation while reading — 52 idea
statements against 18. Chi et al. (1994) showed that *prompting* for it causes
the gain rather than merely identifying students who would have won anyway.
Wittwer & Renkl (2010), across 21 studies, found the opposite move — handing
the learner a fuller instructional explanation — adds almost nothing.

A worked example printed open is read, not answered: the eye takes in the key,
everything after it feels obvious, and nothing was retrieved. So `<Worked>`
shows the statement and a prompt naming *what to decide*, and puts the
reasoning, the key and the evidence behind a `<details>`. It costs no
JavaScript and converts a paragraph the reader skims into a question they
answer.

Two consequences worth knowing. Atkinson, Renkl & Merrill (2003) found
**backward fading** — removing the last steps first — beat forward fading, so a
chapter's later examples should carry fewer `<Trace>` steps than its first.
And the expertise-reversal effect (Kalyuga, Ayres, Chandler & Sweller, 2003)
says heavily worked examples stop helping and eventually hurt as the reader
gains schemas — which is an argument about who a book is *for*, and why this
one names a band range on its cover.

## The component enforces the accuracy rule

`ACCURACY_RULES` bans exact raw→band tables, and it is right to. ielts.org
publishes anchors at **whole bands only** — Academic Reading Band 7 = 30/40,
Band 8 = 35/40 — and says in the same breath that "the precise number of marks
needed to achieve these band scores will vary slightly from test version to
test version." **There is no official Band 7.5 figure at all.** Every "33 for a
7.5" in circulation is a third party's interpolation.

A book aiming at 7.5 has to print numbers anyway, so the caveat is not left to
the author to remember: `<MarkBudget>` renders it underneath, every time, and
it cannot be switched off. The author supplies two published anchors; the
component supplies the honesty. This is the same move `ielts-rubric.ts` makes
by shipping the descriptors instead of asking a model to recall them.

## Chapter budget

`budget` in `book.json`, defaults in `validate.mjs`:

| Key | Default | Why |
|---|---|---|
| `minWords` | 1200 | The complaint about the current lessons is not that they are long. A chapter that works three real items needs the room. |
| `maxWords` | 3200 | Past this it is two chapters. |
| `minWorked` | 2 | Below this the chapter is an article with an example in it. |
| `workedShare` | 0.20 | The anti-filler floor — a fifth of the chapter spent inside real items. A floor, never a ceiling: explanation is the point. |

## The pipeline

```bash
npm run books:pull -- reading-75                  # resolve citations → corpus/<chapter>.json
npm run books:pull -- reading-75 --only=<chapter>
npm run books:pull -- reading-75 --backfill       # ALSO write verified spans into the drills (live)
npm run books:validate                            # every book, offline — CI-safe
npm run books:validate -- reading-75
npm run books:check                               # + diff every snapshot against the live corpus
```

`src/data/books/books.test.ts` carries the three invariants that break the
*app* rather than the book, so they run on every change: chapters climb, every
written chapter has a `CORPUS` registry entry, and no chapter is cut through a
`<Worked>` block by the beat splitter or escaped by the sanitizer.

## Layout

```
src/data/books/<slug>/
  book.json            the spine: thesis, parts, chapters, budget
  chapters/<ch>.mdx    the chapter
  corpus/<ch>.json     frozen citations — written by books:pull, never by hand
  evidence/<ch>.json   near-miss lines the corpus lacks — authored, verified verbatim
src/data/books/types.ts          the contract
src/data/books/corpus.server.ts  spines eagerly, snapshots as a registry of import()s
src/lib/books/citation.ts        parsing + the verbatim check (pure)
src/components/book/blocks.tsx   Worked / Trace / Problems / MarkBudget
```

Snapshots are a **registry of `import()`s**, not a barrel: they carry whole
passages, and `src/data/content-barrels.test.ts` fails the build on a module
that statically pulls in a corpus. A reader opening chapter one has no business
downloading chapter eight's passages.

## Language

`reading-75` is written in English while the other nineteen courses are `uz`.
That follows the rule `/grammar` already applies at its Advanced level: a
candidate reading for Band 7.5 is assessed on reading English, and a
translation at that point costs them the exposure. The `lang` field exists, so
this is a decision and not a constraint.

## What is deliberately not here

- **No AI grading in a chapter.** The `<Problems>` block links to the real
  drill, which already grades, records the attempt against its question type,
  and feeds `src/lib/drills/type-accuracy.ts`. A copy of the questions inside
  the book would score nothing and teach the app nothing.
- **No promise of a band in a timeframe.** Elder & O'Loughlin (2003, N=112)
  measured ~0.5 band over 10–12 weeks of intensive study; Green (2007, N=663)
  found students already near Band 6 after ~200 hours unlikely to gain a full
  band, and dedicated IELTS courses no better than general EAP. The popular
  "two months, one band" is marketing, and the accuracy rules already ban it.
