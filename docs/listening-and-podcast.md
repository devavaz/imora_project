# Listening and podcast catalogues

The two generated audio corpora — BBC/VOA episodes and the drills we write ourselves — and the one-file-per-episode rule both follow.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

Generate listening drills from VOA audio via Gemini CLI:
```bash
npm run voa:import -- --show=science-technology   # fetch episode manifests
npm run voa:gen -- --show=science-technology       # transcribe + gen drills
```

BBC content sync:
```bash
npm run bbc:sync              # fetch new BBC episodes → R2 audio + episodes.json
npm run bbc:align             # local Whisper karaoke timings (+ upload to R2 if env set)
npm run bbc:upload-timings    # upload src/data/bbc/timings/*.json → R2 bbc/timings/
```
Six shows, each a key in `SHOWS` (`scripts/bbc/sync.mjs`) and in `SHOW_META`
(`src/data/bbc/meta.ts`): `6min`, `news`, `work`, `conversations`, `easy`
(Learning Easy English) and `vocab` (Learning English Vocabulary). Where the
transcript comes from depends on the show:

| Show | Transcript | How |
|---|---|---|
| 6min, work, conversations, easy | The BBC episode page | `fetchTranscript`, the page link picked by the show's `episodeUrlRe` |
| news, vocab | No usable page | Gemini transcribes the audio (`jsRendered`) — or Whisper, below |

Flags worth knowing:

```bash
npm run bbc:sync -- --show=easy --latest=200 --no-vocab                  # no Gemini vocab list
npm run bbc:sync -- --show=vocab --latest=200 --no-vocab --no-transcribe # audio + details only
npm run bbc:align -- --engine=cpp --show=vocab                           # whisper.cpp on the GPU
npm run bbc:backfill-transcripts -- --no-vocab                           # Gemini, transcripts only
```

- **An episode with no transcript is not listed.** `gen-episodes-index.mjs`
  leaves out anything under 300 characters, so a `--no-transcribe` sync never
  shows a student an empty Transcript tab. `bbc:align` gives such an episode the
  Whisper text as its transcript in the same pass (no speaker names — Whisper
  cannot tell voices apart); `bbc:backfill-transcripts` gives it Gemini's, with
  names, when the quota allows.
- **`--engine=cpp`** runs whisper.cpp (`whisper-cli`, model
  `~/.whisper-models/ggml-base.en.bin` or `WHISPER_CPP_MODEL`): ~50× real time
  on an M3 against openai-whisper's ~6×, an hour instead of a night for a few
  hundred episodes. Same output shape; the default engine is unchanged.
- **Scrapes stop at the page footer.** `cleanTranscript` in
  `scripts/lib/podcast-episodes.mjs` cuts a transcript at a bare "Next",
  "Next…", "Now try this…" or "Latest <show>" line on every save — 118
  transcripts once carried the page's list of other episodes.
- **A failed fetch never costs a transcript.** `sync.mjs` keeps a stored
  transcript over a new one less than half its length, falls back to Gemini
  when a page has none ("Beating Speaking Anxiety" shares the Conversations
  feed), and refuses a Gemini transcript that stopped early.

