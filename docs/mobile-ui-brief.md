# Imora — Mobile UI Design Brief

## 1. What we are

**Imora** (imora.uz) is an IELTS preparation platform built for Uzbek students.
Today it is a web app used mostly on phones. We are now designing a **native-feeling
mobile UI** (portrait, one-handed, 390–430px design width) as the primary surface.

We are not a course-video site and not a quiz app. We are the place a student lives
in for the 2–4 months before their exam date: practise every day, take real
computer-delivered mock tests, watch their band go up, and get help applying to
universities afterwards.

Three equal pillars — the design must give all three a home, not bury two of them:

1. **IELTS preparation** — real Cambridge material, full mock tests, targeted drills.
2. **Daily habit & gamification** — streaks, XP, levels, daily challenges, leaderboard.
3. **Admission mentoring** — university explorer and paid mentoring packages, for
   students who pass IELTS and then need to actually apply abroad.

## 2. Who uses it

- Age 16–28, Uzbekistan. Studying for IELTS Academic to apply abroad, to a local
  international programme, or for migration.
- **Android-heavy, mid-range and budget phones**, patchy 4G, data-conscious.
- **Telegram-native** — they log in with Telegram and get daily study reminders there.
  Telegram's interaction habits (bottom nav, chat-speed feedback) are a fair reference.
- English is their second/third language; UI copy is English but must stay short,
  concrete, and free of idiom. Interface language may later need Uzbek/Russian —
  design so labels can grow ~30% in length without breaking.
- Prices are in Uzbek som (UZS 59,000 / 149,000 / 249,000 for 1 / 3 / 6 months).
  Money screens must feel trustworthy and local, not like a US SaaS checkout.

## 3. What is inside (information architecture)

Bottom tab bar, five items:
**Today · Drills · Tests · Vocab · Profile**

There is also a second learning track, **General English** (podcasts, articles,
vocabulary), which swaps the nav wholesale. The track switcher must be visible but
never in the way of the IELTS student, who is 90% of traffic.

### The screens, in priority order

**1. Today (home dashboard) — the most important screen in the product.**
Everything a student needs to decide "what do I do in the next 20 minutes":
- Streak, XP, current level, weekly XP
- 2–3 **daily challenges** with progress bars
- **Skill bands** — an estimated IELTS band (0–9, half steps) per skill:
  Reading, Listening, Writing, Speaking — plus an overall band estimate
- Daily study minutes (last 7 days), problems solved, lessons completed
- Continue-where-you-left-off card (active course / last test)
- Today's planner tasks
This screen carries a lot of numbers. The design challenge is making it feel
motivating and scannable in one thumb-scroll, not like an analytics dashboard.

**2. Drills — the daily-practice engine.**
One question group at a time (5–10 questions, 3–8 minutes). Reading and Listening.
Sixteen distinct IELTS question types, each with its own layout:
multiple choice, multi-select, True/False/Not Given, Yes/No/Not Given,
matching headings, matching features, matching sentence endings, sentence
completion, summary completion, **note completion, table completion, flow-chart
completion**, short answer, diagram/map/plan labelling.
- Completion types render a **handout** — a table, a flow chart with arrows, a note
  sheet — with numbered blanks inline. These are the hardest thing to fit on a phone
  and need real design attention (horizontal scroll? stacked? zoomable?).
- Reading drills pair a passage with questions — needs a workable
  passage↔questions relationship on a small screen (split, tabs, sheet?).
- Listening drills pair audio with questions — player must stay reachable while
  answering, with scrub, speed, and replay.
- Difficulty tags: easy / medium / hard. Free users get 1 drill per question type.

**3. Tests — full mock exams.**
A catalog of complete 4-module IELTS tests (Cambridge 1–20, Barron's, Road to IELTS
and others), plus a **timed exam player**.
- **Critical constraint:** on desktop our exam player is a deliberate pixel
  reconstruction of the real computer-delivered IELTS screen (Inspera) — 55px header
  with candidate ID and timer, grey part banner, 144×23px square answer boxes, a
  bottom question navigator with per-question answered ticks, Arial 16/22 body text,
  and a red header state under 2 minutes. Students practise on it so exam day feels
  familiar.
- Your job is **not** to prettify this. It is to find the honest mobile translation:
  keep the timer, part navigation, per-question answered state and the plain,
  slightly austere exam feel, while making 40 questions genuinely answerable on a
  phone. Propose the navigation model (bottom question strip? swipe between
  questions? sheet for the passage?) — this is the single biggest design decision
  in the project.
