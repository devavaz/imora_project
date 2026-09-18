# Pillar art — superseded, kept for provenance

**Nothing loads these files.** `src/components/landing/pillars.tsx` drew one of
these renders on each card's bottom-right corner until the redesign that made
its five objects **inline SVG** — a paper stack, a mortarboard, a globe, a
faculty front and a case, each taking its card's accent as a prop. The reasons
are in that file's object-kit header; the short version is that a render cannot
be re-tinted (card 02 sat objectless for four commits waiting for a coral one),
that at the 211px a five-column card actually gets a 124px render covered the
right half of every row it landed beside, and that a drawn object ships with
nothing to build.

`scripts/media/build-landing-art.mjs` no longer has a slot for this folder, and
`.vercelignore` keeps both the masters and the WebP out of the deploy artifact.

## What is in here

| File | The card it used to sit on | Object |
|---|---|---|
| `01-prepare.png` | 01 · The exam | Answer sheet, pencil, check badge |
| `02-choose.png` | 03 · The country | Globe with map pins |
| `03-get-in.png` | 04 · The university | Passport, wallet, approval stamp |
| `04-work.png` | 05 · The job | Laptop, job profile card, rising chart |

There was never an `02-study.png`. Card 02 — the subject — is the gap that
never got filled, and the SVG mortarboard is what filled it.

They are still the right **style reference** for anything new in
`public/landing/features/`, which is the one render set the page still loads:
soft 3D, rounded, one hue per object, green reserved for the mark that means
*settled*, two or three sparkles off the upper-left, transparent background.
The inline SVG objects keep that vocabulary deliberately — a ground shadow, a
lit face over a darker edge, two sparkles — which is why the two sections still
read as one commission.

## If a pillar card ever takes a render again

Three things move in one commit: the slot goes back into
`scripts/media/build-landing-art.mjs`, the `.webp` line comes out of
`.vercelignore`, and `pillars.tsx` swaps that card's `Obj` for an `<img>` with
the failure handling `feature-grid.tsx` still carries (`onError`, plus a ref
check for a load that failed before React attached the handler).

---

**The rest of this file is the original brief, kept for provenance.** It was
written when the section was a one-card-at-a-time tab stepper and describes a
`CornerObject` component that no longer exists; where it disagrees with the
table above, the table above is right.


Each object-bearing card in `src/components/landing/pillars.tsx` used to bleed
one 3D object off its bottom-right corner, rendered by the (now removed)
`CornerObject` component. The filenames below were wired into each card's
`artSrc` / `artClass` and were the whole contract — drop a new PNG on top of
the existing one and the card would pick it up. No code change.

## The cards today, and why three files are being regenerated

The section used to be four cards — exam, destinations, admission, careers —
each with its own object, all four installed. A redesign made it five cards
(adding a major-choice card) and then settled on four again by merging the
destination and admission cards into one ("The country, and the way in"),
because choosing where to apply and getting in once you have are one
continuous decision, not two. The major and job cards also grew a second
`Figure` each (a map paired with a quiz), which the original single-diagram
card shape never had to plan for.

That leaves three of the four original objects not matching what their card
now says: the destination card's globe and the admission card's passport
both belong to a card that no longer exists on its own, and the job card's
copy now leads with a quiz the laptop-and-steps render never spoke to. The
exam card is untouched — same card, same claim, same object — so
`01-prepare.png` is not being redone.

| File | Card | Card tint | Object | Status |
|---|---|---|---|---|
| `01-prepare.png` | The exam, exactly | `#e7effa` blue | Answer sheet, pencil, check badge | installed, unchanged |
| `02-study.png` | The subject the degree is in (major) | `#fbe7e1` coral | Open book, graduation cap, three fanned subject tiles | **needed — card never had one** |
| `03-choose.png` | The country, and the way in (destination + admission, merged) | `#e5f2ea` sage | Globe with map pins, a passport leaning against it, a seal mid-air | **needed — regenerate, merges two retired objects** |
| `04-work.png` | The job the degree is for | `#efeafa` lilac | Laptop, job-listing card, a small compass dial | **needed — regenerate in place, same filename** |
| ~~`02-choose.png`~~ | *retired — was "destinations"* | — | Globe with three map pins | superseded by `03-choose.png`, left on disk |
| ~~`03-get-in.png`~~ | *retired — was "admission"* | — | Passport, wallet, approval stamp | superseded by `03-choose.png`, left on disk |

