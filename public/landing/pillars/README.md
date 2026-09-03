# Pillar art — the four objects on "One platform, four decisions"

Each card in `src/components/landing/pillars.tsx` bleeds one 3D object off its
bottom-right corner. The filenames below are wired into `PILLARS[].artSrc` and
are the whole contract — **drop a new PNG on top of the existing one and the
card picks it up.** No code change.

| File | Card | Card tint | Object | Status |
|---|---|---|---|---|
| `01-prepare.png` | 01 Prepare — the exam | `#e7effa` blue | Answer sheet, pencil, check badge | installed |
| `02-choose.png`  | 02 Choose — destinations | `#e5f2ea` green | Globe with three map pins | installed |
| `03-get-in.png`  | 03 Get in — application | `#f9f1e1` amber | Passport, wallet, approval stamp | installed |
| `04-work.png`    | 04 Work — careers | `#efeafa` violet | Laptop, job-listing card, rising steps | installed |

All four are installed. A missing file stays a supported state rather than a
bug — the image is decorative with an empty `alt`, so a failed load renders as
nothing rather than a broken-image glyph, and the card is laid out to read
correctly without an object. Never fill a gap with a placeholder while waiting
for art: an obvious hole is safer than a coloured orb someone forgets to
replace.

**Dev gotcha.** Next 16 caches optimized images in `.next/dev/cache/images`
(*not* `.next/cache/images`). Overwriting a PNG in place does not invalidate it
— the old art keeps serving from that cache and from the browser's own copy of
the identical `/_next/image` URL. After swapping any file:

```bash
rm -rf .next/dev/cache/images     # then hard-reload the page (cmd+shift+r)
```

## Specs

- **Transparent PNG**, square canvas, **1200 × 1200** (renders at 196px, so 2x
  covers every screen with room to spare).
- Subject fills ~80% of the canvas, roughly centred. The card crops the bottom
  and right edges — about a quarter of the image hangs outside and is clipped —
  so keep the part that identifies the object up and to the left.
- **No baked-in ground shadow and no matte.** The card applies its own
  `drop-shadow`, and a second one underneath reads as a sticker on a sticker.
- **No text, no numbers, no lettering** anywhere in the render. It would be too
  small to read, it cannot be translated, and every claim the object illustrates
  is already written beside it in the card.
- Keep the four at one scale and one camera angle. Four objects lit from four
  directions is the fastest way to make a considered row look like clip art.

## Prompts

**Cards 01, 02 and 03 are done and installed.** They came back as a glossy 3D
icon render — inflated rounded geometry, matte-plastic surfaces with soft
speculars, mostly white forms carrying one dominant accent hue, four-pointed
star sparkles off the upper-left — not the die-cut sticker style this file
originally briefed. That is fine; the three agree with each other, and matching
*them* is now the job. The block below describes what shipped, so card 04 lands
in the same set.

### Shared style block — paste above the subject

> Glossy 3D icon render. Inflated, rounded, chunky geometry with smooth
> matte-plastic surfaces and soft glossy highlights. Soft ambient shading, no
> cast shadow and no ground plane. Mostly white and off-white forms carrying
> one dominant accent colour. Single soft light from the upper left, the
> whole cluster tilted about 15 degrees and seen three-quarters from
> slightly above. Two or three small four-pointed star sparkles in the
> accent colour floating off the upper-left edge. Clean modern
> app-illustration style, not photorealistic. Fully transparent background
> with a real alpha channel. Square 1200x1200.

### Subject, as built

**`04-work.png` — careers** (card tint `#efeafa`, violet)

A hard hat and ladder would read as a building site. `/kasb` maps 800+ jobs and
this card's own diagram runs Frontend dev → Fullstack → Team lead, so the object
has to say *modern job listing*, not manual trade.

> Subject: a chunky open laptop with a job-listing card floating just above
> its screen, and three rising step blocks stacked behind it like a small
> staircase climbing to the right. The listing card shows a circular avatar
> in its top-left corner above a few short rounded bars. Palette: soft
> violets and white, `#9678dc` as the dominant accent, one bright
> mint-green highlight on the top step. Violet sparkles.

*Fallback if it comes back cluttered:* an employee ID badge on a lanyard leaning
against the laptop, same palette, same three steps behind. One shape instead of
three, and it survives being shrunk to 196px better.

### On the lettering

Cards 01–03 carry real words — "EXAM ANSWER SHEET", "PASSPORT",
"APPROVED". This file originally asked for none, and the reason still stands:
the landing page ships in Uzbek and English, and baked-in English cannot follow
the switch. It was let through because at the 196px these render at, the words
are texture rather than text — nobody reads them, and re-rolling three good
images to remove something invisible is not worth it. Card 04 shows what the
brief actually asked for: its listing panel uses abstract rounded bars and
carries no glyph at all. Two consequences to know about: never scale this art
up (a hero slot would make 01–03 legible and monolingual), and prefer 04's
approach if a card is ever regenerated.

### If ChatGPT hands back a white square

It will, at least once. Say **"regenerate with a genuinely transparent
background — the PNG must have an alpha channel, not a white fill"** and check
against a dark surface before saving. A white-filled square lands on a tinted
card as a visible grey box.

## Processing before install

Straight out of ChatGPT these are non-square and carry a faint halo of stray
colour flecks out to the file edge (alpha 1–24, invisible on screen but enough
to defeat a naive trim). All four were trimmed on an `alpha > 24` threshold, had
the sub-threshold halo cleared, then were centred on a transparent 1200x1200
canvas at a 3% margin.

The checkerboard splatter a PNG viewer shows around a transparent render is a
preview artifact, not pixels. Judge alpha by compositing over the card's own
tint before spending a regeneration on it.

Square matters: `pillars.tsx` passes `width={400} height={400}` to `next/image`,
so a non-square source gets squashed to the 1:1 aspect hint. Run any new art
through the same trim-and-square step.
