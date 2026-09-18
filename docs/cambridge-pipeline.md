# The Cambridge pipeline — PDF to shipped test

Getting text out of a book PDF, checking it against the source, and auditing what already shipped.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## OCR — `npm run cambridge:ocr`

**Getting text out of a book PDF: `npm run cambridge:ocr`.** It writes the same
`~/ocr-work/<label>/all.txt` with `===== PAGE n =====` markers that
`structure-from-ocr.mjs` and `patch-reading-from-ocr.mjs` already parse, plus
`report.json` and `pages.json` beside it.

```bash
npm run cambridge:ocr -- --pdf=~/Desktop/c19.pdf --start=98 --end=116 --label=c19-t3
npm run cambridge:ocr -- --pdf=… --label=… --verify=full --strict      # CI gate
npm run cambridge:ocr-benchmark -- --truth=…/all.txt --candidate=…/all.txt
```

Four things happen, and the order matters:

1. **Triage.** A page whose own text layer is complete and scores as language is
   read straight from the PDF — OCR can only lose information there. The
   decision is *verified*, not guessed: sampled native pages get OCRed anyway
   and the run escalates to full OCR if the OCR keeps finding text the layer
   lacks. Heuristics cannot tell a digital page from a scan carrying a caption
   layer (both measure ~0.12 text coverage); the sample can.
2. **Read.** Scanned pages go to **Apple Vision** (primary) and **Tesseract**
   (second opinion). Vision is a `swiftc`-compiled helper in `ocr/`, built on
   demand into the gitignored `ocr/bin/`. Both return line geometry.
3. **Layout.** One reading-order engine over that geometry. A column split has
   to be earned — a whitespace band only counts as a gutter when no line in the
   region crosses it *and* both sides run ≥8 lines that fill the band. A table's
   label/value gap passes the first test and fails the second, which is what
   keeps "Name" on the same line as its answer.
4. **Verify.** Cross-engine agreement, intrinsic text quality, a third
   differently-configured re-read to adjudicate anything flagged, a provenance
   guard, and document invariants (question numbers run 1..N once each). Pages
   that survive none of it are listed by number for a human.

**Do not use `ocr-stdin.mjs`, `ocr-test-pages.mjs` or `ocr-scan-pdf.mjs`.** They
print a deprecation notice now. Measured against known-good text on a degraded
scan, their defaults score **9.7%** on reading order versus **98.9%** for
`cambridge:ocr` — they crop every page at `width/2`, which duplicates and
interleaves single-column prose, and they OCR pages that already have a text
layer. Word accuracy alone hides this (86% vs 99%), which is why
`cambridge:ocr-benchmark` reports reading order separately.

## Verifying against the book

**Checking content against the source: `cambridge:verify-keys` and
`cambridge:verify-content`.** The audit below finds text that *looks* wrong;
these two ask whether it *matches the book*.

```bash
npm run cambridge:verify-keys -- --book=cambridge-14 --pdf=~/…/Cambridge\ 14.pdf --pages=89-95
npm run cambridge:verify-content -- --books=10-19 --threshold=0.9
```

`verify-keys` compares every stored answer against the key printed in the PDF.
It pairs numbers to answers by *geometry*, not by parsing text, and requires two
independent readings (350 and 480 dpi) to agree before contradicting the stored
value — a single glyph is not evidence. It also refuses to report a reading
outside the question's own option set, and folds answer-key notation
(`(deer) antlers`, `car (-) sharing`, roman `l` for `i`). Anything it cannot
read twice is counted **unverified**, never as a mismatch. This is what found
the eight answers Cambridge 11's own errata page corrects and nobody applied.

Two traps it now handles, both of which produced convincing false findings
first: Academic books print the **General Training** keys in the same section
(a page with no `TEST` header used to inherit the previous page's context), and
some books number their tests 5-8 rather than 1-4 (`--test-offset`, inferred by
default).

`verify-content` scores how much of each stored passage, question stem and
transcript actually appears in the source OCR. On a clean import passages and
stems sit at 1.00 median. It is the check that caught cambridge-16 test 4's
**fabricated transcripts** — paraphrases short enough (1508 chars against a real
part's 3000-4500) to be summaries, which then "justified" wrong answers.

## Auditing the shipped corpus

**Auditing what already shipped: `npm run cambridge:audit`.** Same scorer,
pointed at `src/data/cambridge/books/**` instead of at fresh OCR. It walks every
string in every test JSON, so passages, stems, choices and transcripts are all
covered without it knowing the schema.

`cambridge:validate` catches contamination it has seen before — its
`OCR_GARBAGE_RE` is a hand-kept list of specific misreadings (`Wiitteiy`,
`aadive`, `nptear`) that only grows after a human notices. The audit is general:
dictionary agreement over lower-case tokens (capitalised ones are proper nouns
no wordlist carries), repeated-character runs, mid-word case flips, literal
`\n` that ships as visible text, and two signals for damage where every
surviving word is real: fragmentation, for passages shredded and respliced out
of answer-sheet offcuts, and truncation, for text clipped at a page edge
("spend about 20 minutes on this t", "not enough of the we") where words are
simply missing rather than misread.

It reports two bands, because one cliff cannot separate these. Curated passages
run 0.82–0.98, held down by proper nouns and technical vocabulary; confirmed
damage runs below 0.80. `--fail-below` (default 0.80) drives the exit code; the
band above it is advisory. Scoring is skipped for anything with under 30
lower-case words — a form or a timetable is labels and blanks, and judging one
by an English dictionary flags every correct handout in the library.

Two known limits. **Run exactly one test's page range at a time.** Running heads
are found by looking for lines that repeat across pages, so a one-page run
cannot detect them; and question numbers restart at 1 in each test, so a range
spanning two tests reports every number as a duplicate. And the second engine is English-only by default: for a
non-English book pass `--langs` (Vision) *and* `--tess-lang` (needs
`brew install tesseract-lang`), or every page will be flagged.
