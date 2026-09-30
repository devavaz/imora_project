# scripts/archive/

One-off scripts that already ran, already landed their edits, and are kept only
so the provenance of the data they wrote is readable. **None of these are wired
to an npm script. Do not re-run one without reading it first** — most write
straight over `src/data/**`, `content/**` or a database with hardcoded content.

The folders mirror the live `scripts/` layout, one per domain, so a script's
archived home is the one it would have had. Everything one-off lives here and
nowhere else — there is no second archive under a domain folder.

| Folder | What it did |
|---|---|
| `admission/` | `uni-backfill-isced.mjs` — coded the eighteen university records that predate `UniProgram.isced` from a table, once. `packages-data/` is the hand-written Singapore package: `build-singapore.mjs` and `singapore-l1.mjs` wrote `src/data/admission/lessons/singapore/**` block-by-block through `builder-helper.mjs`, once, before the country moved onto the dossier pipeline the other packages use. |
| `bbc/` | The one-time split of a single `episodes.json` into `content/podcast/episodes/<id>.json`, plus a demo-page builder. |
| `cambridge/` | Per-book import and repair passes: `rebuild-c10`, `build-exam-essentials-1`, the Trainer structurer and answer writer, the Road-to-IELTS transcript injector, a page-image extractor, and `extract-reading-from-pdf.py` — the pymupdf column-aware passage extractor that `npm run cambridge:ocr` replaced. `per-book-fixers/` is the Python half — verbatim-text and layout repairs whose edits are already committed to `src/data/cambridge/books`. Superseded by `scripts/cambridge/cli.mjs` and the OCR pipeline. |
| `courses/` | `fold-exam-tail.mjs` — folded a trailing exam section into the lesson bodies once. |
| `db/` | `seed-firestore.mjs` (the product store moved to Neon; nothing reads the Firestore copies). |
| `debug/` | Throwaway Firestore probes and a Playwright screenshot helper. `aq-shot.tmp.mjs` imports `playwright`, which is no longer a dependency — install it before running that one. |
| `drills/reading-drills/` | The 2025 Wikipedia → reading-drill batch that produced the first reading-drill corpus. Superseded by `scripts/cambridge/gen-reading-drill.mjs`. |
| `kasb/` | `count-jobs.ts` / `dump-all-jobs.ts`, two corpus probes. `dossier-tuning/` is the word-count and formatting experiment run against one career-map brief (`kasb/briefs/robotika/rob-bosh.md`) while the dossier length bands were being tuned — the rules that came out of it live in `scripts/kasb/bands.mjs`. |
| `media/` | `build-landing-art` — pre-sized the feature-grid, habit and pillars renders to WebP. All three sections now draw inline or were removed, and the art was deleted on 2026-09-30. |
| `tts/` | One-off batch passes over the drill corpus: `backfill-ring`, `batch-rewrite-beginner`, `batch-s1-note-fish`, `fix-details` (2026-09-26 detail pass: triple echoes, repeated answers) and `fix-spell-echo` (phone/postcode dictation pattern). Both read the pre-move `src/data/tts/scripts`. |
| `vocab/` | `vocab-pools-to-json.mjs` (the move to `content/vocabulary/decks/`) and `check-ipa.mjs`, a one-time IPA audit. |

**Adding to the archive.** A script belongs here the moment it has run and its
output is committed. Move it into the domain folder it came from, add a row
above, and leave the npm script out — an archived script with a `package.json`
entry is a live script in a misleading folder. `scripts/lib/dead-scripts.test.mjs`
fails the build if a live folder grows an unreferenced script instead.
