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
```

Run a single test file:
```bash
npx vitest run src/lib/scoring.test.ts
```

Seed Firestore (source of truth for all content):
```bash
npm run seed:firestore               # seed everything
npm run seed:firestore:dry           # dry-run preview
node scripts/seed-firestore.mjs --only=cambridge   # one collection
node scripts/seed-firestore.mjs --only=lessons
```

Generate listening drills from VOA audio via Gemini CLI:
```bash
npm run voa:import -- --show=science-technology   # fetch episode manifests
npm run voa:gen -- --show=science-technology       # transcribe + gen drills
```

Extract Cambridge IELTS books from PDF → see `scripts/cambridge/AGENT.md` for the full agent workflow.

## Architecture

### Tech stack
Next.js 16 (App Router) + React 19, TypeScript, Tailwind CSS v4, Firebase (Auth + Firestore Admin SDK), Cloudflare R2 for media assets, Vitest for unit tests.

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

- `QuestionGroup` — one block of questions sharing type/instructions/context. Has `range: [start, end]`, `type: QuestionType`, optional `context` (for completion types), `choices` (for matching pools), `items: QuestionItem[]`.
- `CambridgeTest` — full test: 3 `ReadingPassage`, 4 `ListeningSection`, 2 `WritingTask`, 3 `SpeakingPart`, `AnswerKey`.
- `Drill` — a single sliced question group from any source, with `skill`, `group`, `answers`, optional `passage` or `listening` context. Defined in `src/data/drills/types.ts`.

### Question rendering

`src/app/tests/(exam)/reading/reading-questions.tsx` is the **universal question renderer** shared by both the full exam and drills. It handles all 16 `QuestionType` values. `QuestionRenderer` is the main export; `isAnswerCorrect` and `scoreGroup` are re-exported from `src/lib/scoring.ts`.

Scoring lives in `src/lib/scoring.ts` — pure functions, unit-tested. `scoreGroup` handles `multiple_choice_multi` (intersection-based) separately from per-question grading.

### Exam shells

There are two exam contexts, each with its own shell:

1. **Full test** (`src/app/tests/(exam)/listening/listening-exam.tsx` and `reading-exam.tsx`) — 40 questions, timer, section navigation, submit + results dialog. Pages at `/tests/listening/<book>/<test>` and `/tests/reading/<book>/<test>`. Routes use `generateStaticParams` + `revalidate = 3600`.

2. **Drills** (`src/app/drills/[type]/`) — one question group at a time. Drills are either sliced from Cambridge tests on-the-fly (tier 1) or stored as AI-generated docs in the `drills` Firestore collection (tier 3 / "Daily drills"). The `DrillTypeShell` orchestrates the drill sequence.

The exam layout (`src/app/tests/(exam)/layout.tsx`) escapes the global sidebar gutter with a negative margin so the exam fills the full viewport.

### Asset delivery

`src/data/cambridge/assets.ts` → `resolveCambridgeAsset(path)` resolves all Cambridge media:
- **Audio (`.mp3`)**: always routed through `/api/cambridge-audio` (session-gated). Chrome/Edge get a presigned R2 redirect (free egress); Safari/iOS get a proxied stream with Range support.
- **Images**: served from Cloudflare R2 public domain (`NEXT_PUBLIC_R2_PUBLIC_URL`) when set; falls back to `/public` in dev.

Admin image overrides (per-slot URL replacements) live in Firestore and are applied at query time via `src/data/cambridge/asset-slots.ts`.

### Authentication

Firebase Auth on the client (`src/lib/firebase/client.ts`). `AuthContext` (`src/context/AuthContext.tsx`) listens to `onIdTokenChanged`, POSTs the ID token to `/api/auth/session` to set an HttpOnly session cookie, and stamps `localStorage` to avoid re-hitting Firestore on every token refresh. Server components use `getUser()` from `src/lib/auth-server.ts`.

### Session recording

After any exam or drill submission, call `recordPracticeSession()` from `src/lib/activity/record.ts`. This hits `POST /api/sessions`, which saves to Firestore (`user_sessions`, `user_aggregates`), awards XP, and updates streaks. Always pass `module`, `correct`, `total`, and `source`.

### Content cache

`src/lib/content-cache.ts` — in-process TTL cache wrapping all Firestore reads. Default TTL: 5 min. Cambridge catalog: 1h prod / 30s dev. Cache is per-process (not shared across serverless instances). After a re-seed, the cache expires naturally or can be cleared via `invalidateContentCache()`.

### Scripts

All one-off data scripts are in `scripts/`. They load `.env.local` themselves and use the Admin SDK directly. Key ones:

| Script | Purpose |
|---|---|
| `scripts/seed-firestore.mjs` | Seed all content to Firestore |
| `scripts/cambridge/AGENT.md` | Agent instructions for PDF → JSON extraction |
| `scripts/voa/gen-drill.mjs` | Transcribe + gen IELTS drills from VOA MP3 via Gemini CLI |
| `scripts/voa/import.mjs` | Fetch VOA episode manifests |
| `scripts/gen-lessons.mjs` | AI-generate lesson MDX content |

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
```

### Firestore collections

| Collection | Contents |
|---|---|
| `cambridge_books` | Book metadata (id, title, publishedYear, testNumbers) |
| `cambridge_tests` | Full `CambridgeTest` docs, keyed `<bookId>__test-<n>` |
| `drills` | AI-generated daily drills with difficulty tags |
| `curriculum` / `lessons` | Course structure + MDX lesson bodies |
| `user_sessions` | Per-user practice history |
| `user_aggregates` | Per-user XP, streaks, accuracy stats |
| `cambridge_assets` | Admin image overrides (slot id → R2 public URL under `cambridge/overrides/`) |
