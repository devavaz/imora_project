# Imora IELTS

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
| Rate limits in prod | **Required:** `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |
| Telegram cron | `Authorization: Bearer <CRON_SECRET>` only (no query `?key=`) |
| Firestore rules | Deploy after changes: `firebase deploy --only firestore:rules` |
| Cambridge media | Private R2 audio + public R2 images; do not ship media under `public/` in prod (see `.vercelignore`) |
| Admin Pro | `node scripts/admin/set-admin.mjs <email-or-uid>` for `admin` custom claim |
| Content re-seed | After stripping legacy `item.answer` fields: `npm run seed:firestore -- --only=cambridge` |

## Freemium

- Free: 1 full test pack per catalog category, limited drills/courses/vocab
- Pro: full library; enforced **server-side** on exam pages, audio, `/api/exams/submit`, drills item/submit, and lesson pages
- Exam answer keys + listening transcripts are stripped from page payloads and returned only after submit
- AI chat + writing/speaking grade have daily budgets (env-tunable)
