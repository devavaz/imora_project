# Writing and Speaking drill generation

The pipeline behind `/drills/writing` and `/drills/speaking`.

Reading and Listening drills cut the skill into one question group with an
objective key. A productive skill has no key, so these drills cut it into
**sub-skills that can be graded without a model** — the overview of a chart, the
position in a thesis, the four bullets of a cue card — and keep the AI grade for
the checkpoint where the reader produces a whole answer.

That is why this pipeline is not the courses pipeline with different prompts.
A lesson is prose and is judged by reading it. A drill set is a machine the
reader operates, and it is judged by whether the app's own grading engine
accepts it.

## The four commands

```bash
npm run drills:productive:gen -- writing --n=3     # author 3 packs per writing kind
npm run drills:productive:gen -- speaking --n=3
npm run drills:productive:gen -- --kind=cue-card --n=5
npm run drills:productive:validate                 # gate everything on disk
npm run drills:productive:index                    # fold packs → generated.ts
npm run drills:productive:check                    # CI: is generated.ts stale?
```

Order matters and the split is deliberate:

- **`gen`** writes `src/data/drills/productive/packs/<kind>/<id>.json` and
  nothing else. A pack is complete or it does not exist. Interrupt a run and you
  lose one pack, never a corpus, and two shards cannot corrupt each other.
- **`validate`** runs the app's own `validateExercise` / `validateSet` over
  every pack. It is TypeScript under `tsx` for exactly that reason — a validator
  that reimplements the rules drifts from them, silently, until a reader meets an
  exercise that cannot be answered.
- **`index`** is the only step that writes into `src/data`. Packs are JSON so a
  bad set can be deleted with `rm`; the app must not read a directory at runtime,
  so what ships is one inlined `generated.ts`.

`content.ts` concatenates seed + generated for every drill, so nothing that
imports drill content ever learns this pipeline exists.

## Seed sets are not raw material

The hand-written sets in `content.ts` are the reference for tone and are never
read, rewritten or deleted by the generator. Generated ids always carry a `g`
(`co-g1`, never `co-3`), so the two are distinguishable in any diff or stack
trace forever, and a collision is impossible rather than unlikely.

## Adding a drill kind

One entry in `plan.mjs`'s `REGISTRY`. Nothing else in the pipeline knows the
name of any particular drill. An entry owes:

| Field | What it is |
|---|---|
| `slug` | Pack directory, and the `kinds.ts` slug where one exists |
| `array` | The array in `content.ts` this extends |
| `type` | TS type the barrel annotates with |
| `prefix` | Id stem — match the hand-written seed ids |
| `unit` | What one pack *is*, in the prompt's own words |
| `shape` | The JSON one pack must be |
| `rules` | Authoring rules specific to this drill |
| `check` | Shape validation the exercise engine cannot make |
| `flat` | The pack *is* the item — no nested `exercises` array |
| `isExercise` | The pack is itself an `Exercise`, so the engine grades it directly |
| `nestedId` | A sub-object that carries the pack's id (cohesion's `reorder`) |

**Write `shape` against the real TypeScript type, not from memory.** Three of
the four bugs found while building this pipeline were a registry shape that
disagreed with the type the app renders:

- `flat` disagreeing with the shape rejected every pack for five of thirteen
  kinds, with no symptom but an empty run.
- The cue-card shape invented `{label, hint}`; the real `CueBullet` is
  `{text, cues}`, and `cues` is not decoration — it is the word list the app
  matches a candidate's transcript against, so authoring it wrong silently
  marks correct answers as misses.
- Cohesion's `ReorderSet` requires an id of its own, and its array element type
  has no top-level id at all.

`plan.test.mjs` catches the first class in CI. The other two surface in
`npm run typecheck` — but only after a full generation run has already paid for
the content, so read the type first.

Then run `validate` on an empty corpus: it should report the new kind with zero
packs and pass. A registry entry that breaks the build before its first pack
lands is a bug in the entry, not in the pipeline.

## What the generator is told, and why

Three things go into every prompt beyond the shape:

1. **The ladder.** `validateSet` enforces rules the model cannot see — a set
   uses at least two exercise kinds, and it finishes higher on the ladder than it
   opened. Telling the model up front is far cheaper than the retry.
2. **The quality bar.** Every wrong option must be a mistake a real candidate
   makes. Filler options test reading speed, not English.
3. **What is already on disk.** Without it, every run returns the same bar
   chart about museum visitors — not laziness, but the most typical example of
   the thing we asked for, and each call is independent.

## The generator never picks ids

The pipeline mints set ids and exercise ids both. `content.test.ts` asserts
exercise ids are unique across the whole corpus, and a model choosing its own
collides with the seed sets about as often as it doesn't — surfacing in the test
suite rather than in the generator that caused it.

## Two gates, on purpose

`gen.mjs` does a cheap shape check before a pack reaches disk. `validate.ts`
runs the real engine over everything on disk. Then `content.test.ts` — already
in `npm run test:run` — validates the merged corpus in CI, because generated
content flows into the same arrays the tests already read.

A pack therefore has to pass the same bar three times, and the last check
is the one that runs on every push whether anyone remembered this file or not.
