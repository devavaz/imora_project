# docs/

The architecture notes `CLAUDE.md` indexes. Open the one your task touches;
none of them needs to be read to work on an unrelated area.

Most of this was one 1,942-line `CLAUDE.md`, loaded in full at the start of
every session. The text moved here **verbatim** — the split was about what gets
read, not about what is true.

| Document | Scope |
|---|---|
| [`architecture.md`](architecture.md) | The one-page overview: runtime, module boundaries, what `src/lib/db` is and is not. Start here if you are new. |
| [`content-architecture.md`](content-architecture.md) | Where every authored corpus lives, the `server-only` loader rule, the registry-of-`import()`s pattern, the barrel-size budget. |
| [`cambridge-pipeline.md`](cambridge-pipeline.md) | Book PDF → shipped test: OCR, key verification, content verification, the shipped-corpus audit. |
| [`exams.md`](exams.md) | The Cambridge JSON flow, `types.ts`, the universal question renderer, the two exam shells and `CdExamShell`'s measurements. |
| [`drills.md`](drills.md) | Drill authoring end to end: layout variety, map and diagram pictures, answer-key balance, the Neon reading corpus, pacing, review. |
| [`listening-and-podcast.md`](listening-and-podcast.md) | BBC and VOA sync, and the one-file-per-episode catalogues behind both audio corpora. |
| [`writing-task1.md`](writing-task1.md) | Cited chart figures, invented maps, the ten chart forms, and why a chart's form and a process diagram's layout are teaching decisions. |
| [`courses-and-lessons.md`](courses-and-lessons.md) | `/courses` cover plates, internal and non-IELTS courses, `/grammar`'s three screens and the exercise ladder. |
| [`books.md`](books.md) | Books over `/courses`: the spine and chapter budget, citations into the drill corpus, the frozen snapshot, and why a worked example sits behind a disclosure. |
| [`career-and-admission.md`](career-and-admission.md) | `/job`, the cited universities corpus, `/majors`, and the ISCED-F code that joins them. |
| [`accounts-and-analytics.md`](accounts-and-analytics.md) | The product funnel, Pro gating, AI-grade quotas, invites, shared result cards, auth, XP and session recording. |
| [`ai-coach.md`](ai-coach.md) | The daily coach note: the student snapshot, how a note is checked against the student's own numbers, the voice, and what each costs. |
| [`runtime-and-reliability.md`](runtime-and-reliability.md) | Region and database co-location, pool and retry behaviour, error logging, content cache, rate limiting, the product store. |
| [`planner.md`](planner.md) | How `/planner` decides a day: minute budgets, the learn→apply→perform→review ladder, band-gap weighting, the picker, rehearsals, and what a regenerate preserves. |
| [`product-surfaces.md`](product-surfaces.md) | Two small surfaces with rules of their own: the planner canvas and `/news`. |
| [`mobile-ui-brief.md`](mobile-ui-brief.md) | The mobile layout brief — design intent, not architecture. |
| [`telegram-cron-external.txt`](telegram-cron-external.txt) | How the hourly reminder cron is scheduled off-platform (cron-job.org). |

Two indexes live beside the code they describe, not here:
[`content/README.md`](../content/README.md) states the content rules
themselves, and [`scripts/README.md`](../scripts/README.md) lists every script,
one folder per domain.
