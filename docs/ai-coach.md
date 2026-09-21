# The daily AI coach

A short note, written once a day for each student from their own numbers:
the weakest question type or criterion, its real figure, and one thing to do
about it today. Shown on `/home` as the first stat in the header rail — a
`Coach` pill whose card leads on the figure and carries the sentence, a play
button that reads it aloud, and the drill it points at — and sent at the top
of the morning Telegram message.

It began as a full-width card above Today's Plan. That made the largest block
on the screen out of three sentences read once a day, and restated in prose
the figure the rail beside it already showed in numerals. As the fifth pill it
reads as what it is: one more measurement of the student, with the reason
behind it. A dot on the pill until the note is opened, per browser per day
(`localStorage`), because a collapsed daily message has to earn its click.

## The pieces

| File | Job |
|---|---|
| `src/lib/ai/context.ts` | **The student snapshot.** One record of where a learner stands — bands, accuracy per question type (the 17 in `QuestionType`), writing and speaking criterion averages, flagged grammar nodes, target, exam date, plan ticks, recent activity. Every AI feature should read this rather than assemble its own view. |
| `src/lib/ai/coach.ts` | **The note.** Picks the focus in code, asks the model to phrase it, checks what comes back, stores it. |
| `src/lib/ai/coach-audio.ts` | **The voice.** Gemini TTS, one clip per sentence in parallel, checked, stitched, uploaded to R2. |
| `src/lib/ai/gemini.ts` | `generateContent` with thinking switched off on every model — used by the graders too. |
| `src/app/api/coach/route.ts` | `GET` — today's note, written on the first ask of the day. |
| `src/app/api/coach/audio/route.ts` | `POST` — the voice, made on the first press of play. |
| `src/components/home/coach-card.tsx` | The `Coach` pill in the `/home` header rail, and the card behind it. Renders nothing when there is no note, so the rail is its original four stats and no gap. |
| `src/lib/telegram/daily.ts` | Puts the note in the hourly cron's morning message. |

## Where notes come from

Two paths, one function (`getOrCreateCoachNote`), one note per student per day:

- **Telegram** — the existing hourly cron (`/api/telegram/daily`) writes the note
  when it sends a student's morning message, but only for students who opened
  the app or practised in the last `COACH_ACTIVE_DAYS` days (default 3).
- **Home** — the pill asks `/api/coach` on load. If the cron has not written
  today's note, the first visit does. A student who never opens the app never
  costs a note this way.

"Opened the app" is `profiles.last_seen_date`, stamped once a day by the home
payload (`lib/home-data.ts`). Before it existed, nothing recorded an app open:
`last_active_date` moves only on practice and `lastLoginDate` only on a streak
claim.

## Why the model cannot state a wrong number

Code decides what the note is about (`pickFocus`: the weakest skill's weakest
question type or criterion, else the weakest overall). The model only phrases
it. `validateCoachNote` then refuses a note that:

- quotes any number not in the student's snapshot (paper parts like "Task 2"
  excepted),
- does not name the focus or quote its figure,
- addresses the student by a name that is not theirs — the model invented
  "Alex" for a student with no name on file during testing,
- has markup, links or emoji, or runs past 90 words / 5 sentences.

A refused note is replaced by `templateNote`, built from the same numbers, so
the student always gets a true note. `source: "model" | "template"` on the
stored row says which one they got, and `rejected` says why.

Measured on 2026-09-19 against `gemini-3.5-flash-lite`: 12 of 12 notes across
four made-up students passed the check (three runs each), after the name rule
was added.

## Cost

| | Per student per day | Measured |
|---|---|---|
| Note | one Flash-Lite call, ~490 tokens in, ~70 out, 0 thinking | well under $0.001 |
| Voice | one TTS render, only if they press play (or pressed it on an earlier day) | ~$0.006 for ~24s, ~8s to make |

The controls:

- **Model** — `GEMINI_COACH_MODEL`, falling back to the grading model's setting.
- **Daily cap** — the first caller claims `coach_notes/{uid}_{day}` (`tx.claim`);
  everyone else reads it. A second model call happens only if the first run
  crashed and left the claim stale (`MAX_ATTEMPTS = 2`). Same for audio.
- **No data, no call** — a student with no practice gets no note and no spend.
- **Snapshot cache** — built once per student per local day, stored at
  `profiles/{uid}/aggregates/student_snapshot`, with an in-process copy in front.
  A session recorded at noon shows up tomorrow; pass `fresh: true` to rebuild.
- **Voice on demand** — made on the first press of play. Afterwards
  `profiles.coachListener` is set, and that student's later notes are voiced in
  the background as soon as the card loads, so play starts at once.
- **Kill switch** — `COACH_DISABLED=1` stops new notes without a deploy. Notes
  already written still show.

## Storage

- `coach_notes/{uid}_{YYYY-MM-DD}` — `status`, `text`, `source`, `focus`,
  `model`, `usage` (tokens in/out/thinking, for cost queries), `audio`.
- R2 `coach/<day>/<random>.wav` — public but unguessable, cached for a week.
  WAV rather than MP3 because Gemini returns raw PCM and the server has no
  ffmpeg: about 48KB a second, ~1MB a note. **Add an R2 lifecycle rule that
  deletes `coach/` objects after 7 days**, or they accumulate.

## Voice

Same recipe as `scripts/tts/synth.mjs`, cut down to one speaker: the same
default model (`gemini-2.5-flash-preview-tts`, override with
`GEMINI_COACH_TTS_MODEL` or `GEMINI_TTS_MODEL`), a style instruction worded
like synth's so it is not read aloud, and the same gaps (250ms lead-in, 350ms
between sentences, 400ms tail). Each clip is checked against its sentence's
word count before it is kept (`checkClip`) — the Gemini TTS failure mode is a
200 with no audio or a clip cut short. The voice is `COACH_VOICE`, default
`Sulafat`.

Sentences are voiced in parallel: ~8s for a three-sentence note, against ~15s
as one request, for the same audio tokens.

## Thinking tokens

Every Gemini text call — the graders and the coach — goes through
`geminiGenerate`, which switches thinking off. It used to be switched off only
for model names containing "2.5", so any 3.x override ran with thinking on and
paid for it as output. Measured on one short prompt: `gemini-3.5-flash` 689
thinking tokens for a 38-token answer, `gemini-3.6-flash` 509,
`gemini-flash-latest` 588. The default `gemini-3.5-flash-lite` used 0 with or
without the setting, so today's bill was not affected — an override would have
been.

No single setting works on every model (`3.5-flash-lite` rejects
`thinkingBudget`, `3.8-flash` rejects `thinkingLevel: "minimal"`), so it tries
the cheapest first, falls back on a 400, and remembers per model.

## The Telegram sweep

Writing a note adds one model call (~1–2s, capped at 8s) per due student to the
hourly sweep, which has a 45s budget at 10 at a time. At today's four linked
students that is nothing. If the Telegram audience grows into the hundreds per
hour, watch for `done: false` in the cron's response — the external scheduler
does not follow the resume cursor.
