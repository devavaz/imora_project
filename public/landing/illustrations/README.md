# Landing illustrations

unDraw SVGs. `ILLUSTRATIONS` in `src/components/landing/illustration.tsx` is the
authority; this table is a convenience copy.

Every file ships recoloured: unDraw's accent is `#6c63ff`, swapped to the brand
green `#2ecc71`. That string swap is exactly what unDraw's own colour picker
does, so it is equivalent to picking the brand green on the site. Do the same
when replacing one.

## Section pieces

| File | unDraw | Used by |
|---|---|---|
| `cta-graduation.svg` | [Graduation](https://undraw.co/illustration/graduation_u7uc) | Closing CTA |

`step-mock-test.svg`, `step-marked.svg` and `step-daily-plan.svg` are still on
disk but **unused** — they belonged to the "Three months, one loop" section,
removed 2026-08-12. Delete them if that section doesn't come back.

## Feature-row spots (`RowSpot`, 104px tall)

| File | unDraw | Row |
|---|---|---|
| `row-band-score.svg` | [Reading Notes](https://undraw.co/illustration/reading-notes_dg9z) | A band score, with the reasons |
| `row-reading-trace.svg` | [Reading book](https://undraw.co/illustration/reading-book_qe4h) | Every answer traces back to a line |
| `row-listening.svg` | [Music](https://undraw.co/illustration/music_3vas) | Nothing goes by too fast |
| `row-planner.svg` | [Calendar](https://undraw.co/illustration/calendar_8r6s) | A plan that moves when you do |
| `row-streak.svg` | [Celebration](https://undraw.co/illustration/celebration_wtm8) | The hard part is showing up daily |

## Notes

unDraw's licence permits commercial use with **no attribution**. It also
restricts automated/scripted downloading — these came through the site's own
download button, not by scraping the CDN. Don't add a script that pulls them.

Several slugs that turn up in search results are dead (`feedback_tmp7`,
`exams_d2tf`, `goals_0pov`, `time-management_fedt`, `podcast-audience_nkzj` all
404). Check a slug returns 200 before wiring it up.

A missing file is safe: `Illustration` renders nothing and the slot collapses
(`empty:hidden`), so a section loses decoration but never layout or meaning.
