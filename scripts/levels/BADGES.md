# Level badges

Fifteen enamel-pin badges, one per level in `src/lib/levels.ts` ("Newcomer"
through "IELTS Legend"). They are **drawn, not generated** — `npm run
levels:badges` renders `public/levels/<n>.svg` from the geometry in this folder.

```
data.mjs      the system as a table: tiers, metals, fields, accents, motifs
badge.mjs     the chrome — silhouette, metal gradient, enamel well, highlight
motifs.mjs    the fifteen glyphs
build.mjs     writes public/levels/<n>.svg
_preview.mjs  a contact sheet at every size a badge actually renders at
```

`src/lib/levels.ts` stays the authority for which levels exist and what they are
called. `build.mjs` reads `LEVEL_TITLES` out of it and refuses to write if
`data.mjs` disagrees.

```bash
npm run levels:badges                  # render all fifteen
node scripts/levels/_preview.mjs       # -> .tmp/levels-preview.html
npx vitest run src/lib/level-badge.test.ts
```

---

## Why these are drawn and not image-generated

The first version of this was a brief for an image model, and it asked for "flat
matte enamel, each cell one flat colour, no gradient mush, no texture, nothing
thinner than 1/12 of the width, perfectly front-on, no perspective, no drop
shadow". That is a description of vector art, written in the hope that a raster
model would approximate it.

Everything the raster route needed was the cost of the medium:

| Raster | Here |
|---|---|
| 60 files — 15 × two sizes × two formats | 15 files |
| ~400KB | ~24KB |
| transparency, opacity and squareness guards | nothing to guard: there is no background |
| trim, resize, WebP + AVIF, `sharp` | — |
| a `<picture>` and a `size` prop to pick an encode | one file at every size |
| ~22 generations at roughly one reject in three | `npm run levels:badges` |
| a master image per badge, kept to stop drift | the rim weight is one number |

That last row is the real argument. Fifteen separately generated images drift —
a heavier rim here, a highlight from the other side there, a shield that came
back rounder than the last one — and the only defence is to keep regenerating
until they agree. Here the badges share the functions that draw them, so they
cannot disagree.

## The three axes

Fifteen badges have to read as one family and still be told apart, and no single
property does that at every size.

**Metal and silhouette carry the tier.** Five tiers of three. A silhouette change
is the only difference that still reads at 32px, the size on the profile avatar.

| Tier | Levels | Silhouette | Metal |
|---|---|---|---|
| I Foundation | 1–3 | plain circle medallion | brushed copper `#C87F3C` |
| II Practice | 4–6 | circle with six notches | brushed steel `#A8B2B8` |
| III Ascent | 7–9 | shield, pointed base | polished gold `#D2A03F` |
| IV Mastery | 10–12 | eight-point star rosette | gold + amber ring `#FBBF24` |
| V Legend | 13–15 | crest: shield, laurels, crown | platinum + lime glow `#9BE60C` |

Each metal is **one** authored hex. `badge.mjs` derives the lit edge and the
shadow from it, so a tier's metal cannot fall out of agreement with itself.

**Enamel colour carries the level.** Fifteen fields, no repeats — the test fails
on a duplicate. Three badges in a tier share a silhouette *and* a metal, so
without distinct colour they would be three rungs nobody can tell apart at 40px.
The run warms and deepens as it climbs, and level 15 is the only dark badge on
the ladder, which is what makes the top of it look like the top of it.

Three of the fifteen are red, at three temperatures — coral at 3, scarlet at 7,
oxblood at 13. They sit far enough apart never to be seen side by side, and each
marks a place the tier turns over.

**The motif carries the identity**, and it only resolves at 128px in the level-up
modal. That split is deliberate: the small sizes say how far up you are, the hero
says which badge you just won.

## Rules a motif has to hold

They come from the rendering size, not from the medium, so they survived the move
from prompts to code unchanged:

- **One dominant shape**, roughly 60% of the field. No scenes, no props.
- **Nothing thinner than ~4 units** (1/12 of the field). Below that a stroke
  disappears at 32px and aliases into mud at 40px.
- **Near-white on a saturated field**, with the accent spent on exactly one
  detail. It is the highest-contrast pair available. Level 15 inverts — gold on
  obsidian — and is the only one that does.
- **An accent must contrast with whatever is behind it.** Which surface that is
  depends on the motif: `ACCENT_ON_INK` in `motifs.mjs` names the three that draw
  over the motif itself, and everything else sits on the field. Getting this
  wrong is invisible in a diff — level 3's bricks alternated near-white with
  near-white and level 4's pendulum was paper on a near-white metronome, so both
  rendered as one flat shape. The test checks each accent against the right
  backdrop now.

**Level 9 is a forking path, not the chess knight the name suggests.** A knight
carries all its meaning in small curvature — a mane, a muzzle, an ear — which is
exactly what the 4-unit rule forbids; drawn to the rule it stops reading as a
horse. A branching route with the chosen arm marked says *strategy* directly, out
of shapes this size can hold.

## Changing one

Edit `data.mjs` for colour, `motifs.mjs` for what is inside, `badge.mjs` for
anything all fifteen share — then `npm run levels:badges` and look at
`_preview.mjs`. The small columns are the point: a motif that only works at 128px
works nowhere a reader spends time, and that is very hard to see while drawing one
at 512.

`src/lib/level-badge.test.ts` re-renders and compares against `public/levels/`, so
a hand-edit to a shipped SVG fails the build rather than quietly diverging from
the generator. (`scripts/mascot/build.mjs` has claimed such a test in its header
for a long time; that one does not exist, and its SVGs have been hand-editable
ever since.)
