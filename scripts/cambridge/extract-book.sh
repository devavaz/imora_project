#!/usr/bin/env bash
# Extract ONE Cambridge book's 4 tests with the Gemini CLI, sequentially.
# Waits for the Gemini quota to clear first, then does each test one at a time
# (gentle on the rate limit). Skips tests that are already valid (40R/40L).
#
# Usage: bash scripts/cambridge/extract-book.sh cambridge-4
set -u
ROOT="/Users/avazbek/Desktop/get9"
EX="$HOME/Desktop/cambridge-extract"
cd "$ROOT" || exit 1

bookId="${1:-}"
[ -z "$bookId" ] && { echo "usage: extract-book.sh <cambridge-N>"; exit 1; }

# Per-book: pdf path, scanned flag (1=image-only), optional listening pdf.
pdf=""; scanned=0; lis=""
case "$bookId" in
  cambridge-1)  pdf="$EX/Cambridge IELTS 1/Cambridge IELTS 1[@cambridgematerials].pdf";  scanned=0 ;;
  cambridge-2)  pdf="$EX/Cambridge IELTS 2/Cambridge IELTS 2[@cambridgematerials].pdf";  scanned=0 ;;
  cambridge-4)  pdf="$EX/Cambridge IELTS 4/Cambridge IELTS 4 [@cambridgematerials].pdf"; scanned=0 ;;
  cambridge-5)  pdf="$EX/Cambridge IELTS 5/Cambridge IELTS 5 [@cambridgematerials].pdf"; scanned=1 ;;
  cambridge-6)  pdf="$EX/Cambridge IELTS 6/Cambridge IELTS 6 [@cambridgematerials].pdf"; scanned=1 ;;
  cambridge-7)  pdf="$EX/Cambridge IELTS 7/Cambridge IELTS 7[@cambridgematerials].pdf";  scanned=0 ;;
  cambridge-8)  pdf="$EX/Cambridge IELTS 8/Cambridge IELTS 8 [@cambridgematerials] .pdf"; scanned=1 ;;
  cambridge-9)  pdf="$EX/Cambridge IELTS 9/Cambridge IELTS 9 [@cambridgematerials].pdf"; scanned=1 ;;
  cambridge-10) pdf="$EX/Cambridge IELTS 10/Cambridge IELTS 10 [@cambridgematerials].pdf"; scanned=1 ;;
  cambridge-11) pdf="$EX/Cambridge IELTS 11/Cambridge IELTS 11 [@cambridgematerials].pdf"; scanned=1 ;;
  cambridge-12) pdf="$EX/Cambridge IELTS 12/Cambridge IELTS 12-AC [@cambridgematerials].pdf"; scanned=0 ;;
  cambridge-13) pdf="$EX/Cambridge IELTS 13/Cambridge IELTS 13 AC[@cambridgematerials].pdf"; scanned=0
                lis="$EX/Cambridge IELTS 13/Cambridge IELTS 13 AC[cambridgematerials] Listening.pdf" ;;
  *) echo "unknown book: $bookId"; exit 1 ;;
esac

[ -f "$pdf" ] || { echo "PDF not found: $pdf"; exit 1; }

valid() {  # $1=test → echo ok|no
  local f="src/data/cambridge/books/$bookId/test-$1.json"
  node -e "try{const j=require('./$f');const r=j.reading.flatMap(p=>p.groups).flatMap(g=>g.items).length;const l=j.listening.flatMap(s=>s.groups).flatMap(g=>g.items).length;process.stdout.write(r===40&&l===40?'ok':'no')}catch(e){process.stdout.write('no')}" 2>/dev/null
}

read_clause() {  # $1=test
  if [ "$scanned" = "1" ]; then
    echo "This book is a SCANNED image-only PDF — pdftotext returns NOTHING. Render the pages you need to PNG (pdftoppm -png -r 220 -f <a> -l <b> \"$pdf\" /tmp/$bookId-t$1-pg) and READ those PNG images (your vision) to read the printed text. tesseract is available too."
  else
    echo "Read the PDF with pdftotext -layout -f <a> -l <b> \"$pdf\" - for page ranges. ALSO render the two-column ANSWER-KEY page to PNG (pdftoppm -png -r 300) and read it as an image to cross-check the keys."
  fi
}

# Wait for the Gemini quota to clear (probe every 30s, up to ~25 min).
echo "[$bookId] waiting for Gemini quota…"
for i in $(seq 1 50); do
  out=$(gemini -y -p "Reply OK" 2>&1)
  if echo "$out" | grep -qi "QUOTA_EXHAUSTED"; then sleep 30; else echo "[$bookId] Gemini ready."; break; fi
done

mkdir -p "src/data/cambridge/books/$bookId"
done=0; skip=0; fail=0
for T in 1 2 3 4; do
  if [ "$(valid "$T")" = "ok" ]; then echo "[$bookId t$T] already valid — skip"; skip=$((skip+1)); continue; fi
  lisClause=""; [ -n "$lis" ] && lisClause=" The listening transcripts/answer key may be in this extra PDF: \"$lis\" — read it too."
  prompt="Read scripts/cambridge/AGENT.md and src/data/cambridge/types.ts. Extract ONLY Test $T from the Cambridge IELTS Academic PDF \"$pdf\". $(read_clause "$T")$lisClause Write src/data/cambridge/books/$bookId/test-$T.json as ONE CambridgeTest object per types.ts: reading (3 passages, every group, answerKey.reading Q1-40), listening (4 sections with full transcripts; audioUrl /cambridge/$bookId/test-$T/listening-section-<m>.mp3; answerKey.listening Q1-40), writing (2 tasks), speaking (3 parts). Copy text VERBATIM, British spelling. Reading 1-40 and listening 1-40 continuous; completion blanks as N_____ in group.context. CROSS-CHECK the printed answer key against your JSON (watch the left-column off-by-one bug). Then validate with: node -e \"const t=require('./src/data/cambridge/books/$bookId/test-$T.json');console.log('R'+t.reading.flatMap(p=>p.groups).flatMap(g=>g.items).length+' L'+t.listening.flatMap(s=>s.groups).flatMap(g=>g.items).length)\" — it MUST be R40 L40; fix until it is. Output ONLY the file. Do not modify any TypeScript."

  echo "[$bookId t$T] extracting…"
  gemini -y --skip-trust -p "$prompt" > "/tmp/gem-$bookId-t$T.log" 2>&1
  if [ "$(valid "$T")" = "ok" ]; then echo "[$bookId t$T] ✓ R40 L40"; done=$((done+1)); else echo "[$bookId t$T] ✗ (see /tmp/gem-$bookId-t$T.log)"; fail=$((fail+1)); fi
done

echo ""
echo "[$bookId] DONE — $done extracted, $skip already-valid, $fail failed"
