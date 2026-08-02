# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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

Seed Firestore (source of truth for all content):
```bash
npm run seed:firestore               # seed everything
npm run seed:firestore:dry           # dry-run preview
node scripts/seed-firestore.mjs --only=cambridge   # one collection
node scripts/seed-firestore.mjs --only=lessons
```

Cambridge content pipeline (PDF → JSON):
```bash
npm run cambridge:validate           # validate all test JSON files
npm run cambridge:normalize          # normalize schema across books
npm run cambridge:scaffold           # scaffold a new book skeleton
npm run cambridge:patch-reading      # patch reading passages from OCR output
npm run cambridge:seed               # seed only cambridge collections
```
See `scripts/cambridge/AGENT.md` for the full PDF extraction agent workflow.

Generate listening drills from VOA audio via Gemini CLI:
```bash
npm run voa:import -- --show=science-technology   # fetch episode manifests
npm run voa:gen -- --show=science-technology       # transcribe + gen drills
```

BBC content sync:
```bash
npm run bbc:sync              # fetch new BBC episodes → R2 audio + episodes.json
npm run bbc:align             # local Whisper karaoke timings (+ upload to R2 if env set)
npm run bbc:upload-timings    # upload src/data/bbc/timings/*.json → R2 bbc/timings/
```
Karaoke timings production source of truth is R2 (`bbc/timings/<id>.json`). Local files are an authoring cache for `next dev`.

TTS synthesis for listening drills:
```bash
npm run tts:validate   # check which drills need audio
npm run tts:synth      # synthesize audio via TTS
npm run tts:gen        # generate drill content + audio
node scripts/lib/layout-inventory.mjs flow_chart   # UI layout counts (flow/table/note)
```

**Drill UI layout variety (listening + reading):** completion types must rotate handout
shapes — not every flow chart is a vertical `↓` chain, not every table is a 3-col hire
grid. Before authoring `flow_chart_completion` / `table_completion` / `note_completion`,
run `node scripts/lib/layout-inventory.mjs <kind>` and pick an underused layout.
New drills that pile onto the dominant shape fail validate (`scripts/lib/context-layout.mjs`).
Layout banks live in `.grok/skills/gen-drill/SKILL.md` and `gen-reading-drill/SKILL.md`.

R2 asset upload:
```bash
npm run r2:upload        # upload Cambridge audio/images to R2
npm run r2:upload:dry    # dry-run preview
```

## Architecture

### Tech stack
Next.js 16 (App Router) + React 19, TypeScript, Tailwind CSS v4, Firebase (Auth + Firestore Admin SDK), Cloudflare R2 for media assets, LemonSqueezy for payments, Telegram login + reminders, Vitest for unit tests.

### Data flow: content pipeline

All IELTS content lives in **Firestore** — the JSON files under `src/data/cambridge/books/` are the local source that gets seeded into Firestore via `scripts/seed-firestore.mjs`. Server components read from Firestore only (never from local JSON directly at runtime).

```
PDF → scripts/cambridge/AGENT.md → src/data/cambridge/books/<bookId>/test-<n>.json
                                          ↓
                            npm run seed:firestore
                                          ↓
                          Firestore: cambridge_books + cambridge_tests
                                          ↓
                    src/data/cambridge/queries.ts  (server only, TTL-cached)
                                          ↓
                          page.tsx (server component, generateStaticParams)
                                          ↓
                                 exam client component
```

### Core data schema

`src/data/cambridge/types.ts` is the single source of truth for all IELTS question structures. **Read this file first** before touching any question rendering or extraction code. Key types:

- `ReadingPassage` — has `paragraphs: Paragraph[]` (one entry per paragraph, each with optional `label` like "A"/"B") and `groups: QuestionGroup[]`. The field is `groups`, not `questionGroups`.
- `QuestionGroup` — one block of questions sharing type/instructions/context. Has `range: [start, end]`, `type: QuestionType`, optional `context` (for completion types), `choices` (for matching pools), `items: QuestionItem[]`.
- `CambridgeTest` — full test: 3 `ReadingPassage`, 4 `ListeningSection`, 2 `WritingTask`, 3 `SpeakingPart`, `AnswerKey`.
- `Drill` — a single sliced question group from any source, with `skill`, `group`, `answers`, optional `passage` or `listening` context. Defined in `src/data/drills/types.ts`.

