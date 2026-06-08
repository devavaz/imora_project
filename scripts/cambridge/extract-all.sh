#!/usr/bin/env bash
# Parallel Cambridge extraction driver. Runs many Gemini CLIs at once — each
# extracts ONE (book, test) into our CambridgeTest JSON, following
# scripts/cambridge/AGENT.md. Resumable (skips tests whose JSON already exists).
#
# Usage: bash scripts/cambridge/extract-all.sh [concurrency]
set -u

ROOT="/Users/avazbek/Desktop/imoraielts"
EXTRACT="$HOME/Desktop/cambridge-extract"
CONC="${1:-6}"
cd "$ROOT" || exit 1

# bookId | year | academic PDF | (optional) listening PDF
BOOKS=(
"cambridge-1|2003|$EXTRACT/Cambridge IELTS 1/Cambridge IELTS 1[@cambridgematerials].pdf|"
"cambridge-2|2004|$EXTRACT/Cambridge IELTS 2/Cambridge IELTS 2[@cambridgematerials].pdf|"
"cambridge-3|2002|$EXTRACT/Cambridge IELTS 3/Cambridge IELTS 3[@cambridgematerials].pdf|"
"cambridge-4|2005|$EXTRACT/Cambridge IELTS 4/Cambridge IELTS 4 [@cambridgematerials].pdf|"
"cambridge-5|2006|$EXTRACT/Cambridge IELTS 5/Cambridge IELTS 5 [@cambridgematerials].pdf|"
"cambridge-6|2007|$EXTRACT/Cambridge IELTS 6/Cambridge IELTS 6 [@cambridgematerials].pdf|"
"cambridge-7|2009|$EXTRACT/Cambridge IELTS 7/Cambridge IELTS 7[@cambridgematerials].pdf|"
"cambridge-8|2011|$EXTRACT/Cambridge IELTS 8/Cambridge IELTS 8 [@cambridgematerials] .pdf|"
"cambridge-9|2013|$EXTRACT/Cambridge IELTS 9/Cambridge IELTS 9 [@cambridgematerials].pdf|"
"cambridge-10|2015|$EXTRACT/Cambridge IELTS 10/Cambridge IELTS 10 [@cambridgematerials].pdf|"
"cambridge-11|2016|$EXTRACT/Cambridge IELTS 11/Cambridge IELTS 11 [@cambridgematerials].pdf|"
"cambridge-12|2017|$EXTRACT/Cambridge IELTS 12/Cambridge IELTS 12-AC [@cambridgematerials].pdf|"
"cambridge-13|2018|$EXTRACT/Cambridge IELTS 13/Cambridge IELTS 13 AC[@cambridgematerials].pdf|$EXTRACT/Cambridge IELTS 13/Cambridge IELTS 13 AC[cambridgematerials] Listening.pdf"
"cambridge-14|2019|$EXTRACT/Cambridge IELTS 14/Cambridge IELTS 14 AC [@cambridgematerials].pdf|$EXTRACT/Cambridge IELTS 14/Cambridge IELTS 14 AC [@cambridgematerials] — Listening.pdf"
"cambridge-15|2020|$EXTRACT/Cambridge IELTS 15/Cambridge IELTS 15 ACADEMIC [@cambridgematerials].pdf|"
"cambridge-16|2021|$EXTRACT/Cambridge IELTS 16/Cambridge IELTS_16_academic[@cambridgematerials].pdf|"
"cambridge-17|2022|$EXTRACT/cam17/Cambridge IELTS 17 Audios [@cambridge_library]/Cambridge IELTS 17 [cambridgematerials].pdf|"
)

extract_one() {
  local bookId="$1" year="$2" pdf="$3" lis="$4" t="$5"
  local out="src/data/cambridge/books/$bookId/test-$t.json"
  # Skip only if a COMPLETE test already exists (3 reading passages + >=35
  # reading answers). Partial/failed files are re-run.
  if [ -f "$out" ] && node -e "const j=require('./$out');process.exit(j.reading&&j.reading.length===3&&Object.keys(j.answerKey?.reading||{}).length>=35?0:1)" 2>/dev/null; then
    echo "[skip] $bookId test-$t (complete)"; return
  fi
  rm -f "$out"
  mkdir -p "src/data/cambridge/books/$bookId"

  local lisClause=""
  if [ -n "$lis" ]; then
    lisClause=" The listening transcripts and listening answer key may be in this additional PDF instead: '$lis' — read it too."
  fi

  local prompt="Read scripts/cambridge/AGENT.md and follow it EXACTLY, then read src/data/cambridge/types.ts for the schema. Extract ONLY Test $t from this Academic book PDF: '$pdf'. Use pdftotext / pdftoppm / pdfinfo to read it.$lisClause bookId is '$bookId'. Write src/data/cambridge/books/$bookId/test-$t.json as a single CambridgeTest object conforming EXACTLY to types.ts: full reading (3 passages, every question group with correct type/range/items/choices, and answerKey.reading for Q1-40); writing (2 tasks); speaking (3 parts); listening (4 sections with questions + full transcripts; set each audioUrl to /cambridge/$bookId/test-$t/listening-section-<m>.mp3 even though the mp3 is absent; and answerKey.listening). Also create/update src/data/cambridge/books/$bookId/book.json = { \"id\": \"$bookId\", \"title\": \"Cambridge IELTS ${bookId#cambridge-} Academic\", \"publishedYear\": $year, \"testNumbers\": [1,2,3,4] }. Output ONLY valid JSON (no trailing commas, no markdown fences). Do not modify any TypeScript source files."

  gemini -y --skip-trust -p "$prompt" > "/tmp/cam-$bookId-t$t.log" 2>&1
  local code=$?
  if [ -f "$out" ]; then echo "[ok]   $bookId test-$t ($(wc -c < "$out" | tr -d ' ') bytes)"; else echo "[FAIL] $bookId test-$t (exit $code)"; fi
}

echo "Cambridge extraction — concurrency $CONC"
running=0
for entry in "${BOOKS[@]}"; do
  IFS='|' read -r bookId year pdf lis <<< "$entry"
  if [ ! -f "$pdf" ]; then echo "[MISS] $bookId — PDF not found: $pdf"; continue; fi
  for t in 1 2 3 4; do
    extract_one "$bookId" "$year" "$pdf" "$lis" "$t" &
    running=$((running + 1))
    if [ "$running" -ge "$CONC" ]; then wait; running=0; fi
  done
done
wait
echo "ALL DONE"