- Writing module needs an editor with a word count; Speaking needs recording.
- After submit: score, band, per-section breakdown, answer review with explanations.

**4. Podcast Room** — real BBC and VOA episodes with a **karaoke-synced transcript**
(word/line highlights with the audio), speaker name chips, per-episode vocabulary,
plus **dictation** and **cloze** practice modes on the same audio. This is the most
"delightful" surface in the app and deserves a distinct, more expressive treatment
than the exam screens.

**5. Vocabulary** — themed flashcard decks, card review flow, deck progress.
Free users get 1 card; Pro unlocks the corpus.

**6. Lessons / Courses** — written lessons per skill with checkpoints and progress.

**7. Progress** — attempt history, band trend over time, per-skill accuracy,
leaderboard (coming).

**8. Planner** — a study plan generated to the student's exam date, day-by-day tasks,
plus a freeform canvas for notes and outlines.

**9. Admission** — university explorer (real universities, requirements, logos) and
paid mentoring packages. Distinct in tone from the practice side: aspirational,
editorial, trust-building.

**10. Articles**, **AI Tutor** (writing & speaking grading, in progress),
**Profile**, **Pricing / Pro paywall**, **Auth** (Telegram + email).

## 4. Free vs Pro

Freemium. Free gives 1 full test per catalog category, 1 drill per question type,
1 vocab card, 1 course per skill. Pro unlocks everything. Locks and upgrade prompts
appear all over the app — design a **lock/paywall pattern** that reads as an
invitation, not a wall, and that we can drop into a card, a list row, and a full
screen. Uzbek students are price-sensitive; the Pro pitch must be concrete
("14 full tests, 900+ drills"), not aspirational fluff.

## 5. Visual direction (existing system — extend it, do not replace it)

- **Light theme only. There is no dark mode and we are not adding one.**
- Primary green `#6db802`, pressed `#5cad02`, tinted surface `#e9f9f0`
- Coral `#ff6b6b`, blue `#4a90d9`
- Background `#f7f8fa`, ink `#1a1a2e`, muted text `#5c5c7a`, border `#e8e8ef`
- **Per-module colours** (used consistently across cards, charts, tags):
  Reading blue `#4a90d9` · Listening violet `#8b5cf6` · Writing coral `#ff6b6b` ·
  Speaking emerald `#10b981` · Drills amber `#f59e0b`
- A separate **paper palette** (`#faf7f0` / `#f3eee2`, ink `#1e1b16`, rules `#e4dccd`)
  for reading passages and exam surfaces — warm, print-like, low glare for long reads.
- Icons: **Phosphor** — duotone when inactive, filled when active.
- Cards are generously rounded (16–24px) with very soft shadows.
- Overall feel today: clean, friendly, a bit dashboard-y. We want the next step to be
  **more characterful and more confident** — closer to a well-made consumer learning
  app — without becoming childish. This is an exam product; students are anxious and
  serious about it. Warmth, clarity and a sense of momentum; no mascots, no confetti
  overload, no neon gradients.

## 6. Constraints

- Mobile web / PWA first (React + Tailwind), so components must be buildable in CSS —
  avoid effects that need heavy runtime work on a cheap Android device.
- Safe areas: bottom nav sits above the home indicator; exam screens need the timer
  visible under the notch.
- Audio and long passages mean **portrait-first**, but the exam and podcast screens
  should behave sensibly in landscape.
- Offline / flaky network is real: design empty, loading and "no connection" states,
  and make audio download/buffering state legible.
- Accessibility: minimum 44px touch targets, AA contrast, and text that survives
  200% system font scaling — especially in the exam player.

## 7. What we want back

1. **Flows first** — a clickable structure for: (a) Today, (b) taking a drill end to
   end, (c) taking a full mock test end to end including submit + results,
   (d) hitting a Pro lock and upgrading.
2. **High-fidelity screens** for Today, Drills hub, a reading drill, a listening
   drill, the mobile exam player (all four modules), results, Podcast Room episode,
   Vocabulary review, Progress, Pricing, Profile.
3. A **component library**: buttons, cards, tabs, bottom nav, answer inputs
   (text box, radio, checkbox, drag-match), audio player, timer/header, question
   navigator, progress bars, band badges, lock/paywall, toasts, empty states,
   skeletons.
4. Two or three explicit **options for the mobile exam-player navigation**, with your
   recommendation and reasoning. This is the decision we most want your opinion on.
5. Design tokens exported to match the palette above, so engineering maps 1:1.

Deliver in Figma, light theme, 390px base with notes on 430px and tablet behaviour.
