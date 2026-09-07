# scripts/archive/

One-off scripts that already ran, already landed their edits, and are kept only
so the provenance of the data they wrote is readable. **None of these are wired
to an npm script. Do not re-run one without reading it first** — most write
straight over `src/data/**` or Firestore with hardcoded content.

| Folder | What it did |
|---|---|
| `reading-drills/` | The 2025 Wikipedia → reading-drill batch that produced `src/data/reading-drills/*.json`. Superseded by `scripts/cambridge/gen-reading-drill.mjs`. |
| `kasb-dossier/` | Word-count and formatting experiments run against one career-map brief (`kasb/briefs/robotika/rob-bosh.md`) while the dossier length bands were being tuned. The rules that came out of it live in `scripts/kasb/bands.mjs`. |
| `debug/` | Throwaway Firestore probes and a Playwright screenshot helper. |
| `one-off/` | `write-planner-canvas.mjs` — seeded the owner's demo planner canvas for marketing screenshots. |

`scripts/cambridge/archive/` is the same idea for the per-book Python fixers:
their edits are already committed to `src/data/cambridge/books`.