### Question rendering

`src/app/tests/(exam)/reading/reading-questions.tsx` is the **universal question renderer** shared by both the full exam and drills. It handles all 16 `QuestionType` values. `QuestionRenderer` is the main export; `isAnswerCorrect` and `scoreGroup` are re-exported from `src/lib/scoring.ts`.

Scoring lives in `src/lib/scoring.ts` — pure functions, unit-tested. `scoreGroup` handles `multiple_choice_multi` (intersection-based) separately from per-question grading.

### Exam shells

There are two exam contexts, each with its own shell:

1. **Full test** (`src/app/tests/(exam)/listening/listening-exam.tsx` and `reading-exam.tsx`) — 40 questions, timer, section navigation, submit + results dialog. Pages at `/tests/listening/<book>/<test>` and `/tests/reading/<book>/<test>`. Routes use `generateStaticParams` + `revalidate = 3600`. Exam answer keys and listening transcripts are **stripped from page payloads** and returned only by `POST /api/exams/submit` (server-side scoring).

2. **Drills** (`src/app/drills/[type]/`) — one question group at a time, orchestrated by `DrillTypeShell`. Two tiers:
   - **Tier 1**: sliced on-the-fly from Cambridge tests in Firestore (no `drills` doc, id derived from source coords).
   - **Tier 3 / "Daily drills"**: AI-generated docs stored in the `drills` Firestore collection, with `difficulty: "easy"|"medium"|"hard"` and a real UUID.

The exam layout (`src/app/tests/(exam)/layout.tsx`) escapes the global sidebar gutter with a negative margin so the exam fills the full viewport.

### Freemium / Pro access

Access rules live in `src/lib/pro/access.ts` (pure, no I/O). Server-side enforcement is in `src/lib/pro/server.ts`.

- **Free**: 1 full test pack per catalog category (Cambridge / ZIM / Real-Exam / Gold / 101), 1 drill per question-type, 1 vocab card, 1 course per skill.
- **Pro**: full library. `isProActive(profile)` checks `isPro === true` and `proExpiresAt` (missing expiry = lifetime). Plans are in `src/lib/plans.ts` (1/3/6 month, prices in UZS via LemonSqueezy).
- Pro is enforced **server-side** on exam pages, audio API, and `/api/exams/submit`. Client-side `ProPaywall` and `ProExamGate` components are secondary UI only.
- `node scripts/set-admin.mjs <email-or-uid>` grants the `admin` custom claim for full access + admin panel.

### Asset delivery

`src/data/cambridge/assets.ts` → `resolveCambridgeAsset(path)` resolves all Cambridge media:
- **Audio (`.mp3`)**: always routed through `/api/cambridge-audio` (session-gated, Pro-gated). Chrome/Edge get a presigned R2 redirect; Safari/iOS get a proxied stream with Range support. Never ship MP3s under `public/` in production — `.vercelignore` excludes them.
- **Images**: served from Cloudflare R2 public domain (`NEXT_PUBLIC_R2_PUBLIC_URL`) when set; falls back to `/public` in dev.

Admin image overrides (per-slot URL replacements) live in Firestore (`cambridge_assets`) and are applied at query time via `src/data/cambridge/asset-slots.ts`.

### Authentication

Firebase Auth on the client (`src/lib/firebase/client.ts`). `AuthContext` (`src/context/AuthContext.tsx`) listens to `onIdTokenChanged`, POSTs the ID token to `/api/auth/session` to set an HttpOnly `__session` cookie, and stamps `localStorage` to avoid re-hitting Firestore on every token refresh. Server components use `getUser()` from `src/lib/auth-server.ts` — pass `{ checkRevoked: true }` only on sensitive routes (payments, admin) to avoid double-latency on routine reads.

