# IELTS course generator — Gemini CLI pipeline

Generate IELTS Academic **courses** (15-lesson structures) and **lesson bodies**
(800–1000-word MDX) with the Gemini CLI, grounded in a pinned facts contract and
fact-checked by a verification pass. Goal: **detailed, genuinely useful,
factually correct lessons — no hallucination, no filler, and not formulaic.**

Firestore is the runtime source of truth; every script keeps the local files and
Firestore in sync.

---

## The pipeline (in order)

```bash
# 1. Design one new 15-lesson course for a skill (web-grounded, de-duped)
npm run courses:add -- <listening|reading|writing|speaking> ["theme hint"]

# 2. Write the MDX body for every lesson missing one (resumable)
npm run courses:gen

# 3. Fact-check every lesson, auto-fixing factual errors (report to verify-report.json)
npm run courses:verify          # or  npm run courses:verify:dry  (report only)
```

Uses the **authenticated** Gemini CLI (`gemini -y --skip-trust -p`). No
`GEMINI_API_KEY` (that key is only for runtime AI grading). `-y` auto-approves
Gemini's web-search/fetch tools so it can browse unattended.

---

## Files

| File | Role |
|---|---|
| `scripts/add-course.mjs` | Designs one course → `curriculum.json` + Firestore `curriculum/ielts` |
| `scripts/gen-lessons.mjs` | Writes lesson MDX → `src/data/courses/lessons/<skill>/<course>/<lesson>.mdx` + Firestore `lessons` |
| `scripts/verify-lessons.mjs` | Fact-checks + auto-fixes lessons; writes `verify-report.json` |
| `scripts/courses/ielts-facts.mjs` | **Ground truth** — `IELTS_FACTS` + `ACCURACY_RULES`, injected into every prompt |
| `scripts/courses/lesson-style.mjs` | `LESSON_SHAPES` (14 structures) + `EXAMPLE_DOMAINS` + `VARIETY_RULES` |

---

## How accuracy is enforced (anti-hallucination)

The real risk in AI IELTS content isn't *staleness* — it's **confident
fabrication** (wrong timings, invented band thresholds, fake "examiners always…"
rules, made-up stats, sample answers passed off as official). Three layers guard
against it:

1. **Pinned facts contract** (`IELTS_FACTS`) — the settled IELTS Academic facts
   (format, timings, /40 scoring, word counts, the four criteria per skill, 0–9
   in half-bands) are handed to Gemini as ground truth in every prompt. It must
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

## How lessons stay varied (not boring)

A 15-lesson course of clones is useless. `gen-lessons.mjs` rotates, per lesson:

- a **structural shape** from 14 distinct blueprints (`LESSON_SHAPES`) — exam-moment,
  myth-buster, one-example spine, FAQ, weak-vs-strong, descriptor-backwards,
  field-guide, before-and-after, decision-points, annotated-model, error-autopsy,
  real-time walkthrough, two-tools, examiner's-eye;
- an **example domain** from 12 subjects (`EXAMPLE_DOMAINS`) so worked examples
  aren't all about technology/the environment.

Shape (cycle 14) and domain (cycle 12) advance on different strides, so their
pairing keeps changing. `VARIETY_RULES` additionally forbids fixed templates,
generic headings ("Introduction", "Overview", "Recap"), and stock openings
("In this lesson we will…"), and asks for varied section count, length and
component use. The verification pass is told **not** to touch any of this.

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
- **Do NOT mass-regenerate** the existing ~180 lessons unless asked. New courses
  get the full treatment automatically.
- **Scope a verify run** with `npm run courses:verify -- <skill> [courseSlug]`.
- Everything syncs to Firestore on write; no separate seed step for courses.
