# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Communication

- Default to plain language. Explain **what changed and what it means for
  users** in 3-5 short sentences with no jargon, then offer the technical
  detail only if asked.

## Commands

```bash
npm run dev          # start Next.js dev server (localhost:3000)
npm run build        # production build
npm run typecheck    # tsc --noEmit (run before every PR)
npm run lint         # eslint
npm run test         # vitest watch mode
npm run test:run     # vitest single run (CI)
npx vitest run src/lib/scoring.test.ts   # single test file
```

## Where the detail lives

This file is the map. Every section below was moved **verbatim** into a
document under `docs/`, so nothing was lost and nothing was summarised — open
the one your task touches instead of reading all of it. The split exists
because this file is loaded in full at the start of every session, and it had
grown to 1,942 lines.

Start at [`docs/README.md`](docs/README.md) if you do not know which one you
want; [`docs/architecture.md`](docs/architecture.md) is the one-page overview.

| Document | Open it when you are touching |
|---|---|
| [`docs/content-architecture.md`](docs/content-architecture.md) | Any authored corpus: where a content type lives, the `server-only` loader rule, the registry-of-`import()`s pattern, the barrel-size budget |
| [`docs/cambridge-pipeline.md`](docs/cambridge-pipeline.md) | Importing a book: `cambridge:ocr`, `verify-keys`, `verify-content`, `audit` |
| [`docs/exams.md`](docs/exams.md) | The Cambridge JSON flow, `types.ts`, the universal question renderer, the two exam shells, `CdExamShell` measurements |
| [`docs/drills.md`](docs/drills.md) | Authoring or validating a drill: layout variety, map/diagram pictures, answer-key balance, the Neon reading corpus, pacing, review |
| [`docs/listening-and-podcast.md`](docs/listening-and-podcast.md) | BBC / VOA sync and the one-file-per-episode catalogues |
| [`docs/writing-task1.md`](docs/writing-task1.md) | Task 1 charts, cited figures, the ten chart forms, invented maps, process-diagram layouts |
| [`docs/courses-and-lessons.md`](docs/courses-and-lessons.md) | `/courses` covers, internal and non-IELTS courses, `/grammar` lessons and the exercise ladder, the Varaq Writing book at `/courses/ielts-writing` |
| [`docs/books.md`](docs/books.md) | A book rather than fifteen articles: the spine, chapter budget, citations into the drill corpus, the frozen snapshot and `books:pull` / `books:validate` |
| [`docs/career-and-admission.md`](docs/career-and-admission.md) | `/job`, the cited universities corpus, `/majors` and the ISCED-F join |
| [`docs/accounts-and-analytics.md`](docs/accounts-and-analytics.md) | Analytics events, Pro gating, AI-grade quotas, invites, shared result cards, auth, XP and session recording |
| [`docs/gemini.md`](docs/gemini.md) | The Gemini thinking-off helper every grader calls |
| [`docs/runtime-and-reliability.md`](docs/runtime-and-reliability.md) | Region and database, pool and retry behaviour, error logging, content cache, rate limiting |
| [`docs/planner.md`](docs/planner.md) | The study plan behind `/planner`: how a day is built, the minute budget, band-gap weighting, the item picker, rehearsals, and what a regenerate keeps |
| [`docs/product-surfaces.md`](docs/product-surfaces.md) | The day planner ("Today" panel) and `/news` |

Two documents predate this split and are still the first thing to read for
their area: [`content/README.md`](content/README.md) (the content rules
themselves) and [`scripts/README.md`](scripts/README.md) (every script, one
folder per domain). Folder-level agent contracts live beside the code —
`scripts/cambridge/AGENT.md`, `scripts/courses/AGENT.md`,
`scripts/kasb/AGENT.md`, `scripts/admission/AGENT.md`, `scripts/tts/AGENT.md`,
`scripts/writing/AGENT.md`.

## Repository layout

```
src/app/        Next.js App Router — one folder per route
src/components/ shared UI; src/lib/ pure logic + server helpers
src/data/       authored corpora read by the app (Cambridge books, kasb, courses)
content/        newer authored content, one file per item, behind server-only loaders
scripts/        every pipeline, one folder per domain (see scripts/README.md)
scripts/archive/ one-offs that already ran — provenance only, never wired to npm
docs/           the architecture notes this file indexes
public/         static assets; large media is served from R2, not from here
```

Three rules hold that shape, each enforced by a test rather than remembered:

- **Nothing loose at the repo root.** Config, `README.md` and this file; that
  is the whole list. `scripts/lib/repo-hygiene.test.mjs`.
- **A script that has run belongs in `scripts/archive/<domain>/`.** An
  unreferenced script in a live folder reads as part of the pipeline. Same test.
- **No module statically imports a whole corpus.**
  `src/data/content-barrels.test.ts`, and the reasoning is in
  `docs/content-architecture.md`.

## Architecture

### The product is in English; Uzbek is opt-in on two surfaces

**Author every page in English.** The two corpora that carry a researched
second language — the job answers under `/job` and the majors board — offer a
UZ/EN toggle, and nothing else does. That toggle defaults to **English**
(`src/lib/kasb/lang.ts`), because this reader is a student already spending an
hour a day inside English IELTS material and these answers name foreign
institutions, exams, job boards and salary bands whose English is the original.
Uzbek there is a reading they ask for, not a fallback the page degrades into.
All 887 jobs are researched in both languages; `say()` still falls back per
answer, so a job added later reads correctly under either setting before the
pipeline reaches it.

This is written down because the code used to claim the reverse. `lang.ts` said
"the rest of the product is Uzbek and stays Uzbek" while 24 of 361 component
files carried any Uzbek at all and `/home` was English top to bottom. A stated
policy the code contradicts is worse than none: the next person writes a screen
to match the comment. Two consequences that are easy to get wrong:

