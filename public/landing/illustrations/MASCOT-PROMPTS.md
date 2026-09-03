# Imo — mascot generation prompts

Prompts for generating the Imora mascot in ChatGPT (GPT image), to replace the
unDraw SVGs listed in `README.md`. `ILLUSTRATIONS` in
`src/components/landing/illustration.tsx` stays the authority for which slots
exist; this file only says what to draw for each.

## The two registers

The mascot ships in **two versions of the same character**, and mixing them is
the main way this goes wrong.

| | Calm register | Expressive register |
|---|---|---|
| Where | Landing page, exam surfaces | Mobile streaks, celebrations, rewards |
| Reads as | A study companion | A reward |
| Eyes | Small, composed | Large, bright |
| Mouth | Closed, subtle smile | Open, delighted |
| Blush, confetti, motion marks | Never | Yes |

The buyer is a 17–25 year old paying for IELTS prep. On the landing page a
cute mascot costs credibility, so everything there is calm. Cuteness is earned
in the app, at the moment the user has just done something.

**Size discipline:** on the landing page the mascot is spot art beside the copy,
never the largest element in a section. If it is the biggest thing on screen the
page reads as a game.

## Format — applies to every prompt

- **Transparent PNG, real alpha channel, 1024×1024, square.** ChatGPT fails
  alpha maybe one time in three. If it returns white or paints a checkerboard
  into the pixels, regenerate — don't key it out, that eats the soft gradient
  edges.
- **No text, ever.** No letters, digits, labels, watermarks. This includes band
  scores and calendar dates — render those in HTML beside the mascot. Image
  models cannot spell and will not be talked out of trying.
- **No SVG.** ChatGPT cannot output real vector. `Illustration` renders through
  a plain `<img>`, so a `.png` drops into the same slot by flipping that slot's
  `ext` to `"png"` in the manifest. Vectorise afterwards (vectorizer.ai) only if
  the SVG matters.
- **No baked shadow, no ground plane, no background objects.**

## Slot sizes — what survives

`RowSpot` renders at **104px tall, 150px wide max**. At that size fine detail
turns to mush, so every row-spot prompt below is deliberately chunky: one prop,
one gesture, nothing small. The CTA piece renders larger and can carry more.

---

## Workflow — one image at a time

Generate one image per message rather than a multi-pose sheet: sheets share a
canvas, so a bad crest on one figure means regenerating all of them, and the
figures come out at inconsistent sizes.

1. Run the **single-image prompt** below with the app icon attached. That first
   result is the master.
2. Save it as `imo-master.png`.
3. For every image after, paste the same block with the opening paragraph
   swapped for the reference wording and **only the `POSE:` line changed**.
   Attach `imo-master.png` instead of the icon.

Keeping the rest of the block byte-identical is what holds the character
together across separate generations. If the crest starts mutating anyway,
re-attach the master and try again rather than correcting in place.

## Step 1 — the single-image prompt (master)

Attach the app icon.

```
Attached is the app icon for "Imora", an English/IELTS exam-prep platform for
university-bound adults. Generate ONE image: a single mascot character, front
view, standing.

CHARACTER — "Imo":
- A soft, rounded creature. Plump squircle body, head and body merged into one
  shape. Proportions about 1 : 1.3 width to height — rounded, but not a ball.
- CREST (the signature feature): the white wavy "M" from the attached logo sits
  on top of the head. Two clear rounded peaks with a deep pointed V valley
  between them. Crisp, smooth, solid edges — no drips, no blobs running down the
  head, no fluffy or textured surface. It sits ON the head as a distinct wave
  shape, not poured over it. It must still read as the logo at 64px.
- Face: small, simple, composed eyes — calm almond or clean dot eyes, at most one
  tiny highlight each. Attentive and intelligent. A closed, subtle smile.
- No cheek blush. No eyebrows. No nose. No teeth.
- Simple mitten hands, no fingers. Small stubby feet.

POSE: standing at ease, arms relaxed at its sides, facing slightly right.
Composed and settled.

STYLE:
- Soft flat vector with smooth subtle gradients and gentle shading. Matte and
  premium — the register of Headspace or Linear.
- NOT a glossy plastic toy, NOT a 3D render, NOT a children's cartoon, NOT
  Duolingo. No texture, no grain, no hand-drawn wobble.
- No anime motion marks, hearts, exclamation bursts, sparkles or confetti.
- This is a study companion for adults, not a toy. Friendly, never cute-for-kids.

PALETTE — use only these:
  body gradient  #8FCE07 (top) -> #6DB802 (mid) -> #5CAD02 (bottom)
  crest / white  #FFFFFF
  eyes           #14261B
  accent         #FF6B6B (coral, sparingly)
  neutral        #F7FBF3 (paper / props)

OUTPUT:
- One character only. Centred, full body, roughly 10% empty margin on all sides.
- Transparent background PNG with a real alpha channel — no white box, no
  checkerboard pattern drawn into the pixels, no drop shadow, no ground shadow,
  no background objects.
- Square 1024 x 1024.
- No text, no letters, no numbers, no logo, no watermark anywhere in the image.
```