A missing file stays a supported state rather than a bug — the image is
decorative with an empty `alt`, so a failed load renders as nothing rather
than a broken-image glyph, and every card is laid out to read correctly
without its object. Right now that means the major and country cards show no
object at all, and the job card is still showing its old laptop-and-steps
render (harmless — still "a job" — until `04-work.png` is overwritten). Never
fill a gap with a placeholder while waiting for art: an obvious hole is safer
than a coloured orb someone forgets to replace.

The two retired files are left on disk rather than deleted — nothing
references them once `03-choose.png` lands, but deleting them is a separate,
deliberate call, not a side effect of this redesign.

**Dev gotcha.** Next 16 caches optimized images in `.next/dev/cache/images`
(*not* `.next/cache/images`). Overwriting a PNG in place does not invalidate it
— the old art keeps serving from that cache and from the browser's own copy of
the identical `/_next/image` URL. After swapping any file:

```bash
rm -rf .next/dev/cache/images     # then hard-reload the page (cmd+shift+r)
```

## Specs

- **Transparent PNG**, square canvas, **1200 × 1200** (`pillars.tsx` passes
  `width={800} height={800}` to `next/image`; the rendered size on the page is
  set per card by `artClass`, currently 76–92px since the four-cards-in-one-row
  redesign — down from 152–238px when each card was half or more of the page's
  width — a non-square source gets squashed to the 1:1 aspect hint regardless,
  so square matters even where the rendered box is small).
- Subject fills ~80% of the canvas, roughly centred. The card crops the bottom
  and right edges — about a quarter of the image hangs outside and is clipped —
  so keep the part that identifies the object up and to the left.
- **No baked-in ground shadow and no matte.** The card applies its own
  `drop-shadow`, and a second one underneath reads as a sticker on a sticker.
- **No text, no numbers, no lettering** anywhere in the render. It would be too
  small to read, it cannot be translated, and every claim the object illustrates
  is already written beside it in the card. (Cards 01–03 shipped with some
  anyway — see "On the lettering" below. Do not repeat that for the three
  being regenerated now.)
- Keep every object at one scale and one camera angle. Objects lit from
  different directions is the fastest way to make a considered row look like
  clip art — match the shared style block exactly, only the subject and the
  accent colour change per card.
- Do not resize an object to make room for anything else on the card. If a
  panel feels tight beside one, the fix is the panel's own layout
  (`panelPad`, the two-`Figure` split), never a smaller render.

## Prompts

**`01-prepare.png` is done, installed, and not being touched.** It came back
as a glossy 3D icon render — inflated rounded geometry, matte-plastic
surfaces with soft speculars, mostly white forms carrying one dominant accent
hue, four-pointed star sparkles off the upper-left — not the die-cut sticker
style this file originally briefed. That is fine; matching *it* is now the
job for every card after it, including the three below.

### Shared style block — paste above every subject

> Glossy 3D icon render. Inflated, rounded, chunky geometry with smooth
> matte-plastic surfaces and soft glossy highlights. Soft ambient shading, no
> cast shadow and no ground plane. Mostly white and off-white forms carrying
> one dominant accent colour. Single soft light from the upper left, the
> whole cluster tilted about 15 degrees and seen three-quarters from
> slightly above. Two or three small four-pointed star sparkles in the
> accent colour floating off the upper-left edge. Clean modern
> app-illustration style, not photorealistic. Fully transparent background
> with a real alpha channel. Square 1200x1200.

### `02-study.png` — the major card (coral, `#fbe7e1`)

Never a diploma or a mortarboard alone — the card's whole claim is *choosing
among many*, not graduating, and the diagram inside the same panel
(`MajorQuiz`) already draws three matched majors fanned out like cards dealt
from a hand. The object should make the same argument in three dimensions,
not a different one.

