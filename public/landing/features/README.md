# Feature-card art — the six stages on "Everything under one login"


> **The master is what this briefs; the page renders the `.webp` beside it.**
> Draw the PNG to the spec below, then run `npm run media:landing-art` — it
> writes the pre-sized WebP the component actually loads (512px wide, 3x the
> 168px the card draws) and leaves the master alone. The masters are kept in
> the repo and excluded from the deploy artifact by `.vercelignore`: all nine
> across both sections are 2.3MB of source to paint 181KB of objects.

Each card in `src/components/landing/feature-grid.tsx` shows one transparent
render in its top frame. The filenames below are wired into `FEATURES[].artSrc`
and are the whole contract — **drop a PNG on the path, run
`npm run media:landing-art`, and the card picks it up.** No code change. Until
a file exists the card draws its own stage in HTML/SVG, so the six can land one
at a time.

| File | Card | Subject |
|---|---|---|
| `01-exams.png` | Mock Exams | The computer-delivered exam screen |
| `02-drills.png` | Question Drills | A site plan with lettered pins |
| `03-marking.png` | Writing & Speaking Marking | A marked essay with a band gauge |
| `04-library.png` | Grammar & Vocabulary | A road of lessons, part walked |
| `05-admission.png` | Admission Center | An application file with the gate met |
| `06-careers.png` | Career Map | A map of jobs with one route drawn on it |

## Specs

- **Transparent PNG with a real alpha channel**, landscape, **1536 × 1024**
  (the ChatGPT image generator's landscape size). The frame is ~370 × 268 on
  desktop and the image is fitted inside it with padding, so nothing is
  cropped — compose the whole object inside the canvas with ~6% margin.
- No baked-in ground shadow, no matte, no background. The card is white.
- No legible words. Labelled surfaces are plain rounded bars. A number or a
  letter is fine where the object *is* the number (a band score, a plan pin).
- One style, one camera, one light across all six: generate them in one
  session, re-attaching the first result as the reference for the rest.

The prompts are in the chat brief that produced this file; the style block
matches `/landing/pillars/`, which is now a superseded folder — Pillars draws
its objects as inline SVG and those renders are kept for provenance only. They
are still the right style reference for a *new* card here; they are no longer
a live set to match.

**Dev gotcha.** Next caches optimized images in `.next/dev/cache/images`.
After swapping a file: `rm -rf .next/dev/cache/images`, then hard-reload.

## Sizing before committing

```bash
magick in.png -trim +repage -resize 1536x1024 \
  -background none -gravity center -extent 1536x1024 out.png
pngquant --quality=65-88 --force --output out.png out.png
```