If it comes back on white:
`Regenerate as a PNG with a true transparent alpha-channel background — no white or checkered backdrop.`

## Step 2 — every image after the master

Attach `imo-master.png`, paste the same block, replace the opening paragraph
with:

```
Attached is the master reference for the mascot "Imo". Generate ONE image of
this exact character — same crest shape, same colours, same proportions, same
calm expression. Do not redesign.
```

…and swap **only** the `POSE:` line for one from the slot list below. Everything
else stays as written.

## Appendix — full character sheet (optional)

Only if a multi-pose sheet is wanted for a style guide rather than for shipping
assets. Attach the app icon.


Attach the app icon to the message.

```
Attached is the app icon for "Imora", an English/IELTS exam-prep platform for
university-bound adults. Design an original mascot derived from this mark.

CHARACTER — name "Imo":
- A soft, rounded creature. Body is a plump squircle, head and body merged into
  one shape. Proportions about 1 : 1.3 width to height — rounded, but not a
  perfect ball.
- SIGNATURE FEATURE: the white wavy "M" from the logo sits on the head as a
  crest. Two clear rounded peaks with a deep pointed V valley between them.
  Crisp, smooth, solid edges — no drips, no blobs running down the head, no
  fluffy or textured surface. It sits ON the head as a distinct wave shape, not
  poured over it. Recognisable as the logo at 64px. This is the character's
  identity; identical in every drawing.
- Face: small, simple, composed eyes — calm almond or clean dot eyes, with at
  most one tiny highlight. Attentive and intelligent. A closed, subtle smile.
- No cheek blush. No eyebrows. No nose.
- Simple mitten hands, no fingers. Small stubby feet.

STYLE:
- Soft flat vector with smooth subtle gradients and gentle shading. Matte and
  premium — the register of Headspace or Linear.
- NOT a glossy plastic toy, NOT a 3D render, NOT a children's cartoon, NOT
  Duolingo. No texture, no grain, no hand-drawn wobble.
- No anime motion marks, hearts or exclamation bursts anywhere.

PALETTE — use only these:
  body gradient  #8FCE07 (top) -> #6DB802 (mid) -> #5CAD02 (bottom)
  crest / white  #FFFFFF
  eyes           #14261B
  accent         #FF6B6B (coral, sparingly)
  neutral        #F7FBF3 (paper / props)

OUTPUT:
- One character sheet on a single image: front view, 3/4 view, side view, plus a
  small expression row (calm, focused, quietly pleased, thinking). The crest
  stays clearly readable in profile — one peak in front, one behind, the V still
  visible.
- Transparent background PNG with a real alpha channel — no white box, no
  checkerboard drawn into the pixels, no drop shadow, no ground shadow.
- Square 1024 x 1024. No text, no letters, no numbers, no logo, no watermark.
```

If it comes back on white:
`Regenerate as a PNG with a true transparent alpha-channel background — no white or checkered backdrop.`

### Locking a master from the sheet

Drift starts around the sixth image, so pin a reference before generating poses.

```
Now render ONLY the front view, alone, centred, at maximum detail.
Transparent background PNG, real alpha channel, 1024x1024, no shadow, no text.
This is the master reference.
```

Save as `imo-master.png`. **Attach it to every pose prompt below**, prefixed with:

```
Match this exact character — same crest shape, same colours, same proportions,
same calm expression. Do not redesign.
```

### Sheet footer

Append to every pose prompt:

```
Same character, same palette, same style as the master — do not redesign.
Full body, centred, facing slightly right, ~10% empty margin on all sides.
Calm and composed: small eyes, closed subtle smile, no blush, no confetti, no
motion marks.
Transparent background PNG, real alpha channel, no shadow, no ground plane,
no background objects. Square 1024x1024. No text, no numbers, no letters
anywhere.
```

---

## Live slots — calm register

These six are wired in `ILLUSTRATIONS` today. Each block is a drop-in
replacement for the `POSE:` line in the Step 1 prompt — nothing else changes.

### `cta-graduation.png` — closing CTA — **LANDED 2026-09-03**

Shipping art is a **three-figure sheet**, not the single pose below: two capped
mascots standing and one mid-jump with its cap tossed above it. It is the one
deliberate exception to the one-image-at-a-time rule at the top of this file —
the CTA box is landscape, so three figures across fill it where one leaves two
thirds of the width empty.

