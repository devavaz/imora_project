# Imora IELTS

Interactive IELTS prep: Cambridge-style mocks, skill drills, courses, AI writing/speaking feedback, and a study planner.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Firebase Auth · Neon/Postgres · Cloudflare R2 · Gemini · LemonSqueezy · Telegram login

## Commands

```bash
npm run dev          # localhost:3000
npm run build
npm run typecheck    # tsc --noEmit (before every PR)
npm run lint
npm run test:run     # vitest CI
npm run db:health    # read-only check of the configured database
```

See [docs/architecture.md](docs/architecture.md) for runtime boundaries and database guarantees, `CLAUDE.md` for feature conventions and environment variables, and `content/README.md` for the content pipeline.

## Security notes (ops)

| Concern | Requirement |
|---------|-------------|
| Rate limits in prod | **Required:** `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |
| Telegram cron | `Authorization: Bearer <CRON_SECRET>` only (no query `?key=`) |
| Application database | `DATABASE_URL` points to Neon/Postgres; authorization is enforced by server routes and domain code, not Firestore rules |
| Cambridge media | Private R2 audio + public R2 images; do not ship media under `public/` in prod (see `.vercelignore`) |
| Admin Pro | `node scripts/admin/set-admin.mjs <email-or-uid>` for `admin` custom claim |
| Content publishing | Use the relevant pipeline in `scripts/README.md`; some legacy scripts still target Firestore and are not application database seeders |

## Freemium

- Free: 1 full test pack per catalog category, limited drills/courses/vocab
- Pro: full library; enforced **server-side** on exam pages, audio, `/api/exams/submit`, drills item/submit, and lesson pages
- Exam answer keys + listening transcripts are stripped from page payloads and returned only after submit
- AI chat + writing/speaking grade have daily budgets (env-tunable)
