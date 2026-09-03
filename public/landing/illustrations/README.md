# Landing illustrations

unDraw SVGs, being replaced slot by slot with Imo mascot PNGs — see
[`MASCOT-PROMPTS.md`](./MASCOT-PROMPTS.md) for the generation prompts and the
calm/expressive split that keeps the landing page from reading as a kids' app.

`ILLUSTRATIONS` in `src/components/landing/illustration.tsx` is the authority
for both the filename **and the extension** (`ext`); the tables below are a
convenience copy. A slot on the mascot is `.png`, a slot still on unDraw is
`.svg`, and switching one over is that one field plus the file.

Every file ships recoloured: unDraw's accent is `#6c63ff`, swapped to the brand
green `#6db802`. That string swap is exactly what unDraw's own colour picker
does, so it is equivalent to picking the brand green on the site. Do the same
when replacing one.

## Section pieces

| File | Source | Used by |
|---|---|---|
| `cta-graduation.png` | **Imo mascot** — graduation trio, 1200x679 | Closing CTA ("Your test date isn't moving") |

`cta-graduation.svg` (unDraw [Graduation](https://undraw.co/illustration/graduation_u7uc))
is the piece the mascot replaced. It is still on disk and now unused — nothing
reads it once `ext` says `png`.

`step-mock-test.svg`, `step-marked.svg` and `step-daily-plan.svg` are also on
disk and **unused** — they belonged to the "Three months, one loop" section,
removed 2026-08-12. Delete them if that section doesn't come back.

### Sizing the mascot PNGs

ChatGPT returns 1024-1536px on the long edge with a ring of empty alpha around
the figures. Trim it, resize, and quantise. These do not pass through
`next/image` (see the component's header comment), so nothing shrinks them
after the fact and the file you commit is the file every visitor downloads.

**Two target sizes, because the slots differ by 4x:**

| Slot | Largest draw | Resize long edge to | Lands around |
|---|---|---|---|
| `cta-graduation` | 440px wide | **1200px** | ~130KB |
| `row-*` spots | 152px tall (Showcase panel), 104px (RowSpot) | **600px** | 50–80KB |

Do not put a row spot at 1200 — it is 4x more pixels than the largest box that
ever draws it, on a page where five of them load at once.

**Do not pad a row spot to square.** `Illustration` renders through a plain
`<img>` with `object-contain` and `RowSpot` normalises by *height*, so native
aspect is correct and padding just shrinks the figure inside its box. (Square
matters for the pillar card art, which is a different system — that goes
through `next/image` with a 1:1 aspect hint.)

Trim on an `alpha > 24` threshold rather than `> 0`: these renders carry a faint
halo of stray colour flecks out to the file edge, invisible on screen but enough
to defeat a naive trim and leave a border of dead pixels.

```sh
# CTA slot
magick in.png -trim +repage -resize 1200x -strip /tmp/trim.png
pngquant --quality=70-92 --speed 1 --output cta-graduation.png /tmp/trim.png

# row-* spot
magick in.png -trim +repage -resize 600x -strip /tmp/trim.png
pngquant --quality=70-92 --speed 1 --output row-listening.png /tmp/trim.png
```

Check the result on the tray tint, not on white — ChatGPT sometimes leaves a
dark fringe in the alpha that only shows against a colour:
`magick cta-graduation.png -background "#eef4ef" -flatten /tmp/check.png`.

## Feature-row spots (`RowSpot`, 104px tall)

All five migrated from unDraw to Imo renders on 2026-09-03. The `.svg` files are
still on disk and no longer referenced — the manifest's `ext` decides. They also
feed the `Showcase` tab panels, which read the same slots.

| File | Imo pose | Row / tab |
|---|---|---|
| `row-band-score.png` | marked report card, pen | A band score, with the reasons |
| `row-reading-trace.png` | magnifying glass, fan of cards | Every answer traces back to a line |
| `row-listening.png` | headphones, music notes | Nothing goes by too fast |
| `row-planner.png` | at a desk, monitor and stopwatch | A plan that moves when you do |
| `row-streak.png` | over a stack of question cards | The hard part is showing up daily |

**Two of these carry baked text and need re-rolling.** `row-band-score` shows
"100" and "A+" — IELTS is banded 0–9, so an A+ report card is wrong for the
product, not merely off-style — and `row-planner` shows "24:35" on its
stopwatch. `MASCOT-PROMPTS.md` forbids lettering for exactly these reasons:
image models cannot spell, and the page ships in two languages. Regenerate with
the card and the clock face blank and render the numbers in HTML beside the
mascot.

The delivered set is also the **expressive** register (large eyes, open mouth,
motion marks), not the calm register `MASCOT-PROMPTS.md` specifies for the
landing page. That was a deliberate change of direction; the prompts file has
not been updated to match, so read it with that in mind.
| `row-destinations.svg` | **not picked** — a map, a passport or a departures board | Half a band is a different country |
| `row-career.svg` | **not picked** — a career ladder, an office or an interview | Pick the job first, then the degree |

The last two slots are wired up and empty. Both rows render correctly without
them (see the note at the bottom); drop a recoloured SVG in under exactly those
filenames and the spots appear with no code change. No slug is named because of
the dead-slug problem below — pick one that returns 200 and record it here.

## Notes

unDraw's licence permits commercial use with **no attribution**. It also
restricts automated/scripted downloading — these came through the site's own
download button, not by scraping the CDN. Don't add a script that pulls them.

Several slugs that turn up in search results are dead (`feedback_tmp7`,
`exams_d2tf`, `goals_0pov`, `time-management_fedt`, `podcast-audience_nkzj` all
404). Check a slug returns 200 before wiring it up.

A missing file is safe: `Illustration` renders nothing and the slot collapses
(`empty:hidden`), so a section loses decoration but never layout or meaning.
