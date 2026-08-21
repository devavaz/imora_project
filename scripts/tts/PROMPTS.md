# Listening drills — generate cheat sheet

## The one command (easiest — do this)

```bash
npm run tts:gen -- --topic="gym membership enquiry"            # Section 1 (default)
npm run tts:gen -- --topic="museum visitor talk" --section=2
npm run tts:gen -- --topic="dissertation tutorial" --section=3
npm run tts:gen -- --topic="how glaciers form" --section=4
```

That single command:
1. **authors** a full IELTS script for that section with the `gemini` CLI,
   following `scripts/tts/AGENT.md` (right speakers, register, question type, traps),
2. **validates** it and, if anything fails, asks the model to fix it (auto-retry),
3. **renders** the multi-voice audio, uploads to R2, and wires the drill into
   `src/data/tts/episodes.json`.

Nothing else to do — open the app (Listening → that question type) and it's there.

### Handy flags

```bash
--section=1|2|3|4      # which IELTS section (default 1)
--type=note_completion # force a question type (else section-appropriate default)
--difficulty=easy|medium|hard  # easy = IELTS beginner S1 (~3 min); medium = exam (5–6 min)
--id=s1-my-slug        # custom id (default s<section>-<slug-of-topic>)
--dry                  # author + validate only, no audio (preview the script)
--force                # overwrite an existing script with the same id
--provider=elevenlabs  # render with ElevenLabs instead of Gemini TTS
--author=api           # author via REST API instead of the CLI (needs a valid GEMINI_API_KEY)
```

Example — preview before spending TTS quota:

```bash
npm run tts:gen -- --topic="car hire" --section=1 --dry
# inspect src/data/tts/scripts/s1-car-hire.json, then:
npm run tts:synth -- --script=s1-car-hire
```

## What makes a good topic

Keep it true to the section (see the table in `AGENT.md`):
- **S1** everyday transactional: enquiry, booking, registration, complaint, lost
  property, joining a club, hiring equipment. **`--difficulty=easy` (default)** is
  IELTS beginner: ~3 minutes, 4–5 questions, everyday spellable answers.
- **S2** a monologue about a place/event/facility: a tour talk, a radio feature,
  an announcement. Default **medium**.
- **S3** an academic discussion: students + tutor on an assignment, project or reading.
  Default **medium**.
- **S4** an academic lecture on a single topic. Default **medium**.

## Manual path (if you'd rather drive the model yourself)

Open the Gemini or Claude CLI in the repo root and paste:

```
read scripts/tts/AGENT.md, then generate one realistic IELTS Section 2 listening drill about a museum visitor talk
```

It writes one script to `src/data/tts/scripts/<id>.json`. Then:

```bash
node scripts/tts/validate.mjs <id>     # gate: answers spoken verbatim & in order, word limits, traps
npm run tts:synth -- --script=<id>     # renders audio, uploads to R2, writes episodes.json
```

## After generating

1. Listen to the MP3 the synth step prints/uploads.
2. Open the drill in the app and check every answer is clearly hearable and
   revealed in order.