**The player starts at the lesson.** Every BBC episode opens with material
that is not the lesson: "This is a download from BBC Learning English…", the
jingle, a promo for another podcast — and on Real Easy English, Office English
and 6 Minute Vocabulary, a website plug read straight after the hello ("Don't
forget, there is a video version of this podcast on our website…"), then more
jingle. `lessonStart` (`src/data/bbc/timings.ts`) finds the hosts' hello in the
word timings (`findConversationStart`) and, when a plug follows it within 12
seconds, moves past the plug to the conversation ("Hi, Neil. How are you?").
The player treats that point as 0:00 — time, length, scrubber and "back 10s"
all start there, and it never plays what is before it; the transcript and
Dictation start there too. A plug later on in the opening (sentences in the
first 90s that mention the website, the video version, a worksheet or
subscribing — `findPromoSentences`) is hidden from the transcript and
Dictation, and the player jumps over it and the jingle after it. The audio on
R2 is untouched, so karaoke and the table Play buttons keep their times.
An episode that opens on an ad for another programme or a rerun note — "If
you like News Review, you might like our new series Office English…", "Thanks
for listening… In the meantime, here's an episode from last year" — starts
after the ad's last line and before the show's own intro (`afterLeadingAd`);
on News Review that is the headline, which is the lesson. It takes an
unmistakable ad phrase in the first three sentences: "podcast" or "series"
alone is how every show describes itself. Office English opening cold with
the hosts asking the listener a question is the lesson, and stays. No timings,
no skip.

Karaoke timings production source of truth is R2 (`bbc/timings/<id>.json`). Local files under `src/data/bbc/timings/` are an authoring cache for `next dev` and are gitignored — 38MB of them were committed once, which is a third of the pack for files nothing deploys.

## The podcast catalogue

**The episode catalogue is `content/podcast/episodes/<id>.json`, one file per episode**, written by `bbc:sync` / `bbc:backfill-transcripts` through `scripts/lib/podcast-episodes.mjs` and read by `src/lib/content/podcast.ts`: the hub takes the generated `episodes-index.json` (prebuild, pinned by test), an episode page `import()`s the one body it needs. It was a single 2.6MB `episodes.json` parsed whole on every cold start to serve one 5KB transcript, and read with `fs` — which is how the old `/api/podcast/episode` route shipped with no tracing entry and 404'd in production. Run `npm run bbc:gen-index` after a sync (prebuild does it too).

## The listening (TTS) catalogue

**The listening catalogue is `content/tts/episodes/<id>.json`, one file per
episode**, written by every `tts:*` script through `scripts/lib/tts-episodes.mjs`
and read by `src/lib/content/tts.ts`: lists take the generated
`episodes-index.json` (prebuild, pinned by test), and opening a drill
`import()`s the one episode it needs. It was a single 3.4MB
`src/data/tts/episodes.json` — 458 transcripts, question groups and answer keys
parsed whole on every cold start to serve one ~7KB drill, read with `fs`, and so
carried by a hand-kept `outputFileTracingIncludes` entry that is now gone. The
index row carries an explicit `episode` pointer rather than deriving the file
name from the drill id, because two legacy drills are `tts-` prefixed and a
naming rule with two exceptions 404s on exactly those. Run `npm run tts:gen-index`
after any script that adds or renames an episode (prebuild does it too).

TTS synthesis for listening drills:
```bash
npm run tts:validate   # check which drills need audio
npm run tts:synth      # synthesize audio via TTS
npm run tts:gen        # generate drill content + audio
node scripts/lib/layout-inventory.mjs flow_chart   # UI layout counts (flow/table/note)
```

## Table exercises on podcast episodes

**A podcast episode can carry an IELTS table-completion task.** It is
`content/podcast/tables/<id>.json`, one file per episode, read by
`src/lib/content/podcast-table.ts`. Every episode that has one shows it in
the *Table* tab on `/podcast/<id>` (`table-practice.tsx`; removed 2026-10-02,
restored 2026-10-06). The same tables also feed the daily Challenge's Listening
step: `npm run roadmap:daily-listening` picks 30 episodes
— Section 1 tables for days 1–10, Section 3 after — into
`content/roadmap/daily-listening.json`, and the step draws the table with
`CdQuestions` (`tableGroup` in `src/lib/podcast-table.ts`; the pipe-and-`N_____`
format is the listening drills' own). `evidence` quotes, per blank, the
transcript phrase that holds the answer: the plan cuts each "Hear it again"
clip and the dictation lines from the karaoke timings around it (`locate`,
which tolerates a misheard word and re-joins Whisper's "5" + ",000"), so only
episodes with local timings qualify. Each day also stores `startAt` and `skips`
(`lessonStart` / `promoSkips`), and the step's player obeys them the way the
podcast room does: it never plays before the lesson's start — on open, after a
scrub back, or on a second listen — and plays straight over a later plug.

Every show has tables. 6 Minute English, News, Work and the longer
Vocabulary episodes are presenters discussing a topic, so their tables are
**Section 3** tasks (4–8 blanks). Conversations (*The English We Speak*),
Easy English and the one-minute Vocabulary episodes are short or slow, so
theirs are **beginner, Section 1** tasks (`"section": 1`, 3–5 blanks, at least
3 rows), labelled "Beginner" in the Challenge — fewer blanks, never looser rules.

What has no table, on purpose: trailers and announcements too short to test,
and News episodes whose story real IELTS papers would not use (war, deadly
disasters, abortion law). A re-released episode — the BBC republishes the same
script under a new id — carries a copy of its original's table, re-checked
against its own transcript and timings. The recording is not an IELTS recording; the task still has
to be an IELTS task. `src/lib/podcast-table.test.ts` runs `checkTable` on every
file and fails on:

- instructions that are not the paper's exact wording, or an answer over the word limit;
- too few data rows, a blank count outside the section's range, blanks out of sequence, no fully pre-filled row;
- an answer already printed in the table, a function word as an answer, two equal answers;
- evidence that is not word for word in the transcript, is not unique, or does not contain the answer;
- answers not heard in numbered order, or fewer than 12 words apart (no time to write);
- a row sharing more than 5 consecutive words with the audio around its answer — IELTS tests paraphrase;
- evidence the Play button cannot find, where local timings exist.

Two rules the test cannot judge, so check them by reading: **answers are
everyday words a careful listener can spell** (not the show's rare vocabulary
item — "ameliorate", "kudos"), and **a name is an answer only if it is spelled
out** in the audio ("Shimizu", "Morita" became pre-filled cells). Also read that
each answer fits its gap grammatically, and that every extra accepted answer
is **the same word written another way** — digits or words ("31", "thirty-one"),
ordinals, decades, British/American spelling, a standard short form — never a
synonym the speaker did not say ("kids" does not accept "children"): IELTS
marks the spoken word only. Before writing a table, confirm the
episode's transcript is complete: 24 of the 333 end mid-sentence.
