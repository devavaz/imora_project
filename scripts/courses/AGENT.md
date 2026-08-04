# IELTS course generator — agy / Gemini CLI pipeline

Generate IELTS Academic **courses** (15-lesson structures) and **lesson bodies**
(800–1000-word MDX) with **`agy`** (antigravity-cli) by default, grounded in a
pinned facts contract and fact-checked by a verification pass. Goal: **detailed,
genuinely useful, factually correct lessons in a warm-coach teacher voice — no
hallucination, no filler, and not formulaic.**

Firestore is the runtime source of truth; every script keeps the local files and
Firestore in sync.

**Pilot course:** `start` / `ielts-101` (**IELTS 101**) — whole-exam beginner
path under the Start here skill. Do not mass-regenerate the other ~270 lessons
unless asked.

---

## The pipeline (in order)

```bash
# 1. Design one new 15-lesson course for a skill (web-grounded, de-duped)
npm run courses:add -- <start|listening|reading|writing|speaking> ["theme hint"]

# Example — IELTS 101 under Start here:
npm run courses:add -- start "IELTS 101 — beginner whole-exam overview; slug ielts-101; title exactly IELTS 101"

# 2. Write the MDX body for every lesson missing one (resumable)
npm run courses:gen

# Optional: only one skill/course
npm run courses:gen -- start ielts-101

# 3. Fact-check every lesson, auto-fixing factual errors (report to verify-report.json)
npm run courses:verify -- start ielts-101
# or  npm run courses:verify:dry
```

Default CLI is **`agy`** (`COURSES_CLI=agy`). To use Gemini instead:

```bash
COURSES_CLI=gemini npm run courses:add -- writing "some theme"
```

`agy` runs as `agy -p "…" --dangerously-skip-permissions`. Gemini runs as
`gemini -y --skip-trust -p "…"`. No `GEMINI_API_KEY` for generation (that key is
only for runtime AI grading).

---

## Files

| File | Role |
|---|---|
| `scripts/add-course.mjs` | Designs one course → `curriculum.json` + Firestore `curriculum/ielts` |
| `scripts/gen-lessons.mjs` | Writes lesson MDX → `src/data/courses/lessons/<skill>/<course>/<lesson>.mdx` + Firestore `lessons` |
| `scripts/verify-lessons.mjs` | Fact-checks + auto-fixes lessons; writes `verify-report.json` |
| `scripts/courses/cli.mjs` | Shared `runCoursesCli` — `agy` (default) or `gemini` via `COURSES_CLI` |
| `scripts/courses/ielts-facts.mjs` | **Ground truth** — `IELTS_FACTS` + `ACCURACY_RULES`, injected into every prompt |
| `scripts/courses/lesson-style.mjs` | `VOICE` + `LESSON_SHAPES` (14) + `EXAMPLE_DOMAINS` + `VARIETY_RULES` |

---

## How accuracy is enforced (anti-hallucination)

The real risk in AI IELTS content isn't *staleness* — it's **confident
fabrication** (wrong timings, invented band thresholds, fake "examiners always…"
rules, made-up stats, sample answers passed off as official). Three layers guard
against it:

1. **Pinned facts contract** (`IELTS_FACTS`) — the settled IELTS Academic facts
   (format, timings, /40 scoring, word counts, the four criteria per skill, 0–9
   in half-bands) are handed to the model as ground truth in every prompt. It must
   *use* them, not recall them.
2. **Fabrication bans** (`ACCURACY_RULES`) — no invented stats, no fake quotes,
   no exact raw→band tables (those aren't a fixed public table — never state
   "30/40 = Band 7" as a rule), no guarantees; separate fact from advice; label
   sample answers as illustrative; omit anything unverifiable; British spelling;
   plus a final self-check pass inside the generation prompt.
3. **Verification pass** (`verify-lessons.mjs`) — re-reads each finished lesson
   as a skeptical examiner and **corrects only factual errors**, preserving
   wording/structure/length so it doesn't flatten the variety.

**Editing the facts:** `ielts-facts.mjs` is the one place to fix or update IELTS
facts — it propagates to generation *and* verification. Keep it accurate and
conservative; an error there infects every lesson.

---

## Voice + variety

- **`VOICE`** — warm coach: direct, slightly opinionated, trap nicknames OK, no
  emoji/hype, British spelling.
- **Shapes + domains** — `gen-lessons.mjs` rotates 14 structural blueprints and
  12 example domains so consecutive lessons don't feel stamped.
- Verification must **not** rewrite for style.

---

## Lesson components (and only these)

Lessons render through `src/components/lesson/blocks.tsx`. Generators may use
ONLY: `<Callout type="tip|note|warning|example">`, `<Flow steps="A|B|C" />`,
`<Steps><Step>…</Step></Steps>`, `<Compare><Do>…</Do><Dont>…</Dont></Compare>`,
`<BandScale band="7" />`, `<KeyTerm>…</KeyTerm>`,
`<Figure src="…" alt="…" caption="…" />` (self-closing; original teaching images
under `public/courses/…`, matched via `public/courses/writing/task-1/manifest.json`).
Always closed; no other HTML; no code fences; avoid stray `<`/`>` outside components.

---

## Rules

- **No visible citations** — grounding/verification happen during generation, but
  lessons ship clean (no "Sources" footer).
- **Resumable** — `gen-lessons.mjs` skips lessons whose `.mdx` already exists
  (>300 bytes). `verify-lessons.mjs` is idempotent (a clean lesson is left
  byte-for-byte unchanged).
- **Do NOT mass-regenerate** the existing skill courses unless asked. New courses
  (including IELTS 101) get the full treatment automatically.
- **Scope a verify/gen run** with `npm run courses:gen -- <skill> [courseSlug]` or
  `npm run courses:verify -- <skill> [courseSlug]`.
- Everything syncs to Firestore on write; no separate seed step for courses.