It also sits between the two registers rather than strictly in the calm one
(open mouths, a jump). That is defensible *here* and nowhere else on the page:
it is the last thing before the sign-up button, where the page has stopped
arguing and is asking. Keep the row spots calm.

Regenerate from this if it needs replacing:
```
POSE: three mascots in one row on a transparent canvas. Left and centre stand
calmly, each wearing a simple graduation cap. Right one is mid-jump, arms up,
its cap tossed loose in the air above it. Same character, same scale, same
lighting across all three — this is one sheet, not three crops.
```

Superseded single-figure pose, kept in case the box goes upright again:
```
POSE: standing calmly, holding a rolled diploma tied with a thin coral #FF6B6B
ribbon at its side. A simple black graduation cap rests on the head, tilted back
so both crest peaks stay fully visible in front of it. Quietly proud, settled —
not celebrating, not arms-up.
```

### `row-band-score.png` — "A band score, with the reasons"
```
POSE: holding a clean white rounded card in front of its chest. The card shows
one simple ascending 3-bar chart in brand green — nothing else, no digits, no
words, no star. Looking down at it, attentive. Chunky shapes only; this renders
at 104px tall.
```

### `row-reading-trace.png` — "Every answer traces back to a line"
```
POSE: holding an open white book, one mitten hand flat on the page as if marking
a line. Pages are blank — no writing, no squiggles that could read as text. Eyes
down, focused and still.
```

### `row-listening.png` — "Nothing goes by too fast"
```
POSE: wearing white over-ear headphones, band tucked behind the crest so both
peaks stay clear. Eyes calm and half-closed, listening. Two simple curved sound
waves in brand green beside one ear cup — two only, more vanish at small size.
```

### `row-planner.png` — "A plan that moves when you do"
```
POSE: standing beside a white rounded calendar panel about its own height. The
calendar is a plain grid of empty rounded squares — no numbers — with three
squares filled brand green and marked with white checkmarks. One hand rests on
the panel, composed.
```

### `row-streak.png` — "The hard part is showing up daily"
```
POSE: standing steady, feet planted, a small clean flame in coral #FF6B6B
floating just above the crest. Quiet determination — no jumping, no arms up, no
confetti. This row is about persistence, not celebration.
```

### `hero-mascot.png` — optional hero spot
```
POSE: standing at ease, one hand raised in a small calm greeting, a plain white
rounded speech bubble floating beside its head. The bubble is EMPTY — no text
inside. Composed and welcoming, not excited.
```

## Dormant slots

`step-daily-plan`, `step-marked` and `step-mock-test` are on disk but **not in
the manifest** — they belonged to the "Three months, one loop" section, removed
2026-08-12. Generate these only if that section returns.

```
step-daily-plan: Imo holding a white clipboard with a short checklist of blank
rounded lines — the first two ticked with green checkmarks, no text — and a
pencil in the other hand. Organised, unhurried.

step-marked: Imo beside a floating white sheet with three blank lines; a green
checkmark and one small coral correction mark over the sheet. Imo gestures
toward it, matter-of-fact.

step-mock-test: Imo seated at a small white desk with a blank sheet and pencil,
a plain round white clock behind it — blank face, two hands, no numbers.
Focused, brows slightly lowered.
```

---

## Mobile — expressive register

Only for moments the user has just earned. Never on the landing page.

Same master character, with the constraints lifted:

```
Match this exact character, but for a mobile celebration moment. Here you MAY
add: large bright eyes with highlights, an open happy mouth, cheek blush, arms
raised, small confetti in brand green and coral #FF6B6B.
Keep the crest, the palette and the proportions identical.
Transparent background PNG, real alpha channel, 1024x1024, no text.

Poses, one image each:
1. Arms up mid-hop, confetti — lesson complete.
2. Holding a flame above its head, delighted — streak extended.
3. Sleeping, eyes as two closed arcs — streak at risk / idle state.
4. Peeking in from the edge of frame, one hand waving — empty state.
```

---

## Notes

- A missing file stays safe: `Illustration` renders nothing and the slot
  collapses (`empty:hidden`), so a section loses decoration but never layout or
  meaning. Mascot PNGs can land one at a time.
- Replacing an unDraw SVG means flipping that slot's `ext` in `ILLUSTRATIONS`
  and updating the `README.md` table, which still documents the unDraw sources.
- Trim, resize to 1200px and quantise before committing — the exact commands are
  in `README.md` under "Sizing the mascot PNGs". A raw ChatGPT render is ~500KB
  and nothing on this path optimises it for you.
- Generate in a single ChatGPT thread and re-attach `imo-master.png` each time.
  When the crest starts mutating — usually around the sixth image — start a
  fresh thread from the master rather than correcting in place.