- **Content is not chrome.** `/grammar` still picks its *lesson body and
  exercise* language from the reader's level (`LEVELS[...].lang`, Advanced is
  English) — that is the teaching material, and `nodes.test.ts` enforces it.
  The surrounding UI is English at every level, as it is everywhere.
- **Metadata on `/job/<field>/<job>` stays Uzbek.** It is written once on the
  server for search, where the audience is a person typing Uzbek into Google,
  and a `Bilingual` handed to a description field without `say()` prints
  `[object Object]`.

There is no i18n library and no locale module. A surface that needs two
languages uses a `COPY` dict keyed by `Lang`, the way `career-map.tsx` and the
majors board do.

### Tech stack
Next.js 16 (App Router) + React 19, TypeScript, Tailwind CSS v4, Firebase Auth (session cookie), **Neon Postgres** as the product document store (`src/lib/db` — Firestore-shaped wrapper over a `documents` table), Firebase Admin **only** as the Cambridge catalog fallback, Cloudflare R2 for media, LemonSqueezy + UzCard for payments, Telegram login + reminders, Vitest for unit tests.

**Icons are Phosphor, and only Phosphor.** `@phosphor-icons/react` in a client
component, `@phosphor-icons/react/dist/ssr` in a server one — the main entry
renders through a React context and cannot mount on the server. Nothing sets
`IconContext`, so the two entries are otherwise interchangeable and a `.ts`
data module that merely *holds* icon references (`rooms.ts`, `vocabulary/data.ts`)
takes the `ssr` one. Weight is the `weight` prop; `strokeWidth` does nothing
here, because Phosphor paths are filled rather than stroked.

`lucide-react` was the second icon set — 141 distinct icons across 58 files
against Phosphor's 114 — and it is gone. Two icon libraries is two visual
vocabularies, and the cost is not bundle bytes (both tree-shake per icon) but
that no two screens drawn by different people looked like the same product.

### Scripts

**`scripts/README.md` is the index — read it before adding a script.** Every
data, content and ops script lives there, one folder per domain. Nothing sits
loose at the repo root or at `scripts/`; a new script goes in an existing folder
or gets a new one. They load `.env.local` themselves and use the Admin SDK
directly.

| Folder | What lives there |
|---|---|
| `scripts/courses/` | Courses, lessons, curriculum (the grammar spine) — author → verify → publish |
| `scripts/admission/` | Admission-package lessons (`/admission`) **and** the researched universities corpus — see `scripts/admission/UNIVERSITIES.md` |
| `scripts/kasb/` | Career-map research (`/job`) |
| `scripts/cambridge/` | Exam-book import: PDF → OCR → structured test JSON |
| `scripts/bbc/`, `scripts/voa/`, `scripts/librivox/` | Outside audio sources |
| `scripts/tts/` | Listening drills we write ourselves: write → validate → synth → upload |
| `scripts/drills/` | Visual drill assets (plans, diagrams) + visual validation |
| `scripts/vocab/`, `scripts/mascot/` | Vocabulary word index, mascot SVGs |
| `scripts/db/` | Neon + Firestore: schema, health, migrations, seeding, backfills |
| `scripts/admin/` | User / partner / email operations |
| `scripts/media/` | R2 uploads and asset processing |
| `scripts/lib/` | Shared helpers — imported, never run |
| `scripts/archive/` | One-off scripts that already ran. Provenance only, never re-run blind |

The most-used entry points:

| Script | Purpose |
|---|---|
| `scripts/db/db-init.mjs` | Create the Neon `documents` table + indexes |
| `scripts/cambridge/AGENT.md` | Agent instructions for PDF → JSON extraction |
| `scripts/cambridge/cli.mjs` | Cambridge CLI (validate, normalize, scaffold, patch-reading, seed) |
| `scripts/courses/gen-lessons.mjs` | AI-generate lesson MDX content |
| `scripts/drills/productive/AGENT.md` | Writing + Speaking drill generation (`/drills/writing`, `/drills/speaking`) |
| `scripts/courses/seed-curriculum.mjs` + `seed-lessons.mjs` | Publish courses to Neon (`npm run courses:publish`) |
| `scripts/voa/gen-drill.mjs` | Transcribe + gen IELTS drills from VOA MP3 via Gemini CLI |
| `scripts/voa/import.mjs` | Fetch VOA episode manifests |
| `scripts/bbc/sync.mjs` | Sync BBC podcast episodes |
| `scripts/tts/synth.mjs` | Synthesize TTS audio for listening drills |
| `scripts/media/upload-cambridge-to-r2.mjs` | Upload Cambridge media to Cloudflare R2 |
| `scripts/admin/set-admin.mjs` | Grant `admin` custom claim to a user |

### Required environment variables

```
NEXT_PUBLIC_APP_URL                # the host that serves THIS deployment; every link/canonical derives from it
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN   # www.imora.uz (/__/auth/* is rewritten
                                   # to <project>.firebaseapp.com)
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
DATABASE_URL                       # Neon — product store (profiles, sessions, plans)
NEXT_PUBLIC_R2_PUBLIC_URL          # Cloudflare R2 public domain for images
R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET
UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   # rate limiting (prod)
CRON_SECRET                        # Bearer token for /api/telegram/daily (hourly cron)
ADMIN_SECRET                       # Bearer for admin writes from get9admin (Pro activation)
TELEGRAM_BOT_TOKEN                 # bot token for sending reminder messages
TELEGRAM_WEBHOOK_SEC               # required — webhook fails closed if unset
GEMINI_API_KEY                     # writing/speaking grade
LEMONSQUEEZY_WEBHOOK_SECRET + LS_VARIANT_*
```

See `.env.example` for the full list.


<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
