# Listening prompts — copy-paste cheat sheet

Open Gemini/Claude CLI in the repo root, copy one line, paste, hit enter. Every
line points the model at `scripts/tts/AGENT.md` so it loads the full protocol
(realism rules, schema, 10-question Section 1 shape, trap checklist).

The model writes one script to `src/data/tts/scripts/<id>.json`. Then render it:

```bash
npm run tts:synth -- --script=<id>
```

That one command renders the multi-voice audio, uploads to R2, and wires the
drill into `src/data/tts/episodes.json` — nothing else to do.

---

## Generate a Section 1 drill

```
read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about gym membership enquiry
```

```
read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about booking a holiday cottage
```

```
read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about hiring a car, lean into the traps (difficulty medium)
```

```
read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about reporting lost property at a station
```

```
read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about joining a sports centre
```

Swap the topic for anything everyday and transactional (enquiry, booking,
registration, complaint, ordering a service). Keep it Section 1: clear delivery,
everyday vocabulary, 10 form-completion questions, the trickiness coming from
spelled-out names, self-corrections, and rejected distractors — not hard words.

## After generating

1. `npm run tts:synth -- --script=<id>` — listen to the MP3 it prints/uploads.
2. Open the drill in the app (Listening → form/note completion) and check every
   answer is clearly hearable and revealed in order.
