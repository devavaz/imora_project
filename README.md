# Get9 IELTS

Interactive IELTS prep: Cambridge-style mocks, skill drills, courses, AI writing/speaking feedback, and a study planner.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Firebase Auth + Firestore · Cloudflare R2 · Gemini · LemonSqueezy · Telegram login

## Commands

```bash
npm run dev          # localhost:3000
npm run build
npm run typecheck    # tsc --noEmit (before every PR)
npm run lint
npm run test:run     # vitest CI
npm run seed:firestore
```

See `CLAUDE.md` for architecture, Firestore collections, env vars, and content pipeline.

## Security notes (ops)

| Concern | Requirement |
|---------|-------------|
| Rate limits in prod | Set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |
| Telegram cron | `Authorization: Bearer <CRON_SECRET>` only (no query `?key=`) |
| Firestore rules | Deploy after changes: `firebase deploy --only firestore:rules` |
| Cambridge audio | Private R2 + `/api/cambridge-audio`; do not ship MP3s under `public/` in prod |
| Admin Pro | `node scripts/set-admin.mjs <email-or-uid>` for `admin` custom claim |

## Freemium

- Free: 1 full test pack per catalog category, limited drills/courses/vocab
- Pro: full library; enforced **server-side** on exam pages, audio, and `/api/exams/submit`
- Exam answer keys + listening transcripts are stripped from page payloads and returned only after submit
