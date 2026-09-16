# Habit-card art — the three cells on "What gets you back tomorrow"


> **The master is what this briefs; the page renders the `.webp` beside it.**
> Draw the PNG to the spec below, then run `npm run media:landing-art` — it
> writes the pre-sized WebP the component actually loads (384px wide, 3x the
> 122px the card draws) and leaves the master alone. The masters are kept in
> the repo and excluded from the deploy artifact by `.vercelignore`: all nine
> across both sections are 2.3MB of source to paint 181KB of objects.

Each cell in `src/components/landing/habit.tsx` rests one transparent render
against the right edge of its body. The filenames below are wired into
`CELLS[].artSrc` and are the whole contract — **drop a PNG on the path, run
`npm run media:landing-art`, and the cell picks it up.** No code change. A
missing file drops the object and the cell's drawn stage stands alone, so the
three can land one at a time.

| File | Cell | Hue | Object |
|---|---|---|---|
| `01-streak.png` | A streak you can defend | sage `#eff7f1` | Calendar, check badge, ice cube |
| `02-xp.png` | XP that has to be earned | lilac `#f6f3fd` | Level shield with a star, three discs |
| `03-telegram.png` | The nudge lands in Telegram | sky `#f1f6fc` | Phone, chat bubble, paper plane, clock |

## Where the object sits

**Bottom-right corner, cropped on two edges** — the same as `feature-grid.tsx`
and Pillars. The two-edge crop is the whole difference between an object
*resting* on a card and one *stuck onto* it: crop only the right edge and you
cut a vertical slice out of the middle of the object, which reads as a
rendering fault. A first pass floated them mid-body against the right edge and
looked exactly like a PNG dropped on the side of a card.

The corner is occupied, though, which is why this took more than a coordinate.
A cell ends in its `.src` line, whose whole job is to state the mechanic as a
rule somebody can hold us to, and an object on the corner hid "a freeze bridges
up to" and "drill 5 xp". The line carries `md:pr-[100px]`: padding is inside
the border box, so the **text** wraps clear of the object while the **rule**
still runs the full width — which is what keeps the three rules on one line
across the row. The body copy above is held to `max-w-[30ch]` for the same
reason.

Crop depth is not shared. `01` and `02` are wide objects whose subject survives
losing a corner; `03` is read down its length, and at its neighbours' crop it
lost the screen and the clock and came back an anonymous blue shape.

The object goes on the **body, never on the stage** — the rule
`feature-grid.tsx` learned the expensive way, and it binds harder here: the
reminder cell's object is a phone with a chat bubble and its drawing is a chat
window. The same picture twice reads as a bug, not as depth.

`overflow-hidden` is on the *cell*, not on the sheet. The three cells are grid
children of one card, so an object hanging off cell one's right edge would land
in cell two.

## Specs

- **Transparent PNG with a real alpha channel**, square, **1200 × 1200** — the
  pillars canvas, not the feature grid's landscape 1536 × 1024. `habit.tsx`
  passes `width={1200} height={1200}`, so a non-square source is squashed to
  1:1.
- The cell stages are **tinted**, unlike the feature grid's white ones, so a
  white-filled square lands as a visible grey box rather than merely looking
  flat. Check any new art against its hue before installing it.
- Objects render at 112–128 CSS px, about a third narrower than a feature
  card's, because a cell stage is 164px tall against that grid's 268.
- No baked-in ground shadow, no matte. The component applies its own
  `drop-shadow`.
- **No text, no numbers, no lettering.** The page ships in Uzbek and English
  and baked-in English cannot follow the switch. Labelled surfaces are plain
  rounded bars — the chat bubble in `03` is the worked example.

## Style block — paste above the subject

> Glossy 3D icon render. Inflated, rounded, chunky geometry with smooth
> matte-plastic surfaces and soft glossy highlights. Soft ambient shading, no
> cast shadow and no ground plane. Mostly white and off-white forms carrying
> one dominant accent colour. Single soft light from the upper left, the whole
> cluster tilted about 15 degrees and seen three-quarters from slightly above.
> Two or three small four-pointed star sparkles in the accent colour floating
> off the upper-left edge. Clean modern app-illustration style, not
> photorealistic. Fully transparent background with a real alpha channel.
> Square 1200x1200.

Accents, one per cell: `#6db802` green, `#5b4a9c` violet, `#2f6296` blue.

Two subject notes worth keeping. The streak object's ice cube is the **only**
blue thing in that render — in the product the freeze count deliberately wears
the freeze's colour and not the streak's. And `03` must never carry the
Telegram logo or wordmark; a generic paper plane says "message sent" without
borrowing a trademark.

## Processing before install

```bash
magick in.png -alpha set -fuzz 10% -trim +repage \
  -resize 1164x1164 -background none -gravity center -extent 1200x1200 out.png
pngquant --quality=80-95 --force --output out.png out.png
```

**`-fuzz` on the trim, never a threshold on the alpha channel.** The renders
arrive with a faint halo of stray flecks (alpha 1–24) out to the file edge,
invisible on screen and enough to defeat a naive trim. `-fuzz` makes the trim
ignore them. Clearing them with `-channel A -black-threshold` instead wiped the
alpha the art lives in — mean alpha fell from 0.43 to 0.001 and the colour
count from 115,000 to 18, and all three installed as faint white ghosts that
still looked like *files* in every listing.

So check the numbers, not the listing:

```bash
magick out.png -format "mean-alpha=%[fx:mean.a] colors=%k %wx%h\n" info:
# want mean-alpha ~0.4-0.6 and 1200x1200. ~0.001 means the alpha was destroyed.
```

**Dev gotcha.** Next 16 caches optimized images in `.next/dev/cache/images`
(*not* `.next/cache/images`). Overwriting a PNG in place does not invalidate
it. After swapping any file: `rm -rf .next/dev/cache/images`, then hard-reload.
