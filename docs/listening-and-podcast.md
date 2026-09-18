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