Telegram login is supported alongside Firebase. Telegram messages are sent via bot (`src/lib/telegram-server.ts`, reads `TELEGRAM_BOT_TOKEN`). Daily reminders are dispatched by the `/api/telegram/daily` cron endpoint (GET or POST) secured with `Authorization: Bearer <CRON_SECRET>` — run it **hourly** (each user is gated to their local reminder hour; idempotent per local day via `telegramLastSentDate`). We schedule it from **cron-job.org** (there are no `vercel.json` crons). `/api/telegram/reminders` is the *user-facing* link/settings endpoint (session-auth), **not** the cron.

### Session recording

After any exam or drill submission, call `recordPracticeSession()` from `src/lib/activity/record.ts` (client-side). This hits `POST /api/sessions`, which saves to Firestore (`user_sessions`, `user_aggregates`), awards XP, and updates streaks. Full reading/listening exams use `POST /api/exams/submit` instead (server-scored, higher XP rate). Always pass `module`, `correct`, `total`, and `source`.

XP policy is in `src/lib/session-xp.ts`: server-scored exams earn 10 XP/correct (max 200), client-reported drills earn 5 XP/correct (max 50) to limit farming. Levels are computed from XP in `src/lib/levels.ts` (threshold = 100 × (level-1)²).

### Content cache

`src/lib/content-cache.ts` — dual-layer TTL cache wrapping all Firestore reads:
1. **In-process Map** — zero-cost hits within a warm instance.
2. **Next.js Data Cache** (`unstable_cache`) — shared across Vercel instances, survives cold starts.

Default TTL: 5 min. Cambridge catalog: 1h prod. In `next dev` both layers are bypassed so re-seeds show up immediately. After a re-seed, use `invalidateContentCache()` or wait for natural TTL expiry.

### Rate limiting

`src/lib/rate-limit.ts` — sliding-window limiter. In production, set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` for multi-instance safety. Without them, each serverless instance has its own in-process Map (limits are soft).

### Scripts

All one-off data scripts are in `scripts/`. They load `.env.local` themselves and use the Admin SDK directly. Key ones:

| Script | Purpose |
|---|---|
| `scripts/seed-firestore.mjs` | Seed all content to Firestore |
| `scripts/cambridge/AGENT.md` | Agent instructions for PDF → JSON extraction |
| `scripts/cambridge/cli.mjs` | Cambridge CLI (validate, normalize, scaffold, patch-reading, seed) |
| `scripts/voa/gen-drill.mjs` | Transcribe + gen IELTS drills from VOA MP3 via Gemini CLI |
| `scripts/voa/import.mjs` | Fetch VOA episode manifests |
| `scripts/gen-lessons.mjs` | AI-generate lesson MDX content |
| `scripts/bbc/sync.mjs` | Sync BBC podcast episodes |
| `scripts/tts/synth.mjs` | Synthesize TTS audio for listening drills |
| `scripts/upload-cambridge-to-r2.mjs` | Upload Cambridge media to Cloudflare R2 |
| `scripts/set-admin.mjs` | Grant `admin` custom claim to a user |

### Required environment variables

```
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
NEXT_PUBLIC_R2_PUBLIC_URL          # Cloudflare R2 public domain for images
R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET_NAME
UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   # rate limiting (prod)
CRON_SECRET                        # Bearer token for /api/telegram/daily (hourly cron)
TELEGRAM_BOT_TOKEN                 # bot token for sending reminder messages
```

### Firestore collections

| Collection | Contents |
|---|---|
| `cambridge_books` | Book metadata (id, title, publishedYear, testNumbers, testSummaries) |
| `cambridge_tests` | Full `CambridgeTest` docs, keyed `<bookId>__test-<n>` |
| `drills` | AI-generated daily drills with difficulty tags |
| `curriculum` / `lessons` | Course structure + MDX lesson bodies |
| `user_sessions` | Per-user practice history |
| `user_aggregates` | Per-user XP, streaks, accuracy stats |
| `cambridge_assets` | Admin image overrides (slot id → R2 public URL under `cambridge/overrides/`) |
| `profiles` | Pro subscription state (`isPro`, `proExpiresAt`, `proPlan`) |

### Firestore operations

Deploy rule changes: `firebase deploy --only firestore:rules`

All content reads go through the Admin SDK in server components/API routes — Firestore client SDK rules are a second line of defense only. Never expose answer keys to the client before exam submission.