> Subject: an open book lying at a slight angle with a graduation cap
> balanced on its near corner, and three small rounded subject tiles fanned
> out just above the open pages like cards dealt from a hand — one tile
> marked with a tiny atom, one with a paintbrush, one with a coin, each a
> different soft accent hue against white. Palette: soft coral and white,
> `#e2795c` as the dominant accent on the cap and the book's spine, one
> small warm-gold highlight on the coin tile. Coral sparkles.

*Fallback if the fanned tiles come back muddy:* drop to two tiles instead of
three, spaced further apart. Legibility at 152px matters more than the count.

### `03-choose.png` — the country card (sage, `#e5f2ea`)

This is a merge, not a new idea: `02-choose.png`'s globe and `03-get-in.png`'s
passport are both good objects for cards that no longer exist on their own,
so the brief is to put them in one scene rather than invent a third concept.
No "APPROVED" lettering this time — card 04's abstract-bars approach is the
one to follow (see "On the lettering" below), so the stamp is a plain shape,
not a word.

> Subject: a globe with three small map pins, and an open passport booklet
> leaning against its base with a circular seal caught mid-air just above
> the passport's blank page. Palette: soft greens and white, `#5fa878` as
> the dominant accent on the globe's landmasses and the seal, one small gold
> highlight on the passport's cover emblem. Green sparkles.

*Fallback if the passport reads as flat:* prop it half-open against the
globe's base instead of leaning flush, so its spine catches a highlight.

### `04-work.png` — the job card (lilac, `#efeafa`), regenerated in place

The laptop and the job-listing card stay — the card is still "a job", not a
different concept — but the three rising steps are replaced with a small
compass dial, echoing `CareerQuiz`'s own Data↔Ideas needle the same way
`02-study.png`'s fanned tiles echo `MajorQuiz`'s fanned matches. This is the
one file where the *filename* does not change, so overwrite `04-work.png`
directly once the new render is ready — the card picks it up with no other
edit.

> Subject: a chunky open laptop with a job-listing card floating just above
> its screen — the card shows a small circular avatar above a few short
> rounded bars — and a small round compass dial floating beside the laptop,
> its needle pointing between two axis ticks. Palette: soft violets and
> white, `#9678dc` as the dominant accent, one bright mint-green highlight on
> the compass needle. Violet sparkles.

*Fallback if the compass reads as a clock:* drop the tick marks and leave
only the needle and the outer ring — a bare needle on a circle reads as
"direction", a needle between ticks can read as "time" at 238px.

### On the lettering

Cards 01–03 (the original set) carry real words — "EXAM ANSWER SHEET",
"PASSPORT", "APPROVED". This file originally asked for none, and the reason
still stands: the landing page ships in Uzbek and English, and baked-in
English cannot follow the switch. It was let through on the original three
because at 196px the words are texture rather than text — nobody reads
them — and re-rolling three good images to remove something invisible was
not worth it. The original `04-work.png` showed what the brief actually
asked for: its listing panel uses abstract rounded bars and carries no glyph
at all. All three prompts above follow that approach — abstract shapes, no
wording — and any future regeneration should too. Never scale this art up (a
hero slot would make the lettered ones legible and monolingual).

### If ChatGPT hands back a white square

It will, at least once. Say **"regenerate with a genuinely transparent
background — the PNG must have an alpha channel, not a white fill"** and check
against a dark surface before saving. A white-filled square lands on a tinted
card as a visible grey box.

## Processing before install

Straight out of ChatGPT these are non-square and carry a faint halo of stray
colour flecks out to the file edge (alpha 1–24, invisible on screen but enough
to defeat a naive trim). The original four were trimmed on an `alpha > 24`
threshold, had the sub-threshold halo cleared, then were centred on a
transparent 1200x1200 canvas at a 3% margin. Run every new render through the
same steps before it goes in this folder.

The checkerboard splatter a PNG viewer shows around a transparent render is a
preview artifact, not pixels. Judge alpha by compositing over the card's own
tint before spending a regeneration on it.
