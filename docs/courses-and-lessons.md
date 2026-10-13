# Courses, covers and lesson practice

Course cover plates, unpublished and non-IELTS courses, and the three-screen grammar lesson with its exercise ladder.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Course covers — art plates with the type still live

A `/courses` book is a *cover*, and where a course has a generated plate under
`public/courses/<skill>/<slug>.webp` that plate replaces the series board
entirely: the deep/pale alternation, the cloth weave and the blind-stamped
skill device all come off, because a plate already has a subject. The title
stays real DOM text on top — the Uzbek carries `oʻ`/`gʻ` digraphs that image
models mangle every other run, and a title baked into a raster cannot be
reworded, translated, read aloud or indexed.

**The whole title is set, at one size.** It used to be split twice — a kicker
lifted off the colon and set in 11px caps, and the free-standing function words
dropped to 0.55em after Norman's "The DESIGN of EVERYDAY THINGS" — between them
three quarters of some titles arrived shrunk. The function-word *binding* stays
(the pair never breaks across lines, so "va" opens its phrase's line instead of
stranding at the end of the one before); only the size change went.

**The three colours are measured off the plate, never typed beside it.**

```bash
npm run courses:covers -- <plate.png> --slug=<course-slug>
npm run courses:covers -- <plate.png> --slug=ielts-101 --stock='#F3F0E7'
npm run courses:covers -- <plate.png> --slug=… --stock='#E3DAC6' --keep-alpha
npm run courses:covers -- <plate.png> --slug=… --place=bottom
npm run courses:covers -- <plate.png> --slug=… --ink=light
npm run courses:covers -- --all --from=~/Desktop     # after changing a constant
```

`scripts/courses/build-cover-plates.mjs` writes the asset and the slug's entry
in `src/data/courses/cover-plates.json`, which the card reads. Hand-picking
does not survive two dozen covers: the ink has to clear 4.5:1 against
everything the type actually crosses, which is not the swatch list in the
brief. Plate 01's brief names Graphite `#22252A` — 4.2:1 on that plate's own
signal orange, fine under the display size and short under the imprint set in
the same colour.

- `ground` is the plate's dominant colour: what stands behind the board before
  the image decodes. It is **not** the spine on a plated cover — the artwork
  already runs through that strip, so the spine there is neutral shading and
  the plate's own colours carry through it.
- `ink` and `footInk` are black-ish or white-ish — **the one the plate itself
  asks for**, with the veil spent making that work, and the other taken only
  where the preferred one cannot clear AA at any veil. The first cut picked
  whichever was *cheapest to rescue* and it was wrong in a way no contrast
  number catches: a Blue Note sleeve came back with black type on it, because
  black was cheaper than white over a cream speaker cone, and a heavy wash
  across a midnight sleeve to make black legible is two mistakes reinforcing
  each other. `--ink=light|dark` overrides the read outright and raises the cap
  — a named ink is a decision, and the machine's job is then to find the veil
  that carries it or fail out loud. Plate 06 is set that way and takes a 0.75
  veil, which is a near-solid header block, which is also what those sleeves
  have. Title and imprint choose separately; `footInk` appears only where they
  differ, because a cover setting white over a dark sky and black on a pale
  foot is a cover, not an inconsistency.
- `scrim` and `footScrim` are how much of the plate to lay back under each,
  raised in 0.05 steps only until the ink clears AA and absent where it cleared
  unaided. **The veil moves toward the ink's opposite, not toward the band's
  average**, and that is the difference between the machinery working and not:
  plate 04 sets its title over black bars and cadmium yellow at once and plate
  06 over midnight blue and a cream speaker cone, and no ink clears a band
  holding both ends of the scale. Veiling toward the middle moves neither end
  anywhere; veiling toward the plate's own lightest field under a dark ink
  collapses the range from the side the ink needs. The two bands are measured
  apart, and the foot may go almost opaque (0.85 against the title's 0.55) —
  it is the last tenth of the board, where a solid panel under a publisher's
  mark is ordinary practice. **The foot band is the mark's own footprint, not
  the width of the board** — "— IMORA · MINDSET" is eight per cent of the
  height and reaches barely past halfway across. Measured full-width it dragged
  in artwork the mark never touches, and the veil that bought the contrast back
  was a visible slab across the foot of two covers.
- `build` records what a person decided: the source file name and any
  `--stock` / `--keep-alpha` / `--place` / `--ink`. Without it the shelf is not
  reproducible — the sources are 3.5MB apiece and live outside the repo, so a
  change to a band constant would mean remembering, one cover at a time, which
  needed what. `npm run courses:covers -- --all --from=~/Desktop` rebuilds
  every plate from its own record, and is the right move after touching any
  constant here, since they all invalidate at once.

Three things the script learned the hard way, each of which produced a
confident wrong answer first:

1. **Everything is measured on a *blurred* copy.** Pixel for pixel, plate 01
   scores 2.7:1 and fails: its three graphite hairlines are 12% of the title
   band and own the 3rd percentile, so the arithmetic concludes no ink can be
   read over a cover that is, to the eye, cream. Type does not have to clear a
   hairline, it has to clear the field the hairline is drawn on. Blurred at
   roughly one stroke of the display type it scores 5.2:1, which is what it
   looks like.
2. **`.raw()` hands back whatever channel count the pipeline carries, and
   `flatten` leaves the alpha band in place once `ensureAlpha` has added one.**
   Read the stride off the result. At an assumed 3-byte stride the sampler
   walks the plate diagonally and reports cream hairlines as saturated blue.
3. **A plate that is nowhere solid keeps its colours and loses its alpha.** A
   cut-out is solid somewhere — plate 01 is 56% at full alpha and 43% at zero,
   because an arc has an interior and an edge. A model that simply rendered a
   dark or delicate image *translucent* never commits: plates 06, 07, 09 and 10
   top out at 0.2% solid or less. Compositing those onto a stock is not
   honouring an intention, it is fading the artwork by whatever alpha the model
   picked — plate 07's spectrogram came out a bare grid with a thread of green
   through it, having lost every block of colour it was drawn with. `solid <
   2%` discards the alpha and keeps the full frame; `--keep-alpha` overrides
   for a plate that really is a faint device on its stock (plate 11 is one).
   Solidity, not "how much alpha sits mid-range": gpt-image-1 renders an opaque
   sheet at 210-250, so mid-range describes a fifth of plate 02 — an ordinary
   engraving with a ragged edge — as readily as a genuinely see-through plate.
4. **The trim is the box the drawing occupies, not a fringe rule.** The model
   leaves colour noise under a soft alpha ramp at the trim *and* the briefs ask
   for a 3% margin, so the plate arrives as an object floating in a frame. The
   card wants a board — a mat inside a book cover reads as a mistake — so
   everything under half alpha is the frame. An alpha that was discarded is not
   asked where the trim is.

**Each cover sets its title in its own school's face.** With one typeface
across the shelf the artwork was two dozen different books and the type was one
template — a 1548 treatise and a 1959 Swiss cover wearing the same grotesque,
which is the single thing that made a wall of distinct plates still read as a
system output. `src/app/courses/[skill]/cover-type.ts` is that art direction:
face, weight, case and tracking per slug. Three families load in
`src/app/courses/layout.tsx` and nowhere else, the way the exam layout scopes
its own — EB Garamond for the historical plates, Archivo Narrow for the sleeve
and the poster, IBM Plex Mono for the technical monograph; the modern covers
keep Geist, which is what a neutral grotesque is for.

**That file is hand-authored and `cover-plates.json` is not**, and the line
between them is which side the contrast arithmetic depends on:

- A **face, weight, case or tracking** cannot move the type off the band that
  was measured, so it is art direction and lives in `cover-type.ts`.
- **Where the title sits** can, so it is `--place=top|bottom` on the script and
  lands in the registry beside the ink. Plate 11 sets low, with its imprint
  under it, the order a sixteenth-century title page uses.
- Each face declares its own **average character advance**, because `fitScale`
  needs it to know how large a title can be set before its longest word runs
  off the board. A condensed grotesque sets the same word two thirds the width
  of Geist and caps set it wider than lower-case; one constant either wastes a
  third of the board or overshoots the trim. Getting it wrong errors nothing.

**A measurement and a render have to model the same veil.** The script scores a
*flat* scrim over the title band; the card first drew a gradient that had faded
to nothing by half that depth, so plate 04's last line landed past the fade, in
black caps, on a black bar. The scrim now holds at full strength across the
measured band and feathers below it. The band itself ends at **46%** — where
the longest title on the shelf actually stops — and not the 60% it began at, on
the reasoning that a title *could* run deeper: that cost plate 04 its Mondrian
to a 35% cream wash for the sake of a panel starting below the last line.
Narrowing it dropped seven of eleven covers to no title scrim at all.

**Plate 07 renders darker than its source and that is the honest read.** Its
colour is carried entirely in a low alpha channel; unpremultiplying to recover
it amplifies the trim noise into white blowouts across the whole border. If the
blocks matter, regenerate it on an opaque ground rather than post-processing.

**The files are served straight from `/public`, not through `next/image`.**
They are pre-compressed at q72 to the size the card actually renders, so the
optimizer has nothing left to win and costs a round trip per cover on a cold
CDN. The first four in a section load eagerly and the rest lazily.

The size is measured off the card, not assumed, and `OUT_W`/`OUT_H` in
`build-cover-plates.mjs` is where that measurement lives — currently
**720x960**. The grid is `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` inside a
`max-w-5xl` scroll container, and `max-w-5xl` is the load-bearing part: it caps
the 4-up desktop card at 219 CSS px, so widening the window buys nothing and
the *desktop* case is the least demanding one. The ceiling is a 744px iPad mini
2-up (342 CSS px, 684 @2x) and a 430px phone (189, 567 @3x) — roughly 700, not
the 483 an earlier note claimed off a 390px phone. It shipped at 540x720, went
to 480x640 on that wrong figure, and is 720x960 now. **Quality is not the lever
and neither is the format**: on the old painterly plates q72 -> q50 saved 18%
and started eating the cloth weave, the guilloche and the engraved hatching;
the flat-ground plates have no texture to lose, which is why tripling the pixel
count cost so little. AVIF came in at 98% of WebP, for the price of a second
format and a `<picture>` in place of the plain `<img>` the card wants.

**Eleven of the twenty-five plates predate the 720 bump and are still 480x640**,
upscaling ~1.4x on exactly the two devices the bump was for — invisible on a
laptop, which is the only place a cover shelf ever gets reviewed. Each needs its
own 3.5MB master to rebuild and none of those are in the repo.
`src/data/courses/cover-plates.test.ts` reads `OUT_W`/`OUT_H` out of the script
and holds the eleven as a named list that may only shrink, so a *new* cover at
the wrong size fails the build and a rebuilt one has to be struck off.

One dev trap, now sidestepped but worth knowing: Next caches optimized images
at **`.next/dev/cache/images`, not `.next/cache/images`**. While the covers
went through `next/image`, rebuilding a plate under the same filename kept
serving the previous one — including its alpha, which showed as the whole board
flooding with `ground` — and clearing the wrong directory looked like the change
simply had no effect.

## Unpublished courses (`internal`)

A skill in `curriculum.json` may carry `"internal": true`, and
`scripts/courses/seed-curriculum.mjs` splits the file on it: internal sections are
published to the Neon document **`curriculum/internal`**, everything else to
**`curriculum/ielts`** as before. The first one is `software` /
`software-engineering` — a non-IELTS, university-syllabus course written in
Uzbek while it is still being reviewed.

**The split is the access control, not a UI check.** `curriculum/ielts` is what
the public `GET /api/curriculum` reads, so a section held back cannot leak
through it by somebody forgetting one `if` in one more consumer. The only reader of
the second document is `getViewerSections()` / `getViewerCurriculumIndex()` in
`ielts-curriculum.server.ts`, which merge it in for an **admin session only**
(`isAdminUser` — the custom claim, per `src/lib/admin.ts`).

Consequences, all of them already wired:

- Every `/courses` route and curriculum API calls the `getViewer*` loaders.
  `getSections()` / `getCurriculumIndex()` stay non-auth-aware on purpose — they
  are the hour-cached content reads, and a cache keyed on content must not vary
  by viewer. The `getViewer*` wrappers add the second (separately cached)
  document on top; both sit under the `curriculum-content` tag, so one
  `invalidateContentCache()` still drops both.
- `/api/curriculum` answers an admin with `private, no-store`. Without that the
  CDN caches one admin response and serves the unpublished course to everyone —
  the route was `public, s-maxage=3600` and would have done exactly that.
- `/courses/[skill]` and `/courses/[skill]/[courseId]` became `force-dynamic`,
  since they now read the session cookie.
- `canAccessCourse` grew an admin branch. An internal course is not in the free
  set (that set is built from the *published* curriculum), so without it an
  admin previewing their own draft hits the Pro paywall on it.
- The `/courses` tab for an internal section is derived from the sections the
  server actually served, not from a second admin check in the client — the
  section's presence in the payload *is* the permission.

Publishing one for real means deleting the flag, adding the skill to
`SKILL_ORDER` and to `src/app/sitemap.ts`, re-running `npm run courses:publish`,
and deleting the stale `curriculum/internal` document.

## Non-IELTS course subjects

A course may carry `"subject": "<key>"`, which swaps the generator's entire
factual contract (`scripts/courses/subjects.mjs`): writer persona, pinned ground
truth, grounding instruction, fabrication bans, teacher voice, dossier section
list, fact-checker persona, quiz-author persona. Not an addition — a
replacement. Handed the IELTS facts as well, the pilot software lesson closed
with a paragraph on describing a UML class diagram in Speaking Part 2, and
`<BandScale>` is withheld from a subject course for the same reason.

Details, including why the ground truth earns its place (a model gets Royce,
Brooks, Conway and the 2020 Scrum Guide *nearly* right from memory, which is the
dangerous kind of wrong) are in `scripts/courses/AGENT.md`.

## Lesson practice (exercises)

> **Status (2026-10):** the `/grammar` route was retired for the Roadmap
> (`next.config.ts` redirects `/grammar`, `/grammar/*` and `/general/grammar` to
> `/roadmap`), and `src/app/grammar/` no longer exists. The passages below that
> describe `/grammar/<node>`, `stage.tsx`, `BEAT_MAX_WORDS` and `splitBeats`
> record the design and its reasoning; the code they name is gone. The beat
> splitter that remains is **`splitLessonBeats`** in `src/lib/lessons/beats.ts`
> (cap `COURSE_BEAT_MAX_WORDS`, 340), used by `/courses/<skill>/<course>/<lesson>`
> and held by `src/data/courses/lesson-beats.test.ts`.

**Naming.** The grammar path lives at **`/grammar`** (sidebar: "Grammar") — it was `/curriculum` until the rename, and `next.config.ts` keeps a permanent 308 off the old URL. Everything *behind* the route still says `curriculum` on purpose and must stay that way: `src/data/curriculum/**` (bodies + exercise sets), `src/lib/curriculum-core.ts` (the shared contract module), the `kind: "curriculum"` API value, and above all the `curriculum/<node>` completion keys — those are persisted in `profiles.courseProgress` for real accounts, so renaming the namespace would orphan every completion and re-pay the XP behind it. The URL is a name; the key is a record.

**The roadmap is the one for the reader's level.** `CurriculumLevel` in `nodes.ts` is Beginner / Intermediate / Advanced, every node declares one (the preface declares `"all"`), and `nodesForLevel()` is what the rail, the live tile, "next lesson" and the chapter seal all run on. 43 nodes is a wall to anyone who does not yet know which of them are theirs: a candidate writing fragments and one chasing "frequent error-free sentences" have different work, and showing each the other's makes the road look longer and the next step harder to find. The split is the course's own argument from its preface — foundation and tenses *reduce errors* (to ~6.5), complex sentences and precision *widen range and clean up* (6.5 → 7), register is what is left once the grammar is already right. The choice is device-local (`lib/curriculum/level.ts`, same external-store shape as `local-done.ts`) and deliberately **not** on the account: completion keys are `curriculum/<id>` and owe nothing to level, so switching never orphans progress or re-pays XP, and a profile field would buy a round trip for a choice re-made in one tap. `selected` indexes the *slice*, so it resets on a level change — without that, switching lands the reader on whichever node inherited that position.

**Each level declares its content language** (`LEVELS[...].lang`), and Advanced is `"en"`: a Band 7 candidate is assessed on reading English, and a translation at that point costs them the exposure. Below it the opposite holds. This governs the lesson body and the exercises only — **the UI chrome is English at every level** (see the `COPY` note in `stage.tsx`); the split is that nothing in a component file is content and everything in `data/curriculum/**` is. `nodes.test.ts` enforces both halves: every node is on a road somebody can reach, and a body or exercise set filed under an English level must not contain Uzbek `o'`/`g'` digraphs — an Uzbek body on the Advanced road defeats the feature *silently*, since it renders perfectly.

**A lesson is a route segment: `/grammar/<node>`.** The board — rail, level, done store, review pool — is `src/app/grammar/layout.tsx` + `path.tsx` and persists across navigations; the page under it (`[node]/page.tsx`, statically generated for every node) compiles that one lesson's MDX and renders `lesson-slot.tsx`, which reads the board through `useGrammarBoard()` and draws the stage, the checkpoint sitting or the review. Selection *is* the URL (`useSelectedLayoutSegment`), so the rail, the header and the body can never disagree, and picking a node is a soft navigation that fetches ~86KB. Before this, every written body rode down with the board in one map — a design that said of itself "past roughly a dozen bodies the page is shipping HTML nobody reads" — and at 73 lessons `/grammar` was **2.9MB of HTML**. The exercises for every node still come down in the layout, on purpose: the review and the checkpoints deal from finished lessons, so the board needs the map, and they are client-graded by design. `/grammar` alone lands the reader on their current node with `router.replace`; `/grammar?node=<id>` (the shape old grade reports link to) is forwarded by the same effect — one effect, because as two the default-node one ran second and overrode the deep link.

A lesson body teaches; the exercises are where the reader finds out whether they learned it. A `/grammar` lesson is **three screens — read → practise → done** (`src/app/grammar/stage.tsx`), and the XP is paid on the third: reading is exposure, answering is evidence.

The screens exist to keep the footer honest. When practice sat under the article in the same scroll, one button was gated on two different things and needed a checklist beside it saying which half was still owed. **One screen, one job, one button** — and the button is never disabled on the read screen, because it *is* the reading. On the practice screen the footer **stands down entirely**: the deck's verdict band is that screen's button, and a greyed-out "Darsni tugatish" beneath it was still a button — taking a strip of the screen, inviting a click, answering with nothing. It returns for the receipt, where finishing the lesson is once again the only thing to do. (The rail's own "Continue" hides on the same principle: it means *take me back to where I left off*, so on the lesson it would jump to it is a button whose job is already done — the index button takes the width and names itself instead.) Moving between screens is *not* navigation: the node never changes and nothing advances to the next lesson until the reader presses for it on the done screen. Both panes stay mounted with `display` toggled inline (not a utility class, which would lose the specificity fight) so going back to re-read a rule cannot throw away a half-finished set.

**The read screen reveals the lesson a beat at a time**, the button adding the next section and nothing ever being taken away, so the article builds itself under the reader and can be scrolled back over. This is not pacing, it is nerve: a page of a foreign language arriving all at once reads as *how much is left* before it reads as a lesson, and that is where a learner leaves. It also deleted the screen's disabled state — the old button greyed out until an IntersectionObserver saw the foot of the article, which could tell a reader who had genuinely finished a short lesson to keep reading.

**A beat is a section, not a paragraph** (formerly `src/data/curriculum/beats.ts`; now `src/lib/lessons/beats.ts`). Splitting at every blank line turns a 300-word lesson into eleven clicks, trading dread for drudgery; headings are where the author already decided one idea ends, with `BEAT_MAX_WORDS` (110, about a phone screen) underneath so a long section still splits. The cut happens **on the server, on the MDX source** — `LessonBody` compiles to an opaque ReactNode and no client component can take one apart — so each beat is its own MDX compile. `/grammar/<node>` is statically rendered, so that is build time, one lesson per page. `beats.test.ts` holds the two invariants a reader would otherwise discover in production: **every beat closes what it opens** (a split through a `<Compare>` takes the page down) and **no word is lost or duplicated** (the reveal is a curtain, not an edit).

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

The engine is pure, like `curriculum-core.ts`: `src/lib/exercises/types.ts` (the `Exercise` union + the ladder), `check.ts` (grading, the seeded bank shuffle, `validateExercise`, `validateSet`), `score.ts` (the bonus). None of the tap kinds has a Check button — the tap is the answer — and an un-settled pick is by definition a wrong one (a correct answer settles on the spot), which is how a standing wrong choice is marked without any extra state.

**Authoring is a JSON file, not more MDX**: `src/data/curriculum/exercises/<node-id>.json`, read by `practice.server.ts` beside the body. Answer keys stay out of MDX because the body sanitizer escapes `{`/`}`. A broken exercise is dropped on load (one typo must not take a lesson page down) and `src/data/curriculum/exercises.test.ts` is what fails loudly instead — it checks every set against the engine, requires both kinds in a set, and requires each builder to carry at least one distractor. **Gotchas:** tile banks are matched by a real subset-permutation search (`matchTiles`), so a reworded `accept` with a stale bank is caught rather than trapping a reader; and the bank shuffle is seeded from the exercise id, so server and client agree and a re-render never reshuffles tiles under a finger. New sets need `src/data/curriculum/exercises/**` traced in `next.config.ts` (already there) or practice vanishes in production only.

**The deck header names the task, and the prompt line is gone.** "Xatoni toping" above "Bitta so'z xato. Uni toping." is one sentence printed twice, and the second copy pushes the thing the reader is meant to be looking at further down the screen. The `prompt` stays in the data and renders `sr-only`, so assistive tech still gets the fuller wording. A per-exercise constraint therefore has nowhere to appear — if one ever matters, it belongs in the exercise itself, not in an instruction line.

**The verdict is a band pinned to the foot of the screen**, not a paragraph that grows under the question. It always occupies the same strip, so the reader's eye learns one place to look, and the `why` — the half that actually teaches — can never land below the fold on a laptop. The inline version needed a `scrollIntoView` on every settle to drag itself up; pinning deletes that problem rather than managing it. The band is also where the only pending action lives, so there is exactly one thing to press at any moment: **Check** while a builder has tiles down, **Continue** once the exercise has settled. Its tint is the verdict — green for right, coral for not yet, grey for revealed — and a wrong answer gets no `why`, because the reader still has the answer to find. No band renders when there is nothing to say and nothing to press: an empty strip is a promise that something is about to happen there. The action sits **beside** a one-line message and **beneath** a paragraph: sharing the row with the `why` cost the explanation half its width — the same sentence ran to six lines instead of four — and parked the button at the top of a block the reader finishes at the bottom. It wears the *same* green pill as the lesson footer's own button (`ACTION` in the file) — the two sit one above the other on this screen, and two different-looking primary buttons stacked read as two different kinds of action when only one is ever live. Above the band, the header stays pinned to the top and the exercise is centred in what is left: a three-line question pinned to the top of a tall pane leaves the reader looking at a field of white.

That layout needs the pane's full height to divide, so `PracticeDeck` **is** the practice screen — the stage hands it a bare `flex-1 overflow-hidden` box and the deck scrolls its own question column. The old `variant="section"` (practice inline under a lesson body, one scroll) is gone: nothing had used it since `/grammar` split into three screens, and a pinned band is meaningless inside someone else's scroll.

**The header names the task and nothing else.** It once carried four things at once — an eyebrow reading "Mashq", a live bonus pill, an "n of m" counter and a row of progress segments — a status bar sitting where the question should be, every element answering a question the reader had not asked. What a reader needs before reading a prompt is what kind of thing is being asked, so that is what is there: the rung's name and mark, in the rung's colour (`KIND` in `PracticeDeck.tsx`). The top-right slot is the one escape hatch and holds whichever help the exercise currently offers — a builder's authored `hint` once an attempt has been spent (it was declared in the type and rendered nowhere until then), and after two wrong tries the reveal. A hint behind a hover tooltip is a hint a phone cannot read, so it opens inline.

Gamification: a flawless set (every graded exercise first try, none revealed) pays `PRACTICE_BONUS_XP` on top of the lesson, shown on the receipt once earned rather than advertised on every question — a reward on screen all the way through is a running scoreboard, not an incentive. It is client-reported, so it is bounded twice — only a lesson that actually has exercises can claim it, and it is idempotent per lesson key like every other lesson payout.

Client side: `useLessonXp()` (`src/lib/lessons/progress-client.ts`) is the map, the write and the reward in one hook — `complete(vars, { source })` marks the lesson, bumps XP optimistically, and calls `celebrateXp()` so the pressed button pops and a "+25 XP" badge arcs into `#xp-pill` (or the toast pill on boards that have none). It no-ops on an already-finished lesson and never promises XP to a signed-out reader. Endpoints: `POST /api/lessons/progress` for every kind (paid content is gated there as well as on the page); `/api/courses/lesson-progress` stays for the courses client and writes through the same helper. Adding a fifth surface means a key builder, a `resolveLesson()` branch in `resolve.server.ts`, and nothing else.

## The Writing book (Varaq) — `/courses/ielts-writing`

The rail's Lessons flyout has a fourth row, **Writing Lessons**, and it opens
something that is not an imora page at all: the "IELTS Writing" book from the
sibling Varaq repository (`../varaq`) — Varaq's own cover-and-contents screen,
and behind it fifteen animated, narrated lessons (seven Task 1 chart and map
types, eight Task 2 essay types) on Papermorph's static lesson player.
Narration is English, captions carry an Uzbek line, and every lesson
alternates a short explanation with a question the reader answers in place.

**The book is Varaq's; imora only hosts it.** An imora-designed chapter list
was built first and replaced the same day on the user's call ("the button
should just open varaq"). Three consequences follow.

- **Varaq's static build is served with the shape it was built in.** Varaq is
  a Next.js site exported to `out/`. The book page at `out/ielts-writing/index.html`
  links its chapters as `ch01/`; a lesson at `chNN/index.html` loads
  `../lib/engine.js`, `audio/en/<clip>.mp3` and `audio/en/timings.js` relative
  to itself, its "next" button goes to `../ch02/` and its back link to
  `../#chNN`. So the whole tree is mounted at `/courses/ielts-writing/`:
  `src/app/courses/ielts-writing/[...file]/route.ts` serves `index.html`, the
  chapters, the player and the page's built chunks from
  `content/varaq/ielts-writing/`, and `next.config.ts` adds three edge
  redirects — the bare mount to `index.html`, a chapter's directory URL
  `chNN` (what "next" lands on once Next strips the slash) to
  `chNN/index.html`, and `chNN/audio/<lang>/<clip>.mp3` to R2. The one thing
  asked of Varaq is a build flag, `VARAQ_ASSET_PREFIX=/courses/ielts-writing`,
  so the page fetches its chunks from under the mount rather than `/_next/…`,
  which here is imora's own; Varaq's own site builds without it.
- **The copy is a pull, never a hand edit.** `npm run varaq:pull`
  (`scripts/varaq/pull.mjs`) builds Varaq with that flag, copies the page, the
  player, the lessons and the chunks (about 2MB) into `content/varaq/`,
  uploads the 36MB of MP3 to R2 under `varaq/ielts-writing/`, and writes
  `manifest.json` — chapter number, title, length and `next` parsed from each
  lesson's own `CHAPTER` line, the unit grouping from Varaq's `lib/books.ts`.
  Nothing reads the manifest at runtime (the page is Varaq's); it is what
  `src/lib/content/varaq.test.ts` checks the tree against, and that test also
  fails if the page names a chunk that was not copied or was built without the
  prefix. UI fixes to the lessons — the first two were centring full-screen
  quizzes and the side card beside a chart — go in Varaq's `lib/lang.css` and
  are pulled.
- **Progress stays where the player puts it.** The engine writes
  `localStorage['varaq:progress:<book folder>']`, and Varaq's page reads the
  same key by looking at its own URL, so under the mount both agree on
  `/courses/ielts-writing/`. The day this should sync across devices, the hook
  is a small script the route could append to the served HTML.

**The rail row opens a shelf, and the shelf opens the book.** "Writing
Lessons" goes to `/courses/writing-lessons`, an imora page that stands the
book's units up as books — Task 1 and Task 2 today, read off `manifest.json`,
so a third unit in Varaq is a third cover after the next pull. A cover opens
Varaq's contents at that unit's first chapter (`index.html?intro#ch08`);
everything past the click is still Varaq's. `?intro` is Varaq's own switch
(`app/[book]/page.tsx` there): the cover holds for about two seconds with the
book's name and the unit being opened, then turns to the contents and drops the
query, so Back does not replay it. A lesson's back link (`../#chNN`) carries no
`?intro` and lands on the contents directly, and a reader who asked for reduced
motion skips the opening.

**The contents show one unit at a time.** `split: true` on the book in Varaq's
`lib/books.ts` puts a tab per unit (Task 1, Task 2) in the contents header and
lays out only the unit the `#chNN` in the address belongs to, so the Task 2
cover opens a page of Task 2 chapters and nothing else. A lesson's back link
(`../#chNN`) lands on its own unit the same way. Varaq's other books do not set
the flag and still list every unit down one page. The covers are the ordinary `CourseBookCard`
with `document` set, which makes it a plain anchor, and they take a plate like
any course: `npm run courses:covers -- <plate.png> --slug=writing-lessons-1`
(`-2` for Task 2). Progress on the covers is the player's own `localStorage`
key, read in the browser.

**The book is English around its captions.** Varaq's `Book.lang` picks the
cover page's language (`"en"` for this book; the maths books stay Uzbek), and
the player chrome, beat titles, quiz prompts and feedback in
`public/lessons/ielts-writing/` are English. The one place Uzbek remains is the
second caption line in each `chNN/audio/en/timings.js`, plus a handful of hints
that name an Uzbek suffix to explain a first-language mistake.

**Access: signed-in students.** Only HTML is gated — the route checks the
session cookie and sends a signed-out reader to `/login`; the player, the
chunks (content-hashed, cached a year) and the audio on R2 are not. This is
why the files live under `content/` and not `public/`: anything in `public/`
is served to everyone.

The route reads the files with `fs`, so `next.config.ts` lists
`content/varaq/**` in `outputFileTracingIncludes` for the
`/courses/ielts-writing/**` routes and `check-tracing.mjs` fails the build if
that entry goes. ESLint ignores `content/varaq/**` for the same reason it
ignores `scripts/archive/`: a finding there is not fixed here.
